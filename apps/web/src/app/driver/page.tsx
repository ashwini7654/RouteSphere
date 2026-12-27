'use client';

import React, { useState } from 'react';
import { CheckCircle2, ClipboardCheck, MapPin, PackageCheck, Route } from 'lucide-react';
import { UserRole } from '@routesphere/shared';
import { RoleGuard } from '@/components/role-guard';
import { INITIAL_DRIVER_STOPS } from '@/lib/mock-data';
import { proofOfDeliverySchema } from '@/lib/schemas';

type DriverStopStatus = 'PENDING' | 'ARRIVED' | 'PICKED_UP' | 'OUT_FOR_DELIVERY' | 'DELIVERED';

interface EnhancedDriverStop {
  id: string;
  sequence: number;
  shipmentId: string;
  trackingId: string;
  facilityOrCustomer: string;
  address: string;
  window: string;
  status: DriverStopStatus;
  packages: number;
  distanceKm: number;
}

const INITIAL_ENHANCED_STOPS: EnhancedDriverStop[] = INITIAL_DRIVER_STOPS.map(
  (stop, index) => ({
    ...stop,
    distanceKm: [14.2, 22.8, 8.5][index] ?? 10.0,
  })
);

export default function DriverPage() {
  const [stops, setStops] = useState<EnhancedDriverStop[]>(INITIAL_ENHANCED_STOPS);
  const [selectedStopId, setSelectedStopId] = useState<string>(INITIAL_ENHANCED_STOPS[1].id);
  const [recipientName, setRecipientName] = useState('');
  const [signatureCode, setSignatureCode] = useState('');
  const [condition, setCondition] = useState<'INTACT' | 'MINOR_DAMAGE' | 'REFUSED'>('INTACT');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [podSuccess, setPodSuccess] = useState<string | null>(null);

  const handleStatusChange = (stopId: string, nextStatus: DriverStopStatus) => {
    setStops((prev) =>
      prev.map((s) => (s.id === stopId ? { ...s, status: nextStatus } : s))
    );
  };

  const handlePodSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPodSuccess(null);

    const parsed = proofOfDeliverySchema.safeParse({
      stopId: selectedStopId,
      recipientName,
      signatureCode,
      condition,
      notes: notes || undefined,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    handleStatusChange(parsed.data.stopId, 'DELIVERED');
    setPodSuccess(
      `Proof of delivery recorded for stop ${parsed.data.stopId} (Recipient: ${parsed.data.recipientName}).`
    );
    setRecipientName('');
    setSignatureCode('');
    setNotes('');
  };

  const completedCount = stops.filter((s) => s.status === 'DELIVERED').length;
  const remainingCount = stops.length - completedCount;
  const totalDistanceKm = stops.reduce((sum, s) => sum + s.distanceKm, 0).toFixed(1);

  return (
    <RoleGuard pathname="/driver" requiredRoles={[UserRole.DRIVER, UserRole.FLEET_ADMIN]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <PackageCheck className="h-6 w-6 text-sky-600" aria-hidden="true" />
            Delivery Agent Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Shift progress, prioritized route stops, status updates, and proof-of-delivery capture.
          </p>
        </div>

        {/* Shift KPIs */}
        <section aria-label="Shift KPIs" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Assigned Stops</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{stops.length}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Completed</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{completedCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Remaining</p>
            <p className="mt-1 text-2xl font-bold text-sky-700">{remainingCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500">Route Distance</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{totalDistanceKm} km</p>
          </div>
        </section>

        {/* Mini Route Map */}
        <section
          aria-label="Mini Route Map"
          className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-white shadow-sm"
        >
          <div className="mb-2 flex items-center justify-between text-xs text-slate-300">
            <span className="flex items-center gap-1.5 font-semibold">
              <Route className="h-4 w-4 text-sky-400" aria-hidden="true" />
              Active Route Sequence (RT-BAY-04)
            </span>
            <span>Unit VEH-204</span>
          </div>
          <svg viewBox="0 0 600 90" className="h-20 w-full" role="img" aria-label="Driver stop sequence map">
            <line x1="60" y1="45" x2="540" y2="45" stroke="#334155" strokeWidth="4" />
            {stops.map((stop, idx) => {
              const x = 100 + idx * 200;
              const isSelected = stop.id === selectedStopId;
              const fill =
                stop.status === 'DELIVERED'
                  ? '#10b981'
                  : isSelected
                    ? '#38bdf8'
                    : '#94a3b8';
              return (
                <g key={stop.id}>
                  <circle cx={x} cy="45" r={isSelected ? 12 : 9} fill={fill} />
                  <text x={x} y="75" textAnchor="middle" fill="#cbd5e1" fontSize="11">
                    #{stop.sequence} {stop.shipmentId}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        <div className="grid gap-6 lg:grid-cols-5">
          {/* Assigned Stops */}
          <section aria-label="Assigned Stops" className="space-y-3 lg:col-span-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Prioritized Stop List
            </h2>
            {stops.map((stop) => (
              <article
                key={stop.id}
                className={`rounded-xl border bg-white p-4 shadow-sm ${
                  selectedStopId === stop.id ? 'border-sky-400 ring-1 ring-sky-200' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-sky-700">
                      Stop #{stop.sequence} &bull; {stop.shipmentId} &bull; {stop.distanceKm} km
                    </span>
                    <h3 className="mt-0.5 text-base font-semibold text-slate-900">
                      {stop.facilityOrCustomer}
                    </h3>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {stop.address}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      stop.status === 'DELIVERED'
                        ? 'bg-emerald-50 text-emerald-700'
                        : stop.status === 'PENDING'
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-sky-50 text-sky-700'
                    }`}
                  >
                    {stop.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <span>
                    Window: <strong>{stop.window}</strong> &bull; {stop.packages} packages
                  </span>
                  {stop.status !== 'DELIVERED' && (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleStatusChange(stop.id, 'ARRIVED')}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Arrived
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(stop.id, 'PICKED_UP')}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Picked Up
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(stop.id, 'OUT_FOR_DELIVERY')}
                        className="rounded-md border border-sky-200 bg-sky-50 px-2 py-1 font-medium text-sky-700 hover:bg-sky-100"
                      >
                        Out for Delivery
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedStopId(stop.id)}
                        className="rounded-md bg-slate-900 px-2.5 py-1 font-medium text-white hover:bg-slate-800"
                      >
                        Delivered / POD
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </section>

          {/* Proof of Delivery Form */}
          <section
            aria-label="Proof of Delivery"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2"
          >
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <ClipboardCheck className="h-5 w-5 text-sky-600" aria-hidden="true" />
              Proof of Delivery (POD)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Complete recipient verification to mark the selected stop delivered.
            </p>

            {podSuccess && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{podSuccess}</span>
              </div>
            )}

            <form onSubmit={handlePodSubmit} noValidate className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="pod-stop" className="block text-xs font-medium text-slate-700">
                  Target Stop
                </label>
                <select
                  id="pod-stop"
                  value={selectedStopId}
                  onChange={(e) => setSelectedStopId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                >
                  {stops.map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.sequence} — {s.shipmentId} ({s.facilityOrCustomer})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pod-recipient" className="block text-xs font-medium text-slate-700">
                  Recipient Full Name
                </label>
                <input
                  id="pod-recipient"
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Dr. Jordan Lee"
                  aria-invalid={Boolean(errors.recipientName)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
                {errors.recipientName && (
                  <p role="alert" className="mt-1 text-xs text-rose-600">
                    {errors.recipientName}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="pod-signature" className="block text-xs font-medium text-slate-700">
                  Signature / Confirmation Code
                </label>
                <input
                  id="pod-signature"
                  type="text"
                  value={signatureCode}
                  onChange={(e) => setSignatureCode(e.target.value)}
                  placeholder="SIG-4821"
                  aria-invalid={Boolean(errors.signatureCode)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
                {errors.signatureCode && (
                  <p role="alert" className="mt-1 text-xs text-rose-600">
                    {errors.signatureCode}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="pod-condition" className="block text-xs font-medium text-slate-700">
                  Cargo Condition
                </label>
                <select
                  id="pod-condition"
                  value={condition}
                  onChange={(e) =>
                    setCondition(e.target.value as 'INTACT' | 'MINOR_DAMAGE' | 'REFUSED')
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                >
                  <option value="INTACT">Intact</option>
                  <option value="MINOR_DAMAGE">Minor Damage</option>
                  <option value="REFUSED">Refused</option>
                </select>
              </div>

              <div>
                <label htmlFor="pod-notes" className="block text-xs font-medium text-slate-700">
                  Delivery Notes (optional)
                </label>
                <textarea
                  id="pod-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Left at cold-chain dock B..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                Submit Proof of Delivery
              </button>
            </form>
          </section>
        </div>
      </div>
    </RoleGuard>
  );
}
