import { UserRole } from '@routesphere/shared';
import { AppError } from '../../lib/envelope';
import { AuthenticatedUser } from '../../middleware/auth';
import { store, TrackingEventRecord } from '../../repositories/store';

export function assertSameTenant(user: AuthenticatedUser, resourceTenantId: string): void {
  if (user.tenantId !== resourceTenantId) {
    throw new AppError(
      403,
      'CROSS_TENANT_ACCESS_DENIED',
      'Access denied: resource belongs to another tenant.'
    );
  }
}

export function getCallerDriverId(user: AuthenticatedUser): string | null {
  const driver = store.drivers.find(
    (d) => d.tenantId === user.tenantId && d.userId === user.sub
  );
  return driver?.id ?? null;
}

export function getDriverAssignedShipmentIds(
  tenantId: string,
  driverId: string
): Set<string> {
  return new Set(
    store.assignments
      .filter((a) => a.tenantId === tenantId && a.driverId === driverId)
      .map((a) => a.shipmentId)
  );
}

export function getDriverAssignedVehicleIds(
  tenantId: string,
  driverId: string
): Set<string> {
  const vehicleIds = new Set(
    store.assignments
      .filter((a) => a.tenantId === tenantId && a.driverId === driverId)
      .map((a) => a.vehicleId)
  );
  const driver = store.drivers.find((d) => d.tenantId === tenantId && d.id === driverId);
  if (driver?.assignedVehicleId) {
    vehicleIds.add(driver.assignedVehicleId);
  }
  return vehicleIds;
}

export interface SanitizedTrackingSummary {
  id: string;
  shipmentId: string;
  recordedAt: string;
  statusNote: string;
  locationRedacted: true;
}

/**
 * Redacts raw GPS coordinates, vehicle IDs, and speed for non-privileged roles
 * such as CUSTOMER so historical location breadcrumbing is never leaked.
 */
export function sanitizeTrackingEventForRole(
  event: TrackingEventRecord,
  role: UserRole
): TrackingEventRecord | SanitizedTrackingSummary {
  if (role === UserRole.CUSTOMER || role === UserRole.WAREHOUSE_OPERATOR) {
    return {
      id: event.id,
      shipmentId: event.shipmentId,
      recordedAt: event.recordedAt,
      statusNote: event.statusNote,
      locationRedacted: true,
    };
  }
  return event;
}
