import { UserRole } from '@routesphere/shared';
import { AppError } from '../../lib/envelope';
import { AuthenticatedUser } from '../../middleware/auth';
import { ShipmentRecord, ShipmentStatus, store } from '../../repositories/store';
import {
  assertSameTenant,
  getCallerDriverId,
  getDriverAssignedShipmentIds,
} from '../../services/security/location-privacy';

const VALID_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  CREATED: ['STAGED', 'CANCELLED'],
  STAGED: ['IN_TRANSIT', 'CANCELLED'],
  IN_TRANSIT: ['DELAYED', 'DELIVERED'],
  DELAYED: ['IN_TRANSIT', 'DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
};

function assertShipmentAccess(user: AuthenticatedUser, shipment: ShipmentRecord): void {
  assertSameTenant(user, shipment.tenantId);

  if (user.role === UserRole.CUSTOMER) {
    if (shipment.customerEmail.toLowerCase() !== user.email.toLowerCase()) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Customers may only view their own shipments.'
      );
    }
  }

  if (user.role === UserRole.DRIVER) {
    const driverId = getCallerDriverId(user);
    const assigned = driverId
      ? getDriverAssignedShipmentIds(user.tenantId, driverId)
      : new Set<string>();
    if (!assigned.has(shipment.id)) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Drivers may only access shipments assigned to them.'
      );
    }
  }
}

export function listShipments(
  user: AuthenticatedUser,
  query: {
    page: number;
    pageSize: number;
    status?: ShipmentStatus;
    priority?: 'STANDARD' | 'EXPRESS' | 'COLD_CHAIN';
    search?: string;
  }
) {
  const q = query.search?.toLowerCase();
  const driverId = user.role === UserRole.DRIVER ? getCallerDriverId(user) : null;
  const driverShipments = driverId
    ? getDriverAssignedShipmentIds(user.tenantId, driverId)
    : null;

  const filtered = store.shipments.filter((s) => {
    if (s.tenantId !== user.tenantId) return false;
    if (
      user.role === UserRole.CUSTOMER &&
      s.customerEmail.toLowerCase() !== user.email.toLowerCase()
    ) {
      return false;
    }
    if (user.role === UserRole.DRIVER && (!driverShipments || !driverShipments.has(s.id))) {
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
  const items = filtered.slice(offset, offset + query.pageSize);

  return {
    items,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages,
    },
  };
}

export function getShipmentById(user: AuthenticatedUser, id: string): ShipmentRecord {
  const shipment = store.shipments.find((s) => s.id === id);
  if (!shipment) {
    throw new AppError(404, 'SHIPMENT_NOT_FOUND', `Shipment ${id} was not found.`);
  }
  assertShipmentAccess(user, shipment);
  return shipment;
}

export function createShipment(
  user: AuthenticatedUser,
  input: {
    customerName: string;
    customerEmail?: string;
    origin: string;
    destination: string;
    priority: 'STANDARD' | 'EXPRESS' | 'COLD_CHAIN';
    weightKg: number;
    eta: string;
  }
): ShipmentRecord {
  const now = new Date().toISOString();
  const nextNum = 1052 + store.shipments.length;
  const record: ShipmentRecord = {
    id: `SHP-${nextNum}`,
    tenantId: user.tenantId,
    trackingId: `TRK-${90440 + store.shipments.length}`,
    customerName: input.customerName,
    customerEmail: input.customerEmail || 'customer@routesphere.local',
    origin: input.origin,
    destination: input.destination,
    status: 'CREATED',
    priority: input.priority,
    weightKg: input.weightKg,
    eta: input.eta,
    createdAt: now,
    updatedAt: now,
  };
  store.shipments.unshift(record);
  return record;
}

export function updateShipment(
  user: AuthenticatedUser,
  id: string,
  patch: Partial<
    Pick<
      ShipmentRecord,
      'customerName' | 'origin' | 'destination' | 'priority' | 'weightKg' | 'eta'
    >
  >
): ShipmentRecord {
  const shipment = getShipmentById(user, id);
  Object.assign(shipment, patch, { updatedAt: new Date().toISOString() });
  return shipment;
}

export function transitionShipmentStatus(
  user: AuthenticatedUser,
  id: string,
  nextStatus: ShipmentStatus
): ShipmentRecord {
  const shipment = getShipmentById(user, id);
  if (shipment.status === nextStatus) return shipment;

  if (
    user.role === UserRole.WAREHOUSE_OPERATOR &&
    !['CREATED', 'STAGED', 'IN_TRANSIT'].includes(nextStatus)
  ) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Warehouse operators may only update staging/handoff statuses.'
    );
  }

  const allowed = VALID_TRANSITIONS[shipment.status];
  if (!allowed.includes(nextStatus)) {
    throw new AppError(
      400,
      'INVALID_STATUS_TRANSITION',
      `Cannot transition shipment ${id} from ${shipment.status} to ${nextStatus}.`
    );
  }

  shipment.status = nextStatus;
  shipment.updatedAt = new Date().toISOString();
  return shipment;
}

export function deleteShipment(user: AuthenticatedUser, id: string): void {
  const shipment = getShipmentById(user, id);
  const index = store.shipments.findIndex((s) => s.id === shipment.id);
  store.shipments.splice(index, 1);
}
