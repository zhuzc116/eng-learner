# TubeMo Web MVP：本地运行与部署

这份文档描述当前推荐的生产架构：**Vercel 只部署浏览器前端，Cloudflare Workers 部署 API，D1 保存关系数据，R2 保存图片**。用户打开网页即可使用，不需要安装 Tauri、Rust、Python、`yt-dlp` 或 `ffmpeg`。

## 1. 架构与职责

| 层       | 生产方案                                     | 负责内容                                             |
| -------- | -------------------------------------------- | ---------------------------------------------------- |
| 前端     | Vercel + Vite/React                          | 页面、播放器、字幕交互、响应式 UI、浏览器状态        |
| API      | Cloudflare Worker + Hono                     | 鉴权、业务规则、AI/字幕服务调用、数据读写            |
| 数据库   | Cloudflare D1                                | 用户、视频字幕缓存、生词、复习、笔记、历史、学习统计 |
| 文件     | Cloudflare R2                                | 笔记图片等对象文件                                   |
| 外部服务 | Gemini/Claude/OpenAI、Supadata/Apify、Resend | AI、视频元数据/字幕、验证邮件                        |

`frontend/src-tauri` 只是可选桌面壳，`backend` 是依赖 PostgreSQL、`yt-dlp`、`ffmpeg` 的可选旧媒体服务。二者都不会进入 Vercel Web 构建，也不是 MVP 的运行前提。若以后确实需要服务端媒体转码，应把 Rust 服务部署到 Railway、Fly.io、Cloud Run 等容器平台，再通过受保护的 API 接入；不要放进 Vercel 静态前端。

## 2. 本地启动

推荐使用 Node.js 20+ 和 pnpm 9+。

```bash
pnpm install
cp .env.example worker/.dev.vars
cp frontend/.env.example frontend/.env.local
pnpm --filter worker db:migrate:local
```

编辑 `worker/.dev.vars`，至少配置：

- 一个 AI 提供商及其 Key，例如 `AI_PROVIDER=gemini` 和 `GEMINI_API_KEY`；
- `SUPADATA_API_KEY`，或使用 `APIFY_API_TOKEN` 作为字幕来源；
- 足够长且随机的 `JWT_SECRET`；
- 本地地址 `FRONTEND_URL=http://localhost:5173`；
- 本地允许来源 `ALLOWED_ORIGINS=http://localhost:5173`。

Google、GitHub 和邮件登录在本地也可选；不测试对应登录方式时可以暂不配置其凭据。所有 `.dev.vars`、`.env.local` 均已被 Git 忽略，不要提交。

启动两个进程：

```bash
# 终端 1：API，默认 http://localhost:8787
pnpm dev:api
```

```bash
# 终端 2：前端，默认 http://localhost:5173
pnpm dev:web
```

本地 `VITE_API_URL` 应留空，此时浏览器请求同源 `/api`，Vite 会代理到 `http://localhost:8787`。可用以下地址快速检查：

- Web：`http://localhost:5173`
- Worker：`http://localhost:8787/health`

## 3. 部署 Cloudflare 后端

### 3.1 创建 D1 和 R2

先登录 Cloudflare：

```bash
pnpm --filter worker exec wrangler login
```

创建生产资源：

```bash
pnpm --filter worker exec wrangler d1 create eng-learner-db
pnpm --filter worker exec wrangler r2 bucket create eng-learner-uploads
```

D1 创建命令会返回 `database_id`。部署前必须把 `worker/wrangler.toml` 中 `[[d1_databases]]` 的 `database_id` 替换为自己账号下的值，并确认：

- D1 binding 仍为 `DB`；
- R2 binding 仍为 `R2`；
- `database_name` 和 `bucket_name` 与实际创建的资源一致；
- 不要把预览环境连接到生产 D1/R2。

### 3.2 配置非敏感变量

在 `worker/wrangler.toml` 的 `[vars]` 或 Cloudflare Dashboard 中配置：

```text
AI_PROVIDER=gemini
FRONTEND_URL=https://你的生产域名
ALLOWED_ORIGINS=https://你的生产域名
ENVIRONMENT=production
R2_PUBLIC_URL=
COBALT_API_URL=
```

