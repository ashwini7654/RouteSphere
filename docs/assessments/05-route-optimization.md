# Assessment 05 — Python Route Optimization & AI Knowledge Pipeline

This document covers the FastAPI route optimization engine, heuristic trade-offs, benchmark results, and reproducible AI knowledge ingestion pipeline in `services/route-service`.

---

## 1. Setup & Commands

```bash
cd services/route-service

# Install dependencies (if not already installed)
pip install -r requirements.txt

# Start FastAPI service (http://localhost:8001)
uvicorn app.main:app --reload --port 8001

# Run pytest suite & benchmark
pytest -v
```

---

## 2. Route Optimization (`POST /api/v1/routes/optimize`)

### Sample Input

```json
{
  "vehicle_id": "VEH-204",
  "capacity_kg": 1000,
  "average_speed_kmh": 50,
  "departure_min": 480,
  "depot": { "lat": 37.8044, "lng": -122.2712, "name": "WH-NORTH-01" },
  "stops": [
    { "stop_id": "STP-NEAR", "lat": 37.81, "lng": -122.265, "demand_kg": 400, "window_start_min": 480, "window_end_min": 600 }
  ]
}
```

### Algorithm & Limitations

- **Algorithm:** Greedy Nearest-Neighbor with capacity and time-window feasibility checks (`nearest-neighbor-cvrptw-heuristic`).
- **Limitations:**
  1. Greedy nearest-neighbor finds a fast feasible route ($O(N^2)$) but is not guaranteed to be globally optimal across all permutations.
  2. Uses Haversine great-circle distance and a constant `average_speed_kmh` rather than live road-network graphs or traffic matrices.
  3. Optimizes a single vehicle per request; multi-vehicle fleet balancing requires a full VRP solver (e.g., OR-Tools).
- **Benchmark:** Sequencing 40 stops completes in under 200 ms end-to-end in `test_route_optimization_benchmark_40_stops`.

---

## 3. AI Data & Knowledge Pipeline (`POST /api/v1/pipeline/ingest`)

- **Sample Dataset & Provenance:** [sample_logistics_docs_v1.json](file:///e:/Assesment/10_RouteSphere/services/route-service/data/sample_logistics_docs_v1.json) (`dataset_version: "1.0.0"`, synthetic RouteSphere SOPs including intentional duplicate, empty, and malformed records).
- **Transformation Steps:**
  1. **Typed Validation (`RawLogisticsDocument`):** Rejects malformed records cleanly into `skipped_malformed`.
  2. **Normalization:** Collapses whitespace and skips empty content.
  3. **Deduplication:** Computes SHA-256 `content_hash` over `(tenant_id, normalized_content)` and skips duplicates (`skipped_duplicates`).
  4. **Chunking & Embeddings:** Splits text into sentence-aligned chunks (`max_chars=220`) and generates deterministic 1536-dim unit-normalized vectors (`mock-py-embed-v1`).
  5. **Batching, Retries & Checkpointing:** Processes in configurable batches with bounded exponential-backoff retries for transient throttling and `checkpoint_id` tracking so resumed runs skip already-committed documents (`skipped_checkpointed`).
