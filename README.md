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