`FRONTEND_URL` 是 OAuth 完成后的前端跳转地址。`ALLOWED_ORIGINS` 是允许跨域调用 API 的浏览器来源；多个来源按实现支持使用英文逗号分隔。Origin 不应带末尾 `/`。`R2_PUBLIC_URL` 可以留空，此时上传图片通过 Worker 的 `/api/upload/file/...` 地址读取。

`COBALT_API_URL` 是可选的服务端下载提供商地址。留空会安全地关闭非核心视频下载工具；启用时请使用你自己管理或信任的 HTTPS Cobalt 兼容实例。浏览器不会再直接连接仓库原先写死的第三方地址。

### 3.3 配置敏感变量

这些值只放 Cloudflare Worker Secrets，绝不能放在 Vercel 的 `VITE_*` 变量或前端源码中：

```bash
pnpm --filter worker exec wrangler secret put JWT_SECRET
pnpm --filter worker exec wrangler secret put GEMINI_API_KEY
pnpm --filter worker exec wrangler secret put SUPADATA_API_KEY
pnpm --filter worker exec wrangler secret put RESEND_API_KEY
```

按实际启用的能力继续设置：

```bash
pnpm --filter worker exec wrangler secret put CLAUDE_API_KEY
pnpm --filter worker exec wrangler secret put OPENAI_API_KEY
pnpm --filter worker exec wrangler secret put APIFY_API_TOKEN
pnpm --filter worker exec wrangler secret put GOOGLE_CLIENT_ID
pnpm --filter worker exec wrangler secret put GOOGLE_CLIENT_SECRET
pnpm --filter worker exec wrangler secret put GITHUB_CLIENT_ID
pnpm --filter worker exec wrangler secret put GITHUB_CLIENT_SECRET
pnpm --filter worker exec wrangler secret put EMAIL_FROM
```

说明：

- AI Key 只需要配置 `AI_PROVIDER` 所选服务对应的 Key；
- Supadata 优先，Apify 是可选回退；两者至少配置一个，才能解析新视频和字幕；
- `JWT_SECRET` 应为每个环境单独生成的高熵随机值；
- 邮件注册需要 `RESEND_API_KEY` 和已在 Resend 验证的 `EMAIL_FROM` 发件人，例如 `TubeMo <noreply@your-domain.com>`。
- 下载工具是可选能力；只有配置 `COBALT_API_URL` 后才启用，并由 Worker 做登录校验、URL 白名单和每日配额。

### 3.4 数据迁移和发布

迁移文件必须按顺序全部应用，包括用户/学习表、字幕缓存和邮箱认证表：

```bash
pnpm --filter worker db:migrate:remote
pnpm --filter worker typecheck
pnpm --filter worker build
pnpm --filter worker deploy
```

发布后检查：

```text
https://你的-worker-域名/health
```

应返回 `OK`。不要在生产数据库上手工重复执行单个 `ALTER TABLE`；Wrangler 会通过迁移记录管理已执行文件。

## 4. 配置登录服务

OAuth 回调地址使用 Worker 的实际公开域名，而不是 Vercel 域名：

```text
Google: https://你的-worker-域名/api/auth/callback/google
GitHub: https://你的-worker-域名/api/auth/callback/github
```

- 在 Google Cloud Console 中把 Google 地址加入 Authorized redirect URIs；
- 在 GitHub OAuth App 中把 GitHub 地址设为 Authorization callback URL；
- Worker 中的 `FRONTEND_URL` 必须指向最终 Vercel/custom domain；
- Resend 必须验证 `EMAIL_FROM` 使用的域名，否则邮箱验证码会发送失败。

如果暂时不需要某一种登录方式，可以不创建对应 OAuth App；不要用虚假生产 Key。

## 5. 部署 Vercel 前端

1. 在 Vercel 导入 GitHub 仓库。
2. **Root Directory 选择仓库根目录**，不要选择 `frontend`；根目录的 `vercel.json` 已包含 monorepo 命令。
3. 构建配置应由 `vercel.json` 得到：
   - Install Command：`pnpm install --frozen-lockfile`
   - Build Command：`pnpm --filter eng-learner-frontend build`
   - Output Directory：`frontend/dist`
