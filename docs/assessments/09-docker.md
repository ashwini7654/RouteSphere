# Assessment 09 — Docker Logistics Stack & Containerized AI Runtime

This document covers the multi-stage non-root Dockerfiles, isolated Docker Compose topology, volume persistence, and externalized AI configuration.

---

## 1. Service Topology & Network Isolation

```mermaid
flowchart LR
  Web["web :3000 (Next.js)"] -->|frontend| Api["api :4000 (Express)"]
  Api -->|backend| Route["route-service :8001 (FastAPI)"]
  Api -->|backend| Tracking["tracking-service :8002 (FastAPI)"]
  Api -->|data| Pg["postgres :5432 (pgvector:pg16)"]
  Api -->|data| Redis["redis :6379"]
  Tracking -->|data| Pg
```

- **`frontend` network:** Connects `web` and `api` only (`web` has no direct route to `postgres` or `redis`).
- **`backend` network:** Connects `api`, `route-service`, and `tracking-service`.
- **`data` network:** Isolates `postgres` and `redis` to backend/data-plane services (`api` and `tracking-service`).

---

## 2. Security & Runtime Hardening

- **Non-Root Execution:**
  - `apps/api/Dockerfile` and `apps/web/Dockerfile` run as the built-in `node` user.
  - `services/route-service/Dockerfile` and `services/tracking-service/Dockerfile` create and switch to `appuser`.
- **No Baked-In Secrets:** `.dockerignore` excludes `.env*` files (except `.env.example`), `.git/`, and local caches. Secrets are injected at runtime via environment variables.
- **Health Checks & Resource Limits:** Every service defines a `HEALTHCHECK` and `deploy.resources.limits` (CPU and memory caps).
- **Persistent Data:** `postgres_data` and `redis_data` named volumes persist database and Redis AOF state across container restarts. Initial migrations (`001_initial_schema.sql`, `002_ai_pgvector.sql`) and seed data (`001_seed.sql`) are mounted read-only into `/docker-entrypoint-initdb.d/`.

---

## 3. Running Locally with Docker Compose

```bash
# 1. Copy environment template (optional; Compose provides safe dev defaults)
cp infra/.env.example .env

# 2. Validate Compose configuration
docker compose -f infra/docker-compose.yml config

# 3. Build and start the full stack
docker compose -f infra/docker-compose.yml up --build -d
```

---

## 4. Disabling or Degrading AI Features Safely

To run the entire logistics stack with deterministic mock AI or with AI disabled:

1. **Deterministic Mock Mode (default):** Set `AI_ENABLED=true`, `AI_PROVIDER=mock`, `LLM_MODEL=mock-model`, `EMBEDDING_MODEL=mock-embed-v1`. No external API keys are required.
2. **Disable AI Completely:** Set `AI_ENABLED=false` and `NEXT_PUBLIC_AI_ENABLED=false`. Core dispatch, tracking, route optimization, and database workflows remain 100% operational.
