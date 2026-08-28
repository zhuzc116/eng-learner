import type { Analytics } from 'firebase/analytics'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
}

const hasAnalyticsConfig = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
)

let analytics: Analytics | null = null
let sendEvent: typeof import('firebase/analytics').logEvent | null = null

export async function initAnalytics() {
  if (!hasAnalyticsConfig || typeof window === 'undefined') return

  const [{ initializeApp }, analyticsModule] = await Promise.all([
    import('firebase/app'),
    import('firebase/analytics'),
  ])
  if (!(await analyticsModule.isSupported())) return

  const app = initializeApp(firebaseConfig)
  analytics = analyticsModule.getAnalytics(app)
  sendEvent = analyticsModule.logEvent
}

// Track page view
export function trackPageView(pageName: string, pageLocation?: string) {
  if (analytics && sendEvent) {
    const safeLocation = new URL(pageLocation || window.location.href)
    safeLocation.searchParams.delete('token')
    safeLocation.hash = ''
    sendEvent(analytics, 'page_view', {
      page_title: pageName,
      page_location: safeLocation.toString(),
    })
  }
}

// Track custom event
export function trackEvent(eventName: string, params?: Record<string, unknown>) {
  if (analytics && sendEvent) {
    sendEvent(analytics, eventName, params)
  }
}

// Common events for your app
export const AppEvents = {
  // Video events
  videoPlay: (videoId: string, videoTitle: string) =>
    trackEvent('video_play', { video_id: videoId, video_title: videoTitle }),

  videoComplete: (videoId: string) => trackEvent('video_complete', { video_id: videoId }),

  // Learning events
  wordSaved: (word: string) => trackEvent('word_saved', { word }),

  vocabReview: (count: number) => trackEvent('vocab_review', { word_count: count }),

  // User events
  signIn: (provider: string) => trackEvent('login', { method: provider }),

  signUp: (provider: string) => trackEvent('sign_up', { method: provider }),

  // Feature usage
  featureUsed: (featureName: string) => trackEvent('feature_used', { feature: featureName }),
}
