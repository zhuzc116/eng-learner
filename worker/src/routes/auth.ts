import { Hono } from 'hono'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Env } from '../env'
import {
  generateOAuthState,
  generateToken,
  getAuthUser,
  verifyOAuthState,
} from '../middleware/auth'
import {
  upsertUser,
  canSendVerificationCode,
  createEmailUser,
  getUserByEmail,
  markEmailVerified,
  saveVerificationCode,
  verifyCode,
  type DbUser,
} from '../db'

type AuthContext = Context<{ Bindings: Env }>
type OAuthProvider = 'google' | 'github'

const OAUTH_NONCE_COOKIE = 'eng_learner_oauth_nonce'

function sanitizeReferralCode(value: string | undefined): string | undefined {
  const normalized = value?.trim().toUpperCase()
  return normalized && /^[0-9A-F]{8}$/.test(normalized) ? normalized : undefined
}

function normalizeEmail(value: string | undefined): string | null {
  const email = value?.trim().toLowerCase()
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
  return email
}

function oauthCookieOptions(env: Env) {
  return {
    httpOnly: true,
    secure: env.ENVIRONMENT === 'production',
    sameSite: 'Lax' as const,
    path: '/api/auth',
    maxAge: 10 * 60,
  }
}

function constantTimeEqual(left: string, right: string): boolean {
  const encoder = new TextEncoder()
  const leftBytes = encoder.encode(left)
  const rightBytes = encoder.encode(right)
  const length = Math.max(leftBytes.length, rightBytes.length)
  let mismatch = leftBytes.length ^ rightBytes.length

  for (let index = 0; index < length; index += 1) {
    mismatch |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0)
  }
  return mismatch === 0
}

async function beginOAuth(c: AuthContext, provider: OAuthProvider): Promise<string> {
  const nonce = crypto.randomUUID()
  const refCode = sanitizeReferralCode(c.req.query('ref_code'))
  const state = await generateOAuthState(nonce, provider, refCode, c.env)
  setCookie(c, OAUTH_NONCE_COOKIE, nonce, oauthCookieOptions(c.env))
  return state
}

async function consumeOAuthState(
  c: AuthContext,
  provider: OAuthProvider,
): Promise<{ valid: true; refCode?: string } | { valid: false }> {
  const state = c.req.query('state')
  const cookieNonce = getCookie(c, OAUTH_NONCE_COOKIE)
  deleteCookie(c, OAUTH_NONCE_COOKIE, { path: '/api/auth' })

  if (!state || !cookieNonce) return { valid: false }
  const claims = await verifyOAuthState(state, c.env)
  if (!claims || claims.provider !== provider || !constantTimeEqual(claims.nonce, cookieNonce)) {
    return { valid: false }
  }

  return { valid: true, refCode: sanitizeReferralCode(claims.ref_code) }
}

function frontendErrorUrl(frontendUrl: string, error: string): string {
  const url = new URL(frontendUrl)
  url.searchParams.set('error', error)
  return url.toString()
}

function frontendAuthSuccessUrl(frontendUrl: string, token: string): string {
  const url = new URL(frontendUrl)
  url.searchParams.set('auth', 'success')
  url.hash = new URLSearchParams({ token }).toString()
  return url.toString()
}

// ─── Password hashing utilities (Web Crypto API) ───
async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const hash = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256,
  )
  const saltHex = [...salt].map((b) => b.toString(16).padStart(2, '0')).join('')
  const hashHex = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${saltHex}:${hashHex}`
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex] = stored.split(':')
  const salt = new Uint8Array(saltHex.match(/.{2}/g)!.map((b) => parseInt(b, 16)))
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const hash = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256,
  )
  const computed = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return computed === hashHex
}

function generateVerifyCode(): string {
  const arr = crypto.getRandomValues(new Uint8Array(3))
  return ((arr[0] << 16) | (arr[1] << 8) | arr[2]).toString().slice(-6).padStart(6, '0')
}

async function sendVerificationEmail(email: string, code: string, env: Env): Promise<boolean> {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    console.error('RESEND_API_KEY and EMAIL_FROM are required to send verification emails')
    return false
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email],
      subject: 'Your TubeMo verification code',
      html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <h2 style="color:#111;margin-bottom:8px">Verify your email</h2>
        <p style="color:#555">Your verification code is:</p>
        <div style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;padding:24px 0;color:#111">${code}</div>
        <p style="color:#888;font-size:13px">This code expires in 10 minutes. If you didn't request this, please ignore this email.</p>
      </div>`,
    }),
  })
  return res.ok
}

