'use client';

import React, { useMemo, useState } from 'react';
import {
  Bot,
  CalendarClock,
  CheckCircle2,
  MapPin,
  MessageSquarePlus,
  Package,
  Phone,
  Search,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import { UserRole } from '@routesphere/shared';
import { openAiAssistantWithPrompt } from '@/components/app-shell';
import { RoleGuard } from '@/components/role-guard';
import { useAuth } from '@/lib/auth-context';
import {
  CUSTOMER_SHIPMENTS,
  CustomerShipmentDetail,
} from '@/lib/mock-data';

type FilterPill = 'ALL' | CustomerShipmentDetail['status'];

const FILTER_PILLS: Array<{ value: FilterPill; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'IN_TRANSIT', label: 'In Transit' },
  { value: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'DELAYED', label: 'Delayed' },
];

const STATUS_BADGE: Record<CustomerShipmentDetail['status'], string> = {
  IN_TRANSIT: 'bg-sky-50 text-sky-700',
  OUT_FOR_DELIVERY: 'bg-amber-50 text-amber-800',
  DELAYED: 'bg-rose-50 text-rose-700',
  DELIVERED: 'bg-emerald-50 text-emerald-700',
};

export default function CustomerDashboardPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterPill>('ALL');
  const [selectedId, setSelectedId] = useState<string>(CUSTOMER_SHIPMENTS[0].id);
  const [showPhoneDialog, setShowPhoneDialog] = useState(false);
  const [actionMode, setActionMode] = useState<'note' | 'reschedule' | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [slotInput, setSlotInput] = useState('Tomorrow 10:00 – 12:00 UTC');
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const myShipments = useMemo(() => {
    const email = user?.email?.toLowerCase();
    const matched = CUSTOMER_SHIPMENTS.filter((s) => s.customerEmail === email);
    return matched.length > 0 ? matched : CUSTOMER_SHIPMENTS;
  }, [user?.email]);

  const filteredShipments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return myShipments.filter((s) => {
      const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
      const matchesQuery =
        !q ||
        s.trackingId.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.destinationAddress.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [myShipments, search, statusFilter]);

  const selected =
    filteredShipments.find((s) => s.id === selectedId) ??
    filteredShipments[0] ??
    myShipments[0];

  const activeCount = myShipments.filter((s) => s.status !== 'DELIVERED').length;
  const arrivingTodayCount = myShipments.filter(
    (s) => s.arrivingToday && s.status !== 'DELIVERED'
  ).length;
  const completedCount = myShipments.filter((s) => s.status === 'DELIVERED').length;

  return (
    <RoleGuard
      pathname="/customer"
      requiredRoles={[UserRole.CUSTOMER, UserRole.FLEET_ADMIN]}
    >
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Package className="h-6 w-6 text-sky-600" aria-hidden="true" />
              My Deliveries
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Track your active orders, delivery partner updates, and proof of delivery.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Privacy-Protected Zone Tracking
          </span>
        </div>

        {/* Hero Summary Cards */}
        <section aria-label="Delivery Summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard label="Active Deliveries" value={activeCount} accent="text-sky-700" />
          <SummaryCard label="Arriving Today" value={arrivingTodayCount} accent="text-amber-700" />
          <SummaryCard label="Completed Orders" value={completedCount} accent="text-emerald-700" />
          <SummaryCard label="Total Shipments" value={myShipments.length} accent="text-slate-900" />
        </section>

        {/* Search & Status Filter Pills */}
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="customer-search" className="sr-only">
              Search my shipments
            </label>
            <input
              id="customer-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tracking ID or item..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
            {FILTER_PILLS.map((pill) => (
              <button
                key={pill.value}
                type="button"
                onClick={() => setStatusFilter(pill.value)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  statusFilter === pill.value
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </section>

        {/* Split View: My Shipments List + Selected Shipment Detail */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: My Shipments List */}
          <section aria-label="My Shipments" className="space-y-3 lg:col-span-4">
            {filteredShipments.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                No shipments match your filter.
              </div>
            ) : (
              filteredShipments.map((item) => {
                const isSelected = selected?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setShowPhoneDialog(false);
                      setActionMode(null);
                      setActionBanner(null);
                    }}
                    className={`w-full rounded-xl border bg-white p-4 text-left shadow-sm transition ${
                      isSelected
                        ? 'border-sky-500 ring-2 ring-sky-100'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {item.trackingId}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[item.status]}`}
                      >
                        {item.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <h2 className="mt-1.5 text-sm font-bold text-slate-900">{item.title}</h2>
                    <p className="mt-1 text-xs text-slate-500">{item.eta}</p>
                  </button>
                );
              })
            )}
          </section>

          {/* Right: Detailed Split View */}
          {selected && (
            <section
              aria-label="Selected Shipment Details"
              className="space-y-5 lg:col-span-8"
            >
              {/* Interactive Route Map (Privacy-Safe Zone View) */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-slate-500">
                      {selected.trackingId} &bull; {selected.id}
                    </span>
                    <h2 className="text-lg font-bold text-slate-900">{selected.title}</h2>
                  </div>
                  <span className="text-sm font-semibold text-sky-700">
                    ETA: {selected.eta}
                  </span>
                </div>

                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-900 p-4 text-white">
                  <svg
                    viewBox="0 0 600 160"
                    className="h-36 w-full"
                    role="img"
                    aria-label={`Route map from ${selected.originHub} to ${selected.destinationAddress}`}
                  >
                    {/* Subtle grid */}
                    <path
                      d="M0 40 H600 M0 80 H600 M0 120 H600 M150 0 V160 M300 0 V160 M450 0 V160"
                      stroke="#1e293b"
                      strokeWidth="1"
                    />
                    {/* Full route curve */}
                    <path
                      d="M 60 110 Q 280 20 540 100"
                      fill="none"
                      stroke="#475569"
                      strokeWidth="4"
                      strokeDasharray="8 6"
                    />
                    {/* Active progress line */}
                    <path
                      d="M 60 110 Q 280 20 540 100"
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="4"
                      strokeDasharray="520"
                      strokeDashoffset={520 - (520 * selected.routeProgressPct) / 100}
                    />
                    {/* Origin Hub */}
                    <circle cx="60" cy="110" r="8" fill="#94a3b8" />
                    <text x="60" y="138" textAnchor="middle" fill="#cbd5e1" fontSize="11">
                      Origin Hub
                    </text>

                    {/* Approximate Zone Marker */}
                    {(() => {
                      const t = selected.routeProgressPct / 100;
                      const x = (1 - t) * (1 - t) * 60 + 2 * (1 - t) * t * 280 + t * t * 540;
                      const y = (1 - t) * (1 - t) * 110 + 2 * (1 - t) * t * 20 + t * t * 100;
                      return (
                        <g>
                          <circle cx={x} cy={y} r="14" fill="#38bdf8" fillOpacity="0.25" />
                          <circle cx={x} cy={y} r="7" fill="#38bdf8" />
                        </g>
                      );
                    })()}

                    {/* Destination */}
                    <circle cx="540" cy="100" r="8" fill="#10b981" />
                    <text x="540" y="128" textAnchor="middle" fill="#a7f3d0" fontSize="11">
                      Destination
                    </text>
                  </svg>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    Current Zone: <strong>{selected.approximateZone}</strong>
                  </p>
                </div>

                {/* Quick Actions */}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActionMode(actionMode === 'note' ? null : 'note')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Request Delivery Note
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActionMode(actionMode === 'reschedule' ? null : 'reschedule')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    Reschedule Slot
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openAiAssistantWithPrompt(
                        `Help me with my shipment ${selected.trackingId} (${selected.id}). What is its current status and ETA?`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Bot className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    Need Help?
                  </button>
                </div>

                {actionBanner && (
                  <div
                    role="status"
                    className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
                  >
                    {actionBanner}
                  </div>
                )}

                {actionMode === 'note' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!noteInput.trim()) return;
                      setActionBanner(
                        `Delivery note saved for ${selected.trackingId}: "${noteInput.trim()}"`
                      );
                      setNoteInput('');
                      setActionMode(null);
                    }}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      type="text"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Gate code or drop-off instruction..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Save Note
                    </button>
                  </form>
                )}

                {actionMode === 'reschedule' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setActionBanner(
                        `Reschedule request submitted for ${selected.trackingId}: ${slotInput}`
                      );
                      setActionMode(null);
                    }}
                    className="mt-3 flex flex-wrap gap-2"
                  >
                    <select
                      value={slotInput}
                      onChange={(e) => setSlotInput(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    >
                      <option>Today 16:00 – 18:00 UTC</option>
                      <option>Tomorrow 10:00 – 12:00 UTC</option>
                      <option>Tomorrow 14:00 – 16:00 UTC</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Confirm Slot
                    </button>
                  </form>
                )}
              </div>

              {/* Delivery Partner Card & Shipment Details */}
              <div className="grid gap-5 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="text-sm font-semibold text-slate-900">Delivery Partner</h3>
                  <div className="mt-4 flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-800">
                      {selected.partner.initials}
                    </span>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {selected.partner.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {selected.partner.vehicleType} &bull;{' '}
                        <span className="font-mono">{selected.partner.maskedPlate}</span>
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                      {selected.partner.rating.toFixed(1)}
                    </span>
                  </div>

                  <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-600">
                    <Truck className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {selected.partner.status}
                  </p>

                  <button
                    type="button"
                    onClick={() => setShowPhoneDialog((prev) => !prev)}
                    className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    Contact Partner
                  </button>

                  {showPhoneDialog && (
                    <div
                      role="dialog"
                      aria-label="Masked Contact Info"
                      className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900"
                    >
                      <p className="font-semibold">Privacy-Masked Relay</p>
                      <p className="mt-0.5 font-mono">{selected.partner.maskedPhone}</p>
                    </div>
                  )}
                </div>

                {/* Package Specs & POD */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="text-sm font-semibold text-slate-900">Package &amp; Instructions</h3>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Weight</dt>
                      <dd className="font-medium text-slate-900">{selected.weightKg} kg</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Dimensions</dt>
                      <dd className="font-medium text-slate-900">{selected.dimensionsCm}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Destination</dt>
                      <dd className="text-right font-medium text-slate-900">
                        {selected.destinationAddress}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                    {selected.deliveryInstructions}
                  </p>
                  {selected.podBadge && (
                    <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-800">
                      POD Verified: {selected.podBadge}
                    </div>
                  )}
                </div>
              </div>

              {/* Vertical Milestone Timeline */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-semibold text-slate-900">Delivery Timeline</h3>
                <ol className="mt-4 space-y-3">
                  {selected.milestones.map((m) => (
                    <li key={m.label} className="flex items-start gap-3">
                      <CheckCircle2
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          m.completed ? 'text-emerald-600' : 'text-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="flex flex-1 flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-slate-900">{m.label}</span>
                          <span className="ml-2 text-slate-500">{m.locationZone}</span>
                        </div>
                        <span className="font-mono text-slate-500">{m.timestamp}</span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}

function SummaryCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${accent}`}>{value}</p>
    </div>
  );
}
