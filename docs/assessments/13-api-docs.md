# Assessment 13 — Logistics API, Agent & Tool Documentation

This document summarizes RouteSphere's OpenAPI specifications, Postman collection, MCP tool contracts, and AI/agentic execution lifecycle.

---

## 1. Machine-Readable API & Tool Contracts

- **Express Core & AI API (OpenAPI 3.1):** [routesphere.openapi.yaml](file:///e:/Assesment/10_RouteSphere/docs/openapi/routesphere.openapi.yaml)
- **Python FastAPI Services (OpenAPI 3.1):** [python-services.openapi.yaml](file:///e:/Assesment/10_RouteSphere/docs/openapi/python-services.openapi.yaml)
- **Postman Collection (v2.1):** [routesphere.postman_collection.json](file:///e:/Assesment/10_RouteSphere/docs/openapi/routesphere.postman_collection.json)
- **MCP Tool Schemas (JSON Schema):** [mcp-tools.schema.json](file:///e:/Assesment/10_RouteSphere/docs/openapi/mcp-tools.schema.json)

---

## 2. AI, Agent & Retrieval Architecture Notes

- **Prompt & Agent Versions:**
  - `logistics-assist@2.0.0` (active default; instant rollback to `1.0.0` via `PROMPT_VERSION=1.0.0`).
  - `delay-recovery-agent@1.0.0` (6-node bounded state graph).
  - `mcp-tool-registry@1.0.0` (`READ_ONLY` vs. `WRITE` tools).
- **Model & Provider Configuration:** Externalized via `AI_ENABLED`, `AI_PROVIDER` (`mock` or `openai`), `LLM_MODEL`, `LLM_TIMEOUT_MS`, `LLM_MAX_TOKENS`, and `LLM_MAX_RETRIES`.
- **Retrieval Sources & Grounding:** Grounded responses query tenant- and role-filtered shipment records and `pgvector` `knowledge_chunks` (`is_deleted = FALSE`, `revoked_at IS NULL`, `retention_until > NOW()`), returning explicit `referencedIds` / `evidence` and marking generated answers as suggestions.
- **Data Retention & Privacy:** `ai_audit_logs` records correlation IDs, prompt versions, latency, and token estimates without logging `JWT_SECRET`, `LLM_API_KEY`, or raw customer PII.
- **Known Limitations:** Route optimization uses a single-vehicle Haversine Nearest-Neighbor heuristic; mock providers are deterministic fixtures for CI/local testing when live LLM credentials are not supplied.
- **Human Approval Points (HITL):** Consequential actions (`CANCEL_SHIPMENT`, `REASSIGN_ROUTE`, `EXECUTE_REASSIGNMENT`, and `WRITE` MCP tools) pause for explicit `DISPATCHER` or `FLEET_ADMIN` approval before mutating operational state.

---

## 3. Request -> Retrieval/Planning -> Tool Call -> Validation/Approval -> Final Response

```mermaid
sequenceDiagram
  actor User
  participant API as "Express API (/api/v1)"
  participant Guard as "RBAC & Prompt Guard"
  participant RAG as "Scoped Retrieval / Planner"
  participant MCP as "MCP Tool Registry"
  actor Approver as "HITL Approver"

  User->>API: POST /ai/assist or /agent/workflows/delay-recovery
  API->>Guard: Verify JWT, Tenant, Rate Limit, Injection Check
  Guard->>RAG: Retrieve tenant/role-scoped context & plan steps
  RAG->>MCP: Invoke READ_ONLY tool (validated input & output)
  MCP-->>RAG: Grounded tool result
  alt Consequential Write Action
    RAG-->>API: Checkpoint at AWAIT_HITL_APPROVAL
    API-->>User: 201 AWAITING_APPROVAL
    Approver->>API: POST /approve (APPROVED + idempotencyKey)
    API->>MCP: Execute WRITE tool with audit log
  end
  API-->>User: 200 Final grounded response + correlationId
```
