import axios from 'axios'
import type {
  ApiResponse,
  VideoInfo,
  SubtitleResponse,
  Subtitle,
  AnalyzeResponse,
  AskResponse,
  TranslateResponse,
  VocabularyResponse,
  SlidesResponse,
  ChaptersResponse,
} from '../types'
import { useAuthStore } from '../store/authStore'
import { normalizeApiBase } from '../lib/apiUrl'

/**
 * Keep browser requests same-origin by default. Deployments can point directly at
 * a remote API by setting VITE_API_URL to either its origin or its /api path.
 * VITE_* values are public by design, so secrets must never be supplied here.
 */
const API_BASE = normalizeApiBase(import.meta.env.VITE_API_URL)

export { API_BASE }

const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
})

function unwrapResponse<T>(body: ApiResponse<T> | T, fallbackMessage: string): T {
  if (body && typeof body === 'object' && 'success' in body) {
    const wrapped = body as ApiResponse<T>
    if (!wrapped.success || wrapped.data === undefined) {
      throw new Error(wrapped.error || fallbackMessage)
    }
    return wrapped.data
  }

  return body as T
}

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid - logout user
      useAuthStore.getState().logout()
    }
    return Promise.reject(error)
  },
)

export async function parseVideo(url: string): Promise<VideoInfo> {
  const response = await api.post<ApiResponse<VideoInfo>>(
    '/video/parse',
    { url },
    {
      timeout: 120000, // 2 minutes for video parsing (YouTube API can be slow)
    },
  )
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to parse video')
  }
  return response.data.data
}

export async function getSubtitles(
  videoId: string,
  lang: string = 'en',
): Promise<SubtitleResponse> {
  const response = await api.get<ApiResponse<SubtitleResponse>>(`/video/${videoId}/subtitles`, {
    params: { lang },
    timeout: 90000, // 1.5 minutes for subtitle fetching
  })
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to fetch subtitles')
  }
  return response.data.data
}

export async function analyzeHighlights(subtitles: Subtitle[]): Promise<AnalyzeResponse> {
  const response = await api.post<ApiResponse<AnalyzeResponse>>('/ai/analyze', { subtitles })
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to analyze subtitles')
  }
  return response.data.data
}

export class RateLimitError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RateLimitError'
  }
}

export async function askAI(context: string, question: string): Promise<AskResponse> {
  const response = await api.post<ApiResponse<AskResponse>>('/ai/ask', { context, question })
  if (!response.data.success || !response.data.data) {
    if (response.data.code === 'RATE_LIMIT_EXCEEDED') {
      throw new RateLimitError(response.data.error || 'Daily limit reached')
    }
    throw new Error(response.data.error || 'Failed to get AI response')
  }
  return response.data.data
}

export async function translateSubtitles(subtitles: Subtitle[]): Promise<TranslateResponse> {
  const response = await api.post<ApiResponse<TranslateResponse>>(
    '/ai/translate',
    { subtitles },
    {
      timeout: 120000, // 2 minutes for translation
    },
  )
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to translate subtitles')
  }
  return response.data.data
}

export async function extractVocabulary(text: string): Promise<VocabularyResponse> {
  const response = await api.post<ApiResponse<VocabularyResponse>>(
    '/ai/vocabulary',
    { text },
    {
      timeout: 30000,
    },
  )
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to extract vocabulary')
  }
  return response.data.data
}

// Mind Map generation
export interface MindMapResponse {
  markdown: string
  cached?: boolean
}

export async function generateMindMap(
  videoId: string,
  title: string,
  content: string,
  regenerate = false,
): Promise<MindMapResponse> {
  const response = await api.post<ApiResponse<MindMapResponse>>(
    '/ai/mindmap',
    {
      video_id: videoId,
      title,
      content,
      regenerate,
    },
    {
      timeout: 120000, // 2 minutes for complex analysis
    },
  )
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to generate mind map')
  }
  return response.data.data
}

// Slides generation (with caching)
export interface SlidesResponseWithCache extends SlidesResponse {
  cached?: boolean
}

