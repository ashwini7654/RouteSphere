import crypto from 'node:crypto';
import { AppError } from '../../lib/envelope';

export interface GeocodeResult {
  address: string;
  lat: number;
  lng: number;
  provider: string;
  confidence: 'HIGH' | 'MEDIUM';
}

export interface NotificationResult {
  notificationId: string;
  channel: 'EMAIL' | 'SMS' | 'WEBHOOK';
  recipient: string;
  status: 'SENT';
  attempts: number;
}

export interface ShippingLabelResult {
  labelId: string;
  shipmentId: string;
  barcode: string;
  labelUrl: string;
  deduplicated: boolean;
  createdAt: string;
}

export interface CarrierWebhookResult {
  eventId: string;
  carrier: string;
  status: string;
  deduplicated: boolean;
  verified: true;
}

class IntegrationsState {
  public labelsByKey = new Map<string, ShippingLabelResult>();
  public processedWebhookEvents = new Set<string>();

  public reset(): void {
    this.labelsByKey.clear();
    this.processedWebhookEvents.clear();
  }
}

export const integrationsState = new IntegrationsState();

export async function geocodeAddress(input: {
  address: string;
  simulateRateLimit?: boolean;
  simulateTimeout?: boolean;
  timeoutMs?: number;
}): Promise<GeocodeResult> {
  if (input.simulateRateLimit) {
    throw new AppError(
      429,
      'PROVIDER_RATE_LIMITED',
      'Geocoding provider rate limit exceeded. Please retry after backoff.'
    );
  }

  if (input.simulateTimeout) {
    throw new AppError(
      504,
      'PROVIDER_TIMEOUT',
      `Geocoding provider timed out after ${input.timeoutMs ?? 2000}ms.`
    );
  }

  const hash = crypto.createHash('sha256').update(input.address.toLowerCase()).digest();
  const latOffset = (hash[0] / 255) * 0.2;
  const lngOffset = (hash[1] / 255) * 0.2;

  return {
    address: input.address,
    lat: Number((37.65 + latOffset).toFixed(5)),
    lng: Number((-122.5 + lngOffset).toFixed(5)),
    provider: 'routesphere-maps-sandbox',
    confidence: 'HIGH',
  };
}

export async function sendNotification(input: {
  channel: 'EMAIL' | 'SMS' | 'WEBHOOK';
  recipient: string;
  message: string;
  maxRetries?: number;
  simulateFailure?: boolean;
}): Promise<NotificationResult> {
  const maxRetries = input.maxRetries ?? 1;
  let attempts = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    attempts += 1;
    if (!input.simulateFailure) {
      return {
        notificationId: `NTF-${crypto.randomUUID().slice(0, 8)}`,
        channel: input.channel,
        recipient: input.recipient,
        status: 'SENT',
        attempts,
      };
    }
    if (attempt < maxRetries) {
      await new Promise((resolve) => setTimeout(resolve, 10 * Math.pow(2, attempt)));
    }
  }

  throw new AppError(
    502,
    'NOTIFICATION_DELIVERY_FAILED',
    `Notification delivery failed after ${attempts} attempts.`
  );
}

export function generateShippingLabel(input: {
  tenantId: string;
  shipmentId: string;
  carrier?: string;
  idempotencyKey: string;
}): ShippingLabelResult {
  const key = `${input.tenantId}::${input.idempotencyKey}`;
  const existing = integrationsState.labelsByKey.get(key);
  if (existing) {
    return { ...existing, deduplicated: true };
  }

  const labelId = `LBL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const barcode = `RS-${input.shipmentId}-${labelId.slice(-4)}`;
  const created: ShippingLabelResult = {
    labelId,
    shipmentId: input.shipmentId,
    barcode,
    labelUrl: `https://labels.routesphere.local/${input.tenantId}/${labelId}.pdf`,
    deduplicated: false,
    createdAt: new Date().toISOString(),
  };

  integrationsState.labelsByKey.set(key, created);
  return created;
}

export function computeWebhookSignature(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function verifyAndProcessCarrierWebhook(input: {
  signatureHeader: string | undefined;
  rawPayload: string;
  eventId: string;
  carrier: string;
  status: string;
}): CarrierWebhookResult {
  const secret = process.env.WEBHOOK_SECRET || 'dev-webhook-secret';
  if (!input.signatureHeader) {
    throw new AppError(
      401,
      'INVALID_WEBHOOK_SIGNATURE',
      'Missing X-Carrier-Signature header.'
    );
  }

  const expected = computeWebhookSignature(input.rawPayload, secret);
  const providedBuf = Buffer.from(input.signatureHeader, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    throw new AppError(
      401,
      'INVALID_WEBHOOK_SIGNATURE',
      'Carrier webhook HMAC-SHA256 signature verification failed.'
    );
  }

  const deduplicated = integrationsState.processedWebhookEvents.has(input.eventId);
  if (!deduplicated) {
    integrationsState.processedWebhookEvents.add(input.eventId);
  }

  return {
    eventId: input.eventId,
    carrier: input.carrier,
    status: input.status,
    deduplicated,
    verified: true,
  };
}
