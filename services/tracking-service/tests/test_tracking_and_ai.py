from datetime import datetime, timedelta, timezone
import httpx
import pytest
from fastapi.testclient import TestClient

from app.ai.abstractions import BaseModelProvider, InMemoryScopedRetriever
from app.ai.contracts import EvidenceReference
from app.ai.router import get_ai_service
from app.ai.service import TrackingAiService
from app.main import app
from app.services.tracker import tracking_store

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_tracking_store():
    tracking_store.reset()
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


def test_duplicate_and_out_of_order_gps_events() -> None:
    now = datetime.now(timezone.utc)
    newer_ts = now.isoformat()
    older_ts = (now - timedelta(minutes=5)).isoformat()

    # 1. Newer event arrives first
    res1 = client.post(
        "/api/v1/tracking/events",
        json={
            "tenant_id": "tenant-alpha",
            "vehicle_id": "VEH-204",
            "shipment_id": "SHP-1042",
            "event_id": "evt-002",
            "lat": 37.7749,
            "lng": -122.4194,
            "speed_kmh": 62.0,
            "recorded_at": newer_ts,
        },
    )
    assert res1.status_code == 201
    assert res1.json()["deduplicated"] is False
    assert res1.json()["projection_updated"] is True

    # 2. Duplicate event_id is idempotently deduplicated
    dup = client.post(
        "/api/v1/tracking/events",
        json={
            "tenant_id": "tenant-alpha",
            "vehicle_id": "VEH-204",
            "shipment_id": "SHP-1042",
            "event_id": "evt-002",
            "lat": 37.7749,
            "lng": -122.4194,
            "speed_kmh": 62.0,
            "recorded_at": newer_ts,
        },
    )
    assert dup.status_code == 201
    assert dup.json()["deduplicated"] is True
    assert dup.json()["history_count"] == 1

    # 3. Out-of-order older event is preserved in history without overwriting newer projection
    older = client.post(
        "/api/v1/tracking/events",
        json={
            "tenant_id": "tenant-alpha",
            "vehicle_id": "VEH-204",
            "shipment_id": "SHP-1042",
            "event_id": "evt-001",
            "lat": 37.7810,
            "lng": -122.3900,
            "speed_kmh": 55.0,
            "recorded_at": older_ts,
        },
    )
    assert older.status_code == 201
    assert older.json()["deduplicated"] is False
    assert older.json()["projection_updated"] is False
    assert older.json()["history_count"] == 2
    assert older.json()["latest_position"]["last_event_id"] == "evt-002"

    latest = client.get("/api/v1/tracking/vehicles/VEH-204/latest?tenant_id=tenant-alpha")
    assert latest.status_code == 200
    assert latest.json()["last_event_id"] == "evt-002"


def test_impossible_coordinates_rejected_422() -> None:
    res = client.post(
        "/api/v1/tracking/events",
        json={
            "tenant_id": "tenant-alpha",
            "vehicle_id": "VEH-204",
            "event_id": "evt-bad",
            "lat": 95.5,
            "lng": -200.0,
            "speed_kmh": 50.0,
            "recorded_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    assert res.status_code == 422


def test_eta_calculation_and_fleet_summary() -> None:
    now = datetime.now(timezone.utc)
    client.post(
        "/api/v1/tracking/events",
        json={
            "tenant_id": "tenant-alpha",
            "vehicle_id": "VEH-311",
            "shipment_id": "SHP-1045",
            "event_id": "evt-311-1",
            "lat": 37.8044,
            "lng": -122.2712,
            "speed_kmh": 18.0,
            "recorded_at": now.isoformat(),
        },
    )

    eta_res = client.get("/api/v1/tracking/shipments/SHP-1045/eta")
    assert eta_res.status_code == 200
    eta_body = eta_res.json()
    assert eta_body["vehicle_id"] == "VEH-311"
    assert eta_body["status"] == "DELAYED"
    assert eta_body["confidence"] == "LOW"
    assert eta_body["eta_minutes"] >= 1

    summary_res = client.get("/api/v1/tracking/fleet/summary?tenant_id=tenant-alpha")
    assert summary_res.status_code == 200
    summary = summary_res.json()
    assert summary["total_vehicles"] == 1
    assert summary["delayed_count"] == 1
    assert summary["avg_speed_kmh"] == 18.0


@pytest.mark.anyio
async def test_grounded_ai_query_and_provider_failure_fallback() -> None:
    class FailingProvider(BaseModelProvider):
        @property
        def name(self) -> str:
            return "failing-upstream"

        async def generate(self, prompt: str, evidence: list[EvidenceReference]) -> str:
            raise RuntimeError("Simulated upstream LLM outage")

    custom_service = TrackingAiService(
        retriever=InMemoryScopedRetriever(),
        provider=FailingProvider(),
        max_retries=1,
    )
    app.dependency_overrides[get_ai_service] = lambda: custom_service

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as ac:
        # 1. Dispatcher gets grounded evidence + graceful fallback when primary fails
        res = await ac.post(
            "/api/v1/ai/query",
            json={
                "tenant_id": "tenant-alpha",
                "role": "DISPATCHER",
                "query": "Why do speed drops below 20 km/h trigger DELAYED status?",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["is_generated_suggestion"] is True
        assert body["metrics"]["mode"] == "mock-fallback"
        assert len(body["evidence"]) >= 1
        assert all(ev["source_ref"] != "sop/revoked" for ev in body["evidence"])
        assert all(ev["source_ref"] != "sop/beta-telemetry" for ev in body["evidence"])

        # 2. Customer role only sees customer-scoped evidence
        cust_res = await ac.post(
            "/api/v1/ai/explain-anomaly",
            json={
                "tenant_id": "tenant-alpha",
                "role": "CUSTOMER",
                "vehicle_id": "VEH-311",
                "shipment_id": "SHP-1045",
                "observation": "ETA shifted by 25 minutes",
            },
        )
        assert cust_res.status_code == 200
        cust_evidence = cust_res.json()["evidence"]
        assert all(ev["source_ref"] == "faq/customer-eta-v1" for ev in cust_evidence)

        # 3. Observability metrics recorded
        metrics_res = await ac.get("/api/v1/ai/metrics")
        assert metrics_res.status_code == 200
        assert metrics_res.json()["total_requests"] == 2
        assert metrics_res.json()["fallback_count"] == 2
