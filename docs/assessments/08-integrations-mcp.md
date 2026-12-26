# Assessment 08 — Logistics Integrations & MCP Tool Calling

This document covers the external logistics integration adapters, webhook HMAC-SHA256 verification, and the MCP-compatible tool registry in `apps/api`.

---

## 1. Integration Adapters (`/api/v1/integrations`)

| Endpoint | Adapter | Resilience & Security Controls |
| :--- | :--- | :--- |
| `POST /api/v1/integrations/geocode` | Maps / Geocoding Sandbox | Handles `429 PROVIDER_RATE_LIMITED` and `504 PROVIDER_TIMEOUT` |
| `POST /api/v1/integrations/notifications/send` | Notification Mock (`EMAIL`, `SMS`, `WEBHOOK`) | Bounded exponential-backoff retries |
| `POST /api/v1/integrations/labels` | Shipping Label Mock | Idempotent by `(tenantId, idempotencyKey)` |
| `POST /api/v1/integrations/webhooks/carrier` | Carrier Webhook | `X-Carrier-Signature` HMAC-SHA256 (`timingSafeEqual`) + replay deduplication |

---

## 2. MCP Tool Registry & Safety Controls (`/api/v1/mcp`)

- **Discovery:** `GET /api/v1/mcp/tools` returns tool names, descriptions, JSON Schemas, `mode` (`READ_ONLY` vs `WRITE`), `allowedRoles`, `timeoutMs`, and `compensatingAction`.
- **Execution:** `POST /api/v1/mcp/tools/call` enforces:
  1. **Role Authorization:** Rejects unauthorized roles (`403 MCP_TOOL_FORBIDDEN`).
  2. **Write-Tool Guard:** Write tools (`send_customer_notification`, `generate_shipping_label`) require `userApproved: true` (`403 USER_APPROVAL_REQUIRED`) and `idempotencyKey` (`400 IDEMPOTENCY_KEY_REQUIRED`), and log `mcpAuditLogs` with a `compensatingAction` (`VOID_SHIPPING_LABEL` / `LOG_NOTIFICATION_FAILURE_OR_FALLBACK_CHANNEL`).
  3. **Argument & Output Validation:** Blocks arbitrary URLs (`http://`, `https://`), SQL statements, and shell expressions (`400 UNSAFE_TOOL_ARGUMENT`), and validates both inputs and outputs with Zod before returning to the caller/model.
