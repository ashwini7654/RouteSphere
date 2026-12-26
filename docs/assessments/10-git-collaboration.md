# Assessment 10 — Git Collaboration & Versioned AI Artifacts

This document covers RouteSphere's Git branching strategy, PR/issue workflows, `CODEOWNERS` governance, semantic release tagging, and versioned prompt/agent rollback procedures.

---

## 1. Branch Strategy & Protection Rules

- **`main`:** Production-ready branch. Protected: requires PR approval, passing CI checks (`lint`, `test`, `eval:prompts`, `build`), and linear/clean commit history. Direct pushes are blocked.
- **`dev`:** Integration branch for completed feature work before release cut.
- **`feat/<scope>-<short-name>` / `fix/<scope>-<short-name>`:** Short-lived feature and bugfix branches branched from `dev` (or `main` for hotfixes).
- **Semantic Release Tagging:** Releases are tagged with semantic versions (e.g., `v1.0.0`, `v1.1.0`) with release notes summarizing schema, API, and prompt/agent version changes.

---

## 2. Pull Request, Issue & `CODEOWNERS` Governance

- **PR Template:** [.github/PULL_REQUEST_TEMPLATE.md](file:///e:/Assesment/10_RouteSphere/.github/PULL_REQUEST_TEMPLATE.md) includes standard code/security checks plus a dedicated **AI / Prompt Change Review** checklist (behavior, security, cost/latency, regression risk, before/after examples, and rollback plan).
- **Issue Templates:** [.github/ISSUE_TEMPLATE/bug_report.md](file:///e:/Assesment/10_RouteSphere/.github/ISSUE_TEMPLATE/bug_report.md) and [.github/ISSUE_TEMPLATE/feature_request.md](file:///e:/Assesment/10_RouteSphere/.github/ISSUE_TEMPLATE/feature_request.md).
- **Code Ownership:** [CODEOWNERS](file:///e:/Assesment/10_RouteSphere/CODEOWNERS) enforces mandatory AI & security reviewer sign-off for `apps/api/src/services/ai/`, `apps/api/src/services/agent/`, `apps/api/src/services/mcp/`, `services/tracking-service/app/ai/`, and `services/route-service/app/pipeline/`.

---

## 3. Versioned Prompts & Rollback Procedure

- **Registry:** [registry.json](file:///e:/Assesment/10_RouteSphere/apps/api/src/services/ai/prompts/registry.json) tracks every prompt, agent graph, and tool registry version with its owner, change rationale, status (`approved` / `deprecated`), and file path, separated from secrets.
- **Before / After Example (`logistics-assist` `v1.0.0` $\rightarrow$ `v2.0.0`):**
  - `v1.0.0`: Basic grounded summary prompt returning `{ answer, confidence, referencedIds }`.
  - `v2.0.0`: Adds explicit refusal instruction when evidence is missing and restricts recommendations to caller-authorized actions.
- **Reproducible Evaluation:**
  ```bash
  npm run eval:prompts
  ```
- **Instant Rollback:** Set `PROMPT_VERSION=1.0.0` in the runtime environment to roll back immediately without a code revert.
