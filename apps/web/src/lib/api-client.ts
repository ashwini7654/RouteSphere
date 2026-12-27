import {
  DispatchShipment,
  FleetVehicle,
  INITIAL_DISPATCH_SHIPMENTS,
  INITIAL_FLEET_VEHICLES,
  TRACKED_SHIPMENTS_BY_ID,
  TrackedShipment,
} from './mock-data';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const AUTH_STORAGE_KEY = 'routesphere_auth_session';

export function getStoredAccessToken(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { accessToken?: string };
    return parsed.accessToken;
  } catch {
    return undefined;
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 2500
): Promise<T> {
  const token = getStoredAccessToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`API HTTP ${res.status}`);
    }

    const body = (await res.json()) as { success: boolean; data: T };
    if (!body.success) {
      throw new Error('API returned unsuccessful envelope');
    }
    return body.data;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchShipmentsWithFallback(): Promise<{
  items: DispatchShipment[];
  source: 'api' | 'mock-fallback';
}> {
  if (!getStoredAccessToken()) {
    return { items: INITIAL_DISPATCH_SHIPMENTS, source: 'mock-fallback' };
  }
  try {
    const rows = await apiRequest<
      Array<{
        id: string;
        trackingId: string;
        customerName: string;
        origin: string;
        destination: string;
        status: DispatchShipment['status'];
        priority: DispatchShipment['priority'];
        weightKg: number;
        eta: string;
      }>
    >('/api/v1/shipments?page=1&pageSize=25');

    return {
      source: 'api',
      items: rows.map((r) => ({
        id: r.id,
        trackingId: r.trackingId,
        customer: r.customerName,
        origin: r.origin,
        destination: r.destination,
        status: r.status,
        priority: r.priority,
        assignedDriver: 'Assigned',
        vehicleId: 'VEH-304',
        routeCode: 'RT-LIVE',
        eta: r.eta,
      })),
    };
  } catch {
    return { items: INITIAL_DISPATCH_SHIPMENTS, source: 'mock-fallback' };
  }
}

export async function fetchFleetVehiclesWithFallback(): Promise<{
  items: FleetVehicle[];
  source: 'api' | 'mock-fallback';
}> {
  if (!getStoredAccessToken()) {
    return { items: INITIAL_FLEET_VEHICLES, source: 'mock-fallback' };
  }
  try {
    const rows = await apiRequest<
      Array<{
        id: string;
        plateNumber: string;
        type: FleetVehicle['type'];
        capacityKg: number;
        status: 'AVAILABLE' | 'ON_ROUTE' | 'IN_SERVICE';
      }>
    >('/api/v1/vehicles');

    return {
      source: 'api',
      items: rows.map((v) => ({
        id: v.id,
        plateNumber: v.plateNumber,
        type: v.type,
        capacityKg: v.capacityKg,
        currentLoadKg: Math.round(v.capacityKg * 0.45),
        assignedDriver: v.status === 'ON_ROUTE' ? 'Active Driver' : 'Unassigned',
        maintenanceStatus: v.status === 'IN_SERVICE' ? 'IN_SERVICE' : 'HEALTHY',
        nextServiceDate: '2027-01-20',
        telemetryState: v.status === 'IN_SERVICE' ? 'OFFLINE' : 'ONLINE',
      })),
    };
  } catch {
    return { items: INITIAL_FLEET_VEHICLES, source: 'mock-fallback' };
  }
}

export async function transitionShipmentStatusApi(
  shipmentId: string,
  status: DispatchShipment['status']
): Promise<boolean> {
  if (!getStoredAccessToken()) return false;
  try {
    await apiRequest(`/api/v1/shipments/${encodeURIComponent(shipmentId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return true;
  } catch {
    return false;
  }
}

export async function lookupTrackingWithFallback(
  trackingId: string
): Promise<TrackedShipment | null> {
  const normalized = trackingId.trim().toUpperCase();
  if (getStoredAccessToken()) {
    try {
      const rows = await apiRequest<
        Array<{
          id: string;
          trackingId: string;
          origin: string;
          destination: string;
          status: DispatchShipment['status'];
          eta: string;
        }>
      >(`/api/v1/shipments?search=${encodeURIComponent(normalized)}`);
      const match = rows.find((r) => r.trackingId.toUpperCase() === normalized);
      if (match) {
        return {
          trackingId: match.trackingId,
          shipmentId: match.id,
          status: match.status,
          origin: match.origin,
          destination: match.destination,
          eta: match.eta,
          currentLocation: match.origin,
          carrierVehicle: 'Live API Unit',
          timeline: [
            {
              id: 'EVT-LIVE-1',
              timestamp: 'Live',
              location: match.origin,
              status: match.status,
              detail: `Current status: ${match.status}`,
              completed: match.status === 'DELIVERED',
            },
          ],
        };
      }
    } catch {
      // Fall back to deterministic fixtures
    }
  }
  return TRACKED_SHIPMENTS_BY_ID[normalized] ?? null;
}
