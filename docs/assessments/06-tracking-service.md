# Assessment 06 — FastAPI Tracking, ETA & Grounded AI Service

This document covers the real-time GPS tracking endpoints, out-of-order projection rules, ETA calculation assumptions, and the dependency-injected AI model/retrieval extension in `services/tracking-service`.

---

## 1. Setup & Commands

```bash
cd services/tracking-service

# Install dependencies (if not already installed)
pip install -r requirements.txt

# Start FastAPI service (http://localhost:8002)
uvicorn app.main:app --reload --port 8002

# Run pytest suite
pytest -v
```

---

## 2. Tracking & ETA Endpoints

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/health` | `GET` | Liveness check |
| `/ready` | `GET` | Readiness check (`tracker`, `ai`) |
| `/api/v1/tracking/events` | `POST` | Ingest GPS telemetry (`lat`, `lng`, `speed_kmh`, `recorded_at`, `event_id` idempotency) |
| `/api/v1/tracking/vehicles/{vehicle_id}/latest` | `GET` | Latest trustworthy position projection |
| `/api/v1/tracking/shipments/{shipment_id}/eta` | `GET` | Haversine-based ETA & confidence (`HIGH`/`MEDIUM`/`LOW`) |
| `/api/v1/tracking/fleet/summary` | `GET` | Fleet-wide active, delayed, average speed, and stale telemetry counts |

### Out-of-Order & Duplicate GPS Projection Rules

1. **Idempotency:** `(tenant_id, vehicle_id, event_id)` is checked before appending; duplicate deliveries return `deduplicated: true` without mutating history or projections.
2. **Out-of-Order Preservation:** Late-arriving events with `recorded_at < latest_position.recorded_at` are appended to `events` history (`projection_updated: false`) so historical telemetry is preserved without regressing the vehicle's current position.
3. **ETA Assumptions:** Uses Haversine distance from the vehicle's latest position to destination coordinates with a 35 km/h fallback when speed drops below 15 km/h (`DELAYED`, `LOW` confidence when speed < 20 km/h).

---

## 3. AI Model & Retrieval Extension (`/api/v1/ai`)

- **Endpoints:** `POST /api/v1/ai/query`, `POST /api/v1/ai/explain-anomaly`, `GET /api/v1/ai/metrics`.
- **Dependency Injection:** `BaseRetriever` (`InMemoryScopedRetriever`) and `BaseModelProvider` (`MockModelProvider`) are injected via FastAPI `Depends(get_ai_service)`.
- **Tenant & Role Filtering:** `InMemoryScopedRetriever` excludes records from other tenants, unauthorized roles, deleted records, and revoked records.
- **Resilience & Observability:** Enforces `asyncio.Semaphore(4)` bounded concurrency, request timeouts (`asyncio.wait_for`), bounded exponential-backoff retries, per-tenant/role rate limiting (`429`), graceful fallback to `mock-fallback` on provider failure, and tracks `total_requests`, `fallback_count`, `total_tokens_estimated`, and `avg_latency_ms` without logging secrets.
- **Responsible Output:** Every response includes `is_generated_suggestion: true`, a verification disclaimer, `confidence`, and `evidence` references.
