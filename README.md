# TubeMo Web

## Project overview

TubeMo turns a YouTube video into an interactive English intensive-reading lesson that runs directly in a browser. Learners can keep a video and its subtitles together, read sentence by sentence, look up words, save vocabulary and notes, review with spaced repetition, and optionally use server-side AI explanations.

No desktop installation is required. The production architecture is web-first:

```text
Browser
  └─ React 18 + TypeScript + Vite + Tailwind + Zustand
       └─ HTTPS REST API
            └─ Cloudflare Worker + Hono
                 ├─ D1: users, subtitles, vocabulary, notes, history, progress
                 ├─ R2: note images
                 ├─ Gemini / Claude / OpenAI: optional AI features
                 └─ Supadata / Apify: video metadata and subtitles

Production hosting: Vercel frontend + Cloudflare Worker/D1/R2 backend
Optional legacy code: frontend/src-tauri and backend Rust/Axum service
```

The Tauri shell and Rust service remain in the repository for future reuse, but they are not required by the Web MVP and are not included in the Vercel build.

[中文部署与运维说明](./docs/WEB_MVP.md) · [Worker setup](./worker/README.md)

## Features

- Paste a YouTube URL or video ID and keep the video paired with its subtitles
- Read synchronized English subtitles sentence by sentence
- Click words for contextual definitions and pronunciation
- Save vocabulary and review it with spaced-repetition state
- Save timestamped notes and note images
- Keep anonymous history locally and sync account data after sign-in
- View learning activity, review accuracy, and memory-strength statistics
- Generate translations, highlights, chapters, mind maps, slides, and explanations through server-side AI calls
- Sign in with email, Google, or GitHub when the corresponding provider is configured
- Use a responsive interface on desktop and mobile browsers
- Optionally enable a protected server-side video download adapter

The repository does not seed, scrape, or bulk-import YouTube videos.

## Installation

Requirements:

- Node.js 20 or newer
- pnpm 9.x
- A Cloudflare account when deploying or testing remote D1/R2 resources

Clone the repository and install the workspace dependencies from its root:

```bash
git clone https://github.com/zhuzc116/eng-learner.git
cd eng-learner
pnpm install
```

The repository uses one root `pnpm-lock.yaml`. Do not generate additional npm or nested pnpm lockfiles under `frontend/`.

## Local development

Create local configuration files from the committed templates:

```bash
cp .env.example worker/.dev.vars
cp frontend/.env.example frontend/.env.local
```

Edit `worker/.dev.vars` and add only the credentials required for the services you want to test. Leave `VITE_API_URL` empty in `frontend/.env.local`; Vite will proxy same-origin `/api` requests to the local Worker at `http://localhost:8787`.

Prepare the local D1 database:

```bash
pnpm --filter worker db:migrate:local
```

Start the API and frontend in separate terminals:

```bash
# Terminal 1: Cloudflare Worker API
pnpm dev:api
```

```bash
# Terminal 2: Vite frontend
pnpm dev:web
```

Open:

