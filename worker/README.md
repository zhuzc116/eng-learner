# TubeMo Web API

The canonical Web backend is a TypeScript [Hono](https://hono.dev) application on Cloudflare Workers. It keeps credentials and persistence off the browser and exposes the `/api/*` contract used by the React frontend.

## Runtime services

| Binding/service      | Purpose                                                                              |
| -------------------- | ------------------------------------------------------------------------------------ |
| `DB` (D1)            | Users, auth codes, video/subtitle cache, vocabulary, notes, history, usage, progress |
| `R2`                 | Uploaded note images                                                                 |
| Gemini/Claude/OpenAI | AI translation and learning assistance                                               |
| Supadata/Apify       | YouTube metadata and subtitles                                                       |
| Resend               | Email verification                                                                   |

Migrations live in `worker/migrations` and currently cover the initial learning schema, subtitle cache, and email authentication.

## Local development

From the repository root:

```bash
pnpm install
cp .env.example worker/.dev.vars
pnpm --filter worker db:migrate:local
pnpm dev:api
```

The Worker listens at `http://localhost:8787`; `GET /health` returns `OK`. Keep `worker/.dev.vars` private.

At minimum, local development needs a random `JWT_SECRET`, one configured AI provider/key, one transcript provider key, and `ALLOWED_ORIGINS=http://localhost:5173`. OAuth and Resend credentials are required only when testing their corresponding login flow.

## Cloudflare resources

```bash
pnpm --filter worker exec wrangler login
pnpm --filter worker exec wrangler d1 create eng-learner-db
pnpm --filter worker exec wrangler r2 bucket create eng-learner-uploads
```

Copy the D1 ID returned by Cloudflare into `worker/wrangler.toml`. Confirm the D1 binding is `DB`, the R2 binding is `R2`, and both resource names refer to resources in your own account.

Apply migrations before the first production deploy:

```bash
pnpm --filter worker db:migrate:remote
```

## Variables and secrets

Non-sensitive Worker variables:

| Variable          | Example                   | Purpose                                                          |
| ----------------- | ------------------------- | ---------------------------------------------------------------- |
| `AI_PROVIDER`     | `gemini`                  | `gemini`, `claude`, or `openai`                                  |
| `FRONTEND_URL`    | `https://app.example.com` | Canonical OAuth return destination                               |
| `ALLOWED_ORIGINS` | `https://app.example.com` | Comma-separated exact CORS origins                               |
| `ENVIRONMENT`     | `production`              | Runtime label                                                    |
| `R2_PUBLIC_URL`   | empty                     | Optional public R2/custom-domain prefix                          |
| `COBALT_API_URL`  | empty                     | Optional trusted HTTPS Cobalt endpoint; empty disables downloads |

Store credentials with `wrangler secret put`, not in `wrangler.toml`:

| Secret                                     | Required when                              |
| ------------------------------------------ | ------------------------------------------ |
| `JWT_SECRET`                               | Always                                     |
| `GEMINI_API_KEY`                           | `AI_PROVIDER=gemini`                       |
| `CLAUDE_API_KEY`                           | `AI_PROVIDER=claude`                       |
| `OPENAI_API_KEY`                           | `AI_PROVIDER=openai`                       |
| `SUPADATA_API_KEY`                         | Primary transcript provider                |
| `APIFY_API_TOKEN`                          | Optional transcript fallback               |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google login is enabled                    |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub login is enabled                    |
| `RESEND_API_KEY`, `EMAIL_FROM`             | Email registration/verification is enabled |

For example:

```bash
pnpm --filter worker exec wrangler secret put JWT_SECRET
pnpm --filter worker exec wrangler secret put GEMINI_API_KEY
pnpm --filter worker exec wrangler secret put SUPADATA_API_KEY
pnpm --filter worker exec wrangler secret put RESEND_API_KEY
pnpm --filter worker exec wrangler secret put EMAIL_FROM
```

Never expose these values through `VITE_*`; Vite variables are shipped to every browser.

## OAuth callbacks

Register callbacks against the deployed Worker origin:

```text
https://your-worker.example/api/auth/callback/google
https://your-worker.example/api/auth/callback/github
```

Set `FRONTEND_URL` to the final Vercel/custom-domain origin. The email sender in `EMAIL_FROM` must use a domain verified by Resend.

## Check and deploy

```bash
pnpm --filter worker typecheck
pnpm --filter worker build
pnpm --filter worker deploy
```

Then verify `https://your-worker.example/health` and run the frontend against that origin. Production and preview frontend origins must be explicitly allowed by `ALLOWED_ORIGINS`; do not use a wildcard for credentialed requests.

The GitHub Actions workflow can deploy changes from `main` when `CLOUDFLARE_API_TOKEN` is configured as a repository secret. Database migrations are intentionally a separate release step; apply them before deploying code that depends on a new schema.

See [the complete Web MVP guide](../docs/WEB_MVP.md) for Vercel settings, local startup, CORS, and known limitations.
