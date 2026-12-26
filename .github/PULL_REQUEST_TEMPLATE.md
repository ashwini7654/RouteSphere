## Summary

Describe the change, linked issue (`Closes #...`), and affected RouteSphere services (`apps/web`, `apps/api`, `services/route-service`, `services/tracking-service`, `infra`).

## Change Type

- [ ] Feature (`feat/*`)
- [ ] Bug Fix (`fix/*`)
- [ ] Refactor / Docs / Infra
- [ ] AI / Prompt / Agent / Tool Definition Change

## Verification & Quality Checklist

- [ ] Unit/integration tests added or updated and passing locally
- [ ] Type-checking and linting pass (`npm run lint`)
- [ ] No secrets, credentials, or `.env` files committed
- [ ] Input validation and RBAC/tenant boundaries enforced server-side

## AI / Prompt Change Review (Complete if touching `prompts/`, `agent/`, or `mcp/`)

- [ ] **Behavior:** Prompt/agent version incremented in `registry.json` with owner and change rationale
- [ ] **Security:** Prompt injection, indirect instruction sanitization, and tool allowlists verified
- [ ] **Cost & Latency:** Token budget (`LLM_MAX_TOKENS`) and timeout/retry limits reviewed
- [ ] **Regression Risk:** Reproducible evaluation (`npm run eval:prompts`) passes
- [ ] **Before / After Example:** Documented in the PR description or prompt changelog
- [ ] **Rollback Plan:** Confirmed previous approved version can be restored via `PROMPT_VERSION`
