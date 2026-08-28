import path from 'path'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// In development, keep browser requests same-origin and proxy them to Wrangler.
// Production uses VITE_API_URL and talks directly to the deployed Worker.
const apiTarget = process.env.API_TARGET || 'http://localhost:8787'

function siteMetadataPlugin(siteUrl: string): Plugin {
  const publicRoutes = ['/', '/about', '/vocabulary', '/stats', '/terms', '/privacy']

  return {
    name: 'site-metadata',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl),
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`,
      })
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${publicRoutes
          .map((route) => `  <url><loc>${siteUrl}${route}</loc></url>`)
          .join('\n')}\n</urlset>\n`,
      })
    },
  }
}

function normalizeSiteOrigin(value: string, fallback: string): string {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin
  } catch {
    // Fall through to the safe project default.
  }
  return fallback
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, '')
  if (process.env.VERCEL && (!env.VITE_API_URL || !env.VITE_SITE_URL)) {
    throw new Error('Vercel builds require VITE_API_URL and VITE_SITE_URL')
  }

  const fallbackSiteUrl = mode === 'development' ? 'http://localhost:5173' : 'https://example.com'
  const siteUrl = normalizeSiteOrigin(env.VITE_SITE_URL || fallbackSiteUrl, fallbackSiteUrl)

  return {
    plugins: [react(), siteMetadataPlugin(siteUrl)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: apiTarget.startsWith('https'),
        },
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            if (id.includes('/d3') || id.includes('/internmap/')) return 'd3-vendor'
            if (id.includes('/markmap-')) return 'markmap-vendor'
            if (id.includes('/@radix-ui/')) return 'radix-vendor'
            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('/react-router') ||
              id.includes('/scheduler/')
            ) {
              return 'react-vendor'
            }
            return undefined
          },
        },
      },
    },
  }
})
