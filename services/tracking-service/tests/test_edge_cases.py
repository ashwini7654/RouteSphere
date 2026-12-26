from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient

from app.main import app
from app.services.tracker import tracking_store

client = TestClient(app)


def test_negative_speed_rejected_and_stale_telemetry_counted() -> None:
    tracking_store.reset()

    bad = client.post(
        "/api/v1/tracking/events",
        json={
            "tenant_id": "tenant-alpha",
            "vehicle_id": "VEH-204",
            "event_id": "evt-neg-speed",
            "lat": 37.77,
            "lng": -122.41,
            "speed_kmh": -5.0,
            "recorded_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    assert bad.status_code == 422

    stale_ts = (datetime.now(timezone.utc) - timedelta(minutes=30)).isoformat()
    ok = client.post(
        "/api/v1/tracking/events",
        json={
            "tenant_id": "tenant-alpha",
            "vehicle_id": "VEH-402",
            "event_id": "evt-stale-1",
            "lat": 37.75,
            "lng": -122.41,
            "speed_kmh": 0.0,
            "recorded_at": stale_ts,
        },
    )
    assert ok.status_code == 201

    summary = client.get("/api/v1/tracking/fleet/summary?tenant_id=tenant-alpha")
    assert summary.status_code == 200
    assert summary.json()["stale_telemetry_count"] == 1
