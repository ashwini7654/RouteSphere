import { AppError } from '../../lib/envelope';

export type DispatchShipmentStatus =
  | 'CREATED'
  | 'STAGED'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'DELAYED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'FAILED';

export const DISPATCH_TRANSITIONS: Record<
  DispatchShipmentStatus,
  DispatchShipmentStatus[]
> = {
  CREATED: ['STAGED', 'ASSIGNED', 'CANCELLED'],
  STAGED: ['ASSIGNED', 'IN_TRANSIT', 'CANCELLED'],
  ASSIGNED: ['PICKED_UP', 'IN_TRANSIT', 'DELAYED', 'CANCELLED', 'FAILED'],
  PICKED_UP: ['IN_TRANSIT', 'DELAYED', 'FAILED'],
  IN_TRANSIT: ['DELAYED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED'],
  DELAYED: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'FAILED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'DELAYED', 'FAILED'],
  DELIVERED: [],
  CANCELLED: [],
  FAILED: [],
};

export function assertValidDispatchTransition(
  shipmentId: string,
  fromStatus: DispatchShipmentStatus,
  toStatus: DispatchShipmentStatus
): void {
  if (fromStatus === toStatus) return;
  const allowed = DISPATCH_TRANSITIONS[fromStatus] ?? [];
  if (!allowed.includes(toStatus)) {
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      `Invalid state transition for shipment ${shipmentId}: ${fromStatus} -> ${toStatus}.`
    );
  }
}
