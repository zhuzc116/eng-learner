import { lazy, Suspense, useState, useEffect, useRef } from 'react'
import { Routes, Route, useNavigate, useParams, useLocation } from 'react-router-dom'
import {
  Loader2,
  Link2,
  ArrowRight,
  ArrowLeft,
  GitBranch,
  FileText,
  BookOpen,
  Play,
  Presentation,
  PenLine,
  ChevronLeft,
  ChevronRight,
  History,
  AlertCircle,
  Crown,
  Copy,
  Check,
  Users,
} from 'lucide-react'
import { trackPageView } from './lib/firebase'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { MainLayout } from './components/Layout/MainLayout'
import { VideoPlayer } from './components/VideoPlayer'
import { CurrentSubtitle } from './components/CurrentSubtitle'
import { TranscriptPanel } from './components/TranscriptPanel'
import { VocabularyPanel } from './components/VocabularyPanel'
import { NotesPanel } from './components/NotesPanel'
import { FloatingAI } from './components/FloatingAI'
import { AuthDialog } from './components/AuthDialog'
import { VideoPageSkeleton } from './components/ui/skeleton'
import { VideoShare } from './components/ShareButton'
import { useVideoStore } from './stores/videoStore'
import { useAuthStore } from './store/authStore'
import { useWatchHistoryStore } from './store/watchHistoryStore'
import { useNoteStore } from './stores/noteStore'
import { DEMO_VIDEO_ID } from './data/demoVideo'
import { getInviteCode } from './api/client'
import { extractVideoId } from './lib/youtube'
import { takeAuthReturnPath, takeOAuthCallback } from './lib/authCallback'

const VocabularyBook = lazy(() =>
  import('./components/VocabularyBook').then((module) => ({ default: module.VocabularyBook })),
)
const LearningStats = lazy(() =>
  import('./components/LearningStats').then((module) => ({ default: module.LearningStats })),
)
const MindMapPanel = lazy(() =>
  import('./components/MindMap/MindMapPanel').then((module) => ({ default: module.MindMapPanel })),
)
const SlidePanel = lazy(() =>
  import('./components/MindMap/SlidePanel').then((module) => ({ default: module.SlidePanel })),
)
const VideoDownload = lazy(() =>
  import('./components/VideoDownload').then((module) => ({ default: module.VideoDownload })),
)
const AboutPage = lazy(() =>
  import('./components/AboutPage').then((module) => ({ default: module.AboutPage })),
)
const TermsPage = lazy(() =>
  import('./components/TermsPage').then((module) => ({ default: module.TermsPage })),
)
const PrivacyPage = lazy(() =>
  import('./components/PrivacyPage').then((module) => ({ default: module.PrivacyPage })),
)

function LazyFallback({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </div>
  )
}

