# TubeMo Web

TubeMo turns a YouTube video into an interactive English lesson in the browser. The Web MVP keeps the useful learning workflow—video and subtitle pairing, sentence-by-sentence reading, clickable vocabulary, notes, review, learning statistics, and optional AI assistance—without requiring users to install a desktop application.

> The current deployment architecture is web-first. Vercel serves the React application; a Cloudflare Worker provides the API and uses D1/R2. The Rust/Axum service and Tauri shell remain optional legacy components and are not required for the Web MVP.

[中文部署与运维说明](./docs/WEB_MVP.md) · [Worker setup](./worker/README.md)

## What works

- Paste a YouTube URL and keep each video associated with its subtitles
- Read synchronized English subtitles sentence by sentence
- Click words for definitions and save vocabulary
- Save timestamped notes and images
- Review saved words with spaced-repetition state
- View watch history and learning progress
- Generate translations, highlights, chapters, mind maps, slides, and explanations through server-side AI calls
- Sign in with email, Google, or GitHub when the corresponding provider is configured
- Use the interface on desktop and mobile browsers

The repository does not seed or bulk-import YouTube videos.

## Architecture

```text
Browser
  └─ React 18 + TypeScript + Vite + Tailwind + Zustand
       └─ HTTPS / REST
            └─ Cloudflare Worker + Hono
                 ├─ D1: users, subtitles, vocabulary, notes, history, progress
                 ├─ R2: note images
                 ├─ AI provider: Gemini, Claude, or OpenAI
                 └─ Transcript provider: Supadata, with optional Apify fallback

Optional legacy services (not in the Vercel build):
  ├─ frontend/src-tauri: desktop wrapper
  └─ backend: Rust/Axum media service using PostgreSQL/yt-dlp/ffmpeg
```

API keys never belong in `frontend/` or any `VITE_*` variable. All AI, transcript, OAuth-secret, email, and JWT credentials are Worker secrets.

## Local Web MVP

Requirements: Node.js 20+, pnpm 9+, and a Cloudflare account only when using remote services.

```bash
pnpm install
cp frontend/.env.example frontend/.env.local
cp .env.example worker/.dev.vars
pnpm --filter worker db:migrate:local
```

Fill the server-side values in `worker/.dev.vars`. For local development, leave `VITE_API_URL` empty so Vite proxies `/api` to the local Worker.

Start the API and frontend in separate terminals:

```bash
pnpm dev:api
```

```bash
pnpm dev:web
```

Open [http://localhost:5173](http://localhost:5173). The Worker health endpoint is [http://localhost:8787/health](http://localhost:8787/health).

## Build checks

```bash
pnpm typecheck
pnpm build:api
pnpm build:web
```

The frontend output is written to `frontend/dist`.

## Production deployment

Deploy in this order:

1. Create and bind Cloudflare D1 and R2 resources.
2. Apply all D1 migrations, configure Worker variables/secrets, and deploy the Worker.
3. Import the repository into Vercel. Set `VITE_API_URL` to the Worker origin (without a trailing `/api`) and `VITE_SITE_URL` to the public Vercel/custom-domain origin.
4. After Vercel assigns the production domain, set the same origin in the Worker's `FRONTEND_URL` and `ALLOWED_ORIGINS`, then redeploy the Worker.
5. Configure OAuth callback URLs and a verified Resend sender if those sign-in methods are enabled.

`vercel.json` contains the monorepo build settings and SPA fallback required for browser deep links. See [docs/WEB_MVP.md](./docs/WEB_MVP.md) for exact commands, variables, OAuth callback URLs, CORS guidance, and limitations.

## Repository layout

```text
frontend/   Browser application (deployed to Vercel)
worker/     Canonical Web API (deployed to Cloudflare Workers)
shared/     Shared TypeScript definitions
backend/    Optional legacy Rust media service
docs/       Web deployment and operations guide
```

## License

MIT
