import { ReactNode } from 'react'
import { ArrowLeft, BarChart3, BookOpen, Download, Github } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { AuthDialog } from '@/components/AuthDialog'

interface MainLayoutProps {
  children: ReactNode
  hideHeader?: boolean
  onNavigate?: (view: 'home' | 'vocabulary' | 'stats') => void
  currentView?: 'home' | 'vocabulary' | 'stats'
}

export function MainLayout({
  children,
  hideHeader = false,
  onNavigate,
  currentView = 'home',
}: MainLayoutProps) {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header - hidden during video learning */}
      {!hideHeader && (
        <header className="sticky top-0 z-50 w-full border-b border-border/60 bg-background/90 backdrop-blur-xl supports-[backdrop-filter]:bg-background/75">
          <div className="max-w-7xl mx-auto flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              {currentView !== 'home' && (
                <button
                  onClick={() => onNavigate?.('home')}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label="Back to home"
                >
                  <ArrowLeft className="w-5 h-5" strokeWidth={1.5} />
                </button>
              )}
              <button
                onClick={() => onNavigate?.('home')}
                className="truncate text-sm font-semibold tracking-tight text-foreground transition-opacity hover:opacity-75 sm:text-base"
                aria-label="TubeMo home"
              >
                <span className="bg-gradient-to-r from-blue-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
                  TubeMo
                </span>
                <span className="ml-2 hidden font-normal text-muted-foreground md:inline">
                  English, one sentence at a time
                </span>
              </button>
            </div>

            <nav
              className="flex shrink-0 items-center gap-0.5 sm:gap-1"
              aria-label="Primary navigation"
            >
              <button
                onClick={() => onNavigate?.('vocabulary')}
                className={`flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs transition-colors sm:px-3 ${
                  currentView === 'vocabulary'
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
                aria-label="Vocabulary"
                aria-current={currentView === 'vocabulary' ? 'page' : undefined}
              >
                <BookOpen className="w-4 h-4" />
                <span className="hidden lg:inline">Vocabulary</span>
              </button>
              <button
                onClick={() => onNavigate?.('stats')}
                className={`flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs transition-colors sm:px-3 ${
                  currentView === 'stats'
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
                aria-label="Learning progress"
                aria-current={currentView === 'stats' ? 'page' : undefined}
              >
                <BarChart3 className="w-4 h-4" />
                <span className="hidden lg:inline">Progress</span>
              </button>
              <button
                onClick={() => navigate('/download')}
                className="hidden h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex"
                title="Video Download"
                aria-label="Video download"
              >
                <Download className="w-4 h-4" />
              </button>
              <a
                href="https://github.com/zhuzc116/eng-learner"
                target="_blank"
                rel="noopener noreferrer"
                className="hidden h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex"
                title="GitHub"
                aria-label="View source on GitHub"
              >
                <Github className="w-4 h-4" />
              </a>
              <AuthDialog />
            </nav>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main className="w-full flex-1">{children}</main>

      {/* Footer */}
      <footer className="mt-auto w-full border-t border-border/50 px-4 py-4">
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
            contact@tubemo.com
          </a>
        </div>
      </footer>
    </div>
  )
}