// Recommended videos data
const recommendedVideos = {
  'Steve Jobs': [
    {
      id: 'UF8uR6Z6KLc',
      title: 'Stanford Speech 2005',
      thumbnail: 'https://i.ytimg.com/vi/UF8uR6Z6KLc/mqdefault.jpg',
    },
    {
      id: 'EfAtsfOoh_M',
      title: 'Stay Hungry Stay Foolish',
      thumbnail: 'https://i.ytimg.com/vi/EfAtsfOoh_M/mqdefault.jpg',
    },
    {
      id: 'Hd_ptbiPoXM',
      title: 'iPhone Introduction',
      thumbnail: 'https://i.ytimg.com/vi/Hd_ptbiPoXM/mqdefault.jpg',
    },
    {
      id: 'D1R-jKKp3NA',
      title: 'Think Different',
      thumbnail: 'https://i.ytimg.com/vi/D1R-jKKp3NA/mqdefault.jpg',
    },
    {
      id: 'FF-tKLISfPE',
      title: 'Lost Interview 1995',
      thumbnail: 'https://i.ytimg.com/vi/FF-tKLISfPE/mqdefault.jpg',
    },
    {
      id: 'Gk-9Fd2mEnI',
      title: 'MacWorld 1997',
      thumbnail: 'https://i.ytimg.com/vi/Gk-9Fd2mEnI/mqdefault.jpg',
    },
  ],
  AI: [
    {
      id: 'EWvNQjAaOHw',
      title: 'How I use LLMs',
      thumbnail: 'https://i.ytimg.com/vi/EWvNQjAaOHw/mqdefault.jpg',
    },
    {
      id: 'VMj-3S1tku0',
      title: 'Deep Dive into LLMs',
      thumbnail: 'https://i.ytimg.com/vi/VMj-3S1tku0/mqdefault.jpg',
    },
    {
      id: 'l8pRSuU81PU',
      title: "Let's reproduce GPT-2",
      thumbnail: 'https://i.ytimg.com/vi/l8pRSuU81PU/mqdefault.jpg',
    },
    {
      id: 'zduSFxRajkE',
      title: 'GPT Tokenizer',
      thumbnail: 'https://i.ytimg.com/vi/zduSFxRajkE/mqdefault.jpg',
    },
    {
      id: 'zjkBMFhNj_g',
      title: 'Intro to LLMs',
      thumbnail: 'https://i.ytimg.com/vi/zjkBMFhNj_g/mqdefault.jpg',
    },
    {
      id: 'kCc8FmEb1nY',
      title: "Let's build GPT",
      thumbnail: 'https://i.ytimg.com/vi/kCc8FmEb1nY/mqdefault.jpg',
    },
  ],
  Startup: [
    {
      id: 'F4K0k7I47cI',
      title: 'How to Start a Startup',
      thumbnail: 'https://i.ytimg.com/vi/F4K0k7I47cI/mqdefault.jpg',
    },
    {
      id: 'CBYhVcO4WgI',
      title: 'Y Combinator',
      thumbnail: 'https://i.ytimg.com/vi/CBYhVcO4WgI/mqdefault.jpg',
    },
    {
      id: 'ZoqgAy3h4OM',
      title: 'Paul Graham',
      thumbnail: 'https://i.ytimg.com/vi/ZoqgAy3h4OM/mqdefault.jpg',
    },
    {
      id: 'ii1jcLg-eIQ',
      title: 'Naval Ravikant',
      thumbnail: 'https://i.ytimg.com/vi/ii1jcLg-eIQ/mqdefault.jpg',
    },
  ],
  'Tech CEO': [
    {
      id: 'XFnGhrC_3Gs',
      title: 'Tim Cook',
      thumbnail: 'https://i.ytimg.com/vi/XFnGhrC_3Gs/mqdefault.jpg',
    },
    {
      id: 'YSyWtESoeOc',
      title: 'Jensen Huang',
      thumbnail: 'https://i.ytimg.com/vi/YSyWtESoeOc/mqdefault.jpg',
    },
    {
      id: 'kCc8FmEb1nY',
      title: 'Sundar Pichai',
      thumbnail: 'https://i.ytimg.com/vi/kCc8FmEb1nY/mqdefault.jpg',
    },
    {
      id: 'Fg_JcKSHUtQ',
      title: 'Mark Zuckerberg',
      thumbnail: 'https://i.ytimg.com/vi/Fg_JcKSHUtQ/mqdefault.jpg',
    },
    {
      id: 'UC1kct7r-pc',
      title: 'Satya Nadella',
      thumbnail: 'https://i.ytimg.com/vi/UC1kct7r-pc/mqdefault.jpg',
    },
  ],
  Buffett: [
    {
      id: '2MHIcabnjrA',
      title: 'HBO Documentary',
      thumbnail: 'https://i.ytimg.com/vi/2MHIcabnjrA/mqdefault.jpg',
    },
    {
      id: 'PjBf8G9HvMo',
      title: '1998 Florida Speech',
      thumbnail: 'https://i.ytimg.com/vi/PjBf8G9HvMo/mqdefault.jpg',
    },
    {
      id: 'jrpVoc7gVXo',
      title: 'Advice for Young People',
      thumbnail: 'https://i.ytimg.com/vi/jrpVoc7gVXo/mqdefault.jpg',
    },
    {
      id: 'r-gvIeNWAPo',
      title: 'Interview with Bill Gates',
      thumbnail: 'https://i.ytimg.com/vi/r-gvIeNWAPo/mqdefault.jpg',
    },
    {
      id: '69rm13iUUgE',
      title: 'Berkshire 2023 Meeting',
      thumbnail: 'https://i.ytimg.com/vi/69rm13iUUgE/mqdefault.jpg',
    },
    {
      id: 'LIBWBR3xAYQ',
      title: 'Investment Philosophy',
      thumbnail: 'https://i.ytimg.com/vi/LIBWBR3xAYQ/mqdefault.jpg',
    },
  ],
}