export async function generateSlides(
  videoId: string,
  title: string,
  content: string,
  regenerate = false,
): Promise<SlidesResponseWithCache> {
  const response = await api.post<ApiResponse<SlidesResponseWithCache>>(
    '/ai/slides',
    {
      video_id: videoId,
      title,
      content,
      regenerate,
    },
    {
      timeout: 180000, // 3 minutes for slide generation
    },
  )
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to generate slides')
  }
  return response.data.data
}

// Chapters/TOC generation
export async function generateChapters(subtitles: Subtitle[]): Promise<ChaptersResponse> {
  const response = await api.post<ApiResponse<ChaptersResponse>>(
    '/ai/chapters',
    {
      subtitles,
    },
    {
      timeout: 60000, // 1 minute for chapter generation
    },
  )
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to generate chapters')
  }
  return response.data.data
}

// Vocabulary persistence APIs
export interface SaveVocabularyRequest {
  word: string
  meaning: string
  level: string
  example?: string
  source_video_id?: string
  source_sentence?: string
}

export interface SavedVocabulary {
  id: number
  word: string
  meaning: string
  level: string
  example?: string
  ease_factor: number
  interval_days: number
  interval_minutes: number // Ebbinghaus-based interval in minutes
  due_date?: string
  due_at?: string // Precise datetime (ISO 8601)
  review_count: number
  learning_step: number // 0-3: learning phase, 4+: review phase
  source_video_id?: string
  source_sentence?: string
  created_at: string
  last_reviewed_at?: string
  memory_strength: number // 0.0-1.0, based on forgetting curve
}

export async function saveVocabulary(data: SaveVocabularyRequest): Promise<{ id: number }> {
  const response = await api.post<ApiResponse<{ id: number }>>('/vocabulary/save', data)
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to save vocabulary')
  }
  return response.data.data
}

export async function getVocabularyList(
  dueOnly = false,
): Promise<{ vocabulary: SavedVocabulary[]; total: number }> {
  const response = await api.get<ApiResponse<{ vocabulary: SavedVocabulary[]; total: number }>>(
    '/vocabulary/list',
    {
      params: { due_only: dueOnly },
    },
  )
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to get vocabulary list')
  }
  return response.data.data
}

export async function reviewVocabulary(vocabId: number, quality: number): Promise<void> {
  const response = await api.post<ApiResponse<null>>('/vocabulary/review', {
    vocab_id: vocabId,
    quality,
  })
  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to review vocabulary')
  }
}

export async function deleteVocabulary(vocabId: number): Promise<void> {
  const response = await api.delete<ApiResponse<null>>(`/vocabulary/delete/${vocabId}`)
  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to delete vocabulary')
  }
}

export async function checkVocabularySaved(word: string): Promise<boolean> {
  const response = await api.get<ApiResponse<{ saved: boolean }>>(
    `/vocabulary/check/${encodeURIComponent(word)}`,
  )
  if (!response.data.success || !response.data.data) {
    return false
  }
  return response.data.data.saved
}

// AI Review APIs
export interface ReviewQuestion {
  vocab_id: number
  word: string
  meaning: string
  source_sentence?: string
  question_type: 'context' | 'meaning' | 'usage' | 'spelling'
  question: string
}

export interface ReviewEvaluation {
  is_correct: boolean
  feedback: string
  follow_up?: string
  quality: number // 0-3
}

export interface StartAIReviewResponse {
  session_id: string
  questions: ReviewQuestion[]
}

export async function startAIReview(vocabIds: number[]): Promise<StartAIReviewResponse> {
  const response = await api.post<ApiResponse<StartAIReviewResponse>>(
    '/vocabulary/ai-review',
    {
      vocab_ids: vocabIds,
    },
    {
      timeout: 60000, // 1 minute for AI generation
    },
  )
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to start AI review')
  }
  return response.data.data
}

// Generate a single review question (for progressive loading)
export interface GenerateQuestionRequest {
  vocab_id: number
  word: string
  meaning: string
  source_sentence?: string
  question_type?: 'meaning' | 'usage' | 'context' | 'spelling'
}