- Web application: [http://localhost:5173](http://localhost:5173)
- Worker health check: [http://localhost:8787/health](http://localhost:8787/health)

The bundled demo lesson can be opened without adding videos to the repository. New videos, account sync, AI, OAuth, email, and uploads require their corresponding backend services to be configured.

## Environment variables

Never commit `.env`, `.env.local`, `worker/.dev.vars`, private keys, or provider credentials. These files are ignored by Git. Every `VITE_*` value is public because Vite embeds it in browser assets; secrets must only be stored in Cloudflare Worker Secrets.

### Frontend variables

Configure these in `frontend/.env.local` for local overrides and in Vercel Project Settings for deployments.

| Variable                            | Required in Vercel | Purpose                                                                                     |
| ----------------------------------- | ------------------ | ------------------------------------------------------------------------------------------- |
| `VITE_API_URL`                      | Yes                | Public Worker origin, without a trailing slash or `/api`                                    |
| `VITE_SITE_URL`                     | Yes                | Public Vercel/custom-domain origin used for canonical, Open Graph, robots, and sitemap URLs |
| `VITE_FIREBASE_API_KEY`             | No                 | Firebase Analytics public Web configuration                                                 |
| `VITE_FIREBASE_AUTH_DOMAIN`         | No                 | Firebase Analytics public Web configuration                                                 |
| `VITE_FIREBASE_PROJECT_ID`          | No                 | Firebase Analytics public Web configuration                                                 |
| `VITE_FIREBASE_STORAGE_BUCKET`      | No                 | Firebase Analytics public Web configuration                                                 |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | No                 | Firebase Analytics public Web configuration                                                 |
| `VITE_FIREBASE_APP_ID`              | No                 | Firebase Analytics public Web configuration                                                 |
| `VITE_FIREBASE_MEASUREMENT_ID`      | No                 | Firebase Analytics public Web configuration                                                 |

Firebase variables identify a Firebase project and are visible to users. Protect Firebase products with authorized domains, security rules, and product permissions.

### Worker variables

These are non-sensitive values configured in `worker/wrangler.toml` or the Cloudflare Dashboard:

| Variable          | Required | Purpose                                                            |
| ----------------- | -------- | ------------------------------------------------------------------ |
| `AI_PROVIDER`     | Yes      | `gemini`, `claude`, or `openai`                                    |
| `FRONTEND_URL`    | Yes      | Canonical frontend origin and OAuth return destination             |
| `ALLOWED_ORIGINS` | Yes      | Comma-separated exact browser origins allowed by CORS              |
| `ENVIRONMENT`     | Yes      | `development` or `production`                                      |
| `R2_PUBLIC_URL`   | No       | Optional public R2/custom-domain prefix                            |
| `COBALT_API_URL`  | No       | Trusted HTTPS Cobalt-compatible endpoint; empty disables downloads |

### Worker secrets

Configure secrets with `wrangler secret put`; never add their values to source files or Vercel `VITE_*` variables.

| Secret                                     | Required when                                   |
| ------------------------------------------ | ----------------------------------------------- |
| `JWT_SECRET`                               | Always in production                            |
| `GEMINI_API_KEY`                           | `AI_PROVIDER=gemini`                            |
| `CLAUDE_API_KEY`                           | `AI_PROVIDER=claude`                            |
| `OPENAI_API_KEY`                           | `AI_PROVIDER=openai`                            |
| `SUPADATA_API_KEY`                         | Using the primary transcript provider           |
| `APIFY_API_TOKEN`                          | Using the optional transcript fallback          |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google login is enabled                         |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub login is enabled                         |
| `RESEND_API_KEY`, `EMAIL_FROM`             | Email registration and verification are enabled |

At least one configured AI provider and one transcript provider are required for processing new videos. The demo can still render its bundled English transcript without them.

## Deploy to Vercel

Vercel deploys the static React frontend only. The API depends on Cloudflare Worker bindings, so deploy the Worker, D1, and R2 separately before connecting the frontend.

### 1. Deploy the Cloudflare backend

Create the resources:

```bash
pnpm --filter worker exec wrangler login
pnpm --filter worker exec wrangler d1 create eng-learner-db
pnpm --filter worker exec wrangler r2 bucket create eng-learner-uploads
```

Replace the placeholder `database_id` in `worker/wrangler.toml` with the D1 ID returned by Cloudflare. Configure the Worker variables above, then add the required secrets, for example:

```bash
pnpm --filter worker exec wrangler secret put JWT_SECRET
pnpm --filter worker exec wrangler secret put GEMINI_API_KEY
pnpm --filter worker exec wrangler secret put SUPADATA_API_KEY
```

Apply migrations and deploy:

```bash
pnpm --filter worker db:migrate:remote
pnpm --filter worker typecheck
pnpm --filter worker deploy
```

Verify that `https://your-worker-domain/health` returns `OK`.

### 2. Deploy the frontend on Vercel

1. Import the GitHub repository into Vercel.
2. Keep the Vercel Root Directory set to the repository root.
3. Let the committed `vercel.json` provide the build configuration:

   | Setting          | Value                                      |
   | ---------------- | ------------------------------------------ |
   | Install Command  | `pnpm install --frozen-lockfile`           |
   | Build Command    | `pnpm --filter eng-learner-frontend build` |
   | Output Directory | `frontend/dist`                            |

4. Add these Vercel environment variables:

   ```text
   VITE_API_URL=https://your-worker-domain
   VITE_SITE_URL=https://your-vercel-or-custom-domain
   ```

5. Deploy the project. The build intentionally fails if either required variable is missing.
6. Add the final frontend origin to the Worker's `FRONTEND_URL` and `ALLOWED_ORIGINS`, then redeploy the Worker.
7. If OAuth is enabled, register callback URLs against the Worker origin:

   ```text
   https://your-worker-domain/api/auth/callback/google
   https://your-worker-domain/api/auth/callback/github
   ```

`vercel.json` includes the SPA fallback for browser deep links, immutable caching for hashed assets, and baseline security headers. Production CORS should use exact origins rather than `*`. For preview deployments, explicitly add the preview origin or use a stable preview domain.

For the complete D1/R2, OAuth, Resend, CORS, and preview deployment procedure, see [docs/WEB_MVP.md](./docs/WEB_MVP.md).

## Verification

Run the complete local quality gate before deploying:

```bash
pnpm check
```

This runs frontend and Worker TypeScript checks, unit tests, the Vite production build, and a Worker deployment dry run. You can also run the steps independently:

```bash
pnpm typecheck
pnpm test
pnpm build:web
pnpm build:api
```

The frontend output is written to `frontend/dist`.

## Repository layout

```text
frontend/   Browser application deployed to Vercel
worker/     Canonical Web API deployed to Cloudflare Workers
shared/     Shared TypeScript definitions
backend/    Optional legacy Rust media service
docs/       Web deployment and operations guide
```

## License

MIT
