from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class GpsEventInput(BaseModel):
    tenant_id: str = Field(default="tenant-alpha", min_length=1, max_length=64)
    vehicle_id: str = Field(..., min_length=1, max_length=64)
    shipment_id: Optional[str] = Field(default=None, max_length=64)
    event_id: str = Field(..., min_length=1, max_length=128)
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    speed_kmh: float = Field(..., ge=0.0, le=250.0)
    heading: Optional[str] = Field(default=None, max_length=16)
    recorded_at: datetime


class VehicleLatestPosition(BaseModel):
    tenant_id: str
    vehicle_id: str
    shipment_id: Optional[str] = None
    last_event_id: str
    lat: float
    lng: float
    speed_kmh: float
    recorded_at: datetime


class GpsIngestResponse(BaseModel):
    deduplicated: bool
    projection_updated: bool
    history_count: int
    latest_position: VehicleLatestPosition


class ShipmentEtaResponse(BaseModel):
    shipment_id: str
    vehicle_id: str
    distance_remaining_km: float
    eta_minutes: int
    estimated_arrival_utc: datetime
    confidence: str
    status: str


class FleetSummaryResponse(BaseModel):
    total_vehicles: int
    active_vehicles: int
    delayed_count: int
    avg_speed_kmh: float
    stale_telemetry_count: int
