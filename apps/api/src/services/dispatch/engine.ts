import crypto from 'node:crypto';
import { AppError } from '../../lib/envelope';
import { AuthenticatedUser } from '../../middleware/auth';
import { AssignmentRecord, ShipmentStatus, store } from '../../repositories/store';
import { assertSameTenant } from '../security/location-privacy';
import {
  assertValidDispatchTransition,
  DispatchShipmentStatus,
} from './state-machine';

export interface DispatchEventRecord {
  id: string;
  tenantId: string;
  idempotencyKey: string;
  eventType: 'SHIPMENT_DELAYED' | 'DISPATCH_ASSIGNED' | 'STATUS_CHANGED' | 'SIMULATED_SYNC';
  shipmentId: string;
  payload: Record<string, unknown>;
  processedAt: string;
}

export interface FailedJobRecord {
  id: string;
  tenantId: string;
  idempotencyKey: string;
  eventType: DispatchEventRecord['eventType'];
  shipmentId: string;
  payload: Record<string, unknown>;
  attempts: number;
  lastError: string;
  status: 'PENDING_RETRY' | 'RECOVERED';
  createdAt: string;
  recoveredAt: string | null;
}

class DispatchEngineState {
  public shipmentVersions = new Map<string, number>();
  public processedEvents = new Map<string, DispatchEventRecord>();
  public failedJobs: FailedJobRecord[] = [];

  public reset(): void {
    this.shipmentVersions.clear();
    this.processedEvents.clear();
    this.failedJobs = [];
  }

  public getVersion(shipmentId: string): number {
    return this.shipmentVersions.get(shipmentId) ?? 1;
  }

  public bumpVersion(shipmentId: string): number {
    const next = this.getVersion(shipmentId) + 1;
    this.shipmentVersions.set(shipmentId, next);
    return next;
  }
}

export const dispatchState = new DispatchEngineState();

export function assignShipmentWithLock(
  user: AuthenticatedUser,
  input: {
    shipmentId: string;
    driverId: string;
    vehicleId: string;
    expectedVersion?: number;
  }
): { assignment: AssignmentRecord; shipmentVersion: number } {
  const shipment = store.shipments.find((s) => s.id === input.shipmentId);
  if (!shipment) {
    throw new AppError(404, 'SHIPMENT_NOT_FOUND', `Shipment ${input.shipmentId} not found.`);
  }
  assertSameTenant(user, shipment.tenantId);

  const driver = store.drivers.find((d) => d.id === input.driverId);
  if (!driver) {
    throw new AppError(404, 'DRIVER_NOT_FOUND', `Driver ${input.driverId} not found.`);
  }
  assertSameTenant(user, driver.tenantId);

  const vehicle = store.vehicles.find((v) => v.id === input.vehicleId);
  if (!vehicle) {
    throw new AppError(404, 'VEHICLE_NOT_FOUND', `Vehicle ${input.vehicleId} not found.`);
  }
  assertSameTenant(user, vehicle.tenantId);

  const currentVersion = dispatchState.getVersion(shipment.id);
  if (input.expectedVersion !== undefined && input.expectedVersion !== currentVersion) {
    throw new AppError(
      409,
      'OPTIMISTIC_LOCK_CONFLICT',
      `Shipment ${shipment.id} version mismatch: expected ${input.expectedVersion}, actual ${currentVersion}.`
    );
  }

  const activeShipmentAssignment = store.assignments.find(
    (a) =>
      a.tenantId === user.tenantId &&
      a.shipmentId === shipment.id &&
      (a.status === 'ASSIGNED' || a.status === 'ACTIVE')
  );
  if (activeShipmentAssignment) {
    throw new AppError(
      409,
      'SHIPMENT_ALREADY_ASSIGNED',
      `Shipment ${shipment.id} already has an active assignment (${activeShipmentAssignment.id}).`
    );
  }

  const activeVehicleAssignment = store.assignments.find(
    (a) =>
      a.tenantId === user.tenantId &&
      a.vehicleId === vehicle.id &&
      (a.status === 'ASSIGNED' || a.status === 'ACTIVE')
  );
  if (activeVehicleAssignment) {
    throw new AppError(
      409,
      'VEHICLE_ALREADY_ASSIGNED',
      `Vehicle ${vehicle.id} is already assigned to ${activeVehicleAssignment.shipmentId}.`
    );
  }

  const assignment: AssignmentRecord = {
    id: `ASN-${String(store.assignments.length + 1).padStart(2, '0')}`,
    tenantId: user.tenantId,
    shipmentId: shipment.id,
    driverId: driver.id,
    vehicleId: vehicle.id,
    status: 'ASSIGNED',
    assignedAt: new Date().toISOString(),
  };
  store.assignments.push(assignment);
  vehicle.status = 'ON_ROUTE';
  const nextVersion = dispatchState.bumpVersion(shipment.id);

  return { assignment, shipmentVersion: nextVersion };
}

