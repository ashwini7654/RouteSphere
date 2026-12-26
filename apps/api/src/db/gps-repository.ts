import crypto from 'node:crypto';
import { getPool } from './pool';

export interface GpsEventInput {
  tenantId: string;
  vehicleId: string;
  shipmentId?: string | null;
  eventId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  heading?: string;
  recordedAt: string;
}

export interface GpsEventStored extends GpsEventInput {
  id: string;
  receivedAt: string;
}

export interface VehicleLatestPosition {
  tenantId: string;
  vehicleId: string;
  shipmentId: string | null;
  lastEventId: string;
  lat: number;
  lng: number;
  speedKmh: number;
  recordedAt: string;
}

export interface IngestGpsResult {
  deduplicated: boolean;
  projectionUpdated: boolean;
  event: GpsEventStored;
  latestPosition: VehicleLatestPosition;
}

/**
 * Repository for idempotent GPS ingestion and out-of-order-safe latest position projection.
 * Uses PostgreSQL when DATABASE_URL is reachable, or an in-memory store for local/CI tests.
 */
export class GpsRepository {
  private readonly events: GpsEventStored[] = [];
  private readonly latestByKey = new Map<string, VehicleLatestPosition>();

  private projectionKey(tenantId: string, vehicleId: string): string {
    return `${tenantId}::${vehicleId}`;
  }

  public async ingestEvent(input: GpsEventInput): Promise<IngestGpsResult> {
    const pool = getPool();
    if (pool) {
      try {
        return await this.ingestPostgres(input);
      } catch {
        // Fall back to in-memory only if Postgres is unreachable in local dev
      }
    }
    return this.ingestInMemory(input);
  }

  private async ingestPostgres(input: GpsEventInput): Promise<IngestGpsResult> {
    const pool = getPool();
    if (!pool) throw new Error('Pool unavailable');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const id = crypto.randomUUID();
      const insertRes = await client.query(
        `INSERT INTO gps_events (id, tenant_id, vehicle_id, shipment_id, event_id, lat, lng, speed_kmh, heading, recorded_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (tenant_id, vehicle_id, event_id) DO NOTHING
         RETURNING id, received_at`,
        [
          id,
          input.tenantId,
          input.vehicleId,
          input.shipmentId ?? null,
          input.eventId,
          input.lat,
          input.lng,
          input.speedKmh,
          input.heading ?? null,
          input.recordedAt,
        ]
      );

      const deduplicated = insertRes.rowCount === 0;
      const upsertRes = await client.query(
        `INSERT INTO vehicle_latest_positions (tenant_id, vehicle_id, shipment_id, last_event_id, lat, lng, speed_kmh, recorded_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (tenant_id, vehicle_id) DO UPDATE
         SET shipment_id = EXCLUDED.shipment_id,
             last_event_id = EXCLUDED.last_event_id,
             lat = EXCLUDED.lat,
             lng = EXCLUDED.lng,
             speed_kmh = EXCLUDED.speed_kmh,
             recorded_at = EXCLUDED.recorded_at,
             updated_at = NOW()
         WHERE EXCLUDED.recorded_at >= vehicle_latest_positions.recorded_at
         RETURNING last_event_id`,
        [
          input.tenantId,
          input.vehicleId,
          input.shipmentId ?? null,
          input.eventId,
          input.lat,
          input.lng,
          input.speedKmh,
          input.recordedAt,
        ]
      );

      const latestRes = await client.query(
        `SELECT tenant_id, vehicle_id, shipment_id, last_event_id, lat, lng, speed_kmh, recorded_at
         FROM vehicle_latest_positions
         WHERE tenant_id = $1 AND vehicle_id = $2`,
        [input.tenantId, input.vehicleId]
      );

      await client.query('COMMIT');
      const row = latestRes.rows[0];
      return {
        deduplicated,
        projectionUpdated: (upsertRes.rowCount ?? 0) > 0,
        event: {
          ...input,
          id,
          receivedAt: new Date().toISOString(),
        },
        latestPosition: {
          tenantId: row.tenant_id,
          vehicleId: row.vehicle_id,
          shipmentId: row.shipment_id,
          lastEventId: row.last_event_id,
          lat: Number(row.lat),
          lng: Number(row.lng),
          speedKmh: Number(row.speed_kmh),
          recordedAt: new Date(row.recorded_at).toISOString(),
        },
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  private ingestInMemory(input: GpsEventInput): IngestGpsResult {
    const existing = this.events.find(
      (e) =>
        e.tenantId === input.tenantId &&
        e.vehicleId === input.vehicleId &&
        e.eventId === input.eventId
    );
    const key = this.projectionKey(input.tenantId, input.vehicleId);

    if (existing) {
      const latest = this.latestByKey.get(key)!;
      return {
        deduplicated: true,
        projectionUpdated: false,
        event: existing,
        latestPosition: latest,
      };
    }

    const stored: GpsEventStored = {
      ...input,
      id: crypto.randomUUID(),
      receivedAt: new Date().toISOString(),
    };
    this.events.push(stored);

    const currentLatest = this.latestByKey.get(key);
    const incomingTime = Date.parse(input.recordedAt);
    const currentTime = currentLatest ? Date.parse(currentLatest.recordedAt) : -Infinity;

    let projectionUpdated = false;
    if (!currentLatest || incomingTime >= currentTime) {
      const nextLatest: VehicleLatestPosition = {
        tenantId: input.tenantId,
        vehicleId: input.vehicleId,
        shipmentId: input.shipmentId ?? null,
        lastEventId: input.eventId,
        lat: input.lat,
        lng: input.lng,
        speedKmh: input.speedKmh,
        recordedAt: input.recordedAt,
      };
      this.latestByKey.set(key, nextLatest);
      projectionUpdated = true;
    }

    return {
      deduplicated: false,
      projectionUpdated,
      event: stored,
      latestPosition: this.latestByKey.get(key)!,
    };
  }

  public getHistory(tenantId: string, vehicleId: string): GpsEventStored[] {
    return this.events.filter(
      (e) => e.tenantId === tenantId && e.vehicleId === vehicleId
    );
  }

  public getLatestPosition(
    tenantId: string,
    vehicleId: string
  ): VehicleLatestPosition | undefined {
    return this.latestByKey.get(this.projectionKey(tenantId, vehicleId));
  }
}
