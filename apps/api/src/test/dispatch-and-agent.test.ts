import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../app';
import { resetStore, store } from '../repositories/store';
import { workflowRegistry } from '../services/agent/workflow';
import { dispatchState } from '../services/dispatch/engine';

async function loginAs(email: string, password = 'Password123!') {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  return res.body.data as { accessToken: string };
}

describe('RouteSphere Dispatch Engine & Agentic Workflow — Assessment 07', () => {
  beforeEach(() => {
    resetStore();
    dispatchState.reset();
    workflowRegistry.reset();
  });

  it('enforces valid vs invalid dispatch state-machine transitions (409)', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    // Invalid: STAGED -> DELIVERED directly
    const invalidRes = await request(app)
      .post('/api/v1/dispatch/shipments/SHP-1051/transition')
      .set(auth)
      .send({ status: 'DELIVERED' });
    expect(invalidRes.status).toBe(409);
    expect(invalidRes.body.error.code).toBe('INVALID_STATE_TRANSITION');

    // Valid: STAGED -> ASSIGNED -> PICKED_UP
    const assignRes = await request(app)
      .post('/api/v1/dispatch/shipments/SHP-1051/transition')
      .set(auth)
      .send({ status: 'ASSIGNED' });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.shipment.status).toBe('ASSIGNED');

    const pickupRes = await request(app)
      .post('/api/v1/dispatch/shipments/SHP-1051/transition')
      .set(auth)
      .send({ status: 'PICKED_UP' });
    expect(pickupRes.status).toBe(200);
    expect(pickupRes.body.data.shipment.status).toBe('PICKED_UP');
  });

  it('prevents concurrent double-assignment via optimistic locking and active checks (409)', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    // First assignment succeeds for SHP-1051 -> VEH-109
    const first = await request(app)
      .post('/api/v1/dispatch/assign')
      .set(auth)
      .send({
        shipmentId: 'SHP-1051',
        driverId: 'DRV-01',
        vehicleId: 'VEH-109',
        expectedVersion: 1,
      });
    expect(first.status).toBe(201);
    expect(first.body.data.shipmentVersion).toBe(2);

    // Stale expectedVersion fails with 409 OPTIMISTIC_LOCK_CONFLICT
    const stale = await request(app)
      .post('/api/v1/dispatch/assign')
      .set(auth)
      .send({
        shipmentId: 'SHP-1051',
        driverId: 'DRV-01',
        vehicleId: 'VEH-109',
        expectedVersion: 1,
      });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('OPTIMISTIC_LOCK_CONFLICT');
  });

  it('detects delayed shipments and deduplicates idempotent events', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    // Scan with future reference time -> SHP-1042 and SHP-1051 become DELAYED
    const scanRes = await request(app)
      .post('/api/v1/dispatch/scan-delays')
      .set(auth)
      .send({ referenceTimeIso: '2026-12-27T20:00:00.000Z' });
    expect(scanRes.status).toBe(200);
    expect(scanRes.body.data.newlyDelayedIds).toContain('SHP-1042');
    expect(scanRes.body.data.emittedEvents.length).toBeGreaterThanOrEqual(1);

    // Idempotent event submission
    const evt1 = await request(app)
      .post('/api/v1/dispatch/events')
      .set(auth)
      .send({
        idempotencyKey: 'evt-idem-900',
        eventType: 'STATUS_CHANGED',
        shipmentId: 'SHP-1042',
      });
    expect(evt1.status).toBe(200);
    expect(evt1.body.data.deduplicated).toBe(false);

    const evt2 = await request(app)
      .post('/api/v1/dispatch/events')
      .set(auth)
      .send({
        idempotencyKey: 'evt-idem-900',
        eventType: 'STATUS_CHANGED',
        shipmentId: 'SHP-1042',
      });
    expect(evt2.status).toBe(200);
    expect(evt2.body.data.deduplicated).toBe(true);
  });

  it('moves exhausted events to failed-jobs queue and recovers them on retry', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    const failRes = await request(app)
      .post('/api/v1/dispatch/events')
      .set(auth)
      .send({
        idempotencyKey: 'evt-fail-01',
        eventType: 'SIMULATED_SYNC',
        shipmentId: 'SHP-1045',
        simulateFailure: true,
      });
    expect(failRes.status).toBe(202);
    expect(failRes.body.data.status).toBe('DEAD_LETTERED');
    const jobId = failRes.body.data.failedJob.id;

    const listJobs = await request(app)
      .get('/api/v1/dispatch/failed-jobs')
      .set(auth);
    expect(listJobs.status).toBe(200);
    expect(listJobs.body.data).toHaveLength(1);
    expect(listJobs.body.data[0].status).toBe('PENDING_RETRY');

    const retryRes = await request(app)
      .post(`/api/v1/dispatch/failed-jobs/${jobId}/retry`)
      .set(auth);
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.job.status).toBe('RECOVERED');
  });

  it('runs stateful delay-recovery agent workflow with HITL checkpointing, idempotency, and max-iteration guard', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    // 1. Start workflow for delayed SHP-1045 -> pauses at AWAIT_HITL_APPROVAL
    const startRes = await request(app)
      .post('/api/v1/agent/workflows/delay-recovery')
      .set(auth)
      .send({
        shipmentId: 'SHP-1045',
        idempotencyKey: 'wf-recover-1045',
      });
    expect(startRes.status).toBe(201);
    const run = startRes.body.data;
    expect(run.status).toBe('AWAITING_APPROVAL');
    expect(run.currentNode).toBe('AWAIT_HITL_APPROVAL');
    expect(run.proposedAction.targetVehicleId).toBe('VEH-109');

    // 2. Inspect checkpointed state
    const getRes = await request(app)
      .get(`/api/v1/agent/workflows/${run.runId}`)
      .set(auth);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.history.length).toBeGreaterThanOrEqual(4);

    const assignmentsBefore = store.assignments.length;

    // 3. Approve -> executes reassignment once
    const approveRes = await request(app)
      .post(`/api/v1/agent/workflows/${run.runId}/approve`)
      .set(auth)
      .send({ decision: 'APPROVED' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('COMPLETED');
    expect(approveRes.body.data.currentNode).toBe('EXECUTE_REASSIGNMENT');
    expect(store.assignments.length).toBe(assignmentsBefore + 1);

    // 4. Re-approving is idempotent and does not duplicate assignment
    const reApprove = await request(app)
      .post(`/api/v1/agent/workflows/${run.runId}/approve`)
      .set(auth)
      .send({ decision: 'APPROVED' });
    expect(reApprove.status).toBe(200);
    expect(store.assignments.length).toBe(assignmentsBefore + 1);

    // 5. Max-iteration guard halts safely
    const boundedRes = await request(app)
      .post('/api/v1/agent/workflows/delay-recovery')
      .set(auth)
      .send({
        shipmentId: 'SHP-1045',
        idempotencyKey: 'wf-bounded-guard',
        maxIterations: 1,
      });
    expect(boundedRes.status).toBe(201);
    expect(boundedRes.body.data.status).toBe('FAILED');
    expect(boundedRes.body.data.currentNode).toBe('FAILED');
  });
});
