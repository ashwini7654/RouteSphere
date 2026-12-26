from datetime import datetime, timedelta, timezone
import math
from typing import Dict, List, Optional, Set, Tuple
from fastapi import HTTPException
from app.schemas.tracking import (
    FleetSummaryResponse,
    GpsEventInput,
    GpsIngestResponse,
    ShipmentEtaResponse,
    VehicleLatestPosition,
)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    earth_radius_km = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return earth_radius_km * c


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class TrackingStore:
    """
    Append-only GPS event store with idempotency deduplication and
    out-of-order-safe latest-position projection.
    """

    def __init__(self) -> None:
        self.events: List[GpsEventInput] = []
        self.idempotency_keys: Set[Tuple[str, str, str]] = set()
        self.latest_positions: Dict[Tuple[str, str], VehicleLatestPosition] = {}
        self.shipment_to_vehicle: Dict[str, Tuple[str, str]] = {}

    def reset(self) -> None:
        self.events.clear()
        self.idempotency_keys.clear()
        self.latest_positions.clear()
        self.shipment_to_vehicle.clear()

    def ingest_event(self, event: GpsEventInput) -> GpsIngestResponse:
        recorded_utc = _ensure_utc(event.recorded_at)
        normalized = event.model_copy(update={"recorded_at": recorded_utc})
        idem_key = (normalized.tenant_id, normalized.vehicle_id, normalized.event_id)
        proj_key = (normalized.tenant_id, normalized.vehicle_id)

        if idem_key in self.idempotency_keys:
            latest = self.latest_positions[proj_key]
            history_count = self.get_history_count(
                normalized.tenant_id, normalized.vehicle_id
            )
            return GpsIngestResponse(
                deduplicated=True,
                projection_updated=False,
                history_count=history_count,
                latest_position=latest,
            )

        self.idempotency_keys.add(idem_key)
        self.events.append(normalized)

        current = self.latest_positions.get(proj_key)
        projection_updated = False
        if current is None or recorded_utc >= _ensure_utc(current.recorded_at):
            latest = VehicleLatestPosition(
                tenant_id=normalized.tenant_id,
                vehicle_id=normalized.vehicle_id,
                shipment_id=normalized.shipment_id,
                last_event_id=normalized.event_id,
                lat=normalized.lat,
                lng=normalized.lng,
                speed_kmh=normalized.speed_kmh,
                recorded_at=recorded_utc,
            )
            self.latest_positions[proj_key] = latest
            if normalized.shipment_id:
                self.shipment_to_vehicle[normalized.shipment_id] = proj_key
            projection_updated = True

        history_count = self.get_history_count(
            normalized.tenant_id, normalized.vehicle_id
        )
        return GpsIngestResponse(
            deduplicated=False,
            projection_updated=projection_updated,
            history_count=history_count,
            latest_position=self.latest_positions[proj_key],
        )

    def get_history_count(self, tenant_id: str, vehicle_id: str) -> int:
        return sum(
            1
            for e in self.events
            if e.tenant_id == tenant_id and e.vehicle_id == vehicle_id
        )

    def get_latest_position(
        self, tenant_id: str, vehicle_id: str
    ) -> VehicleLatestPosition:
        pos = self.latest_positions.get((tenant_id, vehicle_id))
        if not pos:
            raise HTTPException(
                status_code=404,
                detail=f"No telemetry found for vehicle {vehicle_id}.",
            )
        return pos

    def compute_shipment_eta(
        self,
        shipment_id: str,
        dest_lat: float = 37.7749,
        dest_lng: float = -122.4194,
    ) -> ShipmentEtaResponse:
        proj_key = self.shipment_to_vehicle.get(shipment_id)
        if not proj_key or proj_key not in self.latest_positions:
            raise HTTPException(
                status_code=404,
                detail=f"No active vehicle telemetry linked to shipment {shipment_id}.",
            )

        pos = self.latest_positions[proj_key]
        distance_km = haversine_km(pos.lat, pos.lng, dest_lat, dest_lng)
        effective_speed = pos.speed_kmh if pos.speed_kmh >= 15.0 else 35.0
        eta_minutes = max(1, math.ceil((distance_km / effective_speed) * 60.0))
        arrival = datetime.now(timezone.utc) + timedelta(minutes=eta_minutes)

        if pos.speed_kmh < 20.0:
            status = "DELAYED"
            confidence = "LOW"
        elif pos.speed_kmh < 45.0:
            status = "IN_TRANSIT"
            confidence = "MEDIUM"
        else:
            status = "ON_TIME"
            confidence = "HIGH"

        return ShipmentEtaResponse(
            shipment_id=shipment_id,
            vehicle_id=pos.vehicle_id,
            distance_remaining_km=round(distance_km, 3),
            eta_minutes=eta_minutes,
            estimated_arrival_utc=arrival,
            confidence=confidence,
            status=status,
        )

    def get_fleet_summary(
        self, tenant_id: Optional[str] = None, stale_after_minutes: int = 15
    ) -> FleetSummaryResponse:
        positions = [
            pos
            for (t_id, _), pos in self.latest_positions.items()
            if tenant_id is None or t_id == tenant_id
        ]
        total = len(positions)
        if total == 0:
            return FleetSummaryResponse(
                total_vehicles=0,
                active_vehicles=0,
                delayed_count=0,
                avg_speed_kmh=0.0,
                stale_telemetry_count=0,
            )

        now = datetime.now(timezone.utc)
        stale_cutoff = now - timedelta(minutes=stale_after_minutes)

        active = sum(1 for p in positions if p.speed_kmh > 0.0)
        delayed = sum(1 for p in positions if 0.0 < p.speed_kmh < 20.0)
        stale = sum(1 for p in positions if _ensure_utc(p.recorded_at) < stale_cutoff)
        avg_speed = round(sum(p.speed_kmh for p in positions) / total, 2)

        return FleetSummaryResponse(
            total_vehicles=total,
            active_vehicles=active,
            delayed_count=delayed,
            avg_speed_kmh=avg_speed,
            stale_telemetry_count=stale,
        )


tracking_store = TrackingStore()
