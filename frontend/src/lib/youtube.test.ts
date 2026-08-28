import { describe, expect, it } from 'vitest'

import { extractVideoId } from './youtube'

describe('extractVideoId', () => {
  const videoId = 'zxMjOqM7DFs'

  it.each([
    videoId,
    `https://www.youtube.com/watch?v=${videoId}`,
    `https://youtu.be/${videoId}?si=share-token`,
    `https://www.youtube.com/shorts/${videoId}`,
    `https://www.youtube.com/embed/${videoId}`,
    `https://www.youtube.com/live/${videoId}?feature=share`,
    `m.youtube.com/watch?v=${videoId}`,
  ])('extracts %s', (input) => {
    expect(extractVideoId(input)).toBe(videoId)
  })

  it.each([
    '',
    'not a video',
    'https://example.com/watch?v=zxMjOqM7DFs',
    'https://youtube.example.com/watch?v=zxMjOqM7DFs',
    'https://www.youtube.com/watch?v=too-short',
  ])('rejects %s', (input) => {
    expect(extractVideoId(input)).toBeNull()
  })
})
