import { Hono } from 'hono'
import type { Context } from 'hono'
import type { Env, AuthUser } from '../env'
import { requireAuth } from '../middleware/auth'
import * as db from '../db'

type AppContext = Context<{ Bindings: Env }>

interface NoteInput {
  id?: string
  video_id?: string
  timestamp?: number
  english?: string
  chinese?: string
  note_text?: string
  images?: string[] | string
}

function isSafeImageUrl(value: string): boolean {
  if (value.length > 2048) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

function normalizeImages(images: NoteInput['images']): string[] | undefined | null {
  if (images === undefined) return undefined

  let values: unknown
  if (Array.isArray(images)) {
    values = images
  } else if (typeof images === 'string') {
    try {
      values = JSON.parse(images) as unknown
    } catch {
      values = [images]
    }
  } else {
    return null
  }

  if (!Array.isArray(values) || values.length > 8) return null
  const normalized = values.filter(
    (item): item is string => typeof item === 'string' && item.length > 0,
  )
  return normalized.every(isSafeImageUrl) ? normalized : null
}

function encodeImages(images: string[] | undefined): string | null {
  return images?.length ? JSON.stringify(images) : null
}

function validateText(value: unknown, maxLength: number): value is string | undefined {
  return value === undefined || (typeof value === 'string' && value.length <= maxLength)
}

function decodeImages(images: string | null): string[] | undefined {
  if (!images) return undefined
  try {
    const parsed = JSON.parse(images) as unknown
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string')
    }
  } catch {
    // Older rows may contain one URL rather than JSON.
  }
  return [images]
}

function toNoteResponse(note: db.DbNote) {
  return {
    id: note.id,
    video_id: note.video_id,
    timestamp: note.timestamp ?? 0,
    english: note.english ?? undefined,
    chinese: note.chinese ?? undefined,
    note_text: note.note_text ?? undefined,
    images: decodeImages(note.images),
    created_at: note.created_at,
  }
}

async function authenticated(c: AppContext): Promise<AuthUser | Response> {
  return requireAuth(c)
}

async function save(c: AppContext, wrapped: boolean) {
  const auth = await authenticated(c)
  if (auth instanceof Response) return auth

  try {
    const body = await c.req.json<NoteInput>()
    const images = normalizeImages(body.images)
    if (
      typeof body.video_id !== 'string' ||
      !body.video_id.trim() ||
      body.video_id.length > 128 ||
      typeof body.timestamp !== 'number' ||
      !Number.isFinite(body.timestamp) ||
      body.timestamp < 0 ||
      (body.id !== undefined && (typeof body.id !== 'string' || body.id.length > 128)) ||
      !validateText(body.english, 10_000) ||
      !validateText(body.chinese, 10_000) ||
      !validateText(body.note_text, 20_000) ||
      images === null
    ) {
      return c.json({ success: false, error: 'video_id and a valid timestamp are required' }, 400)
    }

    const id = body.id?.trim() || crypto.randomUUID()
    const createdAt = new Date().toISOString()
    const note: db.DbNote = {
      id,
      user_id: auth.user_id,
      video_id: body.video_id.trim(),
      timestamp: body.timestamp,
      english: body.english ?? null,
      chinese: body.chinese ?? null,
      note_text: body.note_text ?? null,
      images: encodeImages(images),
      created_at: createdAt,
    }

    const saved = await db.saveNote(c.env.DB, note)
    if (!saved) {
      return c.json({ success: false, error: 'A note with this id belongs to another user' }, 409)
    }

    const stored = await db.getNote(c.env.DB, auth.user_id, id)
    const response = toNoteResponse(stored ?? note)
    return wrapped ? c.json({ success: true, data: response }) : c.json(response)
  } catch (error) {
    console.error('Failed to save note:', error)
    return c.json({ success: false, error: 'Failed to save note' }, 500)
  }
}

async function list(c: AppContext, wrapped: boolean) {
  const auth = await authenticated(c)
  if (auth instanceof Response) return auth

  try {
    const videoId = c.req.query('video_id')
    const notes = videoId
      ? await db.getNotesByVideo(c.env.DB, auth.user_id, videoId)
      : await db.getNotes(c.env.DB, auth.user_id)
    const response = notes.map(toNoteResponse)
    return wrapped
      ? c.json({ success: true, data: { notes: response, total: response.length } })
      : c.json(response)
  } catch (error) {
    console.error('Failed to list notes:', error)
    return c.json({ success: false, error: 'Failed to list notes' }, 500)
  }
}

async function remove(c: AppContext, id: string, wrapped: boolean) {
  const auth = await authenticated(c)
  if (auth instanceof Response) return auth

  try {
    await db.deleteNote(c.env.DB, auth.user_id, id)
    return wrapped ? c.json({ success: true, data: null }) : c.body(null, 204)
  } catch (error) {
    console.error('Failed to delete note:', error)
    return c.json({ success: false, error: 'Failed to delete note' }, 500)
  }
}

export function notesRoutes() {
  const app = new Hono<{ Bindings: Env }>()

  // Browser client contract.
  app.post('/', (c) => save(c, false))
  app.get('/', (c) => list(c, false))
  app.delete('/:id', (c) => remove(c, c.req.param('id'), false))

  // Backwards-compatible Worker routes.
  app.post('/save', (c) => save(c, true))
  app.get('/list', (c) => list(c, true))

  app.put('/update/:id', async (c) => {
    const auth = await authenticated(c)
    if (auth instanceof Response) return auth

    try {
      const existing = await db.getNote(c.env.DB, auth.user_id, c.req.param('id'))
      if (!existing) return c.json({ success: false, error: 'Note not found' }, 404)

      const body = await c.req.json<NoteInput>()
      const timestamp = body.timestamp ?? existing.timestamp
      const images = normalizeImages(body.images)
      if (
        timestamp === null ||
        !Number.isFinite(timestamp) ||
        timestamp < 0 ||
        (body.video_id !== undefined &&
          (typeof body.video_id !== 'string' ||
            !body.video_id.trim() ||
            body.video_id.length > 128)) ||
        !validateText(body.english, 10_000) ||
        !validateText(body.chinese, 10_000) ||
        !validateText(body.note_text, 20_000) ||
        images === null
      ) {
        return c.json({ success: false, error: 'A valid timestamp is required' }, 400)
      }

      await db.saveNote(c.env.DB, {
        ...existing,
        video_id: body.video_id?.trim() ?? existing.video_id,
        timestamp,
        english: body.english ?? existing.english,
        chinese: body.chinese ?? existing.chinese,
        note_text: body.note_text ?? existing.note_text,
        images: body.images === undefined ? existing.images : encodeImages(images ?? []),
      })
      return c.json({ success: true, data: null })
    } catch (error) {
      console.error('Failed to update note:', error)
      return c.json({ success: false, error: 'Failed to update note' }, 500)
    }
  })

  app.delete('/delete/:id', (c) => remove(c, c.req.param('id'), true))

  return app
}
