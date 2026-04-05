# Feedback Agent

Analyzes free-text feedback with OpenAI; SQLite, Redis cache, and a chat UI. **Easiest way to run:** Docker only — no local Node or Prisma steps.

## Run with Docker

1. Copy `.env.example` → `.env` and set `OPENAI_API_KEY` (`cp` / macOS·Linux, or `copy` on Windows).
2. From the repo root:

   ```bash
   docker compose up --build
   ```

| What | URL |
|------|-----|
| API | http://127.0.0.1:3000 |
| Chat UI | http://127.0.0.1:8080 |

Compose brings up Redis, the API (DB schema applied on start), and the UI. Open the chat UI in your browser.

**Diagrams & behavior:** [system-architecture-mermaid.md](system-architecture-mermaid.md)  
**API, env, troubleshooting, optional local dev:** [SPECS.md](SPECS.md)