export async function generateReviewQuestion(
  request: GenerateQuestionRequest,
): Promise<ReviewQuestion> {
  const response = await api.post<ApiResponse<{ question: ReviewQuestion }>>(
    '/vocabulary/ai-review/question',
    request,
    {
      timeout: 15000, // 15 seconds for single question
    },
  )
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to generate question')
  }
  return response.data.data.question
}

export interface SubmitAnswerRequest {
  vocab_id: number
  word: string
  meaning: string
  question: string
  user_answer: string
}

export async function submitAIReviewAnswer(
  request: SubmitAnswerRequest,
): Promise<ReviewEvaluation> {
  const response = await api.post<ApiResponse<{ evaluation: ReviewEvaluation } | ReviewEvaluation>>(
    '/vocabulary/ai-review/answer',
    request,
    {
      timeout: 30000, // 30 seconds for AI evaluation
    },
  )
  const result = unwrapResponse(response.data, 'Failed to submit answer')
  return 'evaluation' in result ? result.evaluation : result
}

// Learning Statistics APIs
export interface DailyStats {
  date: string
  words_learned: number
  words_reviewed: number
  correct_count: number
  incorrect_count: number
  study_time_minutes: number
}

export interface UserProgress {
  total_words_learned: number
  total_reviews: number
  current_streak: number
  longest_streak: number
  last_study_date?: string
}

export interface LearningOverview {
  today: DailyStats
  progress: UserProgress
  weekly_stats: DailyStats[]
  accuracy_rate: number
}

export async function getTodayStats(): Promise<DailyStats> {
  const response = await api.get<ApiResponse<DailyStats>>('/stats/today')
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to get today stats')
  }
  return response.data.data
}

export async function getDailyStats(days = 7): Promise<DailyStats[]> {
  const response = await api.get<ApiResponse<DailyStats[]>>('/stats/daily', {
    params: { days },
  })
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to get daily stats')
  }
  return response.data.data
}

export async function getUserProgress(): Promise<UserProgress> {
  const response = await api.get<ApiResponse<UserProgress>>('/stats/progress')
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to get user progress')
  }
  return response.data.data
}

export async function getLearningOverview(): Promise<LearningOverview> {
  const response = await api.get<ApiResponse<LearningOverview>>('/stats/overview')
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to get learning overview')
  }
  return response.data.data
}

// Memory distribution for dashboard
export interface MemoryDistribution {
  strong: number // >= 70%
  good: number // 40-69%
  weak: number // 20-39%
  critical: number // < 20%
  total: number
}

export async function getMemoryDistribution(): Promise<MemoryDistribution> {
  const response = await api.get<ApiResponse<MemoryDistribution>>('/stats/memory-distribution')
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to get memory distribution')
  }
  return response.data.data
}

// AI Memory Card APIs
export interface GenerateMemoryCardRequest {
  word: string
  meaning: string
  source_sentence?: string
}

export interface AIMemoryCard {
  word: string
  phonetic?: string
  part_of_speech?: string
  meaning: string
  etymology?: string
  mnemonic?: string
  memory_story?: string
  example_sentence?: string
  visual_hint?: string
}

export async function generateMemoryCard(
  request: GenerateMemoryCardRequest,
): Promise<AIMemoryCard> {
  const response = await api.post<ApiResponse<{ card: AIMemoryCard } | AIMemoryCard>>(
    '/vocabulary/memory-card',
    {
      ...request,
      // Worker uses `context`; keep `source_sentence` for backward compatibility.
      context: request.source_sentence,
    },
    {
      timeout: 30000, // 30 seconds for AI generation
    },
  )
  const result = unwrapResponse(response.data, 'Failed to generate memory card')
  return 'card' in result ? result.card : result
}

// Notes APIs
export interface NoteData {
  id?: string
  video_id: string
  timestamp: number
  english?: string
  chinese?: string
  note_text?: string
  images?: string[]
}

export interface NoteResponse {
  id: string
  video_id: string
  timestamp: number
  english?: string
  chinese?: string
  note_text?: string
  images?: string[]
  created_at: string
}

