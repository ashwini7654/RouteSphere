import hashlib
import math
import re
import time
import uuid
from typing import Dict, List, Set
from pydantic import ValidationError
from app.pipeline.models import (
    PipelineIngestRequest,
    PipelineRunSummary,
    ProcessedChunk,
    RawLogisticsDocument,
)

EMBEDDING_VERSION = "mock-py-embed-v1"
EMBEDDING_DIM = 1536


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def chunk_text(text: str, max_chars: int = 220) -> List[str]:
    if len(text) <= max_chars:
        return [text]
    sentences = re.split(r"(?<=[.!?])\s+", text)
    chunks: List[str] = []
    current = ""
    for sentence in sentences:
        if current and len(current) + len(sentence) + 1 > max_chars:
            chunks.append(current.strip())
            current = sentence
        else:
            current = f"{current} {sentence}".strip() if current else sentence
    if current.strip():
        chunks.append(current.strip())
    return chunks


def generate_mock_embedding(text: str, dim: int = EMBEDDING_DIM) -> List[float]:
    vec = [0.0] * dim
    tokens = re.findall(r"[a-z0-9-]+", text.lower())
    for token in tokens:
        digest = hashlib.sha256(token.encode("utf-8")).digest()
        bucket = int.from_bytes(digest[:2], "big") % dim
        sign = 1.0 if (digest[2] & 1) == 0 else -1.0
        vec[bucket] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


class KnowledgePipeline:
    """
    Reproducible, resumable ingestion pipeline with validation, normalization,
    content-hash deduplication, chunking, deterministic embeddings, and bounded retries.
    """

    def __init__(self) -> None:
        self._checkpoints: Dict[str, Set[str]] = {}
        self._seen_hashes: Dict[str, Set[str]] = {}

    def run(
        self, request: PipelineIngestRequest, correlation_id: str
    ) -> PipelineRunSummary:
        checkpoint_id = request.checkpoint_id or f"ckpt-{uuid.uuid4().hex[:8]}"
        committed_docs = self._checkpoints.setdefault(checkpoint_id, set())
        seen_hashes = self._seen_hashes.setdefault(checkpoint_id, set())
        transient_failed_once: Set[str] = set()

        processed_documents = 0
        skipped_malformed = 0
        skipped_duplicates = 0
        skipped_checkpointed = 0
        failed_records = 0
        retries_executed = 0
        created_chunks: List[ProcessedChunk] = []

        valid_docs: List[RawLogisticsDocument] = []

        for raw in request.records:
            try:
                doc = RawLogisticsDocument.model_validate(raw)
            except ValidationError:
                skipped_malformed += 1
                continue

            normalized_content = normalize_text(doc.content)
            if not normalized_content:
                skipped_malformed += 1
                continue

            doc.content = normalized_content

            if doc.doc_id in committed_docs:
                skipped_checkpointed += 1
                continue

            content_hash = hashlib.sha256(
                f"{doc.tenant_id}::{normalized_content}".encode("utf-8")
            ).hexdigest()
            if content_hash in seen_hashes:
                skipped_duplicates += 1
                continue

            seen_hashes.add(content_hash)
            valid_docs.append(doc)

        # Process in batches with idempotent bounded retries
        for i in range(0, len(valid_docs), request.batch_size):
            batch = valid_docs[i : i + request.batch_size]
            for doc in batch:
                content_hash = hashlib.sha256(
                    f"{doc.tenant_id}::{doc.content}".encode("utf-8")
                ).hexdigest()

                success = False
                for attempt in range(request.max_retries + 1):
                    try:
                        if doc.doc_id in request.simulate_permanent_fail_ids:
                            raise RuntimeError("Simulated permanent provider error")

                        if (
                            doc.doc_id in request.simulate_fail_once_ids
                            and doc.doc_id not in transient_failed_once
                        ):
                            transient_failed_once.add(doc.doc_id)
                            raise RuntimeError("Simulated 429 provider throttling")

                        text_chunks = chunk_text(doc.content)
                        for idx, text in enumerate(text_chunks):
                            embedding = generate_mock_embedding(text)
                            created_chunks.append(
                                ProcessedChunk(
                                    chunk_id=f"{doc.doc_id}-chk-{idx}",
                                    doc_id=doc.doc_id,
                                    tenant_id=doc.tenant_id,
                                    source_ref=doc.source_ref,
                                    chunk_index=idx,
                                    text=text,
                                    content_hash=content_hash,
                                    embedding_version=EMBEDDING_VERSION,
                                    embedding_dim=len(embedding),
                                )
                            )

                        committed_docs.add(doc.doc_id)
                        processed_documents += 1
                        success = True
                        break
                    except RuntimeError:
                        if attempt < request.max_retries:
                            retries_executed += 1
                            time.sleep(0.005 * (2**attempt))

                if not success:
                    # Allow future resume by removing hash if not committed
                    seen_hashes.discard(content_hash)
                    failed_records += 1

        return PipelineRunSummary(
            correlation_id=correlation_id,
            dataset_version=request.dataset_version,
            checkpoint_id=checkpoint_id,
            total_records=len(request.records),
            processed_documents=processed_documents,
            skipped_malformed=skipped_malformed,
            skipped_duplicates=skipped_duplicates,
            skipped_checkpointed=skipped_checkpointed,
            failed_records=failed_records,
            chunks_created=len(created_chunks),
            retries_executed=retries_executed,
            chunks=created_chunks,
        )
