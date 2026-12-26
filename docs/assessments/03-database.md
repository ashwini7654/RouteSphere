# Assessment 03 — Logistics Database & pgvector Retrieval

This document describes the PostgreSQL schema, concurrency/idempotency guarantees, indexing strategy, and tenant/role-isolated RAG retrieval model for RouteSphere.

---

## 1. Migrations & Seed Files

- [infra/db/migrations/001_initial_schema.sql](file:///e:/Assesment/10_RouteSphere/infra/db/migrations/001_initial_schema.sql) — Core operational tables, foreign keys, `CHECK` constraints, `UNIQUE` constraints, indexes, and `set_updated_at()` triggers.
- [infra/db/migrations/002_ai_pgvector.sql](file:///e:/Assesment/10_RouteSphere/infra/db/migrations/002_ai_pgvector.sql) — Enables `pgvector` (`CREATE EXTENSION IF NOT EXISTS vector;`) and creates `knowledge_documents` and `knowledge_chunks` with `embedding vector(1536)` and an HNSW cosine index.
- [infra/db/seeds/001_seed.sql](file:///e:/Assesment/10_RouteSphere/infra/db/seeds/001_seed.sql) — Synthetic seed data for 2 tenants (`tenant-alpha`, `tenant-beta`), all 5 user roles, vehicles, drivers, shipments, route plans, out-of-order GPS events, and role-scoped knowledge documents.

Run migrations against a PostgreSQL + `pgvector` instance:

```bash
npm --workspace=@routesphere/api run db:migrate
```

---

## 2. Concurrency, Idempotency & Out-of-Order GPS Strategy

1. **Append-Only GPS History (`gps_events`):**
   - Enforces `UNIQUE (tenant_id, vehicle_id, event_id)` so retried or duplicate device/webhook payloads are safely ignored (`ON CONFLICT DO NOTHING`).
   - Indexed by `(tenant_id, vehicle_id, recorded_at DESC)` for fast vehicle history queries.
2. **Latest Position Projection (`vehicle_latest_positions`):**
   - Primary key `(tenant_id, vehicle_id)`.
   - Uses conditional upsert (`WHERE EXCLUDED.recorded_at >= vehicle_latest_positions.recorded_at`) inside a transaction so late, out-of-order GPS pings are preserved in `gps_events` without overwriting a newer vehicle position.
3. **Local / CI Fallback:**
   - [pool.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/db/pool.ts) and [gps-repository.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/db/gps-repository.ts) gracefully fall back to in-memory execution when `DATABASE_URL` is unset or unreachable, keeping `GET /ready` (`database: "in-memory-fallback"`) and automated tests operational without a local Postgres daemon.

---

## 3. AI-Ready Retrieval Boundaries (`pgvector`)

- **Metadata & Isolation:** Every `knowledge_documents` and `knowledge_chunks` row carries `tenant_id`, `access_scope` (`TEXT[]` of authorized `UserRole` values), `embedding_version`, `source_ref`, `retention_until`, `is_deleted`, and `revoked_at`.
- **Mandatory Retrieval Filters:** Queries must always filter by:
  - `tenant_id = $callerTenantId`
  - `$callerRole = ANY(access_scope)`
  - `is_deleted = FALSE`
  - `revoked_at IS NULL`
  - `(retention_until IS NULL OR retention_until > NOW())`
- **Indexing:**
  - `idx_knowledge_chunks_embedding_hnsw` (`USING hnsw (embedding vector_cosine_ops)`) for cosine similarity search.
  - `idx_knowledge_chunks_scope_gin` (`USING GIN (access_scope)`) for role-scope array filtering.
  - `idx_knowledge_chunks_tenant_active` for tenant + lifecycle pre-filtering.
- **Re-Indexing:** `KnowledgeRetrievalService.ingestDocument` hashes document content (`content_hash`) and replaces stale chunks whenever content or `embedding_version` changes.
