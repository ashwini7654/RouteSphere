import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '@routesphere/shared';
import { app } from '../app';
import { getConfig } from '../config/env';
import { shipmentRepository } from '../db/shipment-repository';
import { PythonServicesClient } from '../services/clients/python-services.client';
import { dispatchState } from '../services/dispatch/engine';
import { DispatchQueueService } from '../services/queue/dispatch-queue';

describe('Phase 2 — Persistence, BullMQ Queue & Cross-Service Clients', () => {
  const dispatcherUser = {
    sub: 'USR-DISP-01',
    tenantId: 'tenant-alpha',
    role: UserRole.DISPATCHER,
    email: 'dispatcher@routesphere.dev',
    name: 'Dispatcher One',
  };
  const dispatcherToken = jwt.sign(dispatcherUser, getConfig().jwtSecret, { expiresIn: '15m' });

  afterEach(() => {
    vi.restoreAllMocks();
    dispatchState.reset();
  });

  it('calls route-service for optimization and degrades gracefully on outage', async () => {
    const client = new PythonServicesClient(500);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          vehicle_id: 'VEH-304',
          ordered_stops: [{ stop_id: 'STOP-2' }, { stop_id: 'STOP-1' }],
          total_distance_km: 14.2,
          estimated_total_minutes: 42,
          warnings: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const liveResult = await client.optimizeRoute(
      {
        vehicle_id: 'VEH-304',
        vehicle_capacity_kg: 1200,
        depot_lat: 37.77,
        depot_lng: -122.41,
        stops: [
          {
            stop_id: 'STOP-1',
            lat: 37.8,
            lng: -122.4,
            demand_kg: 200,
            window_start_min: 0,
            window_end_min: 120,
          },
          {
            stop_id: 'STOP-2',
            lat: 37.79,
            lng: -122.39,
            demand_kg: 150,
            window_start_min: 0,
            window_end_min: 90,
          },
        ],
      },
      'req-phase2-001'
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(liveResult.source).toBe('route-service');
    expect(liveResult.ordered_stop_ids).toEqual(['STOP-2', 'STOP-1']);

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const fallbackResult = await client.optimizeRoute({
      vehicle_id: 'VEH-304',
      vehicle_capacity_kg: 1200,
      depot_lat: 37.77,
      depot_lng: -122.41,
      stops: [
        {
          stop_id: 'STOP-1',
          lat: 37.8,
          lng: -122.4,
          demand_kg: 200,
          window_start_min: 0,
          window_end_min: 120,
        },
      ],
    });

    expect(fallbackResult.source).toBe('local-fallback');
    expect(fallbackResult.ordered_stop_ids).toEqual(['STOP-1']);
  });

  it('calls tracking-service for ETA and falls back cleanly on outage', async () => {
    const client = new PythonServicesClient(500);
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const eta = await client.getShipmentEta('SHP-1042');
    expect(eta.source).toBe('local-fallback');
    expect(eta.shipment_id).toBe('SHP-1042');
    expect(eta.eta_minutes).toBeGreaterThan(0);
  });

  it('enqueues dispatch events via in-memory fallback with idempotency and DLQ when Redis is unset', async () => {
    const queue = new DispatchQueueService();
    const first = await queue.enqueueDispatchEvent({
      user: dispatcherUser,
      idempotencyKey: 'idem-queue-001',
      eventType: 'SHIPMENT_DELAYED',
      shipmentId: 'SHP-1045',
      payload: { reason: 'Traffic' },
    });
    expect(first.transport).toBe('in-memory-fallback');
    if (first.transport === 'in-memory-fallback') {
      expect(first.deduplicated).toBe(false);
    }

    const dup = await queue.enqueueDispatchEvent({
      user: dispatcherUser,
      idempotencyKey: 'idem-queue-001',
      eventType: 'SHIPMENT_DELAYED',
      shipmentId: 'SHP-1045',
      payload: { reason: 'Traffic' },
    });
    if (dup.transport === 'in-memory-fallback') {
      expect(dup.deduplicated).toBe(true);
    }
  });

  it('lists tenant-scoped shipments via ShipmentRepository fallback', async () => {
    const res = await shipmentRepository.list(
      dispatcherUser,
      { page: 1, pageSize: 10 },
      null
    );

    expect(res.items.length).toBeGreaterThan(0);
    expect(res.items.every((s) => s.tenantId === 'tenant-alpha')).toBe(true);
  });

  it('exposes /api/v1/routes/optimize and /api/v1/tracking-events/shipments/:id/eta', async () => {
    const optRes = await request(app)
      .post('/api/v1/routes/optimize')
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .send({
        vehicle_id: 'VEH-304',
        vehicle_capacity_kg: 1200,
        depot_lat: 37.77,
        depot_lng: -122.41,
        stops: [
          {
            stop_id: 'STOP-1',
            lat: 37.8,
            lng: -122.4,
            demand_kg: 200,
            window_start_min: 0,
            window_end_min: 120,
          },
        ],
      });

    expect(optRes.status).toBe(200);
    expect(optRes.body.success).toBe(true);
    expect(optRes.body.data.ordered_stop_ids).toEqual(['STOP-1']);

    const etaRes = await request(app)
      .get('/api/v1/tracking-events/shipments/SHP-1042/eta')
      .set('Authorization', `Bearer ${dispatcherToken}`);

    expect(etaRes.status).toBe(200);
    expect(etaRes.body.success).toBe(true);
    expect(etaRes.body.data.shipment_id).toBe('SHP-1042');
  });
});
