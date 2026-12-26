# Assessment 02 — Logistics Backend APIs & LLM Orchestration

This document covers the REST API surface, response/error envelopes, RBAC enforcement, and provider-agnostic AI orchestration in `apps/api`.

---

## 1. Setup & Commands

From the repository root (`10_RouteSphere/`):

```bash
# Install workspace dependencies
npm install

# Build shared contracts
npm --workspace=@routesphere/shared run build

# Start Express API in watch mode (http://localhost:4000)
npm run dev:api

# Type-check & run Supertest + Vitest suite
npm --workspace=@routesphere/api run lint
npm --workspace=@routesphere/api run test

# Compile TypeScript build
npm --workspace=@routesphere/api run build
```

---

## 2. API Endpoints (`/api/v1`)

All endpoints return the standard `@routesphere/shared` envelope (`success`, `data` or `error`, `meta` with `requestId` and `timestamp`) and propagate `X-Request-Id`.

| Group | Endpoints | Auth / Roles |
| :--- | :--- | :--- |
| **Health** | `GET /health`, `GET /ready` | Public |
| **Auth** | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me` | Public (`register`, `login`, `refresh`, `logout`) / Bearer JWT (`me`) |
| **Shipments** | `GET /api/v1/shipments` (paginated/filtered), `GET /:id`, `POST /`, `PATCH /:id`, `PATCH /:id/status`, `DELETE /:id` | Bearer JWT + RBAC (`DISPATCHER`, `WAREHOUSE_OPERATOR`, `DRIVER`, `FLEET_ADMIN`) |
| **Vehicles** | `GET /api/v1/vehicles`, `GET /:id`, `POST /`, `PATCH /:id` | Bearer JWT + RBAC |
| **Drivers** | `GET /api/v1/drivers`, `GET /:id`, `POST /` | Bearer JWT + RBAC |
| **Assignments** | `GET /api/v1/assignments`, `POST /`, `PATCH /:id` | Bearer JWT + RBAC |
| **Routes** | `GET /api/v1/routes`, `GET /:id`, `POST /` | Bearer JWT + RBAC |
| **Tracking Events** | `GET /api/v1/tracking-events`, `POST /` | Bearer JWT + RBAC |
| **Delivery Proofs** | `GET /api/v1/delivery-proofs`, `POST /` | Bearer JWT + RBAC |
| **Maintenance** | `GET /api/v1/maintenance`, `POST /`, `PATCH /:id` | Bearer JWT + RBAC |
| **AI Assistant** | `GET /api/v1/ai/status`, `POST /api/v1/ai/assist` | Bearer JWT |

---

## 3. Standard Error Format

Validation failures (`400`), authentication errors (`401`), RBAC denials (`403`), and missing resources (`404`) return:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request body validation failed.",
    "details": [{ "field": "weightKg", "issue": "Weight must be positive." }]
  },
  "meta": {
    "requestId": "req-123",
    "timestamp": "2026-12-27T02:55:00.000Z",
    "version": "v1"
  }
}
```

Stack traces, JWT secrets, and `LLM_API_KEY` are never exposed in responses or structured logs.

---

## 4. Provider-Agnostic AI Boundary & Prompt Versioning

- **Providers (`src/services/ai/providers.ts`):**
  - `OpenAiCompatibleProvider`: Calls `${LLM_BASE_URL}/chat/completions` with `AbortController` timeout (`LLM_TIMEOUT_MS`), `max_tokens` (`LLM_MAX_TOKENS`), and bounded exponential-backoff retries (`LLM_MAX_RETRIES`).
  - `MockLlmProvider`: Deterministic fixture provider used when `AI_ENABLED=false`, `AI_PROVIDER=mock`, or when the live provider fails/times out.
- **Versioned Prompts (`src/services/ai/prompts/logistics-assist.v1.ts`):**
  - Explicit prompt ID and semantic version (`logistics-assist@1.0.0`) returned in every response and recorded in `aiAuditLogs`.
- **Auditability:** `runLogisticsAssist` records `requestId` (correlation ID), `promptVersion`, `provider`, `model`, `mode`, `outcome`, `latencyMs`, `tokenEstimate`, and `userRole` without logging sensitive secrets.
