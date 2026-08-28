/** Normalize a public API origin or /api URL for browser requests. */
export function normalizeApiBase(configuredUrl?: string): string {
  const configured = configuredUrl?.trim()
  if (!configured) return '/api'

  const withoutTrailingSlash = configured.replace(/\/+$/, '')
  return withoutTrailingSlash.endsWith('/api')
    ? withoutTrailingSlash
    : `${withoutTrailingSlash}/api`
}
