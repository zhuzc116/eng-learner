import { Hono } from 'hono'
import type { Env } from '../env'
import { getOptionalAuth } from '../middleware/auth'
import { extractVideoId, fetchVideoInfo, fetchSubtitles } from '../services/youtube'
import * as db from '../db'

export function videoRoutes() {
  const app = new Hono<{ Bindings: Env }>()
  const demoVideoId = 'zxMjOqM7DFs'

  // ─── Parse video ───
  app.post('/parse', async (c) => {
    const { user_id, tier, isLoggedIn } = await getOptionalAuth(c)
    const { url } = await c.req.json<{ url: string }>()

    const videoId = typeof url === 'string' ? extractVideoId(url) : null
    if (!videoId) {
      return c.json({ success: false, error: 'A valid YouTube URL or video ID is required' }, 400)
    }

    const isDemo = videoId === demoVideoId

    if (!isDemo && !isLoggedIn) {
      return c.json({
        success: false,
        error: 'Please sign in to watch this video.',
        code: 'LOGIN_REQUIRED',
      })
    }

    // Rate limit check
    let remaining = -1
    if (!isDemo) {
      const check = await db.checkCanParseVideo(c.env.DB, user_id, tier)
      if (!check.allowed) {
        return c.json({
          success: false,
          error: 'Daily limit reached. Please try again tomorrow or invite friends for more quota.',
          code: 'RATE_LIMIT_EXCEEDED',
        })
      }
      remaining = check.remaining
    }

    try {
      const info = await fetchVideoInfo(videoId, c.env)

      if (!isDemo) {
        await db.incrementVideoParseCount(c.env.DB, user_id)
      }

      return c.json({
        success: true,
        data: { ...info, usage: { remaining: remaining < 0 ? -1 : remaining } },
      })
    } catch (e) {
      return c.json({
        success: false,
        error: `Failed to fetch video info: ${e instanceof Error ? e.message : e}`,
      })
    }
  })

  // ─── Get subtitles ───
  app.get('/:video_id/subtitles', async (c) => {
    const videoId = c.req.param('video_id')
    const lang = c.req.query('lang') || 'en'
    const { isLoggedIn } = await getOptionalAuth(c)

    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId) || !/^[A-Za-z-]{2,12}$/.test(lang)) {
      return c.json({ success: false, error: 'Invalid video id or language' }, 400)
    }

    if (videoId !== demoVideoId && !isLoggedIn) {
      return c.json({ success: false, error: 'Please sign in to load subtitles.' }, 401)
    }

    // Check D1 cache first
    try {
      const cached = await db.getCachedSubtitles(c.env.DB, videoId, lang)
      if (cached) {
        return c.json({
          success: true,
          data: { video_id: videoId, subtitles: JSON.parse(cached), language: lang },
        })
      }
    } catch (_) {
      // Cache miss or error, proceed to fetch
    }

    try {
      const subtitles = await fetchSubtitles(videoId, lang, c.env)

      // Save to cache (fire and forget)
      c.executionCtx.waitUntil(
        db.saveSubtitlesCache(c.env.DB, videoId, lang, JSON.stringify(subtitles)),
      )

      return c.json({
        success: true,
        data: { video_id: videoId, subtitles, language: lang },
      })
    } catch (e) {
      return c.json({
        success: false,
        error: `No ${lang} subtitles available: ${e instanceof Error ? e.message : e}`,
      })
    }
  })

  return app
}
