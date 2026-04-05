# System architecture (Mermaid)

Visual overview of the **Feedback Agent** stack. For API, env, and local dev, see [SPECS.md](./SPECS.md).

## High-level components

Docker Compose runs the chat UI, API, Redis, and persisted SQLite together. The API applies the database schema on startup (`prisma db push`), so you do not run Prisma or migrations by hand when using Compose.

```mermaid
flowchart TB
  subgraph Host["Your machine"]
    BR[Browser]
  end

  subgraph Compose["Docker Compose"]
    WEB["web — nginx\nstatic chat-ui\n:8080"]
    API["api — Fastify + Node\n:3000"]
    REDIS[("Redis\n:6379")]
    SQLITE[("SQLite\nnamed volume")]
  end

  OAI["OpenAI API\n(api.openai.com)"]

  BR -->|HTTP| WEB
  WEB -->|"API calls to host :3000\n(VITE_API_BASE_URL)"| API
  API --> REDIS
  API --> SQLITE
  API -->|HTTPS| OAI
```

## Request path (one feedback task)

```mermaid
sequenceDiagram
  participant U as Browser
  participant N as nginx (web)
  participant A as API (Fastify)
  participant Q as In-process queue
  participant C as Redis cache
  participant L as OpenAI
  participant D as SQLite

  U->>N: Load UI (:8080)
  U->>A: POST /api/v1/task
  A->>D: Persist task
  A->>C: Cache lookup (content hash)
  alt Cache hit
    C-->>A: Cached analysis
  else Cache miss
    A->>Q: Enqueue analysis
    Q->>L: Structured completion
    L-->>Q: Parsed result (Zod)
    Q->>C: Store with TTL
    Q->>D: Update row
  end
  A-->>U: task_id, final_answer
```

## Related docs

- [SPECS.md](./SPECS.md) — API, Docker options, troubleshooting hints, run without Docker
- [README.md](./README.md) — Quick Docker start
