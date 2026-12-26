import uuid
from fastapi import APIRouter, Depends, Request
from app.ai.abstractions import InMemoryScopedRetriever, MockModelProvider
from app.ai.contracts import (
    AiGroundedResponse,
    AiObservabilityMetrics,
    AiQueryRequest,
    AnomalyExplainRequest,
)
from app.ai.service import TrackingAiService

ai_router = APIRouter(prefix="/api/v1/ai", tags=["Tracking AI & Retrieval"])

_default_service = TrackingAiService(
    retriever=InMemoryScopedRetriever(),
    provider=MockModelProvider(),
)


def get_ai_service() -> TrackingAiService:
    return _default_service


@ai_router.post("/query", response_model=AiGroundedResponse)
async def query_ai(
    payload: AiQueryRequest,
    request: Request,
    service: TrackingAiService = Depends(get_ai_service),
) -> AiGroundedResponse:
    correlation_id = getattr(request.state, "correlation_id", str(uuid.uuid4()))
    return await service.answer_query(
        tenant_id=payload.tenant_id,
        role=payload.role,
        query=payload.query,
        top_k=payload.top_k,
        correlation_id=correlation_id,
    )


@ai_router.post("/explain-anomaly", response_model=AiGroundedResponse)
async def explain_anomaly(
    payload: AnomalyExplainRequest,
    request: Request,
    service: TrackingAiService = Depends(get_ai_service),
) -> AiGroundedResponse:
    correlation_id = getattr(request.state, "correlation_id", str(uuid.uuid4()))
    prompt = f"Vehicle {payload.vehicle_id} ({payload.shipment_id or 'unassigned'}): {payload.observation}"
    return await service.answer_query(
        tenant_id=payload.tenant_id,
        role=payload.role,
        query=prompt,
        top_k=3,
        correlation_id=correlation_id,
    )


@ai_router.get("/metrics", response_model=AiObservabilityMetrics)
async def get_ai_metrics(
    service: TrackingAiService = Depends(get_ai_service),
) -> AiObservabilityMetrics:
    return service.get_metrics()
