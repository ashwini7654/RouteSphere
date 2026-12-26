import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../app';
import { resetStore } from '../repositories/store';
import {
  computeWebhookSignature,
  integrationsState,
} from '../services/integrations/adapters';
import { mcpAuditLogs } from '../services/mcp/registry';

async function loginAs(email: string, password = 'Password123!') {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  return res.body.data as { accessToken: string };
}

describe('RouteSphere Integrations & MCP Tool Calling — Assessment 08', () => {
  beforeEach(() => {
    resetStore();
    integrationsState.reset();
    mcpAuditLogs.length = 0;
  });

  it('handles geocoding success, rate-limit (429), and timeout (504)', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    const okRes = await request(app)
      .post('/api/v1/integrations/geocode')
      .set(auth)
      .send({ address: '1001 Potrero Ave, San Francisco, CA' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.lat).toBeTypeOf('number');
    expect(okRes.body.data.lng).toBeTypeOf('number');

    const rateRes = await request(app)
      .post('/api/v1/integrations/geocode')
      .set(auth)
      .send({ address: '1001 Potrero Ave', simulateRateLimit: true });
    expect(rateRes.status).toBe(429);
    expect(rateRes.body.error.code).toBe('PROVIDER_RATE_LIMITED');

    const timeoutRes = await request(app)
      .post('/api/v1/integrations/geocode')
      .set(auth)
      .send({ address: '1001 Potrero Ave', simulateTimeout: true });
    expect(timeoutRes.status).toBe(504);
    expect(timeoutRes.body.error.code).toBe('PROVIDER_TIMEOUT');
  });

  it('generates shipping labels idempotently', async () => {
    const { accessToken } = await loginAs('dispatcher@routesphere.local');
    const auth = { Authorization: `Bearer ${accessToken}` };

    const first = await request(app)
      .post('/api/v1/integrations/labels')
      .set(auth)
      .send({ shipmentId: 'SHP-1042', idempotencyKey: 'lbl-key-1042' });
    expect(first.status).toBe(201);
    expect(first.body.data.deduplicated).toBe(false);

    const second = await request(app)
      .post('/api/v1/integrations/labels')
      .set(auth)
      .send({ shipmentId: 'SHP-1042', idempotencyKey: 'lbl-key-1042' });
    expect(second.status).toBe(200);
    expect(second.body.data.deduplicated).toBe(true);
    expect(second.body.data.labelId).toBe(first.body.data.labelId);
  });

  it('verifies carrier webhook HMAC-SHA256 signatures and rejects invalid signatures (401)', async () => {
    const payload = {
      eventId: 'wh-evt-01',
      carrier: 'FastFreight',
      shipmentId: 'SHP-1042',
      status: 'IN_TRANSIT',
    };

    const badRes = await request(app)
      .post('/api/v1/integrations/webhooks/carrier')
      .set('X-Carrier-Signature', 'invalid-sig')
      .send(payload);
    expect(badRes.status).toBe(401);
    expect(badRes.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    const sig = computeWebhookSignature(
      JSON.stringify(payload),
      process.env.WEBHOOK_SECRET || 'dev-webhook-secret'
    );
    const okRes = await request(app)
      .post('/api/v1/integrations/webhooks/carrier')
      .set('X-Carrier-Signature', sig)
      .send(payload);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.verified).toBe(true);
    expect(okRes.body.data.deduplicated).toBe(false);

    // Replay returns deduplicated: true
    const replayRes = await request(app)
      .post('/api/v1/integrations/webhooks/carrier')
      .set('X-Carrier-Signature', sig)
      .send(payload);
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.data.deduplicated).toBe(true);
  });

  it('enforces MCP tool discovery, read/write permissions, unapproved write rejection, and unsafe argument blocking', async () => {
    const dispatcher = await loginAs('dispatcher@routesphere.local');
    const customer = await loginAs('customer@routesphere.local');

    // 1. Discovery
    const toolsRes = await request(app)
      .get('/api/v1/mcp/tools')
      .set('Authorization', `Bearer ${dispatcher.accessToken}`);
    expect(toolsRes.status).toBe(200);
    expect(toolsRes.body.data.length).toBe(4);

    // 2. Read-only tool succeeds for customer on own shipment
    const readRes = await request(app)
      .post('/api/v1/mcp/tools/call')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        toolName: 'get_shipment_status',
        arguments: { shipmentId: 'SHP-1042' },
      });
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.mode).toBe('READ_ONLY');

    // 3. Customer denied write tool (403 MCP_TOOL_FORBIDDEN)
    const custWrite = await request(app)
      .post('/api/v1/mcp/tools/call')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({
        toolName: 'send_customer_notification',
        arguments: { channel: 'EMAIL', recipient: 'a@b.com', message: 'Hi' },
        userApproved: true,
        idempotencyKey: 'ntf-1',
      });
    expect(custWrite.status).toBe(403);
    expect(custWrite.body.error.code).toBe('MCP_TOOL_FORBIDDEN');

    // 4. Dispatcher without userApproved=true rejected (403 USER_APPROVAL_REQUIRED)
    const unapprovedWrite = await request(app)
      .post('/api/v1/mcp/tools/call')
      .set('Authorization', `Bearer ${dispatcher.accessToken}`)
      .send({
        toolName: 'generate_shipping_label',
        arguments: { shipmentId: 'SHP-1042' },
        idempotencyKey: 'mcp-lbl-1',
      });
    expect(unapprovedWrite.status).toBe(403);
    expect(unapprovedWrite.body.error.code).toBe('USER_APPROVAL_REQUIRED');

    // 5. Unsafe URL/SQL/shell argument blocked (400 UNSAFE_TOOL_ARGUMENT)
    const unsafeRes = await request(app)
      .post('/api/v1/mcp/tools/call')
      .set('Authorization', `Bearer ${dispatcher.accessToken}`)
      .send({
        toolName: 'geocode_address',
        arguments: { address: 'https://evil.example.com/steal?q=1' },
      });
    expect(unsafeRes.status).toBe(400);
    expect(unsafeRes.body.error.code).toBe('UNSAFE_TOOL_ARGUMENT');

    // 6. Approved write tool succeeds and records audit log + compensating action
    const approvedWrite = await request(app)
      .post('/api/v1/mcp/tools/call')
      .set('Authorization', `Bearer ${dispatcher.accessToken}`)
      .send({
        toolName: 'generate_shipping_label',
        arguments: { shipmentId: 'SHP-1042' },
        userApproved: true,
        idempotencyKey: 'mcp-lbl-1',
      });
    expect(approvedWrite.status).toBe(200);
    expect(approvedWrite.body.data.compensatingAction).toBe('VOID_SHIPPING_LABEL');
    expect(mcpAuditLogs.some((l) => l.toolName === 'generate_shipping_label')).toBe(true);
  });
});
