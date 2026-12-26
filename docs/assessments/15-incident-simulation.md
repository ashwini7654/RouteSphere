# Assessment 15 — Logistics Incident Simulation & Agentic Resilience

This document summarizes the simulated logistics and AI incidents, automated evidence, recovery procedures, and preventive controls in `apps/api`.

---

## 1. Simulated Incidents & Evidence

| Incident | Scenario | Automated Verification | Runbook |
| :--- | :--- | :--- | :--- |
| **Incident A (Capstone)** | Duplicate, late, and out-of-order GPS pings (`evt-t3` arrives before `evt-t1`, `evt-t2`) | `GpsRepository` preserves all 3 unique events in history while keeping `evt-t3` as `latestPosition` | [INC-01-gps-and-tracking.md](file:///e:/Assesment/10_RouteSphere/docs/runbooks/INC-01-gps-and-tracking.md) |
| **Incident B** | Notification outage & dispatch queue backlog | 2 failed events queued (`routesphere_dispatch_failed_jobs_depth 2`), then recovered via `/failed-jobs/:id/retry` (`RECOVERED`, depth `0`) | [INC-02-queue-and-notifications.md](file:///e:/Assesment/10_RouteSphere/docs/runbooks/INC-02-queue-and-notifications.md) |
| **Incident C** | LLM provider outage, unsafe write-tool proposal, and end-to-end correlation tracing | Graceful `mock-fallback` with `X-Request-Id` in `aiAuditLogs`, core `/shipments` unaffected, unapproved write tool blocked (`403 USER_APPROVAL_REQUIRED`) | [INC-03-ai-incident-response.md](file:///e:/Assesment/10_RouteSphere/docs/runbooks/INC-03-ai-incident-response.md) |

---

## 2. Preventive Controls

- **Idempotency & Timestamp Ordering:** Enforced at both PostgreSQL schema (`UNIQUE (tenant_id, vehicle_id, event_id)`, conditional `WHERE EXCLUDED.recorded_at >= ...`) and repository layers.
- **Dead-Letter Recovery:** Exhausted event jobs are never dropped silently; operators replay them idempotently after outage containment.
- **AI Kill Switch & Prompt Rollback:** `AI_ENABLED=false` and `PROMPT_VERSION=1.0.0` provide zero-deploy operational containment.
