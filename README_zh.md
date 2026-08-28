# TubeMo Web：YouTube 英语精读

TubeMo 可以把 YouTube 视频变成浏览器里的英语精读课程。当前 Web MVP 保留视频与字幕对应、逐句阅读、点词释义、生词本、笔记、复习、学习统计和可选 AI 功能；用户只需打开网页，不需要安装桌面软件。

[English](./README.md) · [完整部署说明](./docs/WEB_MVP.md)

## 当前功能

- 粘贴 YouTube URL，建立视频与字幕的一一对应；
- 英语字幕逐句阅读、时间同步和点词释义；
- 生词收藏、间隔复习、重点笔记和图片；
- 观看历史、学习记录和统计；
- 服务端生成翻译、重点、章节、思维导图、幻灯片和 AI 讲解；
- 邮箱、Google、GitHub 登录（按实际配置启用）；
- 电脑和手机浏览器响应式界面。

本仓库不会自动抓取或批量导入 YouTube 视频。

## 推荐架构

```text
浏览器
  └─ React 18 + TypeScript + Vite + Tailwind + Zustand
       └─ HTTPS REST API
            └─ Cloudflare Worker + Hono
                 ├─ D1：用户、字幕缓存、生词、笔记、历史、学习记录
                 ├─ R2：笔记图片
                 ├─ Gemini / Claude / OpenAI：AI 能力
                 └─ Supadata / Apify：视频信息和字幕

生产部署：Vercel 前端 + Cloudflare Worker/D1/R2 后端
可选旧模块：frontend/src-tauri 桌面壳、backend Rust/Axum 媒体服务
```

Rust、PostgreSQL、`yt-dlp` 和 `ffmpeg` 不再是 Web MVP 的运行前提，但相关旧代码仍保留，方便以后需要独立媒体转码服务时复用。

## 本地启动

需要 Node.js 20+ 和 pnpm 9+：

```bash
pnpm install
cp .env.example worker/.dev.vars
cp frontend/.env.example frontend/.env.local
pnpm --filter worker db:migrate:local
```

在 `worker/.dev.vars` 中填写服务端 Key 和 `JWT_SECRET`。本地 `frontend/.env.local` 的 `VITE_API_URL` 保持为空，让 Vite 把 `/api` 代理到本地 Worker。

分别启动：

```bash
pnpm dev:api
```

```bash
pnpm dev:web
```

访问 [http://localhost:5173](http://localhost:5173)。

## 检查与构建

```bash
pnpm check
```

该命令会执行前后端 TypeScript 检查、单元测试、Vite 生产构建和 Worker dry-run 构建。

## 部署

1. 在 Cloudflare 创建 D1 和 R2，并把自己的 D1 ID 写入 `worker/wrangler.toml`；
2. 配置 Worker Secrets、应用迁移并部署 Worker；
3. 在 Vercel 从仓库根目录部署前端；
4. 在 Vercel 设置公开变量 `VITE_API_URL`、`VITE_SITE_URL`；
5. 把正式前端 origin 写入 Worker 的 `FRONTEND_URL` 和 `ALLOWED_ORIGINS`；
6. 如启用登录，再配置 OAuth 回调和已验证的 Resend 发件人。

所有 AI、字幕、OAuth、JWT 和邮件凭据只放 Worker Secrets，不能放进 `VITE_*` 或前端源码。完整命令、变量清单、CORS 与 OAuth 注意事项见 [docs/WEB_MVP.md](./docs/WEB_MVP.md)。

## 目录

```text
frontend/   浏览器应用（Vercel）
worker/     Web API（Cloudflare Workers）
shared/     共享 TypeScript 类型
backend/    可选旧 Rust 媒体服务
docs/       Web 部署和运维说明
```

## 许可证

MIT