type RawNoteResponse = Omit<NoteResponse, 'images'> & { images?: string[] | string | null }

function normalizeNote(note: RawNoteResponse): NoteResponse {
  let images: string[] | undefined

  if (Array.isArray(note.images)) {
    images = note.images
  } else if (typeof note.images === 'string' && note.images.trim()) {
    try {
      const parsed = JSON.parse(note.images)
      images = Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string')
        : undefined
    } catch {
      images = [note.images]
    }
  }

  return { ...note, images }
}

export async function getNotes(videoId?: string): Promise<NoteResponse[]> {
  const params = videoId ? { video_id: videoId } : {}
  const response = await api.get<
    ApiResponse<{ notes: RawNoteResponse[]; total: number }> | RawNoteResponse[]
  >('/notes/list', { params })
  const result = unwrapResponse<{ notes: RawNoteResponse[]; total: number } | RawNoteResponse[]>(
    response.data,
    'Failed to get notes',
  )
  const notes = Array.isArray(result) ? result : result.notes
  return notes.map(normalizeNote)
}

export async function saveNote(note: NoteData): Promise<NoteResponse> {
  const noteId = note.id || crypto.randomUUID()
  const payload = {
    ...note,
    id: noteId,
    images: note.images ? JSON.stringify(note.images) : undefined,
  }
  // /save is an id-based upsert, so local-first creates and later edits use the
  // same contract without guessing whether an existing id is already remote.
  const response = await api.post<ApiResponse<{ id: string; created_at?: string }>>(
    '/notes/save',
    payload,
  )
  const result = unwrapResponse(response.data, 'Failed to save note')
  const saved = result && typeof result === 'object' ? result : {}

  return normalizeNote({
    ...note,
    id: 'id' in saved && typeof saved.id === 'string' ? saved.id : noteId,
    created_at:
      'created_at' in saved && typeof saved.created_at === 'string'
        ? saved.created_at
        : new Date().toISOString(),
  })
}

export async function deleteNote(noteId: string): Promise<void> {
  const response = await api.delete<ApiResponse<null>>(
    `/notes/delete/${encodeURIComponent(noteId)}`,
  )
  unwrapResponse(response.data, 'Failed to delete note')
}

// Watch History APIs
export interface WatchHistoryItem {
  video_id: string
  title: string
  thumbnail: string
  watched_at: string
}

export async function getWatchHistory(): Promise<WatchHistoryItem[]> {
  const response = await api.get<
    ApiResponse<{ history: WatchHistoryItem[]; total: number }> | { history: WatchHistoryItem[] }
  >('/history/list')
  return unwrapResponse(response.data, 'Failed to get watch history').history
}

export async function addWatchHistory(item: {
  video_id: string
  title: string
  thumbnail: string
}): Promise<void> {
  const response = await api.post<ApiResponse<null>>('/history/add', {
    video_id: item.video_id,
    title: item.title,
    thumbnail: item.thumbnail,
  })
  unwrapResponse(response.data, 'Failed to add watch history')
}

export async function deleteWatchHistoryItem(videoId: string): Promise<void> {
  const response = await api.delete<ApiResponse<null>>(
    `/history/delete/${encodeURIComponent(videoId)}`,
  )
  unwrapResponse(response.data, 'Failed to delete watch history')
}

export async function clearWatchHistory(): Promise<void> {
  const response = await api.delete<ApiResponse<null>>('/history/clear')
  unwrapResponse(response.data, 'Failed to clear watch history')
}

// Usage / Rate Limiting APIs
export interface UsageStatus {
  used: number
  limit: number
  remaining: number
  bonus_quota: number // Bonus quota from invitations
}

export interface AiChatUsageStatus {
  used: number
  limit: number
  remaining: number
}

export interface DailyUsageStatus {
  video_parse: UsageStatus
  ai_chat: AiChatUsageStatus
}

export async function getUsageStatus(): Promise<DailyUsageStatus> {
  const response = await api.get<ApiResponse<DailyUsageStatus>>('/usage/status')
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to get usage status')
  }
  return response.data.data
}

