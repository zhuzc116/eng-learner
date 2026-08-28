import { Hono } from 'hono'
import type { Env } from '../env'
import { requireAuth } from '../middleware/auth'
import * as db from '../db'
import * as ai from '../services/ai'

const MAX_SUBTITLE_COUNT = 500
const MAX_SUBTITLE_CHARS = 100_000

async function createContentCacheKey(videoId: string, title: string, content: string) {
  const encoded = new TextEncoder().encode(`${videoId}\0${title}\0${content}`)
  const digest = await crypto.subtle.digest('SHA-256', encoded)
  const fingerprint = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32)

  return `${videoId}:${fingerprint}`
}

function validateSubtitles(
  subtitles: unknown,
  maxCount = MAX_SUBTITLE_COUNT,
  maxChars = MAX_SUBTITLE_CHARS,
): subtitles is ai.Subtitle[] {
  if (!Array.isArray(subtitles) || subtitles.length === 0 || subtitles.length > maxCount) {
    return false
  }

  let totalChars = 0
  for (const subtitle of subtitles) {
    if (
      typeof subtitle !== 'object' ||
      subtitle === null ||
      typeof subtitle.index !== 'number' ||
      typeof subtitle.start !== 'number' ||
      typeof subtitle.end !== 'number' ||
      typeof subtitle.text !== 'string' ||
      subtitle.text.length > 2_000
    ) {
      return false
    }
    totalChars += subtitle.text.length
    if (totalChars > maxChars) return false
  }

  return true
}

export function aiRoutes() {
  const app = new Hono<{ Bindings: Env }>()

  // ─── Analyze highlights ───
  app.post('/analyze', async (c) => {
    const { subtitles } = await c.req.json<{ subtitles: unknown }>()
    if (!validateSubtitles(subtitles)) {
      return c.json({ success: false, error: 'Invalid or oversized subtitles payload' }, 400)
    }
    try {
      const highlights = await ai.analyzeHighlights(c.env, subtitles)
      return c.json({ success: true, data: { highlights } })
    } catch (e) {
      return c.json({ success: false, error: `Analysis failed: ${e}` })
    }
  })

  // ─── Ask question ───
  app.post('/ask', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth
    const { context, question } = await c.req.json<{ context: string; question: string }>()

    if (
      !context?.trim() ||
      !question?.trim() ||
      context.length > 30_000 ||
      question.length > 2_000
    ) {
      return c.json({ success: false, error: 'Invalid or oversized question payload' }, 400)
    }

    // Rate limit
    const check = await db.checkCanAiChat(c.env.DB, auth.user_id, auth.tier)
    if (!check.allowed) {
      return c.json({
        success: false,
        error: 'Daily AI chat limit reached. Please try again tomorrow.',
        code: 'RATE_LIMIT_EXCEEDED',
      })
    }

    try {
      const answer = await ai.askQuestion(c.env, context.trim(), question.trim())
      await db.incrementAiChatCount(c.env.DB, auth.user_id)
      return c.json({ success: true, data: { answer } })
    } catch (e) {
      return c.json({ success: false, error: `Question failed: ${e}` })
    }
  })

  // ─── Translate subtitles ───
  app.post('/translate', async (c) => {
    const { subtitles } = await c.req.json<{ subtitles: unknown }>()
    if (!validateSubtitles(subtitles, 50, 30_000)) {
      return c.json({ success: false, error: 'Invalid or oversized subtitles payload' }, 400)
    }
    try {
      const translations = await ai.translateSubtitles(c.env, subtitles)
      return c.json({ success: true, data: { translations } })
    } catch (e) {
      return c.json({ success: false, error: `Translation failed: ${e}` })
    }
  })

  // ─── Extract vocabulary ───
  app.post('/vocabulary', async (c) => {
    const { text } = await c.req.json<{ text: string }>()
    if (!text?.trim() || text.length > 30_000) {
      return c.json(
        { success: false, error: 'Text is required and must be at most 30,000 characters' },
        400,
      )
    }
    try {
      const vocabulary = await ai.extractVocabulary(c.env, text.trim())
      return c.json({ success: true, data: { vocabulary } })
    } catch (e) {
      return c.json({ success: false, error: `Vocabulary extraction failed: ${e}` })
    }
  })

  // ─── Generate mindmap ───
  app.post('/mindmap', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    const { video_id, title, content, regenerate } = await c.req.json<{
      video_id: string
      title: string
      content: string
      regenerate?: boolean
    }>()

    if (
      !video_id?.trim() ||
      video_id.length > 128 ||
      !title?.trim() ||
      title.length > 500 ||
      !content?.trim() ||
      content.length > 100_000
    ) {
      return c.json({ success: false, error: 'Invalid or oversized mind map payload' }, 400)
    }

    const cacheKey = await createContentCacheKey(video_id.trim(), title.trim(), content.trim())

    if (!regenerate) {
      const cached = await db.getCachedMindmap(c.env.DB, cacheKey)
      if (cached) {
        return c.json({ success: true, data: { markdown: cached, cached: true } })
      }
    }

    try {
      const markdown = await ai.generateMindmap(c.env, title.trim(), content.trim())
      await db.saveMindmapCache(c.env.DB, cacheKey, markdown)
      return c.json({ success: true, data: { markdown, cached: false } })
    } catch (e) {
      return c.json({ success: false, error: `Mind map generation failed: ${e}` })
    }
  })

  // ─── Generate slides ───
  app.post('/slides', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    const { video_id, title, content, regenerate } = await c.req.json<{
      video_id: string
      title: string
      content: string
      regenerate?: boolean
    }>()

    if (
      !video_id?.trim() ||
      video_id.length > 128 ||
      !title?.trim() ||
      title.length > 500 ||
      !content?.trim() ||
      content.length > 100_000
    ) {
      return c.json({ success: false, error: 'Invalid or oversized slides payload' }, 400)
    }

    const cacheKey = await createContentCacheKey(video_id.trim(), title.trim(), content.trim())

    if (!regenerate) {
      const cached = await db.getCachedSlides(c.env.DB, cacheKey)
      if (cached) {
        try {
          const slides = JSON.parse(cached) as ai.Slide[]
          return c.json({ success: true, data: { slides, cached: true } })
        } catch {
          /* empty */
        }
      }
    }

    try {
      const slides = await ai.generateSlides(c.env, title.trim(), content.trim())
      await db.saveSlidesCache(c.env.DB, cacheKey, JSON.stringify(slides))
      return c.json({ success: true, data: { slides, cached: false } })
    } catch (e) {
      return c.json({ success: false, error: `Slides generation failed: ${e}` })
    }
  })

  // ─── Generate chapters ───
  app.post('/chapters', async (c) => {
    const { subtitles } = await c.req.json<{ subtitles: unknown }>()
    if (!validateSubtitles(subtitles)) {
      return c.json({ success: false, error: 'Invalid or oversized subtitles payload' }, 400)
    }
    try {
      const chapters = await ai.generateChapters(c.env, subtitles)
      return c.json({ success: true, data: { chapters } })
    } catch (e) {
      return c.json({ success: false, error: `Chapter generation failed: ${e}` })
    }
  })

  return app
}
