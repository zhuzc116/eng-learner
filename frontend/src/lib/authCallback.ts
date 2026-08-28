const CALLBACK_RESULT_KEY = 'oauth-callback-result'
const RETURN_PATH_KEY = 'auth-return-path'
const AUTH_PARAM_KEYS = ['token', 'auth_success', 'auth', 'error']

export interface OAuthCallbackResult {
  token?: string
  error?: string
  success: boolean
}

/** Move existing installs away from long-lived localStorage without logging out the current tab. */
export function migrateLegacyAuthStorage(): void {
  if (typeof window === 'undefined') return
  const legacy = window.localStorage.getItem('auth-storage')
  if (legacy && !window.sessionStorage.getItem('auth-session')) {
    window.sessionStorage.setItem('auth-session', legacy)
  }
  window.localStorage.removeItem('auth-storage')
}

function readHashParams(hash: string): URLSearchParams {
  const normalized = hash.replace(/^#\??/, '')
  return new URLSearchParams(normalized)
}

/**
 * Capture both the new fragment callback and the legacy query callback. This is
 * intentionally called before analytics so bearer tokens never remain in the
 * address bar, browser history, or page-view URL longer than bootstrap.
 */
export function captureOAuthCallback(): void {
  if (typeof window === 'undefined') return

  const query = new URLSearchParams(window.location.search)
  const hash = readHashParams(window.location.hash)
  const token = hash.get('token') || query.get('token') || undefined
  const error = hash.get('error') || query.get('error') || undefined
  const successValue = hash.get('auth_success') || query.get('auth_success')
  const authValue = hash.get('auth') || query.get('auth')
  const hasCallbackMarker = Boolean(
    token || error || successValue || authValue === 'success' || authValue === 'error',
  )

  if (!hasCallbackMarker) return

  const result: OAuthCallbackResult = {
    token,
    error,
    success: Boolean(token) || successValue === 'true' || authValue === 'success',
  }
  window.sessionStorage.setItem(CALLBACK_RESULT_KEY, JSON.stringify(result))

  AUTH_PARAM_KEYS.forEach((key) => {
    query.delete(key)
    hash.delete(key)
  })

  const cleanQuery = query.toString()
  const cleanHash = hash.toString()
  const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${cleanHash ? `#${cleanHash}` : ''}`
  window.history.replaceState(window.history.state, '', cleanUrl)
}

export function takeOAuthCallback(): OAuthCallbackResult | null {
  if (typeof window === 'undefined') return null

  const serialized = window.sessionStorage.getItem(CALLBACK_RESULT_KEY)
  window.sessionStorage.removeItem(CALLBACK_RESULT_KEY)
  if (!serialized) return null

  try {
    return JSON.parse(serialized) as OAuthCallbackResult
  } catch {
    return null
  }
}

export function rememberAuthReturnPath(): void {
  if (typeof window === 'undefined') return
  const path = `${window.location.pathname}${window.location.search}${window.location.hash}`
  window.sessionStorage.setItem(RETURN_PATH_KEY, path)
}

export function takeAuthReturnPath(): string | null {
  if (typeof window === 'undefined') return null

  const path = window.sessionStorage.getItem(RETURN_PATH_KEY)
  window.sessionStorage.removeItem(RETURN_PATH_KEY)
  return path && path.startsWith('/') && !path.startsWith('//') ? path : null
}