export function transitionDispatchStatus(
  user: AuthenticatedUser,
  shipmentId: string,
  nextStatus: DispatchShipmentStatus
) {
  const shipment = store.shipments.find((s) => s.id === shipmentId);
  if (!shipment) {
    throw new AppError(404, 'SHIPMENT_NOT_FOUND', `Shipment ${shipmentId} not found.`);
  }
  assertSameTenant(user, shipment.tenantId);

  assertValidDispatchTransition(
    shipment.id,
    shipment.status as DispatchShipmentStatus,
    nextStatus
  );

  // Store uses ShipmentStatus; update status safely and bump optimistic lock version
  shipment.status = nextStatus as ShipmentStatus;
  shipment.updatedAt = new Date().toISOString();
  const version = dispatchState.bumpVersion(shipment.id);
  return { shipment, version };
}

export async function processDispatchEvent(
  user: AuthenticatedUser,
  input: {
    idempotencyKey: string;
    eventType: DispatchEventRecord['eventType'];
    shipmentId: string;
    payload?: Record<string, unknown>;
    simulateFailure?: boolean;
    maxRetries?: number;
  }
): Promise<{
  deduplicated: boolean;
  status: 'PROCESSED' | 'DEAD_LETTERED';
  event?: DispatchEventRecord;
  failedJob?: FailedJobRecord;
}> {
  const dedupKey = `${user.tenantId}::${input.idempotencyKey}`;
  const existing = dispatchState.processedEvents.get(dedupKey);
  if (existing) {
    return { deduplicated: true, status: 'PROCESSED', event: existing };
  }

  const maxRetries = input.maxRetries ?? 2;
  let attempts = 0;
  let lastError = '';

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    attempts += 1;
    try {
      if (input.simulateFailure) {
        throw new Error('Simulated downstream event handler failure');
      }

      const event: DispatchEventRecord = {
        id: `EVT-${crypto.randomUUID().slice(0, 8)}`,
        tenantId: user.tenantId,
        idempotencyKey: input.idempotencyKey,
        eventType: input.eventType,
        shipmentId: input.shipmentId,
        payload: input.payload ?? {},
        processedAt: new Date().toISOString(),
      };
      dispatchState.processedEvents.set(dedupKey, event);
      return { deduplicated: false, status: 'PROCESSED', event };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Unknown event failure';
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 10 * Math.pow(2, attempt)));
      }
    }
  }

  const failedJob: FailedJobRecord = {
    id: `JOB-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: user.tenantId,
    idempotencyKey: input.idempotencyKey,
    eventType: input.eventType,
    shipmentId: input.shipmentId,
    payload: input.payload ?? {},
    attempts,
    lastError,
    status: 'PENDING_RETRY',
    createdAt: new Date().toISOString(),
    recoveredAt: null,
  };
  dispatchState.failedJobs.push(failedJob);

  return { deduplicated: false, status: 'DEAD_LETTERED', failedJob };
}

export async function scanDelayedShipments(
  user: AuthenticatedUser,
  referenceTimeIso?: string
): Promise<{
  scannedCount: number;
  newlyDelayedIds: string[];
  emittedEvents: DispatchEventRecord[];
}> {
  const refTimeMs = referenceTimeIso ? Date.parse(referenceTimeIso) : Date.now();
  const newlyDelayedIds: string[] = [];
  const emittedEvents: DispatchEventRecord[] = [];

  const activeShipments = store.shipments.filter(
    (s) =>
      s.tenantId === user.tenantId &&
      ['IN_TRANSIT', 'STAGED', 'CREATED'].includes(s.status)
  );

  for (const shipment of activeShipments) {
    if (Date.parse(shipment.eta) < refTimeMs) {
      shipment.status = 'DELAYED';
      shipment.updatedAt = new Date().toISOString();
      dispatchState.bumpVersion(shipment.id);
      newlyDelayedIds.push(shipment.id);

      const res = await processDispatchEvent(user, {
        idempotencyKey: `delay-scan-${shipment.id}-${shipment.eta}`,
        eventType: 'SHIPMENT_DELAYED',
        shipmentId: shipment.id,
        payload: { eta: shipment.eta, detectedAt: new Date(refTimeMs).toISOString() },
      });
      if (res.event) {
        emittedEvents.push(res.event);
      }
    }
  }

  return {
    scannedCount: activeShipments.length,
    newlyDelayedIds,
    emittedEvents,
  };
}

export function listFailedJobs(user: AuthenticatedUser): FailedJobRecord[] {
  return dispatchState.failedJobs.filter((j) => j.tenantId === user.tenantId);
}

export async function retryFailedJob(
  user: AuthenticatedUser,
  jobId: string
): Promise<{ job: FailedJobRecord; event: DispatchEventRecord }> {
  const job = dispatchState.failedJobs.find((j) => j.id === jobId);
  if (!job) {
    throw new AppError(404, 'FAILED_JOB_NOT_FOUND', `Failed job ${jobId} not found.`);
  }
  assertSameTenant(user, job.tenantId);

  const res = await processDispatchEvent(user, {
    idempotencyKey: job.idempotencyKey,
    eventType: job.eventType,
    shipmentId: job.shipmentId,
    payload: job.payload,
    simulateFailure: false,
  });

  job.status = 'RECOVERED';
  job.recoveredAt = new Date().toISOString();

  return { job, event: res.event! };
}
