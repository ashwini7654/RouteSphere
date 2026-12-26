import json
import time
from pathlib import Path
import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_and_ready() -> None:
    health = client.get("/health", headers={"X-Request-Id": "req-py-01"})
    assert health.status_code == 200
    assert health.headers["x-request-id"] == "req-py-01"
    assert health.json()["status"] == "ok"

    ready = client.get("/ready")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"


def test_route_optimization_capacity_and_time_windows() -> None:
    payload = {
        "vehicle_id": "VEH-204",
        "capacity_kg": 1000,
        "average_speed_kmh": 50,
        "departure_min": 480,
        "depot": {"lat": 37.8044, "lng": -122.2712, "name": "WH-NORTH-01"},
        "stops": [
            {
                "stop_id": "STP-NEAR",
                "lat": 37.8100,
                "lng": -122.2650,
                "demand_kg": 400,
                "window_start_min": 480,
                "window_end_min": 600,
            },
            {
                "stop_id": "STP-SF",
                "lat": 37.7749,
                "lng": -122.4194,
                "demand_kg": 500,
                "window_start_min": 480,
                "window_end_min": 700,
            },
            {
                "stop_id": "STP-OVERWEIGHT",
                "lat": 37.7600,
                "lng": -122.4100,
                "demand_kg": 1200,
                "window_start_min": 480,
                "window_end_min": 700,
            },
            {
                "stop_id": "STP-LATE-WINDOW",
                "lat": 37.7700,
                "lng": -122.4300,
                "demand_kg": 50,
                "window_start_min": 480,
                "window_end_min": 485,
            },
        ],
    }

    res = client.post("/api/v1/routes/optimize", json=payload)
    assert res.status_code == 200
    body = res.json()

    ordered_ids = [s["stop_id"] for s in body["ordered_stops"]]
    assert ordered_ids == ["STP-NEAR", "STP-SF"]
    assert body["capacity_utilization_pct"] == 90.0
    assert body["total_distance_km"] > 0

    unassigned = {u["stop_id"]: u["reason"] for u in body["unassigned_stops"]}
    assert unassigned["STP-OVERWEIGHT"] == "EXCEEDS_VEHICLE_CAPACITY"
    assert unassigned["STP-LATE-WINDOW"] == "MISSES_DELIVERY_WINDOW"


def test_route_optimization_rejects_invalid_inputs() -> None:
    bad_payload = {
        "vehicle_id": "VEH-204",
        "capacity_kg": -100,
        "depot": {"lat": 120.0, "lng": -122.2},
        "stops": [
            {
                "stop_id": "STP-BAD",
                "lat": 37.77,
                "lng": -122.41,
                "demand_kg": 10,
                "window_start_min": 500,
                "window_end_min": 400,
            }
        ],
    }

    res = client.post("/api/v1/routes/optimize", json=bad_payload)
    assert res.status_code == 422


@pytest.mark.anyio
async def test_pipeline_dedup_malformed_and_resumable_retries() -> None:
    dataset_path = (
        Path(__file__).resolve().parent.parent / "data" / "sample_logistics_docs_v1.json"
    )
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as ac:
        # First run: DOC-001 experiences transient throttle (retried & succeeds),
        # DOC-002 permanently fails so checkpoint retains DOC-001 only.
        res1 = await ac.post(
            "/api/v1/pipeline/ingest",
            json={
                "dataset_version": dataset["dataset_version"],
                "records": dataset["records"],
                "checkpoint_id": "ckpt-test-run-1",
                "max_retries": 2,
                "simulate_fail_once_ids": ["DOC-001"],
                "simulate_permanent_fail_ids": ["DOC-002"],
            },
        )
        assert res1.status_code == 200
        s1 = res1.json()
        assert s1["processed_documents"] == 1
        assert s1["skipped_malformed"] == 2
        assert s1["skipped_duplicates"] == 1
        assert s1["failed_records"] == 1
        assert s1["retries_executed"] >= 1

        # Second run (resume same checkpoint without permanent failure):
        # DOC-001 is skipped via checkpoint, DOC-002 succeeds!
        res2 = await ac.post(
            "/api/v1/pipeline/ingest",
            json={
                "dataset_version": dataset["dataset_version"],
                "records": dataset["records"],
                "checkpoint_id": "ckpt-test-run-1",
                "max_retries": 2,
            },
        )
        assert res2.status_code == 200
        s2 = res2.json()
        assert s2["skipped_checkpointed"] == 1
        assert s2["processed_documents"] == 1
        assert s2["failed_records"] == 0


def test_route_optimization_benchmark_40_stops() -> None:
    stops = [
        {
            "stop_id": f"STP-{i:03d}",
            "lat": 37.70 + (i % 10) * 0.015,
            "lng": -122.45 + (i // 10) * 0.02,
            "demand_kg": 50.0,
            "window_start_min": 0,
            "window_end_min": 1440,
            "service_time_min": 5,
        }
        for i in range(40)
    ]

    started = time.perf_counter()
    res = client.post(
        "/api/v1/routes/optimize",
        json={
            "vehicle_id": "VEH-BENCH",
            "capacity_kg": 5000.0,
            "average_speed_kmh": 45.0,
            "departure_min": 0,
            "depot": {"lat": 37.7749, "lng": -122.4194},
            "stops": stops,
        },
    )
    elapsed_ms = (time.perf_counter() - started) * 1000.0

    assert res.status_code == 200
    assert len(res.json()["ordered_stops"]) == 40
    assert elapsed_ms < 200.0
