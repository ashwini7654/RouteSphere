'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Truck, Wrench } from 'lucide-react';
import { UserRole } from '@routesphere/shared';
import { RoleGuard } from '@/components/role-guard';
import { fetchFleetVehiclesWithFallback } from '@/lib/api-client';
import { FleetVehicle, INITIAL_FLEET_VEHICLES } from '@/lib/mock-data';

const MAINTENANCE_BADGE: Record<FleetVehicle['maintenanceStatus'], string> = {
  HEALTHY: 'bg-emerald-50 text-emerald-700',
  DUE_SOON: 'bg-amber-50 text-amber-800',
  IN_SERVICE: 'bg-rose-50 text-rose-700',
};

export default function FleetPage() {
  const { data: vehicles = INITIAL_FLEET_VEHICLES } = useQuery({
    queryKey: ['fleet-vehicles'],
    queryFn: async () => (await fetchFleetVehiclesWithFallback()).items,
    initialData: INITIAL_FLEET_VEHICLES,
  });
  const [statusFilter, setStatusFilter] = useState<'ALL' | FleetVehicle['maintenanceStatus']>(
    'ALL'
  );

  const visibleVehicles = vehicles.filter(
    (v) => statusFilter === 'ALL' || v.maintenanceStatus === statusFilter
  );

  return (
    <RoleGuard
      pathname="/fleet"
      requiredRoles={[UserRole.FLEET_ADMIN, UserRole.DISPATCHER]}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Truck className="h-6 w-6 text-sky-600" aria-hidden="true" />
              Fleet Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Vehicle roster, driver assignments, maintenance readiness, and payload capacity.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="fleet-maint-filter" className="text-xs font-medium text-slate-600">
              Maintenance:
            </label>
            <select
              id="fleet-maint-filter"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | FleetVehicle['maintenanceStatus'])
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-sky-500 focus:outline-none"
            >
              <option value="ALL">All Units</option>
              <option value="HEALTHY">Healthy</option>
              <option value="DUE_SOON">Due Soon</option>
              <option value="IN_SERVICE">In Service</option>
            </select>
          </div>
        </div>

        <section aria-label="Fleet Vehicles" className="grid gap-4 sm:grid-cols-2">
          {visibleVehicles.map((vehicle) => {
            const utilizationPct = Math.round(
              (vehicle.currentLoadKg / vehicle.capacityKg) * 100
            );
            return (
              <article
                key={vehicle.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-mono text-base font-bold text-slate-900">
                        {vehicle.id}
                      </h2>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {vehicle.type}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Plate: <span className="font-mono">{vehicle.plateNumber}</span> &bull;
                      Driver: <strong>{vehicle.assignedDriver}</strong>
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${MAINTENANCE_BADGE[vehicle.maintenanceStatus]}`}
                  >
                    <Wrench className="h-3 w-3" aria-hidden="true" />
                    {vehicle.maintenanceStatus}
                  </span>
                </div>

                <div className="mt-4">
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Payload Capacity</span>
                    <span className="font-mono">
                      {vehicle.currentLoadKg} / {vehicle.capacityKg} kg ({utilizationPct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        utilizationPct > 85 ? 'bg-amber-500' : 'bg-sky-600'
                      }`}
                      style={{ width: `${utilizationPct}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span>Next service: {vehicle.nextServiceDate}</span>
                  <span
                    className={`font-semibold ${
                      vehicle.telemetryState === 'ONLINE'
                        ? 'text-emerald-600'
                        : 'text-slate-400'
                    }`}
                  >
                    Telemetry {vehicle.telemetryState}
                  </span>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </RoleGuard>
  );
}
