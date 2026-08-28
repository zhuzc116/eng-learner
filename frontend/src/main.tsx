import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ToastProvider } from '@/components/ui/toast'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { initAnalytics } from './lib/firebase'
import { captureOAuthCallback } from './lib/authCallback'
import './styles/globals.css'

// Remove OAuth credentials from the visible URL before analytics or React mounts.
captureOAuthCallback()

// Initialize Firebase Analytics
void initAnalytics()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <TooltipProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </TooltipProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>,
)
