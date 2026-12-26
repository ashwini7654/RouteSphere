'use client';

import React, { useState } from 'react';
import { CheckSquare, Warehouse } from 'lucide-react';
import { UserRole } from '@routesphere/shared';
import { RoleGuard } from '@/components/role-guard';
import { INITIAL_WAREHOUSE_QUEUE, WarehouseQueueItem } from '@/lib/mock-data';

const NEXT_STAGE: Record<
  WarehouseQueueItem['stagingStatus'],
  WarehouseQueueItem['stagingStatus'] | null
> = {
  AWAITING_CHECK: 'INSPECTED',
  INSPECTED: 'STAGED',
  STAGED: 'DISPATCHED',
  DISPATCHED: null,
};

export default function WarehousePage() {
  const [queue, setQueue] = useState<WarehouseQueueItem[]>(INITIAL_WAREHOUSE_QUEUE);
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'INBOUND' | 'OUTBOUND'>('ALL');

  const visibleItems = queue.filter(
    (item) => directionFilter === 'ALL' || item.direction === directionFilter
  );

  const advanceStage = (id: string) => {
    setQueue((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = NEXT_STAGE[item.stagingStatus];
        return next ? { ...item, stagingStatus: next } : item;
      })
    );
  };

  return (
    <RoleGuard
      pathname="/warehouse"
      requiredRoles={[UserRole.WAREHOUSE_OPERATOR, UserRole.FLEET_ADMIN]}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Warehouse className="h-6 w-6 text-sky-600" aria-hidden="true" />
              Warehouse Operations
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Inbound/outbound dock queue, inspection checks, and outbound staging readiness.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {(['ALL', 'INBOUND', 'OUTBOUND'] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => setDirectionFilter(dir)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  directionFilter === dir
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {dir}
              </button>
            ))}
          </div>
        </div>

        <section
          aria-label="Dock Queue"
          className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Dock Bay</th>
                  <th className="px-4 py-3">Direction</th>
                  <th className="px-4 py-3">Shipment</th>
                  <th className="px-4 py-3">Carrier / Unit</th>
                  <th className="px-4 py-3">Weight</th>
                  <th className="px-4 py-3">Staging Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleItems.map((item) => {
                  const nextStage = NEXT_STAGE[item.stagingStatus];
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                        {item.dockBay}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-semibold ${
                            item.direction === 'INBOUND'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-sky-50 text-sky-800'
                          }`}
                        >
                          {item.direction}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono font-medium text-slate-900">
                          {item.shipmentId}
                        </div>
                        <div className="font-mono text-xs text-slate-500">{item.trackingId}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{item.carrierOrVehicle}</td>
                      <td className="px-4 py-3 text-slate-700">{item.weightKg} kg</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                          {item.stagingStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {nextStage ? (
                          <button
                            type="button"
                            onClick={() => advanceStage(item.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                          >
                            <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                            Mark {nextStage}
                          </button>
                        ) : (
                          <span className="text-xs font-medium text-emerald-600">Completed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </RoleGuard>
  );
}
