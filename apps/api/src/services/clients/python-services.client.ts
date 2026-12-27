export interface RouteOptimizeStopInput {
  stop_id: string;
  lat: number;
  lng: number;
  demand_kg: number;
  window_start_min: number;
  window_end_min: number;
  service_minutes?: number;
}

export interface RouteOptimizePayload {
  vehicle_id: string;
  vehicle_capacity_kg: number;
  depot_lat: number;
  depot_lng: number;
  speed_kmh?: number;
  stops: RouteOptimizeStopInput[];
}

export interface RouteOptimizeResult {
  source: 'route-service' | 'local-fallback';
  vehicle_id: string;
  ordered_stop_ids: string[];
  total_distance_km: number;
  estimated_total_minutes: number;
  warnings: string[];
}

export interface TrackingEtaResult {
  source: 'tracking-service' | 'local-fallback';
  shipment_id: string;
  eta_minutes: number;
  distance_km: number;
  status: string;
}

/**
 * Bounded HTTP client for calling the Python FastAPI route-service and tracking-service
 * with X-Request-Id propagation, AbortController timeouts, and graceful local fallback.
 */
export class PythonServicesClient {
  private readonly timeoutMs: number;

  constructor(timeoutMs = 3000) {
    this.timeoutMs = timeoutMs;
  }

  public async optimizeRoute(
    payload: RouteOptimizePayload,
    correlationId?: string
  ): Promise<RouteOptimizeResult> {
    const baseUrl = (process.env.ROUTE_SERVICE_URL || 'http://localhost:8001').replace(/\/+$/, '');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(`${baseUrl}/api/v1/routes/optimize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(correlationId ? { 'X-Request-Id': correlationId } : {}),
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`route-service HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        vehicle_id: string;
        ordered_stops: Array<{ stop_id: string }>;
        total_distance_km: number;
        estimated_total_minutes: number;
        warnings?: string[];
      };

      return {
        source: 'route-service',
        vehicle_id: data.vehicle_id,
        ordered_stop_ids: (data.ordered_stops || []).map((s) => s.stop_id),
        total_distance_km: data.total_distance_km,
        estimated_total_minutes: data.estimated_total_minutes,
        warnings: data.warnings ?? [],
      };
    } catch {
      // Graceful degradation: preserve input order & compute approximate estimate
      const totalMinutes = Math.max(15, payload.stops.length * 18);
      return {
        source: 'local-fallback',
        vehicle_id: payload.vehicle_id,
        ordered_stop_ids: payload.stops.map((s) => s.stop_id),
        total_distance_km: Number((payload.stops.length * 6.5).toFixed(2)),
        estimated_total_minutes: totalMinutes,
        warnings: ['route-service unavailable; returned local fallback sequence'],
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public async getShipmentEta(
    shipmentId: string,
    destLat = 37.7749,
    destLng = -122.4194,
    correlationId?: string
  ): Promise<TrackingEtaResult> {
    const baseUrl = (process.env.TRACKING_SERVICE_URL || 'http://localhost:8002').replace(
      /\/+$/,
      ''
    );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const url = `${baseUrl}/api/v1/tracking/shipments/${encodeURIComponent(
        shipmentId
      )}/eta?dest_lat=${destLat}&dest_lng=${destLng}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: correlationId ? { 'X-Request-Id': correlationId } : undefined,
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`tracking-service HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        shipment_id: string;
        eta_minutes: number;
        remaining_distance_km?: number;
        status?: string;
      };

      return {
        source: 'tracking-service',
        shipment_id: data.shipment_id,
        eta_minutes: data.eta_minutes,
        distance_km: data.remaining_distance_km ?? 0,
        status: data.status ?? 'ON_TIME',
      };
    } catch {
      return {
        source: 'local-fallback',
        shipment_id: shipmentId,
        eta_minutes: 30,
        distance_km: 15,
        status: 'ESTIMATED_FALLBACK',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export const pythonServicesClient = new PythonServicesClient();
