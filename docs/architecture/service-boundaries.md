# RouteSphere Service Boundaries & Data Ownership

This document defines the authoritative service boundaries and data-entity ownership across the RouteSphere monorepo. Every business entity has **one** authoritative owner (single source of truth) so business state is never duplicated or silently diverged across `apps/api`, `services/route-service`, and `services/tracking-service`.

---

## 1. Service Responsibilities

| Component | Runtime / Stack | Primary Responsibility |
| :--- | :--- | :--- |
| **`apps/web`** | Next.js (App Router), TypeScript, Tailwind CSS | Presentation layer for dispatchers, drivers, warehouse operators, customers, and fleet admins. Enforces no authoritative business rules client-side. |
| **`apps/api`** | Node.js, Express, TypeScript | **Core Business API & System of Record.** Owns identity, RBAC, shipments, fleet, drivers, warehouses, dispatch state machine, delivery proofs, maintenance, notifications, and AI orchestration/approval gates. |
| **`services/route-service`** | Python 3, FastAPI, Pydantic | **Route Optimization & AI Data/Retrieval Service.** Computes vehicle-constrained stop sequences, distance/time matrices, and runs the reproducible AI ingestion/chunking/embedding pipeline. |
| **`services/tracking-service`** | Python 3, FastAPI, Pydantic | **Telemetry & ETA Service.** Ingests GPS events, validates coordinates/ordering, maintains latest-position projections, computes ETAs, and produces aggregated fleet telemetry. |
| **`packages/shared`** | TypeScript | Shared API response/error envelopes, `UserRole` enum, and cross-package contracts consumed by `apps/web` and `apps/api`. |

---

## 2. Authoritative Data Ownership Matrix

| Data Entity | Authoritative Owner | Storage | Access Pattern for Other Services |
| :--- | :--- | :--- | :--- |
| **Users, Roles, Sessions, Refresh Tokens** | `apps/api` | PostgreSQL | `apps/api` issues/verifies JWTs; downstream services trust verified caller context or service-to-service scopes. |
| **Shipments, Stops, Status Transitions** | `apps/api` | PostgreSQL | `route-service` and `tracking-service` receive only the minimal shipment/stop IDs, coordinates, and time windows needed for computation. |
| **Vehicles, Drivers, Warehouses** | `apps/api` | PostgreSQL | `route-service` reads capacity/shift constraints via request payload or read-only API; never mutates fleet records. |
| **Dispatch Assignments** | `apps/api` | PostgreSQL | Authoritative state machine lives in `apps/api`. `tracking-service` may reference `assignment_id` / `shipment_id` as foreign keys/correlation IDs only. |
| **Delivery Proofs & Maintenance Records** | `apps/api` | PostgreSQL + Object Storage | Owned exclusively by `apps/api`. |
| **Notifications & Retry Outbox** | `apps/api` | PostgreSQL + Redis (BullMQ) | `tracking-service` emits delay/arrival events; `apps/api` owns notification templates, delivery, and retry state. |
| **Route Plans & Optimization Runs** | `services/route-service` (compute) → `apps/api` (persist approved plan) | PostgreSQL | `route-service` computes candidate sequences statelessly (or stores run diagnostics/benchmarks); `apps/api` persists the committed `RoutePlan` tied to a dispatch. |
| **Knowledge Documents & Vector Embeddings** | `services/route-service` (pipeline) / `apps/api` (RBAC metadata) | PostgreSQL (`pgvector`) | `route-service` runs chunking/embedding; retrieval queries must enforce tenant and `UserRole` access scopes owned by `apps/api`. |
| **Raw GPS Events (`gps_events`)** | `services/tracking-service` | PostgreSQL (append-only) | `tracking-service` owns raw telemetry ingestion, deduplication, and out-of-order event retention. |
| **Latest Position Projection & ETAs** | `services/tracking-service` | PostgreSQL + Redis | `apps/api` and `apps/web` query `tracking-service` (or subscribe to Redis/stream updates) for live vehicle position and ETA; `apps/api` does not store a competing GPS table. |
| **AI Audit Logs & Human-Approval Records** | `apps/api` | PostgreSQL | All consequential agent/tool actions require `apps/api` authorization and approval logging. |

---

## 3. Cross-Service Rules & Invariants

1. **No Duplicate Authoritative Tables:** `route-service` and `tracking-service` must never maintain their own copies of `users`, `shipments`, `vehicles`, or `drivers`. They receive scoped inputs via validated API contracts or read-only views.
2. **Eventual Consistency for Telemetry:** GPS updates may arrive late, out of order, or more than once. `tracking-service` preserves the full append-only `gps_events` history with idempotency keys while computing `latest_position` using event timestamps (not arrival time).
3. **Graceful Degradation:** If `route-service` or the AI/LLM provider is unavailable, `apps/api` continues to serve core shipment, dispatch, and manual route assignment workflows.
4. **Server-Side Enforcement:** `apps/web` never enforces business rules or RBAC independently; all authorization, state transitions, and input validation are enforced by `apps/api` and the respective backend services.
