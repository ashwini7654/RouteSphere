# Assessment 04 — Location, Role & AI Security

This document details RouteSphere's threat model, resource-level authorization matrix, location privacy redaction policy, and AI/agentic security controls in `apps/api`.

---

## 1. Threat Model & Mitigations

| Threat | Mitigation | Implementation |
| :--- | :--- | :--- |
| **Cross-Tenant Data Access** | Mandatory `tenantId` claim in JWT; `assertSameTenant` on direct lookups and tenant filtering on list queries | [location-privacy.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/services/security/location-privacy.ts), [shipments.service.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/modules/shipments/shipments.service.ts) |
| **Driver Lateral Movement** | Drivers scoped to their own `driverId` assignments and assigned vehicles/shipments | [logistics.routes.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/modules/logistics/logistics.routes.ts) |
| **Customer GPS Breadcrumbing Leak** | `sanitizeTrackingEventForRole` strips `lat`, `lng`, `speedKmh`, and `vehicleId` for `CUSTOMER` and `WAREHOUSE_OPERATOR` | [location-privacy.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/services/security/location-privacy.ts) |
| **Prompt & Indirect Injection** | `assertSafeUserPrompt` blocks direct injection; `sanitizeRetrievedContext` strips indirect directives in retrieved text | [security.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/services/ai/security.ts) |
| **Data Exfiltration / PII Leak** | `redactSensitiveText` masks Bearer tokens, API keys, emails, and password literals on AI inputs & outputs | [security.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/services/ai/security.ts) |
| **Unauthorized Tool Execution** | `AI_TOOL_ALLOWLIST` maps each `UserRole` to permitted tools (`AI_TOOL_FORBIDDEN` on violation) | [security.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/services/ai/security.ts) |
| **Unchecked Consequential Actions** | Human-in-the-loop (HITL) `PENDING_APPROVAL` workflow via `/api/v1/ai/proposals` and `/approve` | [ai.routes.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/modules/ai/ai.routes.ts), [ai.service.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/services/ai/ai.service.ts) |
| **API / AI Abuse** | Sliding-window rate limiting on `/api/v1` and `POST /api/v1/ai/assist` (`429 RATE_LIMIT_EXCEEDED`) | [rate-limit.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/middleware/rate-limit.ts) |

---

## 2. Resource-Level Authorization Matrix

| Role | Shipments | Assignments | Tracking Events (GPS) | AI Tools |
| :--- | :--- | :--- | :--- | :--- |
| **`DISPATCHER`** | Full tenant CRUD & status | Full tenant CRUD | Full tenant telemetry | Read + `propose_*` |
| **`FLEET_ADMIN`** | Full tenant CRUD & status | Full tenant CRUD | Full tenant telemetry | Read + `propose_*` |
| **`DRIVER`** | Assigned shipments only | Own assignments only | Assigned vehicle/shipment only | `get_shipment_summary`, `retrieve_sop_docs` |
| **`WAREHOUSE_OPERATOR`** | Tenant staging/handoff updates | Read-only | Location redacted | `get_shipment_summary`, `retrieve_sop_docs` |
| **`CUSTOMER`** | Own `customerEmail` shipments only | None (`[]`) | Location redacted (`lat`/`lng`/`vehicleId` removed) | `get_shipment_summary` only |

---

## 3. Human-in-the-Loop (HITL) Approval Flow

1. An agent or authorized user submits `POST /api/v1/ai/proposals` with `{ actionType, targetId, rationale }`.
2. The proposal is stored with `status: 'PENDING_APPROVAL'` and **does not** mutate the shipment or route.
3. A `DISPATCHER` or `FLEET_ADMIN` in the same tenant reviews and calls `POST /api/v1/ai/proposals/:id/approve` with `{ decision: 'APPROVED' | 'REJECTED' }`.
4. The approval record stores `approvedByUserId` and `approvedAt` before executing the consequential action.
