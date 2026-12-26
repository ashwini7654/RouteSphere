# Assessment 14 — Production Deployment & AI Observability

This document covers RouteSphere's production-like HTTPS reverse proxy, internal database isolation, backup/restore automation, Prometheus metrics, and AI operational controls.

---

## 1. HTTPS / TLS & Network Hardening

- **Reverse Proxy ([infra/nginx/nginx.conf](file:///e:/Assesment/10_RouteSphere/infra/nginx/nginx.conf)):**
  - Redirects HTTP (`:80`) to HTTPS (`:443`) using TLS 1.2/1.3 certificates mounted at runtime.
  - Enforces security headers (`Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) and per-IP rate limiting (`api_limit`, `ai_limit`).
  - Routes `/` $\rightarrow$ `web:3000`, `/api/` $\rightarrow$ `api:4000`, `/route/` $\rightarrow$ `route-service:8001`, `/tracking/` $\rightarrow$ `tracking-service:8002`.
- **Production Overlay ([infra/docker-compose.prod.yml](file:///e:/Assesment/10_RouteSphere/infra/docker-compose.prod.yml)):**
  - Resets host port bindings (`ports: !reset []`) for `postgres` and `redis` so data stores are reachable only on the internal `data` Docker network.

---

## 2. Secret & Key Management

- All secrets (`DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `LLM_API_KEY`, `WEBHOOK_SECRET`, TLS keys) are injected at runtime via environment variables or secret mounts—never baked into Docker images or committed to Git.
- Map/LLM keys remain strictly server-side in `api`, `route-service`, and `tracking-service` and are never exposed to `apps/web`.

---

## 3. Database Backup & Restore Automation

- **Backup ([infra/scripts/backup-db.ps1](file:///e:/Assesment/10_RouteSphere/infra/scripts/backup-db.ps1)):** Runs `pg_dump` to a timestamped SQL file and prunes backups older than `RetentionDays` (default 7).
- **Restore ([infra/scripts/restore-db.ps1](file:///e:/Assesment/10_RouteSphere/infra/scripts/restore-db.ps1)):** Validates backup file existence, supports `-DryRun`, and restores via `psql`.

---

## 4. AI Observability, Feature Flags & Rollback

- **Prometheus Endpoint (`GET /metrics`):** Exposes `routesphere_http_requests_total`, `routesphere_http_errors_total`, `routesphere_http_request_duration_ms_bucket`, `routesphere_ai_requests_total`, `routesphere_ai_fallbacks_total`, `routesphere_ai_tokens_total`, `routesphere_ai_latency_ms_sum`, `routesphere_mcp_tool_calls_total`, and `routesphere_dispatch_failed_jobs_depth` without logging sensitive prompt text or secrets.
- **Scrape & Alert Configs:** [prometheus.yml](file:///e:/Assesment/10_RouteSphere/infra/monitoring/prometheus.yml) and [alerts.yml](file:///e:/Assesment/10_RouteSphere/infra/monitoring/alerts.yml) alert on:
  - `HighApiErrorRate` (> 5% 5xx)
  - `ElevatedAiLatency` (> 2000ms average)
  - `FrequentAiFallbackRate` (> 20% fallbacks)
  - `AiTokenBudgetThresholdExceeded` (> 500k tokens/hour)
  - `DispatchFailedJobsBacklog` (> 10 pending jobs)
- **Feature Flags & Rollback:**
  - Set `AI_ENABLED=false` (and `NEXT_PUBLIC_AI_ENABLED=false`) to disable AI features immediately while keeping core logistics workflows active.
  - Set `PROMPT_VERSION=1.0.0` to roll back the assistant prompt without redeploying code.
