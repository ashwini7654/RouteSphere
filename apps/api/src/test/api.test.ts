import request from 'supertest';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { resetStore, store } from '../repositories/store';

async function loginAs(email: string, password = 'Password123!') {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  return res.body.data as { accessToken: string; refreshToken: string };
}

describe('RouteSphere Backend API — Assessment 02', () => {
  beforeEach(() => {
    resetStore();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('serves /health and /ready with standard envelope and X-Request-Id', async () => {
    const healthRes = await request(app)
      .get('/health')
      .set('X-Request-Id', 'req-health-001');

    expect(healthRes.status).toBe(200);
    expect(healthRes.headers['x-request-id']).toBe('req-health-001');
    expect(healthRes.body.success).toBe(true);
    expect(healthRes.body.data.status).toBe('ok');
    expect(healthRes.body.meta.requestId).toBe('req-health-001');

    const readyRes = await request(app).get('/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.data.status).toBe('ready');

    const metricsRes = await request(app).get('/metrics');
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.text).toContain('routesphere_http_requests_total');
    expect(metricsRes.text).toContain('routesphere_ai_requests_total');
    expect(metricsRes.text).toContain('routesphere_dispatch_failed_jobs_depth');
  });

  it('supports auth register, login, refresh rotation, logout, and /me', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'New Dispatcher',
      email: 'new.dispatcher@routesphere.local',
      password: 'Password123!',
      role: 'DISPATCHER',
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.data.accessToken).toBeTruthy();

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${regRes.body.data.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('new.dispatcher@routesphere.local');

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: regRes.body.data.refreshToken });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTruthy();

    // Old refresh token is now revoked
    const reusedRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: regRes.body.data.refreshToken });
    expect(reusedRes.status).toBe(401);

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: refreshRes.body.data.refreshToken });
    expect(logoutRes.status).toBe(200);
  });

  it('enforces auth (401), RBAC (403), validation (400), and not-found (404) on shipments', async () => {
    // 401 without token
    const unauthRes = await request(app).get('/api/v1/shipments');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.error.code).toBe('UNAUTHORIZED');

    // 403 when CUSTOMER attempts to create shipment
    const customerTokens = await loginAs('customer@routesphere.local');
    const forbiddenRes = await request(app)
      .post('/api/v1/shipments')
      .set('Authorization', `Bearer ${customerTokens.accessToken}`)
      .send({
        customerName: 'Test Co',
        origin: 'Oakland',
        destination: 'SF',
        weightKg: 100,
        eta: '2026-12-27T18:00:00.000Z',
      });
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

    // 400 validation error on invalid payload
    const dispatcherTokens = await loginAs('dispatcher@routesphere.local');
    const invalidRes = await request(app)
      .post('/api/v1/shipments')
      .set('Authorization', `Bearer ${dispatcherTokens.accessToken}`)
      .send({ customerName: 'A', weightKg: -10 });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');

    // 404 on missing shipment
    const notFoundRes = await request(app)
      .get('/api/v1/shipments/SHP-9999')
      .set('Authorization', `Bearer ${dispatcherTokens.accessToken}`);
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.error.code).toBe('SHIPMENT_NOT_FOUND');
  });

  it('handles shipments CRUD, status transitions, pagination, and core logistics resources', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const authHeader = { Authorization: `Bearer ${accessToken}` };

    // List with pagination & filter
    const listRes = await request(app)
      .get('/api/v1/shipments?page=1&pageSize=2&status=IN_TRANSIT')
      .set(authHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.meta.pagination.pageSize).toBe(2);
    expect(listRes.body.data.length).toBe(1);

    // Create + transition status
    const createRes = await request(app)
      .post('/api/v1/shipments')
      .set(authHeader)
      .send({
        customerName: 'Bay Logistics',
        origin: 'WH-NORTH-01',
        destination: 'San Mateo Depot',
        priority: 'EXPRESS',
        weightKg: 250,
        eta: '2026-12-27T18:00:00.000Z',
      });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.data.id;

    const statusRes = await request(app)
      .patch(`/api/v1/shipments/${createdId}/status`)
      .set(authHeader)
      .send({ status: 'STAGED' });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.status).toBe('STAGED');

    // Core logistics endpoints
    const vehiclesRes = await request(app).get('/api/v1/vehicles').set(authHeader);
    expect(vehiclesRes.status).toBe(200);

    const driversRes = await request(app).get('/api/v1/drivers').set(authHeader);
    expect(driversRes.status).toBe(200);

    const assignRes = await request(app)
      .post('/api/v1/assignments')
      .set(authHeader)
      .send({ shipmentId: createdId, driverId: 'DRV-01', vehicleId: 'VEH-109' });
    expect(assignRes.status).toBe(201);

    const routeRes = await request(app)
      .post('/api/v1/routes')
      .set(authHeader)
      .send({
        code: 'RT-TEST-01',
        vehicleId: 'VEH-109',
        driverId: 'DRV-01',
        stops: ['WH-NORTH-01', 'San Mateo Depot'],
        estimatedMinutes: 35,
      });
    expect(routeRes.status).toBe(201);

    const trackingRes = await request(app)
      .post('/api/v1/tracking-events')
      .set(authHeader)
      .send({
        shipmentId: createdId,
        vehicleId: 'VEH-109',
        lat: 37.563,
        lng: -122.3255,
        speedKmh: 50,
      });
    expect(trackingRes.status).toBe(201);

    const podRes = await request(app)
      .post('/api/v1/delivery-proofs')
      .set(authHeader)
      .send({
        shipmentId: createdId,
        driverId: 'DRV-01',
        recipientName: 'Taylor Kim',
        signatureCode: 'SIG-9921',
        condition: 'INTACT',
      });
    expect(podRes.status).toBe(201);

    const maintRes = await request(app).get('/api/v1/maintenance').set(authHeader);
    expect(maintRes.status).toBe(200);
  });

  it('validates AI assist input and falls back to mock provider when live provider fails', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const authHeader = { Authorization: `Bearer ${accessToken}` };

    // Invalid query -> 400
    const badAiRes = await request(app)
      .post('/api/v1/ai/assist')
      .set(authHeader)
      .send({ query: 'hi' });
    expect(badAiRes.status).toBe(400);

    // Simulate live OpenAI-compatible provider failure/timeout -> graceful fallback
    vi.stubEnv('AI_ENABLED', 'true');
    vi.stubEnv('AI_PROVIDER', 'openai');
    vi.stubEnv('LLM_API_KEY', 'sk-test-placeholder');
    vi.stubEnv('LLM_MAX_RETRIES', '0');
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Upstream timeout'));

    const aiRes = await request(app)
      .post('/api/v1/ai/assist')
      .set(authHeader)
      .set('X-Request-Id', 'req-ai-fallback-01')
      .send({ query: 'Why is SHP-1045 delayed?', shipmentId: 'SHP-1045' });

    expect(aiRes.status).toBe(200);
    expect(aiRes.body.data.mode).toBe('mock-fallback');
    expect(aiRes.body.data.promptVersion).toBe('logistics-assist@2.0.0');
    expect(aiRes.body.data.correlationId).toBe('req-ai-fallback-01');
    expect(store.aiAuditLogs).toHaveLength(1);
    expect(store.aiAuditLogs[0].outcome).toBe('fallback');

    const statusRes = await request(app).get('/api/v1/ai/status').set(authHeader);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.auditCount).toBe(1);
  });
});
