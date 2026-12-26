from datetime import datetime, timezone
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(
    title="RouteSphere Tracking Service",
    version="0.1.0",
    description="GPS event ingestion, latest-position projection, ETA calculation, and fleet telemetry.",
)


class HealthResponse(BaseModel):
    status: str
    service: str
    timestamp: str


@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def health_check() -> HealthResponse:
    """Liveness check confirming the tracking-service FastAPI process is healthy."""
    return HealthResponse(
        status="ok",
        service="tracking-service",
        timestamp=datetime.now(timezone.utc).isoformat(),
    )
