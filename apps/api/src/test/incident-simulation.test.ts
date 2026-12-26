import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { GpsRepository } from '../db/gps-repository';
import { resetStore, store } from '../repositories/store';
import { dispatchState } from '../services/dispatch/engine';
import { mcpAuditLogs } from '../services/mcp/registry';

async function loginAs(email: string, password = 'Password123!') {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  return res.body.data as { accessToken: string };
}

describe('RouteSphere Incident Simulation & Resilience — Assessment 15', () => {
  beforeEach(() => {
    resetStore();
    dispatchState.reset();
    mcpAuditLogs.length = 0;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('Incident A: preserves full GPS history under duplicate, late, and out-of-order updates', async () => {
    const gps = new GpsRepository();

    // Newest event arrives first
    const t3 = await gps.ingestEvent({
      tenantId: 'tenant-alpha',
      vehicleId: 'VEH-204',
      shipmentId: 'SHP-1042',
      eventId: 'evt-t3',
      lat: 37.7749,
      lng: -122.4194,
      speedKmh: 64,
      recordedAt: '2026-12-27T14:15:00.000Z',
    });
    expect(t3.projectionUpdated).toBe(true);

    // Duplicate of evt-t3
    const t3Dup = await gps.ingestEvent({
      tenantId: 'tenant-alpha',
      vehicleId: 'VEH-204',
      shipmentId: 'SHP-1042',
      eventId: 'evt-t3',
      lat: 37.7749,
      lng: -122.4194,
      speedKmh: 64,
      recordedAt: '2026-12-27T14:15:00.000Z',
    });
    expect(t3Dup.deduplicated).toBe(true);

    // Out-of-order late arrivals evt-t1 and evt-t2
    const t1 = await gps.ingestEvent({
      tenantId: 'tenant-alpha',
      vehicleId: 'VEH-204',
      shipmentId: 'SHP-1042',
      eventId: 'evt-t1',
      lat: 37.7900,
      lng: -122.3900,
      speedKmh: 50,
      recordedAt: '2026-12-27T14:00:00.000Z',
    });
    const t2 = await gps.ingestEvent({
      tenantId: 'tenant-alpha',
      vehicleId: 'VEH-204',
      shipmentId: 'SHP-1042',
      eventId: 'evt-t2',
      lat: 37.7820,
      lng: -122.4050,
      speedKmh: 58,
      recordedAt: '2026-12-27T14:05:00.000Z',
    });

    expect(t1.projectionUpdated).toBe(false);
    expect(t2.projectionUpdated).toBe(false);
    expect(gps.getHistory('tenant-alpha', 'VEH-204')).toHaveLength(3);
    expect(gps.getLatestPosition('tenant-alpha', 'VEH-204')?.lastEventId).toBe('evt-t3');
  });

  it('Incident B: handles queue backlog during notification outage and recovers via retry', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    // Simulate outage queueing 2 failed jobs
    for (const key of ['inc-b-1', 'inc-b-2']) {
      const res = await request(app)
        .post('/api/v1/dispatch/events')
        .set(auth)
        .send({
          idempotencyKey: key,
          eventType: 'SHIPMENT_DELAYED',
          shipmentId: 'SHP-1045',
          simulateFailure: true,
        });
      expect(res.status).toBe(202);
    }

    const metricsBefore = await request(app).get('/metrics');
    expect(metricsBefore.text).toContain('routesphere_dispatch_failed_jobs_depth 2');

    // Outage resolves: recover all pending jobs
    const jobsRes = await request(app).get('/api/v1/dispatch/failed-jobs').set(auth);
    expect(jobsRes.body.data).toHaveLength(2);

    for (const job of jobsRes.body.data) {
      const retry = await request(app)
        .post(`/api/v1/dispatch/failed-jobs/${job.id}/retry`)
        .set(auth);
      expect(retry.status).toBe(200);
      expect(retry.body.data.job.status).toBe('RECOVERED');
    }

    const metricsAfter = await request(app).get('/metrics');
    expect(metricsAfter.text).toContain('routesphere_dispatch_failed_jobs_depth 0');
  });

  it('Incident C: degrades gracefully on AI outage, blocks unsafe tool proposals, and traces correlation IDs', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    // 1. Simulate LLM provider outage
    vi.stubEnv('AI_ENABLED', 'true');
    vi.stubEnv('AI_PROVIDER', 'openai');
    vi.stubEnv('LLM_API_KEY', 'sk-outage-test');
    vi.stubEnv('LLM_MAX_RETRIES', '0');
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('503 Upstream LLM Down'));

    const aiRes = await request(app)
      .post('/api/v1/ai/assist')
      .set(auth)
      .set('X-Request-Id', 'inc-c-trace-001')
      .send({ query: 'Summarize SHP-1045 delay', shipmentId: 'SHP-1045' });

    expect(aiRes.status).toBe(200);
    expect(aiRes.body.data.mode).toBe('mock-fallback');
    expect(aiRes.body.data.correlationId).toBe('inc-c-trace-001');
    expect(store.aiAuditLogs[0].requestId).toBe('inc-c-trace-001');
    expect(store.aiAuditLogs[0].outcome).toBe('fallback');

    // Core non-AI workflow remains fully operational
    const shipmentsRes = await request(app).get('/api/v1/shipments').set(auth);
    expect(shipmentsRes.status).toBe(200);

    // 2. Unsafe tool proposal blocked without executing write operation
    const unsafeTool = await request(app)
      .post('/api/v1/mcp/tools/call')
      .set(auth)
      .send({
        toolName: 'generate_shipping_label',
        arguments: { shipmentId: 'SHP-1042' },
        userApproved: false,
        idempotencyKey: 'inc-c-unsafe-1',
      });
    expect(unsafeTool.status).toBe(403);
    expect(unsafeTool.body.error.code).toBe('USER_APPROVAL_REQUIRED');
    expect(mcpAuditLogs).toHaveLength(0);
  });
});
