import { z, ZodSchema } from 'zod';
import { UserRole } from '@routesphere/shared';
import { AppError } from '../../lib/envelope';
import { AuthenticatedUser } from '../../middleware/auth';
import { getShipmentById } from '../../modules/shipments/shipments.service';
import {
  generateShippingLabel,
  geocodeAddress,
  sendNotification,
} from '../integrations/adapters';

export type McpToolMode = 'READ_ONLY' | 'WRITE';

export interface McpAuditEvent {
  toolName: string;
  mode: McpToolMode;
  tenantId: string;
  userId: string;
  role: UserRole;
  idempotencyKey?: string;
  compensatingAction?: string;
  outcome: 'SUCCESS' | 'COMPENSATED' | 'DENIED';
  timestamp: string;
}

export interface McpToolDescriptor {
  name: string;
  description: string;
  mode: McpToolMode;
  allowedRoles: UserRole[];
  timeoutMs: number;
  compensatingAction?: string;
  jsonSchema: Record<string, unknown>;
}

interface InternalToolDefinition<I, O> extends McpToolDescriptor {
  inputSchema: ZodSchema<I>;
  outputSchema: ZodSchema<O>;
  execute: (user: AuthenticatedUser, args: I, idempotencyKey?: string) => Promise<O>;
}

