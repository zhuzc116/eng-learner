import { Hono } from 'hono'
import type { Env } from '../env'
import { requireAuth } from '../middleware/auth'
import * as db from '../db'

export function statsRoutes() {
  const app = new Hono<{ Bindings: Env }>()

  // ─── Today's stats ───
  app.get('/today', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    try {
      const stats = await db.getTodayStats(c.env.DB, auth.user_id)
      return c.json({ success: true, data: stats })
    } catch (e) {
      console.error('Failed to get today stats:', e)
      return c.json({ success: false, error: 'Failed to get stats' }, 500)
    }
  })

  // ─── Daily stats for chart ───
  app.get('/daily', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    const requestedDays = Number.parseInt(c.req.query('days') || '30', 10)
    const days = Number.isFinite(requestedDays) ? Math.max(1, Math.min(requestedDays, 366)) : 30

    try {
      const stats = await db.getDailyStats(c.env.DB, auth.user_id, days)
      return c.json({ success: true, data: stats })
    } catch (e) {
      console.error('Failed to get daily stats:', e)
      return c.json({ success: false, error: 'Failed to get daily stats' }, 500)
    }
  })

  // ─── User progress ───
  app.get('/progress', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    try {
      const progress = await db.getUserProgress(c.env.DB, auth.user_id)
      return c.json({ success: true, data: progress })
    } catch (e) {
      console.error('Failed to get progress:', e)
      return c.json({ success: false, error: 'Failed to get progress' }, 500)
    }
  })

  // ─── Overview stats ───
  app.get('/overview', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    try {
      const [today, progress, weeklyStats] = await Promise.all([
        db.getTodayStats(c.env.DB, auth.user_id),
        db.getUserProgress(c.env.DB, auth.user_id),
        db.getDailyStats(c.env.DB, auth.user_id, 7),
      ])
      const totalCorrect = weeklyStats.reduce((sum, day) => sum + day.correct_count, 0)
      const totalReviewed = weeklyStats.reduce((sum, day) => sum + day.words_reviewed, 0)
      const accuracyRate = totalReviewed > 0 ? (totalCorrect / totalReviewed) * 100 : 0

      return c.json({
        success: true,
        data: {
          today,
          progress,
          weekly_stats: weeklyStats,
          accuracy_rate: accuracyRate,
        },
      })
    } catch (e) {
      console.error('Failed to get overview:', e)
      return c.json({ success: false, error: 'Failed to get overview' }, 500)
    }
  })

  // ─── Memory distribution (spaced repetition intervals) ───
  app.get('/memory-distribution', async (c) => {
    const auth = await requireAuth(c)
    if (auth instanceof Response) return auth

    try {
      const distribution = await db.getMemoryDistribution(c.env.DB, auth.user_id)
      return c.json({ success: true, data: distribution })
    } catch (e) {
      console.error('Failed to get memory distribution:', e)
      return c.json({ success: false, error: 'Failed to get distribution' }, 500)
    }
  })

  return app
}
