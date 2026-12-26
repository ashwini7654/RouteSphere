from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class EvidenceReference(BaseModel):
    doc_id: str
    source_ref: str
    excerpt: str
    score: float


class AiQueryRequest(BaseModel):
    tenant_id: str = Field(default="tenant-alpha", min_length=1)
    role: Literal[
        "DISPATCHER",
        "DRIVER",
        "WAREHOUSE_OPERATOR",
        "CUSTOMER",
        "FLEET_ADMIN",
    ] = "DISPATCHER"
    query: str = Field(..., min_length=3, max_length=500)
    top_k: int = Field(default=3, ge=1, le=10)


class AnomalyExplainRequest(BaseModel):
    tenant_id: str = Field(default="tenant-alpha", min_length=1)
    role: Literal[
        "DISPATCHER",
        "DRIVER",
        "WAREHOUSE_OPERATOR",
        "CUSTOMER",
        "FLEET_ADMIN",
    ] = "DISPATCHER"
    vehicle_id: str = Field(..., min_length=1)
    shipment_id: Optional[str] = None
    observation: str = Field(..., min_length=3, max_length=400)


class AiGenerationMetrics(BaseModel):
    latency_ms: int
    token_estimate: int
    provider: str
    mode: Literal["live", "mock-fallback"]


class AiGroundedResponse(BaseModel):
    correlation_id: str
    answer: str
    is_generated_suggestion: bool = True
    disclaimer: str = (
        "AI-generated suggestion grounded in retrieved records; verify before taking operational action."
    )
    confidence: Literal["HIGH", "MEDIUM", "LOW"]
    evidence: List[EvidenceReference]
    metrics: AiGenerationMetrics


class AiObservabilityMetrics(BaseModel):
    total_requests: int
    fallback_count: int
    error_count: int
    total_tokens_estimated: int
    avg_latency_ms: float
