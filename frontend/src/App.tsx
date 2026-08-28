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
            <details className="group p-4 rounded-xl