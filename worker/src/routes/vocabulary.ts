import { Hono } from 'hono'
import type { Env } from '../env'
import { getAuthUser, requireAuth } from '../middleware/auth'
import * as db from '../db'
import * as ai from '../services/ai'

export function vocabularyRoutes() {
  const app = new Hono<{ Bindings: Env }>()

  // ─── Save vocabulary ───
  app.post('/save', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    const body = await c.req.json<{
      word: string
      meaning: string
      level: string
      example?: string
      source_video_id?: string
      source_sentence?: string
    }>()

    if (
      typeof body.word !== 'string' ||
      !body.word.trim() ||
      body.word.length > 100 ||
      typeof body.meaning !== 'string' ||
      !body.meaning.trim() ||
      body.meaning.length > 1_000 ||
      typeof body.level !== 'string' ||
      !body.level.trim() ||
      body.level.length > 32 ||
      (body.example !== undefined &&
        (typeof body.example !== 'string' || body.example.length > 2_000)) ||
      (body.source_video_id !== undefined &&
        (typeof body.source_video_id !== 'string' || body.source_video_id.length > 128)) ||
      (body.source_sentence !== undefined &&
        (typeof body.source_sentence !== 'string' || body.source_sentence.length > 5_000))
    ) {
      return c.json({ success: false, error: 'word, meaning and level are required' }, 400)
    }

    try {
      const result = await db.saveVocabulary(
        c.env.DB,
        auth.user_id,
        body.word.trim(),
        body.meaning.trim(),
        body.level.trim(),
        body.example,
        body.source_video_id,
        body.source_sentence,
      )
      if (result.created) await db.recordWordLearned(c.env.DB, auth.user_id)
      return c.json({ success: true, data: { id: result.id } })
    } catch (e) {
      console.error('Failed to save vocabulary:', e)
      return c.json({ success: false, error: 'Failed to save vocabulary' }, 500)
    }
  })

  // ─── List vocabulary ───
  app.get('/list', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth
    const dueOnly = c.req.query('due_only') === 'true'

    try {
      const vocabulary = await db.getVocabularyList(c.env.DB, auth.user_id, dueOnly)
      return c.json({ success: true, data: { vocabulary, total: vocabulary.length } })
    } catch (e) {
      console.error('Failed to list vocabulary:', e)
      return c.json({ success: false, error: 'Failed to list vocabulary' }, 500)
    }
  })

  // ─── Review vocabulary ───
  app.post('/review', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth
    const { vocab_id, quality } = await c.req.json<{ vocab_id: number; quality: number }>()

    if (!Number.isInteger(vocab_id) || quality < 0 || quality > 3) {
      return c.json({ success: false, error: 'vocab_id and quality (0-3) are required' }, 400)
    }

    try {
      const reviewed = await db.reviewVocabulary(c.env.DB, auth.user_id, vocab_id, quality)
      if (!reviewed) return c.json({ success: false, error: 'Vocabulary not found' }, 404)
      await db.recordReview(c.env.DB, auth.user_id, quality >= 2)
      return c.json({ success: true, data: null })
    } catch (e) {
      console.error('Failed to review vocabulary:', e)
      return c.json({ success: false, error: 'Failed to review vocabulary' }, 500)
    }
  })

  // ─── Delete vocabulary ───
  app.delete('/delete/:id', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth
    const id = parseInt(c.req.param('id'))

    if (!Number.isInteger(id)) {
      return c.json({ success: false, error: 'A valid vocabulary id is required' }, 400)
    }

    try {
      await db.deleteVocabulary(c.env.DB, auth.user_id, id)
      return c.json({ success: true, data: null })
    } catch (e) {
      console.error('Failed to delete vocabulary:', e)
      return c.json({ success: false, error: 'Failed to delete vocabulary' }, 500)
    }
  })

  // ─── Check vocabulary ───
  app.get('/check/:word', async (c) => {
    const auth = await getAuthUser(c)
    if (!auth) return c.json({ success: true, data: { saved: false } })
    const word = c.req.param('word')
    if (!word || word.length > 100) {
      return c.json({ success: false, error: 'A valid word is required' }, 400)
    }

    try {
      const saved = await db.isVocabularySaved(c.env.DB, auth.user_id, word)
      return c.json({ success: true, data: { saved } })
    } catch (e) {
      console.error('Failed to check vocabulary:', e)
      return c.json({ success: false, error: 'Failed to check vocabulary' }, 500)
    }
  })

  // ─── AI Review - Start session ───
  app.post('/ai-review', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    const { vocab_ids } = await c.req.json<{ vocab_ids: number[] }>()
    if (!Array.isArray(vocab_ids) || vocab_ids.length === 0 || vocab_ids.length > 50) {
      return c.json({ success: false, error: 'vocab_ids must contain between 1 and 50 items' }, 400)
    }
    const allVocab = await db.getVocabularyList(c.env.DB, auth.user_id, false)

    const vocabForReview: ai.VocabForReview[] = allVocab
      .filter((v) => vocab_ids.includes(v.id))
      .map((v) => ({
        id: v.id,
        word: v.word,
        meaning: v.meaning,
        source_sentence: v.source_sentence ?? undefined,
      }))

    if (vocabForReview.length === 0) {
      return c.json({ success: false, error: 'No vocabulary found for review' })
    }

    try {
      const questions = await ai.generateReviewQuestions(c.env, vocabForReview)
      const sessionId = crypto.randomUUID()
      return c.json({ success: true, data: { session_id: sessionId, questions } })
    } catch (e) {
      console.error('Failed to generate review questions:', e)
      return c.json({ success: false, error: 'Failed to generate questions' }, 500)
    }
  })

  // ─── AI Review - Single question ───
  app.post('/ai-review/question', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    const body = await c.req.json<{
      vocab_id: number
      word: string
      meaning: string
      source_sentence?: string
      question_type?: string
    }>()

    const types = ['meaning', 'usage', 'context', 'spelling']
    const allVocab = await db.getVocabularyList(c.env.DB, auth.user_id, false)
    const storedVocab = allVocab.find((item) => item.id === body.vocab_id)
    if (!storedVocab) return c.json({ success: false, error: 'Vocabulary not found' }, 404)

    const qType =
      body.question_type && types.includes(body.question_type)
        ? body.question_type
        : types[Math.abs(body.vocab_id) % types.length]

    try {
      const question = await ai.generateReviewQuestion(
        c.env,
        {
          id: storedVocab.id,
          word: storedVocab.word,
          meaning: storedVocab.meaning,
          source_sentence: storedVocab.source_sentence ?? undefined,
        },
        qType,
      )
      return c.json({ success: true, data: { question } })
    } catch (e) {
      console.error('Failed to generate review question:', e)
      return c.json({ success: false, error: 'Failed to generate question' }, 500)
    }
  })

  // ─── AI Review - Submit answer ───
  app.post('/ai-review/answer', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    const { vocab_id, question, user_answer } = await c.req.json<{
      vocab_id: number
      word: string
      meaning: string
      question: string
      user_answer: string
    }>()

    if (
      !Number.isInteger(vocab_id) ||
      typeof question !== 'string' ||
      !question.trim() ||
      question.length > 500 ||
      typeof user_answer !== 'string' ||
      !user_answer.trim() ||
      user_answer.length > 2_000
    ) {
      return c.json(
        { success: false, error: 'vocab_id, question and user_answer are required' },
        400,
      )
    }

    try {
      const allVocab = await db.getVocabularyList(c.env.DB, auth.user_id, false)
      const storedVocab = allVocab.find((item) => item.id === vocab_id)
      if (!storedVocab) return c.json({ success: false, error: 'Vocabulary not found' }, 404)

      const evaluation = await ai.evaluateReviewAnswer(
        c.env,
        storedVocab.word,
        storedVocab.meaning,
        question.trim().slice(0, 500),
        user_answer.trim().slice(0, 2000),
      )
      const quality = Math.max(0, Math.min(3, Math.round(evaluation.quality)))
      const reviewed = await db.reviewVocabulary(c.env.DB, auth.user_id, vocab_id, quality)
      if (!reviewed) return c.json({ success: false, error: 'Vocabulary not found' }, 404)
      await db.recordReview(c.env.DB, auth.user_id, evaluation.is_correct)
      return c.json({ success: true, data: { evaluation: { ...evaluation, quality } } })
    } catch (e) {
      console.error('Failed to evaluate review answer:', e)
      return c.json({ success: false, error: 'Failed to evaluate answer' }, 500)
    }
  })

  // ─── Memory card ───
  app.post('/memory-card', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    const { word, meaning, context, source_sentence } = await c.req.json<{
      word: string
      meaning: string
      context?: string
      source_sentence?: string
    }>()

    if (
      typeof word !== 'string' ||
      !word.trim() ||
      word.length > 100 ||
      typeof meaning !== 'string' ||
      !meaning.trim() ||
      meaning.length > 500 ||
      (context !== undefined && (typeof context !== 'string' || context.length > 2_000)) ||
      (source_sentence !== undefined &&
        (typeof source_sentence !== 'string' || source_sentence.length > 2_000))
    ) {
      return c.json({ success: false, error: 'word and meaning are required' }, 400)
    }

    try {
      const card = await ai.generateMemoryCard(
        c.env,
        word.trim().slice(0, 100),
        meaning.trim().slice(0, 500),
        (context ?? source_sentence)?.trim().slice(0, 2000),
      )
      return c.json({ success: true, data: { card } })
    } catch (e) {
      console.error('Failed to generate memory card:', e)
      return c.json({ success: false, error: 'Failed to generate memory card' }, 500)
    }
  })

  return app
}
