# Assessment 11 — Logistics CI/CD & AI Quality Gates

This document describes RouteSphere's GitHub Actions CI/CD pipelines, deterministic AI/agentic quality gates, artifact publishing, secret protection, and deployment workflows.

---

## 1. Main CI Pipeline ([.github/workflows/ci.yml](file:///e:/Assesment/10_RouteSphere/.github/workflows/ci.yml))

Triggered on `push` and `pull_request` to `main` and `dev`:

- **`web`:** Builds `@routesphere/shared`, runs TypeScript `lint`, Vitest (`test`), and Next.js `build`.
- **`api`:** Builds `@routesphere/shared`, runs TypeScript `lint`, Supertest + Vitest (`test`), and TypeScript `build`.
- **`python-services`:** Installs dependencies and runs `pytest -v` for `services/route-service` and `services/tracking-service`.
- **`docker-validate`:** Validates `infra/docker-compose.yml` (`docker compose config -q`) and builds core backend/Python images.
- **`security-scan`:** Runs `npm audit --audit-level=high` and verifies no `.env` files (other than `.env.example`) are tracked in Git.

---

## 2. AI & Agentic Quality Gates ([.github/workflows/ai-evals.yml](file:///e:/Assesment/10_RouteSphere/.github/workflows/ai-evals.yml))

- **Deterministic Gates (`deterministic-ai-gates`):**
  - Runs with `AI_PROVIDER=mock` and `AI_ENABLED=true` so builds never fail due to external LLM rate limits, outages, or missing API keys.
  - **Pass Threshold:** 100% pass required across:
    1. `npm run eval:prompts` (prompt registry integrity & `PROMPT_VERSION=1.0.0` rollback)
    2. `security.test.ts` (prompt injection, indirect instruction sanitization, exfiltration blocking, tool allowlist)
    3. `dispatch-and-agent.test.ts` (stateful agent checkpointing, HITL approval, max-iteration guard)
    4. `integrations-and-mcp.test.ts` (MCP schema/mode/write-approval enforcement)
    5. Python `pytest` suites for AI pipeline deduplication/retries and grounded retrieval.
  - Publishes `eval-results/ai-gate-summary.md` as the `ai-eval-results` workflow artifact.
- **Separately Gated Live Smoke Test (`live-provider-smoke`):**
  - Runs **only** on manual `workflow_dispatch` with `run_live_smoke=true` inside the protected `ai-smoke` environment using `${{ secrets.LLM_API_KEY }}`.

---

## 3. Deployment Pipeline ([.github/workflows/deploy.yml](file:///e:/Assesment/10_RouteSphere/.github/workflows/deploy.yml))

- Triggered on `v*` semantic release tags or manual `workflow_dispatch` (`staging` / `production`).
- Separates `staging` and `production` GitHub Environments with runtime-only secret injection (`DATABASE_URL`, `JWT_SECRET`, `DEPLOY_HOST`).
