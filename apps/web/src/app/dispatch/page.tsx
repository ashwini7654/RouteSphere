'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Compass, MapPin, Navigation, Search, Signal } from 'lucide-react';
import { UserRole } from '@routesphere/shared';
import { RoleGuard } from '@/components/role-guard';
import { fetchShipmentsWithFallback } from '@/lib/api-client';
import {
  INITIAL_DISPATCH_SHIPMENTS,
  SIMULATED_GPS_MARKERS,
  ShipmentStatus,
} from '@/lib/mock-data';

const STATUS_BADGE_CLASSES: Record<ShipmentStatus, string> = {
  CREATED: 'bg-slate-100 text-slate-700',
  STAGED: 'bg-indigo-50 text-indigo-700',
  IN_TRANSIT: 'bg-sky-50 text-sky-700',
  OUT_FOR_DELIVERY: 'bg-amber-50 text-amber-700',
  DELAYED: 'bg-rose-50 text-rose-700',
  DELIVERED: 'bg-emerald-50 text-emerald-700',
};

export default function DispatchPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ShipmentStatus>('ALL');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    SIMULATED_GPS_MARKERS[0].vehicleId
  );

  const { data: shipments = INITIAL_DISPATCH_SHIPMENTS } = useQuery({
    queryKey: ['dispatch-shipments'],
    queryFn: async () => (await fetchShipmentsWithFallback()).items,
    initialData: INITIAL_DISPATCH_SHIPMENTS,
  });

  const { data: gpsMarkers = SIMULATED_GPS_MARKERS } = useQuery({
    queryKey: ['dispatch-gps-markers'],
    queryFn: async () => SIMULATED_GPS_MARKERS,
    initialData: SIMULATED_GPS_MARKERS,
  });

  const filteredShipments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shipments.filter((item) => {
      const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
      const matchesQuery =
        !q ||
        item.id.toLowerCase().includes(q) ||
        item.trackingId.toLowerCase().includes(q) ||
        item.customer.toLowerCase().includes(q) ||
        item.assignedDriver.toLowerCase().includes(q) ||
        item.routeCode.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [shipments, search, statusFilter]);

  const activeMarker =
    gpsMarkers.find((m) => m.vehicleId === selectedVehicleId) ?? gpsMarkers[0];

  return (
    <RoleGuard
      pathname="/dispatch"
      requiredRoles={[UserRole.DISPATCHER, UserRole.FLEET_ADMIN]}
    >
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Compass className="h-6 w-6 text-sky-600" aria-hidden="true" />
              Dispatcher Console
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Live GPS telemetry, active shipment routes, and exception monitoring.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700">
              Active Fleet: {gpsMarkers.filter((m) => m.status !== 'IDLE').length} /{' '}
              {gpsMarkers.length}
            </span>
            <span className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-medium text-rose-700">
              Delayed: {shipments.filter((s) => s.status === 'DELAYED').length}
            </span>
          </div>
        </div>

        {/* Simulated Live GPS Map & Selected Vehicle Telemetry */}
        <section
          aria-label="Live GPS Map"
          className="grid gap-4 lg:grid-cols-3"
        >
          <div className="relative h-72 overflow-hidden rounded-xl border border-slate-200 bg-slate-900 p-4 text-white lg:col-span-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="flex items-center gap-1.5 font-medium">
                <Signal className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                Bay Area Telemetry Grid (Live GPS Feed)
              </span>
              <span>Click a marker to inspect</span>
            </div>

            {/* Grid backdrop */}
            <div
              className="pointer-events-none absolute inset-0 opacity-15"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
                backgroundSize: '36px 36px',
              }}
            />

            {gpsMarkers.map((marker) => {
              const isSelected = marker.vehicleId === activeMarker.vehicleId;
              const markerColor =
                marker.status === 'DELAYED'
                  ? 'bg-rose-500 ring-rose-300'
                  : marker.status === 'ON_TIME'
                    ? 'bg-emerald-500 ring-emerald-300'
                    : 'bg-slate-400 ring-slate-200';

              return (
                <button
                  key={marker.vehicleId}
                  type="button"
                  onClick={() => setSelectedVehicleId(marker.vehicleId)}
                  style={{ left: `${marker.mapX}%`, top: `${marker.mapY}%` }}
                  aria-label={`Inspect ${marker.vehicleId} (${marker.status})`}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-2.5 py-1 text-xs font-semibold text-white shadow-lg transition ${markerColor} ${
                    isSelected ? 'scale-110 ring-4' : 'opacity-90 hover:opacity-100'
                  }`}
                >
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {marker.vehicleId}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Navigation className="h-4 w-4 text-sky-600" aria-hidden="true" />
              Selected Unit: {activeMarker.vehicleId}
            </h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Driver</dt>
                <dd className="font-medium text-slate-900">{activeMarker.driverName}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Shipment</dt>
                <dd className="font-mono text-slate-900">{activeMarker.shipmentId}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Coordinates</dt>
                <dd className="font-mono text-xs text-slate-700">
                  {activeMarker.lat.toFixed(4)}, {activeMarker.lng.toFixed(4)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Speed / Heading</dt>
                <dd className="text-slate-900">
                  {activeMarker.speedKmh} km/h ({activeMarker.heading})
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Last Ping</dt>
                <dd className="text-slate-700">{activeMarker.lastPing}</dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Filters & Active Shipments Table */}
        <section
          aria-label="Active Shipments"
          className="rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <label htmlFor="dispatch-search" className="sr-only">
                Search shipments
              </label>
              <input
                id="dispatch-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search shipment, driver, route..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="dispatch-status-filter" className="text-xs font-medium text-slate-600">
                Status:
              </label>
              <select
                id="dispatch-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ShipmentStatus)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-sky-500 focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="STAGED">Staged</option>
                <option value="IN_TRANSIT">In Transit</option>
                <option value="DELAYED">Delayed</option>
                <option value="DELIVERED">Delivered</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Shipment</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Driver / Unit</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">ETA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredShipments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No shipments match the current search or status filter.
                    </td>
                  </tr>
                ) : (
                  filteredShipments.map((shp) => (
                    <tr key={shp.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-slate-900">{shp.id}</div>
                        <div className="font-mono text-xs text-slate-500">{shp.trackingId}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{shp.customer}</div>
                        <div className="text-xs text-slate-500">
                          {shp.origin} &rarr; {shp.destination}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {shp.routeCode}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-900">{shp.assignedDriver}</div>
                        <div className="font-mono text-xs text-slate-500">{shp.vehicleId}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE_CLASSES[shp.status]}`}
                        >
                          {shp.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{shp.eta}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </RoleGuard>
  );
}
