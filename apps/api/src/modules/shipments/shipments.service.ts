import { AppError } from '../../lib/envelope';
import { ShipmentRecord, ShipmentStatus, store } from '../../repositories/store';

const VALID_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  CREATED: ['STAGED', 'CANCELLED'],
  STAGED: ['IN_TRANSIT', 'CANCELLED'],
  IN_TRANSIT: ['DELAYED', 'DELIVERED'],
  DELAYED: ['IN_TRANSIT', 'DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
};

export function listShipments(query: {
  page: number;
  pageSize: number;
  status?: ShipmentStatus;
  priority?: 'STANDARD' | 'EXPRESS' | 'COLD_CHAIN';
  search?: string;
}) {
  const q = query.search?.toLowerCase();
  const filtered = store.shipments.filter((s) => {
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

export function getShipmentById(id: string): ShipmentRecord {
  const shipment = store.shipments.find((s) => s.id === id);
  if (!shipment) {
    throw new AppError(404, 'SHIPMENT_NOT_FOUND', `Shipment ${id} was not found.`);
  }
  return shipment;
}

export function createShipment(input: {
  customerName: string;
  origin: string;
  destination: string;
  priority: 'STANDARD' | 'EXPRESS' | 'COLD_CHAIN';
  weightKg: number;
  eta: string;
}): ShipmentRecord {
  const now = new Date().toISOString();
  const nextNum = 1052 + store.shipments.length;
  const record: ShipmentRecord = {
    id: `SHP-${nextNum}`,
    trackingId: `TRK-${90440 + store.shipments.length}`,
    customerName: input.customerName,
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
  id: string,
  patch: Partial<
    Pick<
      ShipmentRecord,
      'customerName' | 'origin' | 'destination' | 'priority' | 'weightKg' | 'eta'
    >
  >
): ShipmentRecord {
  const shipment = getShipmentById(id);
  Object.assign(shipment, patch, { updatedAt: new Date().toISOString() });
  return shipment;
}

export function transitionShipmentStatus(
  id: string,
  nextStatus: ShipmentStatus
): ShipmentRecord {
  const shipment = getShipmentById(id);
  if (shipment.status === nextStatus) return shipment;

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

export function deleteShipment(id: string): void {
  const index = store.shipments.findIndex((s) => s.id === id);
  if (index === -1) {
    throw new AppError(404, 'SHIPMENT_NOT_FOUND', `Shipment ${id} was not found.`);
  }
  store.shipments.splice(index, 1);
}
