# INC-02 — Dispatch Queue Backlog & Notification Outage

## Symptoms & Detection
- **Symptoms:** Customer/driver delay alerts not delivered; `DispatchFailedJobsBacklog` alert fires.
- **Detection Metrics:** `routesphere_dispatch_failed_jobs_depth > 10` in `GET /metrics` and `GET /api/v1/dispatch/failed-jobs`.

## Root Cause Analysis (RCA)
- Downstream SMS/email provider outage or rate-limiting exhausts bounded retries in `processDispatchEvent` / `sendNotification`, routing events to the dead-letter `failedJobs` queue instead of dropping them silently.

## Containment & Remediation
1. **Inspect Backlog:** Call `GET /api/v1/dispatch/failed-jobs` to inspect `attempts` and `lastError`.
2. **Verify Provider Recovery:** Confirm notification/webhook adapter health.
3. **Controlled Replay:** Trigger `POST /api/v1/dispatch/failed-jobs/:id/retry` for each `PENDING_RETRY` job (idempotent by `idempotencyKey`).
4. **Confirm Zero Backlog:** Verify `routesphere_dispatch_failed_jobs_depth` returns to `0`.

## Preventive Controls
- Idempotency keys prevent duplicate customer notifications during replay; tested in [incident-simulation.test.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/test/incident-simulation.test.ts).
