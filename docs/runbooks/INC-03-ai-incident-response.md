# INC-03 — AI Provider Outage, Prompt Regression & Cost Spike

## Symptoms & Detection
- **Symptoms:** `FrequentAiFallbackRate` (> 20%), `ElevatedAiLatency` (> 2000ms), `AiTokenBudgetThresholdExceeded`, or unsafe tool proposal attempts.
- **Detection Metrics:** `routesphere_ai_fallbacks_total`, `routesphere_ai_tokens_total`, `routesphere_mcp_tool_calls_total{outcome="DENIED"}`, and `aiAuditLogs` correlated by `X-Request-Id`.

## Containment & Remediation
1. **LLM Provider Outage:** Verify automatic `mock-fallback` is active; core logistics APIs (`/shipments`, `/dispatch`, `/tracking-events`) remain 100% operational.
2. **Kill Switch for Cost Spike / Runaway Tools:** Set `AI_ENABLED=false` (and `NEXT_PUBLIC_AI_ENABLED=false`) to disable live LLM calls immediately.
3. **Prompt Regression:** Roll back instantly by setting `PROMPT_VERSION=1.0.0` in runtime config without a code deploy.
4. **Unsafe Tool Proposal:** Inspect `mcpAuditLogs` / `aiApprovalProposals` by `correlationId`, reject pending proposals via `/api/v1/ai/proposals/:id/approve` (`REJECTED`), and confirm no write side effects occurred.

## Preventive Controls
- `npm run eval:prompts`, `npm run eval:harness`, and [incident-simulation.test.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/test/incident-simulation.test.ts).