4. 在 Vercel Project Settings → Environment Variables 中设置生产变量：

```text
VITE_API_URL=https://你的-worker-域名
VITE_SITE_URL=https://你的-Vercel-或自定义域名
```

这两个值都是公开 origin，不是秘密。`VITE_API_URL` 不要在末尾添加 `/api`；两个值都不要添加末尾 `/`。`VITE_SITE_URL` 会在构建时生成 canonical、Open Graph、robots 和 sitemap 地址。
Vercel 构建会在缺少其中任一变量时直接失败，避免发布一个 API 或 SEO 地址无效的站点。

Firebase Analytics 为可选功能；启用时才配置以下公开 Web 配置：

```text
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
VITE_FIREBASE_MEASUREMENT_ID
```

Firebase Web 配置会被打包进浏览器，不能当作服务端秘密；应通过 Firebase 的域名限制、安全规则和产品权限保护项目。

5. 触发第一次 Vercel 部署。
6. 获得正式域名后，回到 Cloudflare 把该 origin 写入 `FRONTEND_URL` 和 `ALLOWED_ORIGINS`，再部署一次 Worker。
7. 检查首页及 `/watch/demo` 等深层路由。`vercel.json` 已把浏览器路由回退到 `index.html`，避免刷新后 404。

### Vercel Preview 与 CORS

每个 Preview Deployment 可能有不同域名。生产环境应使用精确 origin 白名单；需要测试 Preview 时，把本次预览 origin 明确加入 `ALLOWED_ORIGINS`，或给预览分支绑定稳定域名。不要为了方便把 CORS 永久改成 `*`，尤其是带 `Authorization` 的请求。

## 6. 环境变量边界

| 位置                            | 可以放什么                                    | 不能放什么                                              |
| ------------------------------- | --------------------------------------------- | ------------------------------------------------------- |
| Vercel `VITE_*`                 | Worker origin、站点 origin、Firebase Web 配置 | AI Key、OAuth Secret、JWT、Resend、Supadata/Apify Token |
| Worker Secrets                  | AI、字幕服务、OAuth、JWT、Resend 凭据         | 前端需要在构建时读取的公开配置                          |
| `worker/wrangler.toml` `[vars]` | 域名、provider 名称、环境标记                 | 任何 Secret                                             |
| D1/R2 bindings                  | Cloudflare 资源绑定                           | API Key                                                 |

Vite 会把所有 `VITE_*` 值写进前端构建产物，因此它们始终可被浏览器用户看到。

## 7. 发布前检查

```bash
pnpm typecheck
pnpm build:api
pnpm build:web
```

并手工验证：

- 电脑和手机宽度下首页、视频学习页、字幕、弹窗和导航可用；
- 可打开演示课程，但仓库没有被批量加入新视频；
- 新 YouTube URL 能获得视频信息和字幕；
- 登录、退出及刷新会话正常；
- 单词收藏、笔记、历史和统计写入各自用户数据；
- AI 请求只经过 Worker，浏览器 Network/Sources 中没有服务端 Key；
- 上传图片能从返回 URL 读取；
- Vercel 深层路由刷新不会 404；
- 非允许 origin 的跨域 API 请求被 CORS 拒绝。

## 8. 当前边界和后续建议

- Vercel 仅承载静态 Web 前端；D1/R2 是 Cloudflare bindings，不能直接搬进 Vercel 静态构建。
- 字幕和 AI 能力依赖第三方配额、费用和可用性，应在正式开放前增加监控、用户级限流和成本告警。
- R2 当前适合笔记图片。以后加入大文件或媒体转码时，应使用直传/签名 URL 和独立媒体任务服务。
- 生产上线前仍应评估更强的会话策略（例如服务端 HttpOnly Cookie）、CSP、安全响应头和审计日志。
- 本阶段不会自动抓取、导入或批量添加 YouTube 视频；视频与字幕关系按用户实际添加和服务端缓存建立。

参考：[Vercel 的 Vite 部署与 SPA rewrite](https://vercel.com/docs/frameworks/frontend/vite)、[Cloudflare D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)、[Wrangler 配置与 Secrets](https://developers.cloudflare.com/workers/wrangler/configuration/)。
