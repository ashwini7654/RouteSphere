from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class RawLogisticsDocument(BaseModel):
    doc_id: str = Field(..., min_length=1)
    tenant_id: str = Field(..., min_length=1)
    source_ref: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    content: str
    access_scope: List[str] = Field(..., min_length=1)


class ProcessedChunk(BaseModel):
    chunk_id: str
    doc_id: str
    tenant_id: str
    source_ref: str
    chunk_index: int
    text: str
    content_hash: str
    embedding_version: str
    embedding_dim: int


class PipelineIngestRequest(BaseModel):
    dataset_version: str = Field(default="1.0.0")
    records: List[Dict[str, Any]] = Field(..., min_length=1)
    batch_size: int = Field(default=2, ge=1, le=50)
    max_retries: int = Field(default=2, ge=0, le=5)
    checkpoint_id: Optional[str] = None
    simulate_fail_once_ids: List[str] = Field(default_factory=list)
    simulate_permanent_fail_ids: List[str] = Field(default_factory=list)


class PipelineRunSummary(BaseModel):
    correlation_id: str
    dataset_version: str
    checkpoint_id: str
    total_records: int
    processed_documents: int
    skipped_malformed: int
    skipped_duplicates: int
    skipped_checkpointed: int
    failed_records: int
    chunks_created: int
    retries_executed: int
    chunks: List[ProcessedChunk]
