import { Hono } from 'hono'
import type { Context } from 'hono'
import type { Env, AuthUser } from '../env'
import { requireAuth } from '../middleware/auth'
import * as db from '../db'

type AppContext = Context<{ Bindings: Env }>

interface HistoryInput {
  video_id?: string
  title?: string
  thumbnail?: string
}

async function authenticated(c: AppContext): Promise<AuthUser | Response> {
  return requireAuth(c)
}

async function add(c: AppContext, wrapped: boolean) {
  const auth = await authenticated(c)
  if (auth instanceof Response) return auth

  try {
    const body = await c.req.json<HistoryInput>()
    if (
      typeof body.video_id !== 'string' ||
      !body.video_id.trim() ||
      body.video_id.length > 128 ||
      typeof body.title !== 'string' ||
      !body.title.trim() ||
      body.title.length > 500 ||
      (body.thumbnail !== undefined &&
        (typeof body.thumbnail !== 'string' || body.thumbnail.length > 2048))
    ) {
      return c.json({ success: false, error: 'video_id and title are required' }, 400)
    }

    await db.addWatchHistory(
      c.env.DB,
      auth.user_id,
      body.video_id.trim(),
      body.title.trim(),
      body.thumbnail ?? '',
    )
    return wrapped ? c.json({ success: true, data: null }) : c.body(null, 204)
  } catch (error) {
    console.error('Failed to add watch history:', error)
    return c.json({ success: false, error: 'Failed to add history' }, 500)
  }
}

async function list(c: AppContext, wrapped: boolean) {
  const auth = await authenticated(c)
  if (auth instanceof Response) return auth

  const requestedLimit = Number.parseInt(c.req.query('limit') || '50', 10)
  const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(requestedLimit, 100)) : 50

  try {
    const history = await db.getWatchHistory(c.env.DB, auth.user_id, limit)
    return wrapped
      ? c.json({ success: true, data: { history, total: history.length } })
      : c.json({ history })
  } catch (error) {
    console.error('Failed to list watch history:', error)
    return c.json({ success: false, error: 'Failed to get history' }, 500)
  }
}

async function remove(c: AppContext, videoId: string, wrapped: boolean) {
  const auth = await authenticated(c)
  if (auth instanceof Response) return auth

  if (!videoId || videoId.length > 128) {
    return c.json({ success: false, error: 'video_id is required' }, 400)
  }

  try {
    await db.deleteWatchHistory(c.env.DB, auth.user_id, videoId)
    return wrapped ? c.json({ success: true, data: null }) : c.body(null, 204)
  } catch (error) {
    console.error('Failed to delete watch history:', error)
    return c.json({ success: false, error: 'Failed to delete history' }, 500)
  }
}

async function clear(c: AppContext, wrapped: boolean) {
  const auth = await authenticated(c)
  if (auth instanceof Response) return auth

  try {
    await db.clearWatchHistory(c.env.DB, auth.user_id)
    return wrapped ? c.json({ success: true, data: null }) : c.body(null, 204)
  } catch (error) {
    console.error('Failed to clear watch history:', error)
    return c.json({ success: false, error: 'Failed to clear history' }, 500)
  }
}

export function historyRoutes() {
  const app = new Hono<{ Bindings: Env }>()

  // Browser client contract.
  app.post('/', (c) => add(c, false))
  app.get('/', (c) => list(c, false))
  app.post('/delete', async (c) => {
    const body = await c.req.json<HistoryInput>()
    return remove(c, body.video_id ?? '', false)
  })
  app.post('/clear', (c) => clear(c, false))

  // Backwards-compatible Worker routes.
  app.post('/add', (c) => add(c, true))
  app.get('/list', (c) => list(c, true))
  app.delete('/delete/:videoId', (c) => remove(c, c.req.param('videoId'), true))
  app.delete('/clear', (c) => clear(c, true))

  return app
}