const UNSAFE_ARG_PATTERNS: RegExp[] = [
  /https?:\/\//i,
  /\b(SELECT|DROP|DELETE|INSERT|UPDATE)\b\s+.*\b(FROM|TABLE|INTO)\b/i,
  /;\s*--/,
  /`[^`]+`/,
  /\$\([^)]+\)/,
  /\brm\s+-rf\b/i,
];

function assertSafeToolArguments(args: unknown): void {
  const serialized = JSON.stringify(args ?? {});
  for (const pattern of UNSAFE_ARG_PATTERNS) {
    if (pattern.test(serialized)) {
      throw new AppError(
        400,
        'UNSAFE_TOOL_ARGUMENT',
        'Tool argument rejected: arbitrary URLs, SQL statements, or shell expressions are forbidden.'
      );
    }
  }
}

export const mcpAuditLogs: McpAuditEvent[] = [];

const TOOLS: InternalToolDefinition<any, any>[] = [
  {
    name: 'get_shipment_status',
    description: 'Read-only lookup of a shipment status and ETA within caller tenant/role scope.',
    mode: 'READ_ONLY',
    allowedRoles: [
      UserRole.DISPATCHER,
      UserRole.DRIVER,
      UserRole.WAREHOUSE_OPERATOR,
      UserRole.CUSTOMER,
      UserRole.FLEET_ADMIN,
    ],
    timeoutMs: 2000,
    jsonSchema: {
      type: 'object',
      required: ['shipmentId'],
      properties: {
        shipmentId: { type: 'string', minLength: 1 },
      },
      additionalProperties: false,
    },
    inputSchema: z.object({ shipmentId: z.string().min(1) }).strict(),
    outputSchema: z.object({
      id: z.string(),
      trackingId: z.string(),
      status: z.string(),
      eta: z.string(),
    }),
    execute: async (user, args) => {
      const shipment = getShipmentById(user, args.shipmentId);
      return {
        id: shipment.id,
        trackingId: shipment.trackingId,
        status: shipment.status,
        eta: shipment.eta,
      };
    },
  },
  {
    name: 'geocode_address',
    description: 'Read-only address geocoding via the sandbox maps adapter.',
    mode: 'READ_ONLY',
    allowedRoles: [
      UserRole.DISPATCHER,
      UserRole.DRIVER,
      UserRole.WAREHOUSE_OPERATOR,
      UserRole.FLEET_ADMIN,
    ],
    timeoutMs: 2500,
    jsonSchema: {
      type: 'object',
      required: ['address'],
      properties: {
        address: { type: 'string', minLength: 3 },
      },
      additionalProperties: false,
    },
    inputSchema: z.object({ address: z.string().trim().min(3) }).strict(),
    outputSchema: z.object({
      address: z.string(),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      provider: z.string(),
      confidence: z.enum(['HIGH', 'MEDIUM']),
    }),
    execute: async (_user, args) => geocodeAddress({ address: args.address }),
  },
  {
    name: 'send_customer_notification',
    description: 'Write action: send a shipment notification to a recipient (requires approval & idempotency key).',
    mode: 'WRITE',
    allowedRoles: [UserRole.DISPATCHER, UserRole.FLEET_ADMIN],
    timeoutMs: 3000,
    compensatingAction: 'LOG_NOTIFICATION_FAILURE_OR_FALLBACK_CHANNEL',
    jsonSchema: {
      type: 'object',
      required: ['channel', 'recipient', 'message'],
      properties: {
        channel: { type: 'string', enum: ['EMAIL', 'SMS'] },
        recipient: { type: 'string', minLength: 3 },
        message: { type: 'string', minLength: 1, maxLength: 300 },
      },
      additionalProperties: false,
    },
    inputSchema: z
      .object({
        channel: z.enum(['EMAIL', 'SMS']),
        recipient: z.string().trim().min(3),
        message: z.string().trim().min(1).max(300),
      })
      .strict(),
    outputSchema: z.object({
      notificationId: z.string(),
      channel: z.enum(['EMAIL', 'SMS', 'WEBHOOK']),
      recipient: z.string(),
      status: z.literal('SENT'),
      attempts: z.number(),
    }),
    execute: async (_user, args) => sendNotification(args),
  },
  {
    name: 'generate_shipping_label',
    description: 'Write action: generate an idempotent shipping label for a shipment (requires approval & idempotency key).',
    mode: 'WRITE',
    allowedRoles: [
      UserRole.DISPATCHER,
      UserRole.WAREHOUSE_OPERATOR,
      UserRole.FLEET_ADMIN,
    ],
    timeoutMs: 3000,
    compensatingAction: 'VOID_SHIPPING_LABEL',
    jsonSchema: {
      type: 'object',
      required: ['shipmentId'],
      properties: {
        shipmentId: { type: 'string', minLength: 1 },
      },
      additionalProperties: false,
    },
    inputSchema: z.object({ shipmentId: z.string().min(1) }).strict(),
    outputSchema: z.object({
      labelId: z.string(),
      shipmentId: z.string(),
      barcode: z.string(),
      labelUrl: z.string(),
      deduplicated: z.boolean(),
      createdAt: z.string(),
    }),
    execute: async (user, args, idempotencyKey) => {
      // Enforce tenant/shipment access before generating label
      getShipmentById(user, args.shipmentId);
      return generateShippingLabel({
        tenantId: user.tenantId,
        shipmentId: args.shipmentId,
        idempotencyKey: idempotencyKey!,
      });
    },
  },
];

export function listMcpTools(): McpToolDescriptor[] {
  return TOOLS.map(({ inputSchema: _i, outputSchema: _o, execute: _e, ...meta }) => meta);
}

export async function invokeMcpTool(params: {
  user: AuthenticatedUser;
  toolName: string;
  arguments: Record<string, unknown>;
  userApproved?: boolean;
  idempotencyKey?: string;
}) {
  const tool = TOOLS.find((t) => t.name === params.toolName);
  if (!tool) {
    throw new AppError(404, 'MCP_TOOL_NOT_FOUND', `Tool "${params.toolName}" is not registered.`);
  }

  if (!tool.allowedRoles.includes(params.user.role)) {
    mcpAuditLogs.push({
      toolName: tool.name,
      mode: tool.mode,
      tenantId: params.user.tenantId,
      userId: params.user.sub,
      role: params.user.role,
      outcome: 'DENIED',
      timestamp: new Date().toISOString(),
    });
    throw new AppError(
      403,
      'MCP_TOOL_FORBIDDEN',
      `Role ${params.user.role} is not authorized to invoke "${tool.name}".`
    );
  }

  if (tool.mode === 'WRITE') {
    if (!params.userApproved) {
      throw new AppError(
        403,
        'USER_APPROVAL_REQUIRED',
        `Write tool "${tool.name}" requires explicit userApproved=true.`
      );
    }
    if (!params.idempotencyKey) {
      throw new AppError(
        400,
        'IDEMPOTENCY_KEY_REQUIRED',
        `Write tool "${tool.name}" requires an idempotencyKey.`
      );
    }
  }

  assertSafeToolArguments(params.arguments);

  const parsedInput = tool.inputSchema.safeParse(params.arguments);
  if (!parsedInput.success) {
    throw new AppError(
      400,
      'INVALID_TOOL_INPUT',
      'Tool input validation failed.',
      parsedInput.error.issues.map((i) => ({
        field: i.path.join('.') || 'arguments',
        issue: i.message,
      }))
    );
  }

  const rawOutput = await tool.execute(params.user, parsedInput.data, params.idempotencyKey);
  const parsedOutput = tool.outputSchema.safeParse(rawOutput);
  if (!parsedOutput.success) {
    throw new AppError(
      502,
      'INVALID_TOOL_OUTPUT',
      'Tool output failed schema validation before returning to model.'
    );
  }

  if (tool.mode === 'WRITE') {
    mcpAuditLogs.push({
      toolName: tool.name,
      mode: tool.mode,
      tenantId: params.user.tenantId,
      userId: params.user.sub,
      role: params.user.role,
      idempotencyKey: params.idempotencyKey,
      compensatingAction: tool.compensatingAction,
      outcome: 'SUCCESS',
      timestamp: new Date().toISOString(),
    });
  }

  return {
    toolName: tool.name,
    mode: tool.mode,
    compensatingAction: tool.compensatingAction ?? null,
    result: parsedOutput.data,
  };
}
