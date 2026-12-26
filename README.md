# RouteSphere

**Fleet, Shipment, Dispatch & Real-Time Delivery Tracking Platform**

RouteSphere is a modular monorepo for managing shipments, vehicles, drivers, warehouses, route optimization, real-time GPS tracking, ETA calculation, proof of delivery, maintenance, notifications, and AI-assisted logistics workflows.

---

## Repository Structure

```text
10_RouteSphere/
├── apps/
│   ├── api/                 # Express + TypeScript core business API
│   └── web/                 # Next.js (App Router) + TypeScript + Tailwind CSS frontend
├── packages/
│   └── shared/              # Shared TypeScript types, API envelopes, and UserRole enum
├── services/
│   ├── route-service/       # FastAPI service for route optimization & AI data pipelines
│   └── tracking-service/    # FastAPI service for GPS ingestion, position projection & ETAs
├── docs/
│   ├── architecture/        # Service boundaries & architecture decisions
│   ├── openapi/             # OpenAPI specifications
│   └── runbooks/            # Operational & incident runbooks
├── infra/
│   └── .env.example         # Safe environment variable template (no real secrets)
└── tests/
    ├── e2e/                 # End-to-end tests
    └── evals/               # AI evaluation datasets & harnesses
```

---

## Prerequisites

- **Node.js** `>= 20.0.0` and **npm** `>= 10.0.0`
- **Python** `>= 3.11` (with `venv` and `pip`)
- **PostgreSQL** `>= 16` with the `pgvector` extension
- **Redis** `>= 7`

---

## Local Setup

### 1. Configure Environment Variables

Copy the environment template and fill in local values (never commit `.env` files):

```bash
cp infra/.env.example .env
```

> By default, `infra/.env.example` sets `AI_PROVIDER=mock` and `LLM_MODEL=mock-model` so the platform can run deterministically without external LLM credentials.

### 2. Install Node.js Workspaces

From the repository root:

```bash
npm install
npm run build
```

### 3. Set Up Python Services

Each FastAPI service has its own isolated dependencies:

**Route Service (`http://localhost:8001`):**
```bash
cd services/route-service
python -m venv .venv
# Windows (PowerShell): .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8001
```

**Tracking Service (`http://localhost:8002`):**
```bash
cd services/tracking-service
python -m venv .venv
# Windows (PowerShell): .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8002
```

### 4. Start the Node.js Applications

From the repository root (in separate terminals):

```bash
# Core Express API (http://localhost:4000)
npm run dev:api

# Next.js Frontend (http://localhost:3000)
npm run dev:web
```

---

## Health & Readiness Endpoints

| Service | Endpoint | Purpose |
| :--- | :--- | :--- |
| `apps/api` | `GET http://localhost:4000/health` | Liveness check |
| `apps/api` | `GET http://localhost:4000/ready` | Readiness check |
| `services/route-service` | `GET http://localhost:8001/health` | Liveness check |
| `services/tracking-service` | `GET http://localhost:8002/health` | Liveness check |

---

## Root Workspace Scripts

- `npm run dev:web` — Start Next.js development server
- `npm run dev:api` — Start Express API in watch mode
- `npm run build` — Build `@routesphere/shared`, `@routesphere/api`, and `@routesphere/web`
- `npm run lint` — Run type-checking / linting across Node workspaces
- `npm run test` — Run tests across Node workspaces
- `npm run eval:prompts` — Verify versioned prompt registry and rollback
- `npm run eval:harness` — Run deterministic AI evaluation, safety, and regression harness

---

## Assessment 01–15 Documentation & Runbooks

| Assessment | Scope | Documentation |
| :--- | :--- | :--- |
| **Architecture** | Service boundaries & data ownership | [service-boundaries.md](file:///e:/Assesment/10_RouteSphere/docs/architecture/service-boundaries.md) |
| **01 — Frontend** | Next.js App Router, role views & AI Assistant | [01-frontend.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/01-frontend.md) |
| **02 — Backend APIs** | Express `/api/v1` REST APIs & LLM boundary | [02-backend-api.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/02-backend-api.md) |
| **03 — Database** | PostgreSQL + `pgvector` schema, seeds & RAG | [03-database.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/03-database.md) |
| **04 — Security** | Tenant/role/location privacy & AI security | [04-security.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/04-security.md) |
| **05 — Route Optimization** | FastAPI CVRPTW heuristic & AI knowledge pipeline | [05-route-optimization.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/05-route-optimization.md) |
| **06 — Tracking Service** | FastAPI GPS/ETA engine & grounded AI retrieval | [06-tracking-service.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/06-tracking-service.md) |
| **07 — Dispatch & Agent** | State machine, DLQ & stateful agent workflow | [07-dispatch-agent.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/07-dispatch-agent.md) |
| **08 — Integrations & MCP** | Maps, notifications, labels, HMAC webhooks & MCP | [08-integrations-mcp.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/08-integrations-mcp.md) |
| **09 — Docker Stack** | Multi-stage non-root Dockerfiles & Compose | [09-docker.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/09-docker.md) |
| **10 — Git Collaboration** | PR/Issue templates, `CODEOWNERS` & prompt versions | [10-git-collaboration.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/10-git-collaboration.md) |
| **11 — CI/CD** | GitHub Actions CI, AI quality gates & deploy | [11-cicd.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/11-cicd.md) |
| **12 — Testing & Evals** | Edge-case suites & golden dataset eval harness | [12-testing-evals.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/12-testing-evals.md) |
| **13 — API Docs** | OpenAPI 3.1, Postman, MCP schemas & sequence | [13-api-docs.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/13-api-docs.md) |
| **14 — Deployment** | Nginx TLS, backup/restore, Prometheus & alerts | [14-deployment-observability.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/14-deployment-observability.md) |
| **15 — Incident Simulation** | Capstone GPS/queue/AI incident simulations | [15-incident-simulation.md](file:///e:/Assesment/10_RouteSphere/docs/assessments/15-incident-simulation.md) |

### Incident Runbooks

- [INC-01 — GPS & Tracking](file:///e:/Assesment/10_RouteSphere/docs/runbooks/INC-01-gps-and-tracking.md)
- [INC-02 — Queue & Notifications](file:///e:/Assesment/10_RouteSphere/docs/runbooks/INC-02-queue-and-notifications.md)
- [INC-03 — AI Incident Response](file:///e:/Assesment/10_RouteSphere/docs/runbooks/INC-03-ai-incident-response.md)
