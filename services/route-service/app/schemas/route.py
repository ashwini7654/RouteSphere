from typing import List, Optional
from pydantic import BaseModel, Field, model_validator


class DepotLocation(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    name: str = Field(default="Central Depot", min_length=1, max_length=120)


class DeliveryStopInput(BaseModel):
    stop_id: str = Field(..., min_length=1, max_length=64)
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    demand_kg: float = Field(..., ge=0.0)
    window_start_min: int = Field(default=0, ge=0, le=1440)
    window_end_min: int = Field(default=1440, ge=0, le=1440)
    service_time_min: int = Field(default=10, ge=0, le=180)

    @model_validator(mode="after")
    def validate_time_window(self) -> "DeliveryStopInput":
        if self.window_end_min < self.window_start_min:
            raise ValueError("window_end_min must be greater than or equal to window_start_min")
        return self


class RouteOptimizeRequest(BaseModel):
    vehicle_id: str = Field(..., min_length=1, max_length=64)
    capacity_kg: float = Field(..., gt=0.0)
    average_speed_kmh: float = Field(default=45.0, gt=0.0, le=150.0)
    departure_min: int = Field(default=0, ge=0, le=1440)
    depot: DepotLocation
    stops: List[DeliveryStopInput] = Field(..., min_length=1, max_length=200)


class OrderedStopResult(BaseModel):
    sequence: int
    stop_id: str
    distance_from_prev_km: float
    eta_min: int
    departure_min: int
    demand_kg: float


class UnassignedStopResult(BaseModel):
    stop_id: str
    reason: str


class RouteOptimizeResponse(BaseModel):
    correlation_id: str
    vehicle_id: str
    ordered_stops: List[OrderedStopResult]
    unassigned_stops: List[UnassignedStopResult]
    total_distance_km: float
    estimated_duration_min: int
    capacity_utilization_pct: float
    algorithm: str
    limitations: List[str]
