'use client';

import React, { useState } from 'react';
import { CheckCircle2, Clock, MapPin, Search } from 'lucide-react';
import { lookupTrackingWithFallback } from '@/lib/api-client';
import { TRACKED_SHIPMENTS_BY_ID, TrackedShipment } from '@/lib/mock-data';
import { trackingLookupSchema } from '@/lib/schemas';

export default function TrackPage() {
  const [trackingInput, setTrackingInput] = useState('TRK-90421');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);
  const [shipment, setShipment] = useState<TrackedShipment | null>(
    TRACKED_SHIPMENTS_BY_ID['TRK-90421']
  );

  const performLookup = async (rawId: string) => {
    setNotFoundError(null);
    const parsed = trackingLookupSchema.safeParse({ trackingId: rawId });
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? 'Invalid tracking ID.');
      return;
    }

    setValidationError(null);
    const normalized = parsed.data.trackingId.toUpperCase();
    const match = await lookupTrackingWithFallback(normalized);
    if (!match) {
      setShipment(null);
      setNotFoundError(`No shipment found for tracking ID "${normalized}".`);
      return;
    }
    setShipment(match);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLookup(trackingInput);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <MapPin className="h-6 w-6 text-sky-600" aria-hidden="true" />
          Customer Shipment Tracking
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter your tracking ID to view live delivery progress, status, and estimated arrival.
        </p>
      </div>

      <section
        aria-label="Tracking Lookup"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="tracking-id-input" className="sr-only">
              Tracking ID
            </label>
            <input
              id="tracking-id-input"
              type="text"
              value={trackingInput}
              onChange={(e) => setTrackingInput(e.target.value)}
              placeholder="e.g., TRK-90421"
              aria-invalid={Boolean(validationError)}
              aria-describedby={validationError ? 'tracking-id-error' : undefined}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            {validationError && (
              <p id="tracking-id-error" role="alert" className="mt-1 text-xs text-rose-600">
                {validationError}
              </p>
            )}
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Track Shipment
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Active Tracking IDs:</span>
          {Object.keys(TRACKED_SHIPMENTS_BY_ID).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTrackingInput(id);
                performLookup(id);
              }}
              className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-700 hover:bg-slate-200"
            >
              {id}
            </button>
          ))}
        </div>
      </section>

      {notFoundError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          {notFoundError}
        </div>
      )}

      {shipment && (
        <section
          aria-label="Shipment Tracking Details"
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <span className="font-mono text-xs text-slate-500">
                {shipment.shipmentId} &bull; {shipment.trackingId}
              </span>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                {shipment.origin} &rarr; {shipment.destination}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Current location: <strong>{shipment.currentLocation}</strong>
              </p>
            </div>
            <div className="text-right">
              <span
                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                  shipment.status === 'DELAYED'
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-sky-50 text-sky-700'
                }`}
              >
                {shipment.status}
              </span>
              <p className="mt-2 flex items-center justify-end gap-1 text-sm font-semibold text-slate-900">
                <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                ETA: {shipment.eta}
              </p>
            </div>
          </div>

          <ol className="mt-6 space-y-4">
            {shipment.timeline.map((event) => (
              <li key={event.id} className="flex gap-3">
                <div className="mt-0.5">
                  <CheckCircle2
                    className={`h-5 w-5 ${
                      event.completed ? 'text-emerald-600' : 'text-slate-300'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{event.status}</p>
                    <span className="font-mono text-xs text-slate-500">{event.timestamp}</span>
                  </div>
                  <p className="text-xs font-medium text-slate-600">{event.location}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{event.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
