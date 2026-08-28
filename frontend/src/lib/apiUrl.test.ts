import { describe, expect, it } from 'vitest'

import { normalizeApiBase } from './apiUrl'

describe('normalizeApiBase', () => {
  it('uses the same-origin API in local and unconfigured deployments', () => {
    expect(normalizeApiBase()).toBe('/api')
    expect(normalizeApiBase('   ')).toBe('/api')
  })

  it.each([
    ['https://api.example.com', 'https://api.example.com/api'],
    ['https://api.example.com/', 'https://api.example.com/api'],
    ['https://api.example.com/api', 'https://api.example.com/api'],
    ['https://api.example.com/api/', 'https://api.example.com/api'],
  ])('normalizes %s', (configured, expected) => {
    expect(normalizeApiBase(configured)).toBe(expected)
  })
})
