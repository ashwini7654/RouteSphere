import crypto from 'node:crypto';
import { z } from 'zod';
import { UserRole } from '@routesphere/shared';
import { AppError } from '../../lib/envelope';
import { AuthenticatedUser } from '../../middleware/auth';
import { store } from '../../repositories/store';
import { assertSameTenant } from '../security/location-privacy';

export type WorkflowNode =
  | 'DETECT_DELAY'
  | 'CHECK_NEARBY_VEHICLES'
  | 'VALIDATE_CAPACITY'
  | 'PROPOSE_REASSIGNMENT'
  | 'AWAIT_HITL_APPROVAL'
  | 'EXECUTE_REASSIGNMENT'
  | 'ESCALATE'
  | 'FAILED';

export type WorkflowStatus =
  | 'RUNNING'
  | 'AWAITING_APPROVAL'
  | 'COMPLETED'
  | 'ESCALATED'
  | 'FAILED';

export interface WorkflowStepLog {
  node: WorkflowNode;
  outcome: 'OK' | 'PAUSED' | 'ESCALATED' | 'FAILED';
  detail: string;
  timestamp: string;
}

export interface AgentWorkflowRun {
  runId: string;
  tenantId: string;
  shipmentId: string;
  idempotencyKey: string;
  initiatedByUserId: string;
  currentNode: WorkflowNode;
  status: WorkflowStatus;
  iterations: number;
  maxIterations: number;
  candidateVehicleId: string | null;
  proposedAction: {
    action: 'REASSIGN_VEHICLE';
    shipmentId: string;
    targetVehicleId: string;
    driverId: string;
  } | null;
  history: WorkflowStepLog[];
  approvedByUserId: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const shipmentToolArgSchema = z.object({
  shipmentId: z.string().min(1),
  tenantId: z.string().min(1),
});

const capacityToolArgSchema = z.object({
  vehicleId: z.string().min(1),
  requiredWeightKg: z.number().positive(),
});

const executeReassignArgSchema = z.object({
  shipmentId: z.string().min(1),
  targetVehicleId: z.string().min(1),
  driverId: z.string().min(1),
  idempotencyKey: z.string().min(1),
});

class WorkflowRegistry {
  public runs = new Map<string, AgentWorkflowRun>();
  public executedKeys = new Set<string>();

