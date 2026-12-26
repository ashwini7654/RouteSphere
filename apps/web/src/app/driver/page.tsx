'use client';

import React, { useState } from 'react';
import { CheckCircle2, ClipboardCheck, MapPin, PackageCheck } from 'lucide-react';
import { UserRole } from '@routesphere/shared';
import { RoleGuard } from '@/components/role-guard';
import { DriverStop, INITIAL_DRIVER_STOPS } from '@/lib/mock-data';
import { proofOfDeliverySchema } from '@/lib/schemas';

export default function DriverPage() {
  const [stops, setStops] = useState<DriverStop[]>(INITIAL_DRIVER_STOPS);
  const [selectedStopId, setSelectedStopId] = useState<string>(INITIAL_DRIVER_STOPS[1].id);
  const [recipientName, setRecipientName] = useState('');
  const [signatureCode, setSignatureCode] = useState('');
  const [condition, setCondition] = useState<'INTACT' | 'MINOR_DAMAGE' | 'REFUSED'>('INTACT');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [podSuccess, setPodSuccess] = useState<string | null>(null);

  const handleStatusChange = (stopId: string, nextStatus: DriverStop['status']) => {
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

  return (
    <RoleGuard pathname="/driver" requiredRoles={[UserRole.DRIVER, UserRole.FLEET_ADMIN]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <PackageCheck className="h-6 w-6 text-sky-600" aria-hidden="true" />
            Driver Task Interface
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage assigned route stops, update arrival status, and capture proof of delivery.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-5">
          {/* Assigned Stops */}
          <section aria-label="Assigned Stops" className="space-y-3 lg:col-span-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Assigned Route Stops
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
                      Stop #{stop.sequence} &bull; {stop.shipmentId}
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
                        : stop.status === 'ARRIVED'
                          ? 'bg-sky-50 text-sky-700'
                          : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {stop.status}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <span>
                    Window: <strong>{stop.window}</strong> &bull; {stop.packages} packages
                  </span>
                  <div className="flex gap-2">
                    {stop.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(stop.id, 'ARRIVED')}
                        className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-medium text-sky-700 hover:bg-sky-100"
                      >
                        Mark Arrived
                      </button>
                    )}
                    {stop.status !== 'DELIVERED' && (
                      <button
                        type="button"
                        onClick={() => setSelectedStopId(stop.id)}
                        className="rounded-lg bg-slate-900 px-2.5 py-1 font-medium text-white hover:bg-slate-800"
                      >
                        Capture POD
                      </button>
                    )}
                  </div>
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