// Invitation / Referral APIs
export interface InviteCodeResponse {
  invite_code: string
  invite_link: string
}

export interface InviteStatsResponse {
  invite_count: number
  bonus_quota: number
  bonus_per_invite: number
}

export async function getInviteCode(): Promise<InviteCodeResponse> {
  const response = await api.get<ApiResponse<InviteCodeResponse>>('/invite/code')
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to get invite code')
  }
  const data = response.data.data
  const inviteLink =
    data.invite_link ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${encodeURIComponent(data.invite_code)}`
      : `/?ref=${encodeURIComponent(data.invite_code)}`)
  return { ...data, invite_link: inviteLink }
}

export async function getInviteStats(): Promise<InviteStatsResponse> {
  const response = await api.get<ApiResponse<InviteStatsResponse>>('/invite/stats')
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Failed to get invite stats')
  }
  return {
    ...response.data.data,
    bonus_per_invite: response.data.data.bonus_per_invite ?? 3,
  }
}

// Extended parseVideo response with usage info
export interface ParseVideoResult {
  videoInfo: VideoInfo
  usage: { remaining: number }
}

export async function parseVideoWithUsage(url: string): Promise<ParseVideoResult> {
  const response = await api.post<ApiResponse<VideoInfo & { usage: { remaining: number } }>>(
    '/video/parse',
    { url },
    {
      timeout: 120000,
    },
  )
  if (!response.data.success || !response.data.data) {
    const error = response.data.error || 'Failed to parse video'
    // Check if it's a rate limit error
    if (error.includes('Daily limit reached')) {
      throw new Error('RATE_LIMIT_EXCEEDED')
    }
    throw new Error(error)
  }
  const { usage, ...videoInfo } = response.data.data
  return { videoInfo, usage }
}

// Image Upload API
export interface UploadResponse {
  url: string
  key: string
}

export interface VideoDownloadResponse {
  status: 'tunnel' | 'redirect' | 'picker' | 'error' | string
  url?: string
  picker?: Array<{ type?: string; url: string }>
  error?: { code?: string }
  usage: { remaining: number }
}

export async function requestVideoDownload(url: string): Promise<VideoDownloadResponse> {
  try {
    const response = await api.post<ApiResponse<VideoDownloadResponse>>(
      '/download',
      { url },
      {
        timeout: 60000,
      },
    )
    return unwrapResponse(response.data, 'Failed to prepare download')
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const message = error.response?.data?.error
      if (typeof message === 'string') throw new Error(message)
    }
    throw error
  }
}

export async function uploadImage(file: File): Promise<UploadResponse> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await api.post('/upload/image', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    timeout: 60000, // 1 minute for upload
  })

  // Handle both wrapped ({ success, data: { url, key } }) and flat ({ url, key }) responses
  const body = response.data
  if (body.data && body.data.url) {
    return body.data as UploadResponse
  }
  return body as UploadResponse
}

// ─── Email Auth APIs ───

export async function emailRegister(
  email: string,
  password: string,
  name: string,
  code: string,
  refCode?: string,
): Promise<{ token: string }> {
  const response = await api.post<ApiResponse<{ token: string }>>('/auth/register', {
    email,
    password,
    name,
    code,
    ref_code: refCode,
  })
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Registration failed')
  }
  return response.data.data
}

export async function emailLogin(
  email: string,
  password: string,
): Promise<{ token: string; emailVerified: boolean }> {
  const response = await api.post<ApiResponse<{ token: string; emailVerified: boolean }>>(
    '/auth/login',
    { email, password },
  )
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Login failed')
  }
  return response.data.data
}

export async function sendVerificationCode(email: string): Promise<void> {
  const response = await api.post<ApiResponse<null>>('/auth/send-code', { email })
  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to send verification code')
  }
}

export async function verifyEmail(email: string, code: string): Promise<{ token: string }> {
  const response = await api.post<ApiResponse<{ token: string }>>('/auth/verify-email', {
    email,
    code,
  })
  if (!response.data.success || !response.data.data) {
    throw new Error(response.data.error || 'Invalid verification code')
  }
  return response.data.data
}

export default api
