import { Hono } from 'hono'

import * as db from '../db'
import type { Env } from '../env'
import { requireAuth } from '../middleware/auth'

interface CobaltPickerItem {
  type?: string
  url?: string
}

interface CobaltResponse {
  status?: string
  url?: string
  picker?: CobaltPickerItem[]
  error?: { code?: string }
}

function isSupportedMediaUrl(value: string): boolean {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false

    const host = url.hostname.toLowerCase()
    return (
      host === 'youtu.be' ||
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'x.com' ||
      host.endsWith('.x.com') ||
      host === 'twitter.com' ||
      host.endsWith('.twitter.com')
    )
  } catch {
    return false
  }
}

function safeDownloadUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined
  } catch {
    return undefined
  }
}

export function downloadRoutes() {
  const app = new Hono<{ Bindings: Env }>()

  app.post('/', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    const body: { url?: string } = await c.req.json<{ url?: string }>().catch(() => ({}))
    const mediaUrl = body.url?.trim() ?? ''
    if (!mediaUrl || mediaUrl.length > 2048 || !isSupportedMediaUrl(mediaUrl)) {
      return c.json({ success: false, error: 'A valid YouTube or X video URL is required' }, 400)
    }

    const configuredEndpoint = c.env.COBALT_API_URL?.trim()
    if (!configuredEndpoint) {
      return c.json(
        { success: false, error: 'Video downloads are not configured on this deployment' },
        503,
      )
    }

    let endpoint: URL
    try {
      endpoint = new URL(configuredEndpoint)
      if (endpoint.protocol !== 'https:' && c.env.ENVIRONMENT === 'production') {
        throw new Error('Production Cobalt endpoint must use HTTPS')
      }
    } catch {
      return c.json({ success: false, error: 'Video download service is misconfigured' }, 503)
    }

    const quota = await db.checkCanDownload(c.env.DB, auth.user_id, auth.tier)
    if (!quota.allowed) {
      return c.json(
        { success: false, error: 'Daily download limit reached', code: 'RATE_LIMIT_EXCEEDED' },
        429,
      )
    }

    try {
      const upstream = await fetch(endpoint.toString(), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: mediaUrl,
          downloadMode: 'auto',
          filenameStyle: 'pretty',
        }),
      })

      const data: CobaltResponse = await upstream
        .json()
        .then((value) => value as CobaltResponse)
        .catch(() => ({}))
      if (!upstream.ok) {
        const code = data.error?.code
        return c.json({ success: false, error: code || 'Download provider request failed' }, 502)
      }

      const status = data.status
      const directUrl = safeDownloadUrl(data.url)
      const picker = data.picker
        ?.map((item) => ({ type: item.type, url: safeDownloadUrl(item.url) }))
        .filter((item): item is { type: string | undefined; url: string } => Boolean(item.url))

      const isDownload =
        ((status === 'tunnel' || status === 'redirect') && Boolean(directUrl)) ||
        (status === 'picker' && Boolean(picker?.length))

      if (isDownload) {
        await db.incrementDownloadCount(c.env.DB, auth.user_id)
      }

      return c.json({
        success: true,
        data: {
          status: status || 'error',
          url: directUrl,
          picker,
          error: data.error?.code ? { code: data.error.code } : undefined,
          usage: { remaining: quota.remaining },
        },
      })
    } catch (error) {
      console.error('Download provider failed:', error)
      return c.json({ success: false, error: 'Download service is temporarily unavailable' }, 502)
    }
  })

  return app
}
