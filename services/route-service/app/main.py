from datetime import datetime, timezone
import uuid
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.pipeline.ingestor import KnowledgePipeline
from app.pipeline.models import PipelineIngestRequest, PipelineRunSummary
from app.schemas.route import RouteOptimizeRequest, RouteOptimizeResponse
from app.services.optimizer import optimize_route

app = FastAPI(
    title="RouteSphere Route Service",
    version="0.1.0",
    description="Route optimization, sequencing, and logistics AI data/knowledge pipeline.",
)

pipeline_service = KnowledgePipeline()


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
                "message": "An unexpected error occurred in route-service.",
            },
            "correlation_id": correlation_id,
        },
    )


@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def health_check() -> HealthResponse:
    """Liveness check confirming the route-service FastAPI process is healthy."""
    return HealthResponse(
        status="ok",
        service="route-service",
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@app.get("/ready", response_model=ReadyResponse, tags=["Health"])
async def readiness_check() -> ReadyResponse:
    """Readiness check confirming route optimization and pipeline modules are ready."""
    return ReadyResponse(
        status="ready",
        service="route-service",
        checks={"optimizer": "ok", "pipeline": "ok"},
    )


@app.post(
    "/api/v1/routes/optimize",
    response_model=RouteOptimizeResponse,
    tags=["Route Optimization"],
)
async def optimize_route_endpoint(
    payload: RouteOptimizeRequest, request: Request
) -> RouteOptimizeResponse:
    correlation_id = getattr(request.state, "correlation_id", str(uuid.uuid4()))
    return optimize_route(payload, correlation_id=correlation_id)


@app.post(
    "/api/v1/pipeline/ingest",
    response_model=PipelineRunSummary,
    tags=["AI Data Pipeline"],
)
async def ingest_pipeline_endpoint(
    payload: PipelineIngestRequest, request: Request
) -> PipelineRunSummary:
    correlation_id = getattr(request.state, "correlation_id", str(uuid.uuid4()))
    return pipeline_service.run(payload, correlation_id=correlation_id)
