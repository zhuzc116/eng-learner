const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

function isYouTubeHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, '')
  return host === 'youtube.com' || host.endsWith('.youtube.com')
}

function validVideoId(value: string | null | undefined): string | null {
  const candidate = value?.trim()
  return candidate && YOUTUBE_VIDEO_ID.test(candidate) ? candidate : null
}

/** Extract a video ID without accepting lookalike, non-YouTube domains. */
export function extractVideoId(input: string): string | null {
  const value = input.trim()
  const bareId = validVideoId(value)
  if (bareId) return bareId

  const withProtocol = /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\//i.test(value)
    ? `https://${value}`
    : value

  let url: URL
  try {
    url = new URL(withProtocol)
  } catch {
    return null
  }

  const hostname = url.hostname.toLowerCase().replace(/^www\./, '')
  if (hostname === 'youtu.be') {
    return validVideoId(url.pathname.split('/').filter(Boolean)[0])
  }

  if (!isYouTubeHostname(hostname)) return null

  if (url.pathname === '/watch') {
    return validVideoId(url.searchParams.get('v'))
  }

  const [, route, candidate] = url.pathname.split('/')
  if (route === 'shorts' || route === 'embed' || route === 'live') {
    return validVideoId(candidate)
  }

  return null
}
