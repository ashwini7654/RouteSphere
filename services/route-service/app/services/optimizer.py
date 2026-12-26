import math
from typing import List, Set
from app.schemas.route import (
    DeliveryStopInput,
    OrderedStopResult,
    RouteOptimizeRequest,
    RouteOptimizeResponse,
    UnassignedStopResult,
)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance in kilometers between two WGS84 coordinates."""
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


def optimize_route(
    request: RouteOptimizeRequest, correlation_id: str
) -> RouteOptimizeResponse:
    """
    Sequence delivery stops using a greedy Nearest-Neighbor heuristic subject to
    vehicle payload capacity and delivery time windows.
    """
    remaining: List[DeliveryStopInput] = list(request.stops)
    ordered: List[OrderedStopResult] = []
    unassigned: List[UnassignedStopResult] = []
    infeasible_ids: Set[str] = set()

    current_lat = request.depot.lat
    current_lng = request.depot.lng
    current_time_min = float(request.departure_min)
    used_capacity_kg = 0.0
    total_distance_km = 0.0

    # Pre-filter stops that individually exceed total vehicle capacity
    feasible_pool: List[DeliveryStopInput] = []
    for stop in remaining:
        if stop.demand_kg > request.capacity_kg:
            unassigned.append(
                UnassignedStopResult(
                    stop_id=stop.stop_id,
                    reason="EXCEEDS_VEHICLE_CAPACITY",
                )
            )
            infeasible_ids.add(stop.stop_id)
        else:
            feasible_pool.append(stop)

    while feasible_pool:
        best_idx = -1
        best_distance = float("inf")
        best_arrival = 0.0

        for idx, candidate in enumerate(feasible_pool):
            if used_capacity_kg + candidate.demand_kg > request.capacity_kg:
                continue

            dist_km = haversine_km(current_lat, current_lng, candidate.lat, candidate.lng)
            travel_min = (dist_km / request.average_speed_kmh) * 60.0
            arrival_min = current_time_min + travel_min

            if arrival_min > candidate.window_end_min:
                continue

            if dist_km < best_distance:
                best_distance = dist_km
                best_idx = idx
                best_arrival = arrival_min

        if best_idx == -1:
            # No remaining stop is feasible under capacity or time-window constraints
            for leftover in feasible_pool:
                if leftover.stop_id in infeasible_ids:
                    continue
                reason = (
                    "EXCEEDS_VEHICLE_CAPACITY"
                    if used_capacity_kg + leftover.demand_kg > request.capacity_kg
                    else "MISSES_DELIVERY_WINDOW"
                )
                unassigned.append(UnassignedStopResult(stop_id=leftover.stop_id, reason=reason))
                infeasible_ids.add(leftover.stop_id)
            break

        chosen = feasible_pool.pop(best_idx)
        effective_start = max(best_arrival, float(chosen.window_start_min))
        departure_after_stop = effective_start + chosen.service_time_min

        total_distance_km += best_distance
        used_capacity_kg += chosen.demand_kg
        current_lat = chosen.lat
        current_lng = chosen.lng
        current_time_min = departure_after_stop

        ordered.append(
            OrderedStopResult(
                sequence=len(ordered) + 1,
                stop_id=chosen.stop_id,
                distance_from_prev_km=round(best_distance, 3),
                eta_min=math.ceil(effective_start),
                departure_min=math.ceil(departure_after_stop),
                demand_kg=chosen.demand_kg,
            )
        )

    utilization_pct = round((used_capacity_kg / request.capacity_kg) * 100.0, 2)
    estimated_duration_min = max(0, math.ceil(current_time_min - request.departure_min))

    return RouteOptimizeResponse(
        correlation_id=correlation_id,
        vehicle_id=request.vehicle_id,
        ordered_stops=ordered,
        unassigned_stops=unassigned,
        total_distance_km=round(total_distance_km, 3),
        estimated_duration_min=estimated_duration_min,
        capacity_utilization_pct=utilization_pct,
        algorithm="nearest-neighbor-cvrptw-heuristic",
        limitations=[
            "Greedy Nearest-Neighbor finds a fast feasible sequence but is not guaranteed globally optimal.",
            "Uses Haversine straight-line distance with constant average_speed_kmh instead of live road-network graphs.",
            "Optimizes a single vehicle per request; multi-vehicle fleet balancing requires a VRP solver.",
        ],
    )