// Feature Showcase Component - Video Demo
function FeatureShowcase() {
  const DEMO_VIDEO_YOUTUBE_ID = '45WgxMtPf3U'
  const [isPlaying, setIsPlaying] = useState(false)

  const features = [
    { icon: FileText, label: 'Bilingual Subtitles', desc: 'Real-time sync' },
    { icon: GitBranch, label: 'AI Mind Map', desc: 'Auto-generated' },
    { icon: Presentation, label: 'AI Slides', desc: 'One-click PPT' },
    { icon: BookOpen, label: 'Smart Vocab', desc: 'Spaced repetition' },
  ]

  return (
    <div className="w-full bg-muted/30 py-14 sm:py-20">
      <div className="max-w-[800px] mx-auto px-4 sm:px-6">
        {/* Title */}
        <div className="text-center mb-8">
          <h2 className="text-xl font-semibold text-foreground mb-2">See it in Action</h2>
          <p className="text-sm text-muted-foreground">
            Watch how it transforms your learning experience
          </p>
        </div>

        {/* YouTube Video - Click to play inline */}
        <div className="relative aspect-video rounded-xl overflow-hidden shadow-lg">
          {!isPlaying ? (
            <button
              onClick={() => setIsPlaying(true)}
              className="w-full h-full relative group cursor-pointer"
            >
              <img
                src={`https://img.youtube.com/vi/${DEMO_VIDEO_YOUTUBE_ID}/maxresdefault.jpg`}
                alt="TubeMo Demo"
                className="w-full h-full object-cover scale-[1.05]"
                loading="lazy"
              />
              {/* Top gradient fade - hides black bars */}
              <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-muted/80 to-transparent pointer-events-none" />
              {/* Bottom gradient fade - hides black bars */}
              <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-muted/80 to-transparent pointer-events-none" />
              {/* Play button overlay */}
              <div className="absolute inset-0 flex items-center justify-center bg-black/10 group-hover:bg-black/20 transition-colors">
                <div className="w-16 h-16 rounded-full bg-red-600 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                  <svg className="w-7 h-7 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </div>
              </div>
            </button>
          ) : (
            <iframe
              className="w-full h-full"
              src={`https://www.youtube-nocookie.com/embed/${DEMO_VIDEO_YOUTUBE_ID}?autoplay=1&rel=0&modestbranding=1`}
              title="TubeMo Demo"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          )}
        </div>

        {/* Features */}
        <div className="grid grid-cols-2 gap-5 mt-8 sm:grid-cols-4 sm:gap-4">
          {features.map((feature, index) => (
            <div key={index} className="flex flex-col items-center text-center">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center mb-2">
                <feature.icon className="w-5 h-5 text-primary" />
              </div>
              <span className="text-sm font-medium text-foreground">{feature.label}</span>
              <span className="text-xs text-muted-foreground">{feature.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// SEO Content Section - Below the Fold
function SEOContent() {
  return (
    <div className="w-full py-14 bg-background sm:py-16">
      <div className="max-w-[800px] mx-auto px-4 sm:px-6">
        {/* How It Works */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-foreground mb-6">
            How to Learn English with YouTube Videos
          </h2>
          <div className="space-y-4 text-muted-foreground leading-relaxed">
            <p>
              TubeMo is a free AI-powered English learning tool that transforms any YouTube video
              into an interactive language lesson. Simply paste a YouTube link, and our AI instantly
              generates bilingual subtitles, vocabulary lists, mind maps, and study notes.
            </p>
            <p>
              Unlike traditional language learning apps, TubeMo lets you learn from content you
              actually enjoy — whether it's tech talks from Steve Jobs, startup advice from Y
              Combinator, or interviews with industry leaders. This interest-driven approach makes
              vocabulary acquisition natural and memorable.
            </p>
            <p>
              Our AI automatically identifies key vocabulary, provides context-aware translations,
              and creates structured summaries that help you understand and retain what you've
              learned. No more passive watching — every video becomes an active learning
              opportunity.
            </p>
          </div>
        </section>

        {/* Features Detail */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-foreground mb-6">
            AI-Powered Learning Features
          </h2>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="p-4 rounded-xl bg-muted/30">
              <h3 className="font-medium text-foreground mb-2">Bilingual Subtitles</h3>
              <p className="text-sm text-muted-foreground">
                Real-time synchronized English and Chinese subtitles. Click any word to see its
                definition, pronunciation, and example sentences from the video context.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-muted/30">
              <h3 className="font-medium text-foreground mb-2">AI Mind Maps</h3>
              <p className="text-sm text-muted-foreground">
                Automatically generated visual summaries that capture the key ideas and structure of
                any video. Perfect for review and note-taking.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-muted/30">
              <h3 className="font-medium text-foreground mb-2">Smart Vocabulary Builder</h3>
              <p className="text-sm text-muted-foreground">
                Save words to your personal vocabulary book with full context. Our spaced repetition
                system helps you remember words long-term.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-muted/30">
              <h3 className="font-medium text-foreground mb-2">AI Presentation Slides</h3>
              <p className="text-sm text-muted-foreground">
                One-click generation of professional slides summarizing video content. Great for
                sharing key takeaways or creating study materials.
              </p>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-foreground mb-6">
            Frequently Asked Questions
          </h2>
          <div className="space-y-4">
            <details className="group p-4 rounded-xl bg-muted/30">
              <summary className="font-medium text-foreground cursor-pointer list-none flex justify-between items-center">
                Is TubeMo really free?
                <span className="text-muted-foreground group-open:rotate-180 transition-transform">
                  ▼
                </span>
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">
                Yes! TubeMo is completely free for everyone. You can learn from up to 3 videos per
                day, and invite friends to earn more. No credit card required, no hidden fees.
              </p>
            </details>
            <details className="group p-4 rounded-xl bg-muted/30">
              <summary className="font-medium text-foreground cursor-pointer list-none flex justify-between items-center">
                What types of videos work best?
                <span className="text-muted-foreground group-open:rotate-180 transition-transform">
                  ▼
                </span>
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">
                TubeMo works great with any video that has clear spoken English: TED talks,
                interviews, tech presentations, educational content, podcasts, and more. Videos with
                existing captions tend to produce the best results.
              </p>
            </details>
            <details className="group p-4 rounded-xl bg-muted/30">
              <summary className="font-medium text-foreground cursor-pointer list-none flex justify-between items-center">
                Do I need to create an account?
                <span className="text-muted-foreground group-open:rotate-180 transition-transform">
                  ▼
                </span>
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">
                You can try TubeMo without signing up. However, creating a free account lets you
                save vocabulary, track your learning progress, and sync across devices.
              </p>
            </details>
            <details className="group p-4 rounded-xl bg-muted/30">
              <summary className="font-medium text-foreground cursor-pointer list-none flex justify-between items-center">
                How accurate are the AI translations?
                <span className="text-muted-foreground group-open:rotate-180 transition-transform">
                  ▼
                </span>
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">
                Our AI uses advanced language models to provide context-aware translations that
                capture nuance and idioms. While no translation is perfect, our system continuously
                improves and handles most content accurately.
              </p>
            </details>
          </div>
        </section>

        {/* Why TubeMo */}
        <section>
          <h2 className="text-2xl font-semibold text-foreground mb-6">
            Why Learn English with TubeMo?
          </h2>
          <div className="text-muted-foreground leading-relaxed space-y-4">
            <p>
              Traditional English learning methods often feel disconnected from real-world usage.
              Textbooks teach formal English, but you want to understand how native speakers
              actually communicate — in interviews, presentations, and everyday conversations.
            </p>
            <p>
              TubeMo bridges this gap by turning authentic video content into your personal language
              classroom. When you learn vocabulary from a Steve Jobs keynote or a tech podcast,
              you're not just memorizing words — you're absorbing how English is used in context,
              with proper intonation and natural phrasing.
            </p>
            <p>
              Best of all, you choose what to learn. Whether you're interested in technology,
              business, science, or entertainment, TubeMo helps you build vocabulary around topics
              you actually care about. This interest-driven approach leads to better retention and
              more enjoyable learning.
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}

// Home Page Component
function HomePage() {
  const [inputUrl, setInputUrl] = useState('')
  const [inputError, setInputError] = useState('')
  const [selectedVideo, setSelectedVideo] = useState<{ id: string; title: string } | null>(null)
  const [activeCategory, setActiveCategory] = useState('Steve Jobs')
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const carouselRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { isLoading, error, loadDemoVideo } = useVideoStore()
  const { history } = useWatchHistoryStore()

  const videos = recommendedVideos[activeCategory as keyof typeof recommendedVideos] || []

  // Reset index when category changes
  useEffect(() => {
    setCurrentIndex(0)
  }, [activeCategory])

  // Auto-rotate carousel
  useEffect(() => {
    if (isPaused || videos.length <= 3) return

    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % videos.length)
    }, 5000)

    return () => clearInterval(interval)
  }, [isPaused, videos.length])

  // Mouse wheel scroll
  useEffect(() => {
    const container = carouselRef.current
    if (!container) return

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (e.deltaY > 0) {
        setCurrentIndex((prev) => (prev + 1) % videos.length)
      } else {
        setCurrentIndex((prev) => (prev - 1 + videos.length) % videos.length)
      }
    }

    container.addEventListener('wheel', handleWheel, { passive: false })
    return () => container.removeEventListener('wheel', handleWheel)
  }, [videos.length])

  // Get 3 videos to display (previous, current, next)
  const getVisibleVideos = () => {
    if (videos.length === 0) return []
    if (videos.length <= 3)
      return videos.map((v, i) => ({
        ...v,
        position: i === 1 ? 'center' : i === 0 ? 'left' : 'right',
      }))

    const prev = (currentIndex - 1 + videos.length) % videos.length
    const next = (currentIndex + 1) % videos.length

    return [
      { ...videos[prev], position: 'left' as const },
      { ...videos[currentIndex], position: 'center' as const },
      { ...videos[next], position: 'right' as const },
    ]
  }

  const handleTryDemo = () => {
    loadDemoVideo()
    navigate(`/watch/${DEMO_VIDEO_ID}`)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputUrl.trim()) return

    const videoId = extractVideoId(inputUrl.trim())
    if (videoId) {
      setInputError('')
      navigate(`/watch/${videoId}`)
    } else {
      setInputError('Please enter a valid YouTube link or 11-character video ID.')
    }
  }

  const handleVideoClick = (video: { id: string; title: string }) => {
    setSelectedVideo(video)
  }

  const handleConfirmWatch = () => {
    if (selectedVideo) {
      navigate(`/watch/${selectedVideo.id}`)
      setSelectedVideo(null)
    }
  }

  return (
    <div className="w-full flex flex-col">
      <div className="relative isolate flex min-h-[calc(100dvh-56px)] flex-col items-center justify-center overflow-hidden py-12 sm:py-16">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 mx-auto h-[460px] max-w-5xl bg-[radial-gradient(circle_at_top,hsl(var(--primary)/0.12),transparent_65%)]" />
        <div className="w-full max-w-[900px] mx-auto px-4 sm:px-6">
          {/* Hero */}
          <div className="text-center mb-7 sm:mb-8">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.22em] text-primary/80">
              YouTube English intensive reading
            </p>
            <h1 className="text-4xl font-bold tracking-tight mb-3 sm:text-6xl">
              <span className="bg-gradient-to-r from-blue-600 via-violet-600 to-pink-600 bg-[length:200%_auto] animate-gradient bg-clip-text text-transparent">
                TubeMo
              </span>
              <span className="sr-only"> - Learn English sentence by sentence</span>
            </h1>
            <p className="mx-auto mb-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Turn a YouTube video into a focused lesson with synchronized subtitles, vocabulary,
              notes, and AI explanations.
            </p>
            {/* Value Props */}
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
              <span className="rounded-full border border-border/70 bg-background/70 px-3 py-1.5 shadow-sm backdrop-blur">
                No software install
              </span>
              <span className="rounded-full border border-border/70 bg-background/70 px-3 py-1.5 shadow-sm backdrop-blur">
                Works on phone & desktop
              </span>
              <span className="rounded-full border border-border/70 bg-background/70 px-3 py-1.5 shadow-sm backdrop-blur">
                Demo available instantly
              </span>
            </div>
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-[660px] mx-auto mb-3"
            aria-label="Open a YouTube lesson"
          >
            <div className="relative">
              <div className="input-glow-border flex items-center gap-3 rounded-2xl border border-border/80 bg-background/95 px-4 py-2.5 shadow-[0_18px_55px_-28px_hsl(var(--foreground)/0.38)] transition-shadow hover:shadow-[0_22px_60px_-28px_hsl(var(--foreground)/0.46)] sm:px-5 sm:py-3">
                <Link2 className="w-5 h-5 text-[#9aa0a6] dark:text-zinc-500 shrink-0" />
                <input
                  type="text"
                  inputMode="url"
                  value={inputUrl}
                  onChange={(e) => {
                    setInputUrl(e.target.value)
                    if (inputError) setInputError('')
                  }}
                  placeholder="Paste a YouTube link to start learning"
                  className="min-w-0 flex-1 bg-transparent border-0 outline-none text-sm placeholder:text-[#9aa0a6] dark:placeholder:text-zinc-500 sm:text-base"
                  disabled={isLoading}
                  aria-invalid={Boolean(inputError)}
                  aria-describedby={inputError ? 'youtube-url-error' : undefined}
                />
                <button
                  type="submit"
                  disabled={isLoading || !inputUrl.trim()}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm transition-all hover:bg-primary/90 active:scale-95 disabled:opacity-30"
                  aria-label="Open lesson"
                >
                  {isLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <ArrowRight className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            {inputError && (
              <p id="youtube-url-error" className="mt-2 px-2 text-sm text-destructive" role="alert">
                {inputError}
              </p>
            )}

            {error && (
              <div className="mt-4 p-4 bg-destructive/10 rounded-xl text-destructive text-sm">
                {error}
              </div>
            )}
          </form>

          {/* Action Buttons */}
          <div className="relative mb-6 flex flex-wrap justify-center items-center gap-2">
            <button
              onClick={handleTryDemo}
              className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
            >
              <Play className="w-4 h-4" />
              Try Demo
            </button>
            {/* Watch History - show if has history */}
            {history.length > 0 && (
              <>
                <span className="text-muted-foreground/40">|</span>
                <div className="relative">
                  <button
                    onClick={() => setShowHistory((visible) => !visible)}
                    className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    aria-expanded={showHistory}
                  >
                    <History className="w-4 h-4" />
                    Watch History
                  </button>
                  {/* Dropdown */}
                  {showHistory && (
                    <div className="absolute top-full left-1/2 z-50 mt-1 w-[min(320px,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-border bg-background p-1 shadow-xl">
                      <div className="p-2 max-h-[300px] overflow-y-auto">
                        {history.slice(0, 10).map((item) => (
                          <button
                            key={item.videoId}
                            onClick={() => {
                              setShowHistory(false)
                              navigate(`/watch/${item.videoId}`)
                            }}
                            className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors text-left"
                          >
                            <img
                              src={item.thumbnail}
                              alt={item.title}
                              className="w-16 h-9 object-cover rounded"
                            />
                            <span className="flex-1 text-sm line-clamp-2">{item.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Recommended Videos */}
          <div className="flex flex-col items-center mt-2">
            {/* Category Tabs */}
            <div className="scrollbar-hide mb-5 flex w-full max-w-full items-center justify-start gap-1 overflow-x-auto rounded-full border border-border/70 bg-background/60 p-1 shadow-sm backdrop-blur sm:w-auto sm:justify-center">
              {Object.keys(recommendedVideos).map((category) => (
                <button
                  key={category}
                  onClick={() => setActiveCategory(category)}
                  className={`shrink-0 px-3 py-1.5 text-xs font-medium rounded-full transition-all ${
                    activeCategory === category
                      ? 'bg-white dark:bg-white/20 text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            {/* Videos - 3 Card Arc Carousel */}
            <div
              ref={carouselRef}
              className="group relative flex w-full max-w-[680px] items-center justify-center gap-3 px-10 sm:px-0"
              style={{ perspective: '1000px' }}
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
            >
              {/* Left Arrow */}
              <button
                onClick={() =>
                  setCurrentIndex((prev) => (prev - 1 + videos.length) % videos.length)
                }
                className="absolute left-0 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background/90 text-muted-foreground shadow-md transition-all hover:text-foreground sm:-left-10 sm:opacity-0 sm:group-hover:opacity-100"
                aria-label="Previous recommendation"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {/* Right Arrow */}
              <button
                onClick={() => setCurrentIndex((prev) => (prev + 1) % videos.length)}
                className="absolute right-0 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-background/90 text-muted-foreground shadow-md transition-all hover:text-foreground sm:-right-10 sm:opacity-0 sm:group-hover:opacity-100"
                aria-label="Next recommendation"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              {getVisibleVideos().map((video) => {
                const isCenter = video.position === 'center'
                const isLeft = video.position === 'left'
                const isRight = video.position === 'right'

                return (
                  <button
                    key={`${video.id}-${video.position}`}
                    onClick={() => handleVideoClick(video)}
                    className={`group text-left transition-all duration-700 ease-out ${
                      isCenter
                        ? 'z-10 w-full max-w-[320px] sm:w-[220px]'
                        : 'hidden w-[160px] sm:block'
                    }`}
                    style={{
                      transform: isLeft
                        ? 'rotateY(-20deg) scale(0.95)'
                        : isRight
                          ? 'rotateY(20deg) scale(0.95)'
                          : 'rotateY(0deg) scale(1)',
                      transformOrigin: isLeft
                        ? 'right center'
                        : isRight
                          ? 'left center'
                          : 'center center',
                      transformStyle: 'preserve-3d',
                      opacity: isCenter ? 1 : 0.85,
                    }}
                  >
                    <div
                      className={`relative aspect-video rounded-lg overflow-hidden bg-muted shadow-md group-hover:shadow-xl transition-all duration-300 ${
                        isCenter ? 'ring-2 ring-primary/20' : ''
                      }`}
                    >
                      <img
                        src={video.thumbnail}
                        alt={video.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center pb-2">
                        <div className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
                          <Play className="w-5 h-5 text-black fill-black ml-0.5" />
                        </div>
                      </div>
                    </div>
                    <p
                      className={`mt-2 text-foreground line-clamp-1 group-hover:text-primary transition-all text-center ${
                        isCenter ? 'text-sm font-medium' : 'text-xs'
                      }`}
                    >
                      {video.title}
                    </p>
                  </button>
                )
              })}
            </div>

            {/* Carousel Indicators */}
            <div
              className="flex max-w-full gap-1.5 overflow-hidden mt-4"
              aria-label="Recommendation pages"
            >
              {videos.map((_, index) => (
                <button
                  key={index}
                  onClick={() => setCurrentIndex(index)}
                  className={`h-1.5 shrink-0 rounded-full transition-all ${
                    index === currentIndex
                      ? 'w-5 bg-primary'
                      : 'w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/50'
                  }`}
                  aria-label={`Show recommendation ${index + 1}`}
                />
              ))}
            </div>
          </div>

          {/* Confirmation Dialog */}
          <AlertDialog
            open={!!selectedVideo}
            onOpenChange={(open) => !open && setSelectedVideo(null)}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Start Learning?</AlertDialogTitle>
                <AlertDialogDescription>
                  You're about to start learning with:{' '}
                  <span className="font-medium text-foreground">{selectedVideo?.title}</span>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleConfirmWatch}>Start</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {/* Feature Showcase Section */}
      <FeatureShowcase />

      {/* SEO Content Section */}
      <SEOContent />
    </div>
  )
}

// Watch Page Component
function WatchPage() {
  const { videoId } = useParams<{ videoId: string }>()
  const navigate = useNavigate()
  const requestedVideoRef = useRef<string | null>(null)
  const {
    loadVideo,
    loadDemoVideo,
    videoInfo,
    isLoading,
    error,
    reset,
    rateLimitExceeded,
    clearRateLimitError,
    loginRequired,
    clearLoginRequired,
  } = useVideoStore()
  const { addToHistory } = useWatchHistoryStore()
  const { isAuthenticated } = useAuthStore()
  const [activeTab, setActiveTab] = useState<
    'mindmap' | 'slides' | 'transcript' | 'vocabulary' | 'notes'
  >('transcript')
  const [inviteLink, setInviteLink] = useState<string>('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!videoId || requestedVideoRef.current === videoId) return
    requestedVideoRef.current = videoId

    reset()
    // Use pre-loaded data for demo video, otherwise fetch from API.
    if (videoId === DEMO_VIDEO_ID) {
      loadDemoVideo()
    } else {
      const url = `https://www.youtube.com/watch?v=${videoId}`
      // Pass videoId for fast cache lookup (skips parseVideo API call if cached).
      void loadVideo(url, videoId)
    }
  }, [videoId])

  // Save to watch history when video info is loaded
  useEffect(() => {
    if (videoInfo && videoId) {
      addToHistory({
        videoId: videoId,
        title: videoInfo.title,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
      })
    }
  }, [videoInfo, videoId, addToHistory])

  // Fetch invite link when rate limit is exceeded
  useEffect(() => {
    if (rateLimitExceeded && isAuthenticated) {
      getInviteCode()
        .then((data) => {
          setInviteLink(data.invite_link)
        })
        .catch(() => {
          // Silently fail - user might not be logged in
        })
    }
  }, [rateLimitExceeded, isAuthenticated])

  // Auto-reload video when user logs in after loginRequired
  useEffect(() => {
    if (isAuthenticated && loginRequired && videoId && videoId !== DEMO_VIDEO_ID) {
      clearLoginRequired()
      const url = `https://www.youtube.com/watch?v=${videoId}`
      loadVideo(url, videoId)
    }
  }, [isAuthenticated, loginRequired, videoId])

  // Reset and go home
  const handleGoHome = () => {
    reset()
    navigate('/')
  }

  if (isLoading) {
    return <VideoPageSkeleton />
  }

  // Show login required dialog
  if (loginRequired) {
    return (
      <div className="min-h-screen bg-background">
        <AlertDialog open={true} onOpenChange={() => {}}>
          <AlertDialogContent className="max-w-md">
            <AlertDialogHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                  <Users className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                </div>
                <AlertDialogTitle className="text-xl">Sign In Required</AlertDialogTitle>
              </div>
              <AlertDialogDescription className="text-base">
                Please sign in to watch this video. You can try our demo video without signing in.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="flex flex-col gap-3 mt-4">
              <AuthDialog open={true} onOpenChange={() => {}} showTrigger={false} />
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    clearLoginRequired()
                    navigate(`/watch/${DEMO_VIDEO_ID}`)
                  }}
                  className="flex-1 flex items-center justify-center gap-2 py-2 px-4 border border-border rounded-lg hover:bg-muted transition-colors"
                >
                  <Play className="w-4 h-4" />
                  Try Demo
                </button>
                <button
                  onClick={() => {
                    clearLoginRequired()
                    navigate('/')
                  }}
                  className="flex-1 py-2 px-4 text-muted-foreground hover:text-foreground transition-colors"
                >
                  Back to Home
                </button>
              </div>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    )
  }

  // Handle copy invite link
  const handleCopyInvite = async () => {
    if (inviteLink) {
      await navigator.clipboard.writeText(inviteLink)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  // Show rate limit dialog
  if (rateLimitExceeded) {
    return (
      <div className="min-h-screen bg-background">
        <AlertDialog open={true} onOpenChange={() => {}}>
          <AlertDialogContent className="max-w-md">
            <AlertDialogHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                  <AlertCircle className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                </div>
                <AlertDialogTitle className="text-xl">Daily Free Limit Reached</AlertDialogTitle>
              </div>
              <AlertDialogDescription className="text-base">
                Free users can parse 3 videos per day. You can continue learning from your watch
                history, or invite friends for more.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="flex flex-col gap-3 mt-4">
              {/* Invite friend section */}
              {isAuthenticated && inviteLink && (
                <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                  <div className="flex items-center gap-2 mb-2">
                    <Users className="w-4 h-4 text-green-600 dark:text-green-400" />
                    <span className="text-sm font-medium text-green-700 dark:text-green-300">
                      Invite friends, +3 each
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={inviteLink}
                      readOnly
                      className="flex-1 px-3 py-2 text-xs bg-white dark:bg-zinc-800 border border-border rounded-md"
                    />
                    <button
                      onClick={handleCopyInvite}
                      className="px-3 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors flex items-center gap-1"
                    >
                      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span className="text-xs">{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              )}
              {!isAuthenticated && (
                <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span className="text-sm text-blue-700 dark:text-blue-300">
                      Sign in to invite friends for more
                    </span>
                  </div>
                </div>
              )}
              <button
                onClick={() => {
                  clearRateLimitError()
                  navigate('/')
                }}
                className="flex items-center justify-center gap-2 w-full py-3 px-4 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
              >
                <History className="w-4 h-4" />
                View History
              </button>
              <button
                onClick={() => {
                  clearRateLimitError()
                  navigate('/')
                }}
                className="flex items-center justify-center gap-2 w-full py-2 px-4 text-muted-foreground hover:text-foreground transition-colors"
              >
                Back to Home
              </button>
              {/* Pro upgrade button - reserved for future */}
              <div className="pt-3 border-t border-border/50">
                <button
                  disabled
                  className="flex items-center justify-center gap-2 w-full py-2 px-4 text-xs text-muted-foreground/60 cursor-not-allowed"
                >
                  <Crown className="w-4 h-4" />
                  Upgrade to Pro - Unlimited (Coming Soon)
                </button>
              </div>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background">
        <div className="flex flex-col items-center justify-center min-h-screen gap-4">
          <div className="p-4 bg-destructive/10 rounded-xl text-destructive text-sm max-w-md">
            {error}
          </div>
          <button
            onClick={handleGoHome}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            Go back home
          </button>
        </div>
      </div>
    )
  }

  if (!videoInfo) {
    return null
  }

  return (
    <div className="min-h-[100dvh] bg-muted/20">
      {/* Header - fixed at top */}
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-border/60 bg-background/90 backdrop-blur-xl supports-[backdrop-filter]:bg-background/75">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          {/* Left: Home button */}
          <button
            onClick={handleGoHome}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="Back to home"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <p className="min-w-0 flex-1 truncate text-center text-xs font-medium text-muted-foreground sm:text-sm">
            {videoInfo.title}
          </p>

          {/* Right: Share + Sign In */}
          <div className="flex items-center gap-2">
            {videoInfo && <VideoShare videoId={videoId || ''} videoTitle={videoInfo.title} />}
            <AuthDialog />
          </div>
        </div>
      </header>

      <div className="pt-14">
        <main className="px-3 py-3 sm:px-6 sm:py-5 lg:h-[calc(100dvh-3.5rem)] lg:overflow-hidden lg:px-10 xl:px-20">
          <div className="mx-auto flex h-full max-w-[1300px] flex-col justify-center gap-4 lg:flex-row lg:gap-6">
            {/* Left: Video Player */}
            <div className="flex shrink-0 flex-col lg:min-h-0 lg:flex-1 lg:max-w-[680px] lg:overflow-hidden">
              <VideoPlayer />
              <CurrentSubtitle />
            </div>

            {/* Right: Tabbed Panel */}
            <div className="flex h-[64dvh] min-h-[480px] w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-background shadow-sm lg:h-full lg:min-h-0 lg:w-[460px] lg:max-h-[calc(100dvh-6rem)]">
              {/* Tabs - sticky */}
              <div className="scrollbar-hide flex shrink-0 items-center overflow-x-auto border-b border-border/60 px-2 pt-2 sm:px-3">
                <button
                  onClick={() => setActiveTab('transcript')}
                  className={`relative flex min-w-[68px] flex-1 shrink-0 items-center justify-center gap-1 px-2 py-2.5 text-xs font-medium transition-colors ${
                    activeTab === 'transcript'
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  Script
                  {activeTab === 'transcript' && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground" />
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('vocabulary')}
                  className={`relative flex min-w-[68px] flex-1 shrink-0 items-center justify-center gap-1 px-2 py-2.5 text-xs font-medium transition-colors ${
                    activeTab === 'vocabulary'
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  Vocab
                  {activeTab === 'vocabulary' && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground" />
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('notes')}
                  className={`relative flex min-w-[68px] flex-1 shrink-0 items-center justify-center gap-1 px-2 py-2.5 text-xs font-medium transition-colors ${
                    activeTab === 'notes'
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <PenLine className="w-4 h-4" />
                  Notes
                  {activeTab === 'notes' && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground" />
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('mindmap')}
                  className={`relative flex min-w-[68px] flex-1 shrink-0 items-center justify-center gap-1 px-2 py-2.5 text-xs font-medium transition-colors ${
                    activeTab === 'mindmap'
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <GitBranch className="w-4 h-4" />
                  Map
                  {activeTab === 'mindmap' && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground" />
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('slides')}
                  className={`relative flex min-w-[68px] flex-1 shrink-0 items-center justify-center gap-1 px-2 py-2.5 text-xs font-medium transition-colors ${
                    activeTab === 'slides'
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Presentation className="w-4 h-4" />
                  Slides
                  {activeTab === 'slides' && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground" />
                  )}
                </button>
              </div>

              {/* Tab Content - scrollable */}
              <div className="flex-1 overflow-auto p-3 sm:p-4">
                {activeTab === 'transcript' && <TranscriptPanel />}
                {activeTab === 'vocabulary' && <VocabularyPanel />}
                {activeTab === 'mindmap' && (
                  <Suspense fallback={<LazyFallback label="Loading mind map tools…" />}>
                    <MindMapPanel />
                  </Suspense>
                )}
                {activeTab === 'slides' && (
                  <Suspense fallback={<LazyFallback label="Loading slide tools…" />}>
                    <SlidePanel />
                  </Suspense>
                )}
                {activeTab === 'notes' && <NotesPanel />}
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Footer - only visible when scrolling down */}
      <footer className="border-t border-border/50 bg-background px-4 py-4">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <span>© 2026 TubeMo</span>
          <a href="/about" className="hover:text-foreground transition-colors">
            About
          </a>
          <a href="/terms" className="hover:text-foreground transition-colors">
            Terms
          </a>
          <a href="/privacy" className="hover:text-foreground transition-colors">
            Privacy
          </a>
          <a href="mailto:contact@tubemo.com" className="hover:text-foreground transition-colors">
            Contact
          </a>
        </div>
      </footer>

      {/* Floating AI Assistant */}
      <FloatingAI />
    </div>
  )
}

function SignedInLearningArea({
  children,
  title,
  description,
}: {
  children: React.ReactNode
  title: string
  description: string
}) {
  const { isAuthenticated } = useAuthStore()

  if (isAuthenticated) return <>{children}</>

  return (
    <div className="flex min-h-[calc(100dvh-7rem)] w-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-border/70 bg-card p-7 text-center shadow-sm sm:p-9">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Users className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
        <div className="mt-6 flex justify-center">
          <AuthDialog />
        </div>
      </div>
    </div>
  )
}

// Vocabulary Page Component
function VocabularyPage() {
  const navigate = useNavigate()
  return (
    <MainLayout
      onNavigate={(view) => navigate(view === 'home' ? '/' : `/${view}`)}
      currentView="vocabulary"
    >
      <SignedInLearningArea
        title="Your vocabulary, synced everywhere"
        description="Sign in to save words, review them with spaced repetition, and keep your progress separate from other learners."
      >
        <VocabularyBook />
      </SignedInLearningArea>
    </MainLayout>
  )
}

// Stats Page Component
function StatsPage() {
  const navigate = useNavigate()
  return (
    <MainLayout
      onNavigate={(view) => navigate(view === 'home' ? '/' : `/${view}`)}
      currentView="stats"
    >
      <SignedInLearningArea
        title="Your learning progress"
        description="Sign in to view review accuracy, memory strength, streaks, and activity history stored securely under your account."
      >
        <LearningStats />
      </SignedInLearningArea>
    </MainLayout>
  )
}

// Main App Component
function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, isAuthenticated } = useAuthStore()

  // Sync notes from server when user authenticates
  useEffect(() => {
    if (isAuthenticated) {
      useNoteStore.getState().syncFromServer()
      useWatchHistoryStore.getState().syncFromServer()
    }
  }, [isAuthenticated])

  // Track page views
  useEffect(() => {
    const pageName =
      location.pathname === '/'
        ? 'Home'
        : location.pathname.startsWith('/watch/')
          ? 'Watch'
          : location.pathname === '/vocabulary'
            ? 'Vocabulary'
            : location.pathname === '/stats'
              ? 'Stats'
              : location.pathname === '/download'
                ? 'Download'
                : location.pathname === '/about'
                  ? 'About'
                  : 'Other'
    trackPageView(pageName)
  }, [location.pathname])

  // Store ref code from URL for invitation tracking
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const refCode = params.get('ref')
    if (refCode) {
      localStorage.setItem('invite-ref-code', refCode)
      // Clean up URL without losing other params
      params.delete('ref')
      const newSearch = params.toString()
      const newUrl = `${window.location.pathname}${newSearch ? `?${newSearch}` : ''}${window.location.hash}`
      window.history.replaceState(window.history.state, '', newUrl)
    }
  }, [])

  // Handle OAuth callback
  useEffect(() => {
    const callback = takeOAuthCallback()
    if (!callback) return

    if (callback.success && callback.token) {
      void login(callback.token).then(() => {
        localStorage.removeItem('invite-ref-code')
        const returnPath = takeAuthReturnPath()
        navigate(returnPath || '/', { replace: true })
      })
      return
    }

    if (callback.error) {
      console.error('OAuth error:', callback.error)
    }
  }, [login, navigate])

  const handleNavigate = (view: 'home' | 'vocabulary' | 'stats') => {
    navigate(view === 'home' ? '/' : `/${view}`)
  }

  return (
    <Suspense fallback={<LazyFallback label="Loading page…" />}>
      <Routes>
        <Route
          path="/"
          element={
            <MainLayout onNavigate={handleNavigate} currentView="home">
              <HomePage />
            </MainLayout>
          }
        />
        <Route path="/watch/:videoId" element={<WatchPage />} />
        <Route path="/vocabulary" element={<VocabularyPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route
          path="/download"
          element={
            <MainLayout onNavigate={handleNavigate}>
              <VideoDownload />
            </MainLayout>
          }
        />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
      </Routes>
    </Suspense>
  )
}

export default App