  public reset(): void {
    this.runs.clear();
    this.executedKeys.clear();
  }
}

export const workflowRegistry = new WorkflowRegistry();

function assertAgentRole(user: AuthenticatedUser): void {
  if (user.role !== UserRole.DISPATCHER && user.role !== UserRole.FLEET_ADMIN) {
    throw new AppError(
      403,
      'FORBIDDEN',
      `Role ${user.role} is not authorized to run or approve dispatch recovery workflows.`
    );
  }
}

function appendStep(
  run: AgentWorkflowRun,
  node: WorkflowNode,
  outcome: WorkflowStepLog['outcome'],
  detail: string
): void {
  run.history.push({
    node,
    outcome,
    detail,
    timestamp: new Date().toISOString(),
  });
  run.updatedAt = new Date().toISOString();
}

function advanceWorkflowLoop(user: AuthenticatedUser, run: AgentWorkflowRun): AgentWorkflowRun {
  while (run.status === 'RUNNING') {
    if (run.iterations >= run.maxIterations) {
      run.currentNode = 'FAILED';
      run.status = 'FAILED';
      appendStep(
        run,
        'FAILED',
        'FAILED',
        `Max iterations (${run.maxIterations}) exceeded; halting safely.`
      );
      break;
    }

    run.iterations += 1;

    if (run.currentNode === 'DETECT_DELAY') {
      const args = shipmentToolArgSchema.parse({
        shipmentId: run.shipmentId,
        tenantId: run.tenantId,
      });
      const shipment = store.shipments.find(
        (s) => s.id === args.shipmentId && s.tenantId === args.tenantId
      );
      if (!shipment) {
        run.currentNode = 'FAILED';
        run.status = 'FAILED';
        appendStep(run, 'DETECT_DELAY', 'FAILED', `Shipment ${args.shipmentId} not found.`);
        break;
      }
      if (shipment.status !== 'DELAYED') {
        run.currentNode = 'ESCALATE';
        run.status = 'ESCALATED';
        appendStep(
          run,
          'DETECT_DELAY',
          'ESCALATED',
          `Shipment ${shipment.id} is ${shipment.status}, not DELAYED.`
        );
        break;
      }
      appendStep(run, 'DETECT_DELAY', 'OK', `Confirmed DELAYED status for ${shipment.id}.`);
      run.currentNode = 'CHECK_NEARBY_VEHICLES';
      continue;
    }

    if (run.currentNode === 'CHECK_NEARBY_VEHICLES') {
      const availableVehicle = store.vehicles.find(
        (v) => v.tenantId === run.tenantId && v.status === 'AVAILABLE'
      );
      if (!availableVehicle) {
        run.currentNode = 'ESCALATE';
        run.status = 'ESCALATED';
        appendStep(
          run,
          'CHECK_NEARBY_VEHICLES',
          'ESCALATED',
          'No AVAILABLE recovery vehicles found in tenant.'
        );
        break;
      }
      run.candidateVehicleId = availableVehicle.id;
      appendStep(
        run,
        'CHECK_NEARBY_VEHICLES',
        'OK',
        `Found candidate vehicle ${availableVehicle.id} (${availableVehicle.capacityKg} kg).`
      );
      run.currentNode = 'VALIDATE_CAPACITY';
      continue;
    }

    if (run.currentNode === 'VALIDATE_CAPACITY') {
      const shipment = store.shipments.find((s) => s.id === run.shipmentId)!;
      const args = capacityToolArgSchema.parse({
        vehicleId: run.candidateVehicleId,
        requiredWeightKg: shipment.weightKg,
      });
      const vehicle = store.vehicles.find(
        (v) => v.id === args.vehicleId && v.tenantId === run.tenantId
      );
      if (!vehicle || vehicle.capacityKg < args.requiredWeightKg) {
        run.currentNode = 'ESCALATE';
        run.status = 'ESCALATED';
        appendStep(
          run,
          'VALIDATE_CAPACITY',
          'ESCALATED',
          `Candidate vehicle ${args.vehicleId} lacks capacity for ${args.requiredWeightKg} kg.`
        );
        break;
      }
      appendStep(
        run,
        'VALIDATE_CAPACITY',
        'OK',
        `Vehicle ${vehicle.id} capacity (${vehicle.capacityKg} kg) >= ${args.requiredWeightKg} kg.`
      );
      run.currentNode = 'PROPOSE_REASSIGNMENT';
      continue;
    }

    if (run.currentNode === 'PROPOSE_REASSIGNMENT') {
      const driver = store.drivers.find((d) => d.tenantId === run.tenantId);
      run.proposedAction = {
        action: 'REASSIGN_VEHICLE',
        shipmentId: run.shipmentId,
        targetVehicleId: run.candidateVehicleId!,
        driverId: driver?.id ?? 'DRV-01',
      };
      appendStep(
        run,
        'PROPOSE_REASSIGNMENT',
        'OK',
        `Proposed reassigning ${run.shipmentId} to ${run.candidateVehicleId}.`
      );
      run.currentNode = 'AWAIT_HITL_APPROVAL';
      run.status = 'AWAITING_APPROVAL';
      appendStep(
        run,
        'AWAIT_HITL_APPROVAL',
        'PAUSED',
        'Checkpointed workflow awaiting human-in-the-loop approval.'
      );
      break;
    }

    if (run.currentNode === 'EXECUTE_REASSIGNMENT') {
      if (!run.proposedAction) {
        run.currentNode = 'FAILED';
        run.status = 'FAILED';
        appendStep(run, 'EXECUTE_REASSIGNMENT', 'FAILED', 'Missing proposed action.');
        break;
      }

      const args = executeReassignArgSchema.parse({
        shipmentId: run.proposedAction.shipmentId,
        targetVehicleId: run.proposedAction.targetVehicleId,
        driverId: run.proposedAction.driverId,
        idempotencyKey: run.idempotencyKey,
      });

      const execKey = `${run.tenantId}::${args.idempotencyKey}`;
      if (!workflowRegistry.executedKeys.has(execKey)) {
        workflowRegistry.executedKeys.add(execKey);

        // Cancel prior active assignment for this shipment & create new one
        store.assignments.forEach((a) => {
          if (
            a.tenantId === run.tenantId &&
            a.shipmentId === args.shipmentId &&
            (a.status === 'ACTIVE' || a.status === 'ASSIGNED')
          ) {
            a.status = 'CANCELLED';
          }
        });

        store.assignments.push({
          id: `ASN-${String(store.assignments.length + 1).padStart(2, '0')}`,
          tenantId: run.tenantId,
          shipmentId: args.shipmentId,
          driverId: args.driverId,
          vehicleId: args.targetVehicleId,
          status: 'ACTIVE',
          assignedAt: new Date().toISOString(),
        });

        const vehicle = store.vehicles.find(
          (v) => v.id === args.targetVehicleId && v.tenantId === run.tenantId
        );
        if (vehicle) {
          vehicle.status = 'ON_ROUTE';
        }
      }

      run.status = 'COMPLETED';
      appendStep(
        run,
        'EXECUTE_REASSIGNMENT',
        'OK',
        `Executed idempotent reassignment to ${args.targetVehicleId} (approved by ${user.sub}).`
      );
      break;
    }
  }

  return run;
}

export function startDelayRecoveryWorkflow(
  user: AuthenticatedUser,
  input: {
    shipmentId: string;
    idempotencyKey: string;
    maxIterations?: number;
  }
): AgentWorkflowRun {
  assertAgentRole(user);

  const existing = Array.from(workflowRegistry.runs.values()).find(
    (r) => r.tenantId === user.tenantId && r.idempotencyKey === input.idempotencyKey
  );
  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  const run: AgentWorkflowRun = {
    runId: `WF-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: user.tenantId,
    shipmentId: input.shipmentId,
    idempotencyKey: input.idempotencyKey,
    initiatedByUserId: user.sub,
    currentNode: 'DETECT_DELAY',
    status: 'RUNNING',
    iterations: 0,
    maxIterations: input.maxIterations ?? 8,
    candidateVehicleId: null,
    proposedAction: null,
    history: [],
    approvedByUserId: null,
    approvedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  workflowRegistry.runs.set(run.runId, run);
  return advanceWorkflowLoop(user, run);
}

export function getWorkflowRun(
  user: AuthenticatedUser,
  runId: string
): AgentWorkflowRun {
  const run = workflowRegistry.runs.get(runId);
  if (!run) {
    throw new AppError(404, 'WORKFLOW_NOT_FOUND', `Workflow run ${runId} not found.`);
  }
  assertSameTenant(user, run.tenantId);
  return run;
}

export function approveAndResumeWorkflow(
  user: AuthenticatedUser,
  runId: string,
  decision: 'APPROVED' | 'REJECTED'
): AgentWorkflowRun {
  assertAgentRole(user);
  const run = getWorkflowRun(user, runId);

  if (run.status === 'COMPLETED' && decision === 'APPROVED') {
    // Idempotent resume if already executed
    return run;
  }

  if (run.status !== 'AWAITING_APPROVAL') {
    throw new AppError(
      409,
      'WORKFLOW_NOT_AWAITING_APPROVAL',
      `Workflow ${runId} is in status ${run.status} and cannot be approved.`
    );
  }

  run.approvedByUserId = user.sub;
  run.approvedAt = new Date().toISOString();

  if (decision === 'REJECTED') {
    run.currentNode = 'ESCALATE';
    run.status = 'ESCALATED';
    appendStep(
      run,
      'ESCALATE',
      'ESCALATED',
      `Human operator (${user.sub}) rejected proposed reassignment.`
    );
    return run;
  }

  run.currentNode = 'EXECUTE_REASSIGNMENT';
  run.status = 'RUNNING';
  return advanceWorkflowLoop(user, run);
}
