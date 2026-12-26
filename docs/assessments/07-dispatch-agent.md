# Assessment 07 — Dispatch Event Engine & Stateful Agentic Workflow

This document covers the dispatch shipment state machine, optimistic-lock assignment concurrency control, idempotent event processing with dead-letter recovery, and the stateful delay-recovery agent workflow in `apps/api`.

---

## 1. Dispatch State Machine & Endpoints (`/api/v1/dispatch`)

- **Allowed Transitions (`state-machine.ts`):**
  - `CREATED` $\rightarrow$ `STAGED` | `ASSIGNED` | `CANCELLED`
  - `STAGED` $\rightarrow$ `ASSIGNED` | `IN_TRANSIT` | `CANCELLED`
  - `ASSIGNED` $\rightarrow$ `PICKED_UP` | `IN_TRANSIT` | `DELAYED` | `CANCELLED` | `FAILED`
  - `PICKED_UP` $\rightarrow$ `IN_TRANSIT` | `DELAYED` | `FAILED`
  - `IN_TRANSIT` $\rightarrow$ `DELAYED` | `OUT_FOR_DELIVERY` | `DELIVERED` | `FAILED`
  - `DELAYED` $\rightarrow$ `IN_TRANSIT` | `OUT_FOR_DELIVERY` | `DELIVERED` | `CANCELLED` | `FAILED`
  - `OUT_FOR_DELIVERY` $\rightarrow$ `DELIVERED` | `DELAYED` | `FAILED`
  - Invalid transitions return `409 CONFLICT` (`INVALID_STATE_TRANSITION`).
- **Concurrency & Idempotency:**
  - `POST /api/v1/dispatch/assign`: Enforces `expectedVersion` optimistic locking (`409 OPTIMISTIC_LOCK_CONFLICT`) and prevents double-assignment of active shipments or vehicles.
  - `POST /api/v1/dispatch/scan-delays`: Detects overdue shipments and emits idempotent `SHIPMENT_DELAYED` events.
  - `POST /api/v1/dispatch/events`, `GET /api/v1/dispatch/failed-jobs`, `POST /api/v1/dispatch/failed-jobs/:id/retry`: Deduplicates by `(tenantId, idempotencyKey)`, retries with bounded backoff, and routes exhausted jobs to the failed-jobs queue for controlled recovery.

---

## 2. Stateful Agentic Workflow (`/api/v1/agent`)

```mermaid
flowchart LR
  DETECT_DELAY --> CHECK_NEARBY_VEHICLES
  CHECK_NEARBY_VEHICLES --> VALIDATE_CAPACITY
  VALIDATE_CAPACITY --> PROPOSE_REASSIGNMENT
  PROPOSE_REASSIGNMENT --> AWAIT_HITL_APPROVAL
  AWAIT_HITL_APPROVAL -->|Approved| EXECUTE_REASSIGNMENT
  AWAIT_HITL_APPROVAL -->|Rejected| ESCALATE
  CHECK_NEARBY_VEHICLES -->|None Available| ESCALATE
  VALIDATE_CAPACITY -->|Insufficient| ESCALATE
```

- **Endpoints:** `POST /api/v1/agent/workflows/delay-recovery`, `GET /api/v1/agent/workflows/:runId`, `POST /api/v1/agent/workflows/:runId/approve`.
- **Checkpointing & Bounded Execution:** Each step validates tool arguments with Zod, enforces `DISPATCHER`/`FLEET_ADMIN` permissions, persists `currentNode` and `history`, and halts safely (`FAILED`) if `iterations >= maxIterations`.
- **HITL & Idempotency:** Execution pauses at `AWAIT_HITL_APPROVAL` until a human operator approves, and `EXECUTE_REASSIGNMENT` tracks `(tenantId, idempotencyKey)` so retries never create duplicate assignments.
