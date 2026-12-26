from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import List, Set
from app.ai.contracts import EvidenceReference


@dataclass
class KnowledgeRecord:
    doc_id: str
    tenant_id: str
    source_ref: str
    text: str
    allowed_roles: Set[str]
    is_deleted: bool = False
    is_revoked: bool = False


class BaseRetriever(ABC):
    @abstractmethod
    async def retrieve(
        self, tenant_id: str, role: str, query: str, top_k: int
    ) -> List[EvidenceReference]:
        """Retrieve tenant- and role-authorized evidence snippets."""


class BaseModelProvider(ABC):
    @property
    @abstractmethod
    def name(self) -> str:
        """Provider identifier."""

    @abstractmethod
    async def generate(self, prompt: str, evidence: List[EvidenceReference]) -> str:
        """Generate a grounded response string."""


class InMemoryScopedRetriever(BaseRetriever):
    def __init__(self) -> None:
        self._records: List[KnowledgeRecord] = [
            KnowledgeRecord(
                doc_id="DOC-TRK-01",
                tenant_id="tenant-alpha",
                source_ref="sop/telemetry-delay-v1",
                text="Speed drops below 20 km/h for more than 10 minutes on SR-24 trigger a DELAYED status and ETA recalculation.",
                allowed_roles={"DISPATCHER", "DRIVER", "FLEET_ADMIN"},
            ),
            KnowledgeRecord(
                doc_id="DOC-TRK-02",
                tenant_id="tenant-alpha",
                source_ref="sop/gps-out-of-order-v1",
                text="Out-of-order GPS pings are preserved in append-only gps_events without overwriting newer vehicle_latest_positions.",
                allowed_roles={"DISPATCHER", "FLEET_ADMIN"},
            ),
            KnowledgeRecord(
                doc_id="DOC-TRK-03-CUST",
                tenant_id="tenant-alpha",
                source_ref="faq/customer-eta-v1",
                text="Customer ETA estimates are updated dynamically based on route progress while raw vehicle coordinates remain private.",
                allowed_roles={"CUSTOMER", "DISPATCHER", "FLEET_ADMIN"},
            ),
            KnowledgeRecord(
                doc_id="DOC-TRK-REVOKED",
                tenant_id="tenant-alpha",
                source_ref="sop/revoked",
                text="Deprecated telemetry rule that must never be retrieved.",
                allowed_roles={"DISPATCHER", "FLEET_ADMIN"},
                is_revoked=True,
            ),
            KnowledgeRecord(
                doc_id="DOC-TRK-BETA",
                tenant_id="tenant-beta",
                source_ref="sop/beta-telemetry",
                text="Beta tenant internal telemetry thresholds.",
                allowed_roles={"DISPATCHER", "FLEET_ADMIN"},
            ),
        ]

    async def retrieve(
        self, tenant_id: str, role: str, query: str, top_k: int
    ) -> List[EvidenceReference]:
        query_terms = set(query.lower().split())
        scored: List[EvidenceReference] = []

        for rec in self._records:
            if rec.tenant_id != tenant_id:
                continue
            if rec.is_deleted or rec.is_revoked:
                continue
            if role not in rec.allowed_roles:
                continue

            text_terms = set(rec.text.lower().split())
            overlap = len(query_terms & text_terms)
            score = round((overlap + 1) / (len(query_terms) + 1), 3)
            scored.append(
                EvidenceReference(
                    doc_id=rec.doc_id,
                    source_ref=rec.source_ref,
                    excerpt=rec.text,
                    score=score,
                )
            )

        scored.sort(key=lambda item: item.score, reverse=True)
        return scored[:top_k]


class MockModelProvider(BaseModelProvider):
    @property
    def name(self) -> str:
        return "mock-tracking-llm"

    async def generate(self, prompt: str, evidence: List[EvidenceReference]) -> str:
        if not evidence:
            return (
                "No authorized evidence records were found for your tenant/role scope. "
                "Please verify permissions or refine your query."
            )
        top = evidence[0]
        return (
            f"Suggested explanation based on {top.source_ref}: {top.excerpt} "
            f"(Query context: {prompt[:80]})"
        )
