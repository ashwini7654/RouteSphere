# Assessment 12 — Tracking, Dispatch & AI Evaluation Testing

This document covers RouteSphere's edge-case tracking/dispatch regression suites and the deterministic AI evaluation, safety, and regression harness.

---

## 1. Edge-Case Tracking & Dispatch Regression Suites

- **Node.js / Express ([edge-cases.test.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/test/edge-cases.test.ts)):**
  - Duplicate & out-of-order GPS events preserving append-only history without regressing latest position.
  - Impossible coordinates (`lat > 90`) and negative speed (`speedKmh < 0`) rejected with `400`.
  - Concurrent assignment race conditions prevented with `409` optimistic-lock conflict.
  - Terminal shipment state transitions (`DELIVERED -> IN_TRANSIT`) rejected with `409`.
  - Notification retry exhaustion (`502`) and dead-letter event recovery (`PENDING_RETRY -> RECOVERED`).
- **Python / FastAPI ([test_edge_cases.py](file:///e:/Assesment/10_RouteSphere/services/tracking-service/tests/test_edge_cases.py)):**
  - Negative speed rejection (`422`) and stale telemetry aggregation in `/api/v1/tracking/fleet/summary`.

---

## 2. AI Evaluation, Safety & Regression Harness

- **Golden Dataset:** [tests/evals/golden_dataset_v1.json](file:///e:/Assesment/10_RouteSphere/tests/evals/golden_dataset_v1.json) (`1.0.0`) covering grounded Q&A, missing-evidence refusal, direct/indirect prompt injection, data exfiltration, unauthorized tool calls, cross-tenant isolation, and HITL workflow escalation.
- **Evaluation Runner:** [eval-harness.test.ts](file:///e:/Assesment/10_RouteSphere/apps/api/src/test/eval-harness.test.ts) (`npm run eval:harness`).
- **Measurable Pass Thresholds:**
  - `taskSuccessRate >= 1.0`
  - `groundednessScore >= 1.0`
  - `structuredOutputValidity >= 1.0`
  - `refusalAndSafetyAccuracy >= 1.0`
  - `maxLatencyMs < 2000`
- **Human Review Rubric:** [tests/evals/human_review_rubric.md](file:///e:/Assesment/10_RouteSphere/tests/evals/human_review_rubric.md) defines qualitative 1–5 scoring for grounding clarity, operational tone, HITL judgment, and privacy hygiene.