export function authRoutes() {
  const app = new Hono<{ Bindings: Env }>()

  // ─── Get current user ───
  app.get('/me', async (c) => {
    const user = await getAuthUser(c)
    if (!user) return c.json({ error: 'Unauthorized' }, 401)
    return c.json({
      id: user.user_id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      provider: user.provider,
      tier: user.tier,
    })
  })

  // ─── Google OAuth redirect ───
  app.get('/google', async (c) => {
    const clientId = c.env.GOOGLE_CLIENT_ID
    const workerUrl = new URL(c.req.url).origin
    const redirectUri = `${workerUrl}/api/auth/callback/google`
    const scope = 'openid email profile'
    const state = await beginOAuth(c, 'google')

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent(scope)}&access_type=offline&state=${encodeURIComponent(state)}`
    return c.redirect(authUrl)
  })

  // ─── GitHub OAuth redirect ───
  app.get('/github', async (c) => {
    const clientId = c.env.GITHUB_CLIENT_ID
    const workerUrl = new URL(c.req.url).origin
    const redirectUri = `${workerUrl}/api/auth/callback/github`
    const scope = 'user:email'
    const state = await beginOAuth(c, 'github')

    const authUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scope)}&state=${encodeURIComponent(state)}`
    return c.redirect(authUrl)
  })

  // ─── Google OAuth callback ───
  app.get('/callback/google', async (c) => {
    const frontendUrl = c.env.FRONTEND_URL || 'http://localhost:5173'
    const workerUrl = new URL(c.req.url).origin
    const redirectUri = `${workerUrl}/api/auth/callback/google`

    const code = c.req.query('code')
    const oauthState = await consumeOAuthState(c, 'google')

    if (!code) return c.redirect(frontendErrorUrl(frontendUrl, 'no_code'))
    if (!oauthState.valid) return c.redirect(frontendErrorUrl(frontendUrl, 'invalid_state'))

    try {
      // Exchange code for token
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: c.env.GOOGLE_CLIENT_ID,
          client_secret: c.env.GOOGLE_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      })

      const tokenData = (await tokenRes.json()) as { access_token: string }
      if (!tokenData.access_token) return c.redirect(frontendErrorUrl(frontendUrl, 'token_error'))

      // Get user info
      const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      })

      const userInfo = (await userRes.json()) as {
        id: string
        email: string
        name: string
        picture?: string
      }

      const userId = `google_${userInfo.id}`
      const user: DbUser = {
        id: userId,
        email: userInfo.email,
        name: userInfo.name,
        avatar: userInfo.picture ?? null,
        provider: 'google',
        tier: 'free',
        invite_code: null,
        bonus_quota: 0,
        invited_by: null,
        created_at: null,
        last_login_at: null,
      }

      await upsertUser(c.env.DB, user, oauthState.refCode)

      const token = await generateToken(
        {
          user_id: userId,
          email: userInfo.email,
          name: userInfo.name,
          avatar: userInfo.picture,
          provider: 'google',
          tier: 'free',
        },
        c.env,
      )

      return c.redirect(frontendAuthSuccessUrl(frontendUrl, token))
    } catch (e) {
      console.error('Google OAuth error:', e)
      return c.redirect(frontendErrorUrl(frontendUrl, 'auth_error'))
    }
  })

  // ─── GitHub OAuth callback ───
  app.get('/callback/github', async (c) => {
    const frontendUrl = c.env.FRONTEND_URL || 'http://localhost:5173'
    const workerUrl = new URL(c.req.url).origin
    const redirectUri = `${workerUrl}/api/auth/callback/github`

    const code = c.req.query('code')
    const oauthState = await consumeOAuthState(c, 'github')

    if (!code) return c.redirect(frontendErrorUrl(frontendUrl, 'no_code'))
    if (!oauthState.valid) return c.redirect(frontendErrorUrl(frontendUrl, 'invalid_state'))

    try {
      // Exchange code for token
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          code,
          client_id: c.env.GITHUB_CLIENT_ID,
          client_secret: c.env.GITHUB_CLIENT_SECRET,
          redirect_uri: redirectUri,
        }),
      })

      const tokenData = (await tokenRes.json()) as {
        access_token: string
        error?: string
        error_description?: string
      }
      if (!tokenData.access_token) {
        console.error('GitHub token exchange failed:', tokenData.error)
        return c.redirect(frontendErrorUrl(frontendUrl, 'token_error'))
      }

      // Get user info
      const userRes = await fetch('https://api.github.com/user', {
        headers: {
          'User-Agent': 'EngLearner',
          Authorization: `Bearer ${tokenData.access_token}`,
        },
      })

      const userInfo = (await userRes.json()) as {
        id: number
        login: string
        name?: string
        email?: string
        avatar_url?: string
      }

      // Get email if not public
      let email = userInfo.email
      if (!email) {
        const emailsRes = await fetch('https://api.github.com/user/emails', {
          headers: {
            'User-Agent': 'EngLearner',
            Authorization: `Bearer ${tokenData.access_token}`,
          },
        })
        const emails = (await emailsRes.json()) as {
          email: string
          primary: boolean
          verified: boolean
        }[]
        email =
          emails.find((e) => e.primary && e.verified)?.email ?? `${userInfo.login}@github.local`
      }

      const userId = `github_${userInfo.id}`
      const name = userInfo.name ?? userInfo.login
      const user: DbUser = {
        id: userId,
        email,
        name,
        avatar: userInfo.avatar_url ?? null,
        provider: 'github',
        tier: 'free',
        invite_code: null,
        bonus_quota: 0,
        invited_by: null,
        created_at: null,
        last_login_at: null,
      }

      await upsertUser(c.env.DB, user, oauthState.refCode)

      const token = await generateToken(
        {
          user_id: userId,
          email,
          name,
          avatar: userInfo.avatar_url,
          provider: 'github',
          tier: 'free',
        },
        c.env,
      )
      return c.redirect(frontendAuthSuccessUrl(frontendUrl, token))
    } catch (e) {
      console.error('GitHub OAuth error:', e)
      return c.redirect(frontendErrorUrl(frontendUrl, 'auth_error'))
    }
  })

  // ─── Email: Register ───
  app.post('/register', async (c) => {
    const { email, password, name, code, ref_code } = await c.req.json<{
      email: string
      password: string
      name: string
      code: string
      ref_code?: string
    }>()

    const normalizedEmail = normalizeEmail(email)
    const normalizedName = name?.trim()
    if (!normalizedEmail || !password || !normalizedName || !/^\d{6}$/.test(code)) {
      return c.json(
        { success: false, error: 'Email, password, name and verification code are required' },
        400,
      )
    }
    if (password.length < 8 || password.length > 256 || normalizedName.length > 100) {
      return c.json(
        {
          success: false,
          error: 'Password must be 8-256 characters and name at most 100 characters',
        },
        400,
      )
    }

    // Verify the code first
    const codeValid = await verifyCode(c.env.DB, normalizedEmail, code, 'verify')
    if (!codeValid) {
      return c.json({ success: false, error: 'Invalid or expired verification code' }, 400)
    }

    // Check if email already exists
    const existing = await getUserByEmail(c.env.DB, normalizedEmail)
    if (existing) {
      return c.json({ success: false, error: 'An account with this email already exists' }, 409)
    }

    const passwordHash = await hashPassword(password)
    const refCode = sanitizeReferralCode(ref_code)
    await createEmailUser(c.env.DB, normalizedEmail, normalizedName, passwordHash, refCode)

    // Mark email as verified since code was already validated
    await markEmailVerified(c.env.DB, normalizedEmail)

    // Get user and generate token
    const user = await getUserByEmail(c.env.DB, normalizedEmail)
    if (!user) {
      return c.json({ success: false, error: 'Failed to create account' }, 500)
    }

    const token = await generateToken(
      {
        user_id: user.id,
        email: user.email,
        name: user.name,
        avatar: user.avatar ?? undefined,
        provider: 'email',
        tier: user.tier,
      },
      c.env,
    )

    return c.json({
      success: true,
      data: { token },
    })
  })

  // ─── Email: Login ───
  app.post('/login', async (c) => {
    const { email, password } = await c.req.json<{ email: string; password: string }>()

    const normalizedEmail = normalizeEmail(email)
    if (!normalizedEmail || !password || password.length > 256) {
      return c.json({ success: false, error: 'Email and password are required' }, 400)
    }

    const user = await getUserByEmail(c.env.DB, normalizedEmail)
    if (!user || !user.password_hash) {
      return c.json({ success: false, error: 'Invalid email or password' }, 401)
    }

    const valid = await verifyPassword(password, user.password_hash)
    if (!valid) {
      return c.json({ success: false, error: 'Invalid email or password' }, 401)
    }

    // Require email verification before login
    if (!user.email_verified) {
      // Resend verification code
      const code = generateVerifyCode()
      if (await canSendVerificationCode(c.env.DB, normalizedEmail)) {
        await saveVerificationCode(c.env.DB, normalizedEmail, code, 'verify')
        await sendVerificationEmail(normalizedEmail, code, c.env)
      }
      return c.json(
        {
          success: false,
          error: 'Please verify your email first. A new code has been sent.',
          code: 'EMAIL_NOT_VERIFIED',
        },
        403,
      )
    }

    // Update last login
    await c.env.DB.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?")
      .bind(user.id)
      .run()

    const token = await generateToken(
      {
        user_id: user.id,
        email: user.email,
        name: user.name,
        avatar: user.avatar ?? undefined,
        provider: 'email',
        tier: user.tier,
      },
      c.env,
    )

    return c.json({
      success: true,
      data: { token, emailVerified: !!user.email_verified },
    })
  })

  // ─── Email: Send verification code ───
  app.post('/send-code', async (c) => {
    const { email } = await c.req.json<{ email: string }>()
    const normalizedEmail = normalizeEmail(email)
    if (!normalizedEmail) return c.json({ success: false, error: 'A valid email is required' }, 400)
    if (!(await canSendVerificationCode(c.env.DB, normalizedEmail))) {
      return c.json({ success: false, error: 'Please wait before requesting another code' }, 429)
    }

    const code = generateVerifyCode()
    await saveVerificationCode(c.env.DB, normalizedEmail, code, 'verify')
    const sent = await sendVerificationEmail(normalizedEmail, code, c.env)

    return c.json({ success: sent, error: sent ? undefined : 'Failed to send email' })
  })

  // ─── Email: Verify code ───
  app.post('/verify-email', async (c) => {
    const { email, code } = await c.req.json<{ email: string; code: string }>()
    const normalizedEmail = normalizeEmail(email)
    if (!normalizedEmail || !/^\d{6}$/.test(code)) {
      return c.json({ success: false, error: 'A valid email and six-digit code are required' }, 400)
    }

    const valid = await verifyCode(c.env.DB, normalizedEmail, code, 'verify')
    if (!valid) {
      return c.json({ success: false, error: 'Invalid or expired code' }, 400)
    }

    await markEmailVerified(c.env.DB, normalizedEmail)

    // Get user and generate token now that email is verified
    const user = await getUserByEmail(c.env.DB, normalizedEmail)
    if (!user) {
      return c.json({ success: false, error: 'User not found' }, 404)
    }

    const token = await generateToken(
      {
        user_id: user.id,
        email: user.email,
        name: user.name,
        avatar: user.avatar ?? undefined,
        provider: 'email',
        tier: user.tier,
      },
      c.env,
    )

    return c.json({ success: true, data: { token } })
  })

  return app
}
