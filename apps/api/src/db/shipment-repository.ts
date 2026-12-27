import crypto from 'node:crypto';
import { UserRole } from '@routesphere/shared';
import { AppError } from '../lib/envelope';
import { AuthenticatedUser } from '../middleware/auth';
import { ShipmentRecord, ShipmentStatus, store } from '../repositories/store';
import { getPool } from './pool';

export interface ShipmentListQuery {
  page: number;
  pageSize: number;
  status?: ShipmentStatus;
  priority?: 'STANDARD' | 'EXPRESS' | 'COLD_CHAIN';
  search?: string;
}

/**
 * PostgreSQL-backed shipment repository with explicit SQL transactions for
 * status transitions and audit history. Falls back to the in-memory store
 * when DATABASE_URL is unset or unreachable (e.g., offline unit tests).
 */
export class ShipmentRepository {
  public async list(
    user: AuthenticatedUser,
    query: ShipmentListQuery,
    driverShipmentIds: Set<string> | null
  ): Promise<{
    items: ShipmentRecord[];
    pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
  }> {
    const pool = getPool();
    if (pool) {
      try {
        return await this.listPostgres(user, query, driverShipmentIds);
      } catch {
        // Fall back to in-memory store if Postgres is unreachable
      }
    }
    return this.listInMemory(user, query, driverShipmentIds);
  }

  public async transitionStatus(
    user: AuthenticatedUser,
    shipmentId: string,
    fromStatus: ShipmentStatus,
    toStatus: ShipmentStatus,
    reason?: string
  ): Promise<ShipmentRecord | null> {
    const pool = getPool();
    if (!pool) return null;

    try {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const updated = await client.query(
          `UPDATE shipments
           SET status = $1, updated_at = NOW()
           WHERE (id::text = $2 OR shipment_code = $2) AND tenant_id::text = $3
           RETURNING id, tenant_id, shipment_code, tracking_id, customer_name, origin, destination, status, priority, weight_kg, eta, created_at, updated_at`,
          [toStatus, shipmentId, user.tenantId]
        );

        if (updated.rowCount === 0) {
          await client.query('ROLLBACK');
          return null;
        }

        const row = updated.rows[0];
        await client.query(
          `INSERT INTO shipment_status_history (id, tenant_id, shipment_id, from_status, to_status, changed_by, reason)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            crypto.randomUUID(),
            row.tenant_id,
            row.id,
            fromStatus,
            toStatus,
            user.sub,
            reason ?? 'API status transition',
          ]
        );

        await client.query('COMMIT');
        return this.mapRow(row);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch {
      return null;
    }
  }

  private async listPostgres(
    user: AuthenticatedUser,
    query: ShipmentListQuery,
    driverShipmentIds: Set<string> | null
  ): Promise<{
    items: ShipmentRecord[];
    pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
  }> {
    const pool = getPool();
    if (!pool) throw new Error('Pool unavailable');

    const conditions: string[] = ['tenant_id::text = $1'];
    const params: unknown[] = [user.tenantId];
    let idx = 2;

    if (query.status) {
      conditions.push(`status = $${idx++}`);
      params.push(query.status);
    }
    if (query.priority) {
      conditions.push(`priority = $${idx++}`);
      params.push(query.priority);
    }
    if (query.search) {
      conditions.push(
        `(shipment_code ILIKE $${idx} OR tracking_id ILIKE $${idx} OR customer_name ILIKE $${idx})`
      );
      params.push(`%${query.search}%`);
      idx++;
    }
    if (user.role === UserRole.DRIVER && driverShipmentIds) {
      const ids = Array.from(driverShipmentIds);
      if (ids.length === 0) {
        return {
          items: [],
          pagination: { page: query.page, pageSize: query.pageSize, totalItems: 0, totalPages: 1 },
        };
      }
      conditions.push(`(id::text = ANY($${idx}) OR shipment_code = ANY($${idx}))`);
      params.push(ids);
      idx++;
    }

    const where = conditions.join(' AND ');
    const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM shipments WHERE ${where}`, params);
    const totalItems: number = countRes.rows[0]?.total ?? 0;
    const totalPages = Math.max(1, Math.ceil(totalItems / query.pageSize));
    const offset = (query.page - 1) * query.pageSize;

    const rowsRes = await pool.query(
      `SELECT id, tenant_id, shipment_code, tracking_id, customer_name, origin, destination, status, priority, weight_kg, eta, created_at, updated_at
       FROM shipments
       WHERE ${where}
       ORDER BY created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, query.pageSize, offset]
    );

    return {
      items: rowsRes.rows.map((r) => this.mapRow(r)),
      pagination: { page: query.page, pageSize: query.pageSize, totalItems, totalPages },
    };
  }

  private listInMemory(
    user: AuthenticatedUser,
    query: ShipmentListQuery,
    driverShipmentIds: Set<string> | null
  ) {
    const q = query.search?.toLowerCase();
    const filtered = store.shipments.filter((s) => {
      if (s.tenantId !== user.tenantId) return false;
      if (
        user.role === UserRole.CUSTOMER &&
        s.customerEmail.toLowerCase() !== user.email.toLowerCase()
      ) {
        return false;
      }
      if (user.role === UserRole.DRIVER && (!driverShipmentIds || !driverShipmentIds.has(s.id))) {
        return false;
      }
      if (query.status && s.status !== query.status) return false;
      if (query.priority && s.priority !== query.priority) return false;
      if (
        q &&
        !s.id.toLowerCase().includes(q) &&
        !s.trackingId.toLowerCase().includes(q) &&
        !s.customerName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / query.pageSize));
    const offset = (query.page - 1) * query.pageSize;
    return {
      items: filtered.slice(offset, offset + query.pageSize),
      pagination: { page: query.page, pageSize: query.pageSize, totalItems, totalPages },
    };
  }

  private mapRow(row: Record<string, unknown>): ShipmentRecord {
    return {
      id: String(row.shipment_code || row.id),
      tenantId: String(row.tenant_id),
      trackingId: String(row.tracking_id),
      customerName: String(row.customer_name),
      customerEmail: String(row.customer_email || ''),
      origin: String(row.origin),
      destination: String(row.destination),
      status: row.status as ShipmentStatus,
      priority: row.priority as ShipmentRecord['priority'],
      weightKg: Number(row.weight_kg),
      eta: new Date(String(row.eta)).toISOString(),
      createdAt: new Date(String(row.created_at)).toISOString(),
      updatedAt: new Date(String(row.updated_at)).toISOString(),
    };
  }
}

export const shipmentRepository = new ShipmentRepository();
