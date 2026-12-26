# INC-01 — Incorrect GPS Position, Delayed Tracking & Route Failure

## Symptoms & Detection
- **Symptoms:** Vehicle marker jumps backward on map, stale ETA projections, or `/api/v1/routes/optimize` returning `422`/`504`.
- **Detection Metrics:** `stale_telemetry_count` in `GET /api/v1/tracking/fleet/summary`, `routesphere_http_errors_total` in `/metrics`, and `X-Request-Id` logs.

## Root Cause Analysis (RCA)
1. **Out-of-Order GPS Pings:** Cellular dead zones cause older device pings (`recorded_at` earlier) to arrive after newer pings. If projected naively on arrival time, `vehicle_latest_positions` regresses.
2. **Duplicate Retries:** Device/network retries re-send identical `event_id` payloads.

## Containment & Remediation
1. **Verify Projection Invariant:** Confirm `vehicle_latest_positions` conditional upsert (`WHERE EXCLUDED.recorded_at >= vehicle_latest_positions.recorded_at`) and `UNIQUE (tenant_id, vehicle_id, event_id)` constraint are active.
2. **Route Fallback:** If `route-service` is degraded, dispatchers continue manual stop sequencing in `apps/api` without blocking shipment state transitions.

## Preventive Controls
- Automated regression tests in [incident-simulation.test.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/test/incident-simulation.test.ts) and [test_tracking_and_ai.py](file:///e:/Assesment/10_RouteSphere/services/tracking-service/tests/test_tracking_and_ai.py).
