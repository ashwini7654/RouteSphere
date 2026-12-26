import asyncio
from collections import deque
import logging
import time
from typing import Deque, Dict
from fastapi import HTTPException

from app.ai.abstractions import BaseModelProvider, BaseRetriever, MockModelProvider
from app.ai.contracts import (
    AiGenerationMetrics,
    AiGroundedResponse,
    AiObservabilityMetrics,
    EvidenceReference,
)

logger = logging.getLogger("routesphere.tracking.ai")


class TrackingAiService:
    """
    Bounded-concurrency, timeout-guarded, rate-limited AI service with
    retries, graceful fallback, and structured observability metrics.
    """

    def __init__(
        self,
        retriever: BaseRetriever,
        provider: BaseModelProvider,
        fallback_provider: BaseModelProvider | None = None,
        max_concurrency: int = 4,
        timeout_seconds: float = 2.0,
        max_retries: int = 1,
        rate_limit_per_min: int = 60,
    ) -> None:
        self.retriever = retriever
        self.provider = provider
        self.fallback_provider = fallback_provider or MockModelProvider()
        self._semaphore = asyncio.Semaphore(max_concurrency)
        self._timeout_seconds = timeout_seconds
        self._max_retries = max_retries
        self._rate_limit_per_min = rate_limit_per_min
        self._rate_buckets: Dict[str, Deque[float]] = {}

        # Observability counters
        self.total_requests = 0
        self.fallback_count = 0
        self.error_count = 0
        self.total_tokens_estimated = 0
        self.total_latency_ms = 0

    def _enforce_rate_limit(self, key: str) -> None:
        now = time.monotonic()
        bucket = self._rate_buckets.setdefault(key, deque())
        while bucket and now - bucket[0] > 60.0:
            bucket.popleft()
        if len(bucket) >= self._rate_limit_per_min:
            raise HTTPException(
                status_code=429,
                detail="AI service rate limit exceeded. Please retry shortly.",
            )
        bucket.append(now)

    async def answer_query(
        self,
        *,
        tenant_id: str,
        role: str,
        query: str,
        top_k: int,
        correlation_id: str,
    ) -> AiGroundedResponse:
        self._enforce_rate_limit(f"{tenant_id}:{role}")
        started = time.perf_counter()
        self.total_requests += 1

        async with self._semaphore:
            evidence = await self.retriever.retrieve(
                tenant_id=tenant_id, role=role, query=query, top_k=top_k
            )

            mode = "live"
            used_provider = self.provider.name
            answer_text = ""

            last_exc: Exception | None = None
            for attempt in range(self._max_retries + 1):
                try:
                    answer_text = await asyncio.wait_for(
                        self.provider.generate(query, evidence),
                        timeout=self._timeout_seconds,
                    )
                    last_exc = None
                    break
                except Exception as exc:  # noqa: BLE001
                    last_exc = exc
                    if attempt < self._max_retries:
                        await asyncio.sleep(0.02 * (2**attempt))

            if last_exc is not None:
                self.fallback_count += 1
                mode = "mock-fallback"
                used_provider = self.fallback_provider.name
                answer_text = await self.fallback_provider.generate(query, evidence)

        latency_ms = max(1, int((time.perf_counter() - started) * 1000))
        token_estimate = max(1, (len(query) + len(answer_text)) // 4)
        self.total_latency_ms += latency_ms
        self.total_tokens_estimated += token_estimate

        logger.info(
            "ai_query_completed correlation_id=%s mode=%s latency_ms=%d tokens=%d",
            correlation_id,
            mode,
            latency_ms,
            token_estimate,
        )

        confidence = "HIGH" if evidence and mode == "live" else "MEDIUM" if evidence else "LOW"
        return AiGroundedResponse(
            correlation_id=correlation_id,
            answer=answer_text,
            is_generated_suggestion=True,
            confidence=confidence,
            evidence=evidence,
            metrics=AiGenerationMetrics(
                latency_ms=latency_ms,
                token_estimate=token_estimate,
                provider=used_provider,
                mode=mode,  # type: ignore[arg-type]
            ),
        )

    def get_metrics(self) -> AiObservabilityMetrics:
        avg_latency = (
            round(self.total_latency_ms / self.total_requests, 2)
            if self.total_requests > 0
            else 0.0
        )
        return AiObservabilityMetrics(
            total_requests=self.total_requests,
            fallback_count=self.fallback_count,
            error_count=self.error_count,
            total_tokens_estimated=self.total_tokens_estimated,
            avg_latency_ms=avg_latency,
        )
