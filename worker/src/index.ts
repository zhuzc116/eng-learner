import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type { Env } from './env'
import { cleanExpiredCache } from './db'
import { authRoutes } from './routes/auth'
import { videoRoutes } from './routes/video'
import { aiRoutes } from './routes/ai'
import { vocabularyRoutes } from './routes/vocabulary'
import { notesRoutes } from './routes/notes'
import { historyRoutes } from './routes/history'
import { statsRoutes } from './routes/stats'
import { usageRoutes } from './routes/usage'
import { inviteRoutes } from './routes/invite'
import { uploadRoutes } from './routes/upload'
import { downloadRoutes } from './routes/download'

const app = new Hono<{ Bindings: Env }>()

// Reject obviously oversized requests before parsing them. Cloudflare still
// enforces its own platform limits when clients omit Content-Length.
app.use('/api/*', async (c, next) => {
  const declaredLength = Number(c.req.header('content-length') ?? 0)
  const maxBytes = c.req.path === '/api/upload/image' ? 6 * 1024 * 1024 : 1024 * 1024

  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return c.json({ success: false, error: 'Request body is too large' }, 413)
  }

  await next()
})

// ─── CORS ───
function normalizeOrigin(value: string): string | null {
  try {
    return new URL(value.trim()).origin
  } catch {
    return null
  }
}

function isAllowedOrigin(origin: string, env: Env): boolean {
  const configured = [env.FRONTEND_URL, ...(env.ALLOWED_ORIGINS ?? '').split(',')]
    .map(normalizeOrigin)
    .filter((value): value is string => value !== null)

  if (env.ENVIRONMENT !== 'production') {
    configured.push(
      'http://localhost:3000',
      'http://localhost:5173',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:5173',
    )
  }

  return configured.includes(origin)
}

app.use(
  '*',
  cors({
    origin: (origin, c) => (isAllowedOrigin(origin, c.env) ? origin : undefined),
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  }),
)

// ─── Health check ───
app.get('/', (c) => c.text('OK'))
app.get('/health', (c) => c.text('OK'))

// ─── API routes ───
app.route('/api/auth', authRoutes())
app.route('/api/video', videoRoutes())
app.route('/api/ai', aiRoutes())
app.route('/api/vocabulary', vocabularyRoutes())
app.route('/api/notes', notesRoutes())
app.route('/api/history', historyRoutes())
app.route('/api/stats', statsRoutes())
app.route('/api/usage', usageRoutes())
app.route('/api/invite', inviteRoutes())
app.route('/api/upload', uploadRoutes())
app.route('/api/download', downloadRoutes())

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      cleanExpiredCache(env.DB, 30).then((result) => console.log('Cache cleanup:', result)),
    )
  },
}
