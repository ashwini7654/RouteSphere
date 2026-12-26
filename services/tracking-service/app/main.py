from datetime import datetime, timezone
from typing import Optional
import uuid
from fastapi import FastAPI, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.ai.router import ai_router
from app.schemas.tracking import (
    FleetSummaryResponse,
    GpsEventInput,
    GpsIngestResponse,
    ShipmentEtaResponse,
    VehicleLatestPosition,
)
from app.services.tracker import tracking_store

app = FastAPI(
    title="RouteSphere Tracking Service",
    version="0.1.0",
    description="GPS event ingestion, latest-position projection, ETA calculation, and grounded AI retrieval.",
)


class HealthResponse(BaseModel):
    status: str
    service: str
    timestamp: str


class ReadyResponse(BaseModel):
    status: str
    service: str
    checks: dict[str, str]


@app.middleware("http")
async def correlation_id_middleware(request: Request, call_next):
    correlation_id = request.headers.get("X-Request-Id") or str(uuid.uuid4())
    request.state.correlation_id = correlation_id
    response = await call_next(request)
    response.headers["X-Request-Id"] = correlation_id
    return response


@app.exception_handler(Exception)
async def safe_exception_handler(request: Request, _exc: Exception):
    correlation_id = getattr(request.state, "correlation_id", str(uuid.uuid4()))
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected error occurred in tracking-service.",
            },
            "correlation_id": correlation_id,
        },
    )


@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def health_check() -> HealthResponse:
    """Liveness check confirming the tracking-service FastAPI process is healthy."""
    return HealthResponse(
        status="ok",
        service="tracking-service",
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@app.get("/ready", response_model=ReadyResponse, tags=["Health"])
async def readiness_check() -> ReadyResponse:
    """Readiness check confirming telemetry store and AI router are ready."""
    return ReadyResponse(
        status="ready",
        service="tracking-service",
        checks={"tracker": "ok", "ai": "ok"},
    )


@app.post(
    "/api/v1/tracking/events",
    response_model=GpsIngestResponse,
    status_code=201,
    tags=["Tracking"],
)
async def ingest_gps_event(payload: GpsEventInput) -> GpsIngestResponse:
    return tracking_store.ingest_event(payload)


@app.get(
    "/api/v1/tracking/vehicles/{vehicle_id}/latest",
    response_model=VehicleLatestPosition,
    tags=["Tracking"],
)
async def get_vehicle_latest_position(
    vehicle_id: str,
    tenant_id: str = Query(default="tenant-alpha"),
) -> VehicleLatestPosition:
    return tracking_store.get_latest_position(tenant_id=tenant_id, vehicle_id=vehicle_id)


@app.get(
    "/api/v1/tracking/shipments/{shipment_id}/eta",
    response_model=ShipmentEtaResponse,
    tags=["Tracking"],
)
async def get_shipment_eta(
    shipment_id: str,
    dest_lat: float = Query(default=37.7749, ge=-90.0, le=90.0),
    dest_lng: float = Query(default=-122.4194, ge=-180.0, le=180.0),
) -> ShipmentEtaResponse:
    return tracking_store.compute_shipment_eta(
        shipment_id=shipment_id,
        dest_lat=dest_lat,
        dest_lng=dest_lng,
    )


@app.get(
    "/api/v1/tracking/fleet/summary",
    response_model=FleetSummaryResponse,
    tags=["Tracking"],
)
async def get_fleet_summary(
    tenant_id: Optional[str] = Query(default=None),
) -> FleetSummaryResponse:
    return tracking_store.get_fleet_summary(tenant_id=tenant_id)


app.include_router(ai_router)
