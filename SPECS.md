# Feedback Agent — specs & operations

## What it uses

- **Fastify** API, **Prisma + SQLite**, **OpenAI** (structured output + **Zod**), **Redis** cache (content hash + TTL), in-process queue. Chat UI calls `/api/v1/*`.

## Docker details

- **API key for the UI:** If you set `API_KEY` in `.env`, set `VITE_API_KEY` to the same value and rebuild the `web` image so the UI sends `X-API-Key`.
- **Smoke test** (PowerShell, stack running): `.\scripts\smoke-docker.ps1` — use `-ApiKey "..."` if needed.
- **OpenAI “connection error” from the container:** Often DNS, firewall, VPN, or proxy. Compose sets public DNS on `api`; you may need `HTTPS_PROXY` / `HTTP_PROXY` / `NO_PROXY` in `.env`. See `.env.example`.

## API (summary)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/v1/task` | `{ "task": "..." }` → `task_id`, `final_answer`, tokens |
| GET | `/api/v1/tasks/:id` | Task detail |
| GET | `/api/v1/tasks/:id/debug` | `reasoning_tree` (debug sidebar) |
| GET | `/api/v1/feedback` | List feedback |
| POST | `/api/v1/feedback/:id/retry` | Re-queue failed row |
| GET | `/api/v1/health` | SQLite, Redis, agent |

Optional server `API_KEY`: use with matching `VITE_API_KEY` in Docker; health routes stay unauthenticated.

## Run without Docker (developers)

1. `.env` with `OPENAI_API_KEY`.
2. `DATABASE_URL` (e.g. `file:./data/app.db`), then `npx prisma db push`.
3. `npm install` → `npm run dev` (API default http://127.0.0.1:3000).
4. UI: `cd chat-ui`, `.env.local` from `.env.example`, `npm install` → `npm run dev`, `VITE_API_BASE_URL` pointing at the API.

## Design notes

- **Queue:** In-process; `POST /api/v1/task` waits until the job finishes so the UI gets `final_answer` in one response.
- **Redis:** Optional degradation when `REDIS_OPTIONAL` is set for local use.
