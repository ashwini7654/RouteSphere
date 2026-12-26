from datetime import datetime, timezone
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(
    title="RouteSphere Route Service",
    version="0.1.0",
    description="Route optimization, sequencing, and logistics AI pipeline service.",
)


class HealthResponse(BaseModel):
    status: str
    service: str
    timestamp: str


@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def health_check() -> HealthResponse:
    """Liveness check confirming the route-service FastAPI process is healthy."""
    return HealthResponse(
        status="ok",
        service="route-service",
        timestamp=datetime.now(timezone.utc).isoformat(),
    )
