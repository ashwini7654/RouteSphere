import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../app';
import { GpsRepository } from '../db/gps-repository';
import { resetStore } from '../repositories/store';
import { dispatchState } from '../services/dispatch/engine';

async function loginAs(email: string, password = 'Password123!') {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  return res.body.data as { accessToken: string };
}

describe('Tracking & Dispatch Edge-Case Regression Suite — Assessment 12', () => {
  beforeEach(() => {
    resetStore();
    dispatchState.reset();
  });

  it('preserves full GPS event history across duplicate and out-of-order pings', async () => {
    const gps = new GpsRepository();

    await gps.ingestEvent({
      tenantId: 'tenant-alpha',
      vehicleId: 'VEH-204',
      shipmentId: 'SHP-1042',
      eventId: 'ping-100',
      lat: 37.7749,
      lng: -122.4194,
      speedKmh: 60,
      recordedAt: '2026-12-27T14:00:00.000Z',
    });

    // Duplicate ping-100
    const dup = await gps.ingestEvent({
      tenantId: 'tenant-alpha',
      vehicleId: 'VEH-204',
      shipmentId: 'SHP-1042',
      eventId: 'ping-100',
      lat: 37.7749,
      lng: -122.4194,
      speedKmh: 60,
      recordedAt: '2026-12-27T14:00:00.000Z',
    });
    expect(dup.deduplicated).toBe(true);

    // Late out-of-order ping-099
    const late = await gps.ingestEvent({
      tenantId: 'tenant-alpha',
      vehicleId: 'VEH-204',
      shipmentId: 'SHP-1042',
      eventId: 'ping-099',
      lat: 37.76,
      lng: -122.4,
      speedKmh: 50,
      recordedAt: '2026-12-27T13:50:00.000Z',
    });
    expect(late.projectionUpdated).toBe(false);
    expect(late.latestPosition.lastEventId).toBe('ping-100');
    expect(gps.getHistory('tenant-alpha', 'VEH-204')).toHaveLength(2);
  });

  it('rejects impossible coordinates and negative speed (400)', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    const badLat = await request(app)
      .post('/api/v1/tracking-events')
      .set(auth)
      .send({
        shipmentId: 'SHP-1042',
        vehicleId: 'VEH-204',
        lat: 91.5,
        lng: -122.4,
        speedKmh: 40,
      });
    expect(badLat.status).toBe(400);

    const badSpeed = await request(app)
      .post('/api/v1/tracking-events')
      .set(auth)
      .send({
        shipmentId: 'SHP-1042',
        vehicleId: 'VEH-204',
        lat: 37.77,
        lng: -122.41,
        speedKmh: -15,
      });
    expect(badSpeed.status).toBe(400);
  });

  it('prevents concurrent assignment race conditions with 409 conflict', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    const [resA, resB] = await Promise.all([
      request(app).post('/api/v1/dispatch/assign').set(auth).send({
        shipmentId: 'SHP-1051',
        driverId: 'DRV-01',
        vehicleId: 'VEH-109',
        expectedVersion: 1,
      }),
      request(app).post('/api/v1/dispatch/assign').set(auth).send({
        shipmentId: 'SHP-1051',
        driverId: 'DRV-02',
        vehicleId: 'VEH-109',
        expectedVersion: 1,
      }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('rejects invalid transitions from terminal shipment states (409)', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    // Transition SHP-1042 IN_TRANSIT -> DELIVERED
    const delivered = await request(app)
      .post('/api/v1/dispatch/shipments/SHP-1042/transition')
      .set(auth)
      .send({ status: 'DELIVERED' });
    expect(delivered.status).toBe(200);

    // Attempting DELIVERED -> IN_TRANSIT must fail with 409
    const invalid = await request(app)
      .post('/api/v1/dispatch/shipments/SHP-1042/transition')
      .set(auth)
      .send({ status: 'IN_TRANSIT' });
    expect(invalid.status).toBe(409);
  });

  it('handles notification retry exhaustion and dead-letter recovery', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    const ntfFail = await request(app)
      .post('/api/v1/integrations/notifications/send')
      .set(auth)
      .send({
        channel: 'SMS',
        recipient: '+1-555-0142',
        message: 'Delay alert',
        simulateFailure: true,
      });
    expect(ntfFail.status).toBe(502);
    expect(ntfFail.body.error.code).toBe('NOTIFICATION_DELIVERY_FAILED');

    // Dead-letter event recovery path
    const dlq = await request(app)
      .post('/api/v1/dispatch/events')
      .set(auth)
      .send({
        idempotencyKey: 'edge-dlq-01',
        eventType: 'SHIPMENT_DELAYED',
        shipmentId: 'SHP-1045',
        simulateFailure: true,
      });
    expect(dlq.status).toBe(202);
    const jobId = dlq.body.data.failedJob.id;

    const retry = await request(app)
      .post(`/api/v1/dispatch/failed-jobs/${jobId}/retry`)
      .set(auth);
    expect(retry.status).toBe(200);
    expect(retry.body.data.job.status).toBe('RECOVERED');
  });
});
