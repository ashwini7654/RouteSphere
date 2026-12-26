import crypto from 'node:crypto';
import { UserRole } from '@routesphere/shared';
import { getConfig } from '../../config/env';
import { AppError } from '../../lib/envelope';
import { logWarn } from '../../lib/logger';
import { AuthenticatedUser } from '../../middleware/auth';
import { AiApprovalProposal, store } from '../../repositories/store';
import { assertSameTenant, getCallerDriverId, getDriverAssignedShipmentIds } from '../security/location-privacy';
import { LOGISTICS_ASSIST_PROMPT_V1, PromptTemplate } from './prompts/logistics-assist.v1';
import { LOGISTICS_ASSIST_PROMPT_V2 } from './prompts/logistics-assist.v2';
import { MockLlmProvider, OpenAiCompatibleProvider } from './providers';
import {
  assertSafeUserPrompt,
  assertToolAllowed,
  redactSensitiveText,
  sanitizeRetrievedContext,
} from './security';
import {
  AiAssistRequest,
  aiStructuredOutputSchema,
  AiStructuredOutput,
  LlmProvider,
} from './types';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function executeWithBoundedRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const backoffMs = Math.min(200 * Math.pow(2, attempt), 1000);
        await sleep(backoffMs);
      }
    }
  }
  throw lastError;
}

function buildGroundedContext(
  user: AuthenticatedUser,
  shipmentId?: string
): string {
  const driverId = user.role === UserRole.DRIVER ? getCallerDriverId(user) : null;
  const driverShipments = driverId
    ? getDriverAssignedShipmentIds(user.tenantId, driverId)
    : null;

  const authorizedShipments = store.shipments.filter((s) => {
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
    return true;
  });

  if (shipmentId) {
    const match = authorizedShipments.find((s) => s.id === shipmentId);
    if (!match) {
      return 'No authorized shipment matched the requested ID.';
    }
    return sanitizeRetrievedContext(
      `Shipment ${match.id} (${match.trackingId}) for ${match.customerName} is ${match.status}, ETA ${match.eta}.`
    );
  }

  const summary = authorizedShipments
    .slice(0, 5)
    .map((s) => `${s.id}:${s.status}(${s.eta})`)
    .join('; ');
  return sanitizeRetrievedContext(`Active Shipments: ${summary || 'none'}`);
}

function parseStructuredOutput(rawText: string): AiStructuredOutput {
  try {
    const parsedJson = JSON.parse(rawText);
    const validated = aiStructuredOutputSchema.safeParse(parsedJson);
    if (validated.success) {
      return {
        ...validated.data,
        answer: redactSensitiveText(validated.data.answer),
      };
    }
  } catch {
    // Non-JSON text returned by model; wrap safely
  }
  return {
    answer: redactSensitiveText(rawText),
    confidence: 'MEDIUM',
    referencedIds: [],
  };
}

export interface AiAssistResponse {
  answer: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  referencedIds: string[];
  promptVersion: string;
  provider: string;
  model: string;
  mode: 'live' | 'mock-fallback';
  correlationId: string;
}

export function resolveLogisticsPrompt(versionOverride?: string): PromptTemplate {
  const version = versionOverride || process.env.PROMPT_VERSION || '2.0.0';
  if (version === '1.0.0') {
    return LOGISTICS_ASSIST_PROMPT_V1;
  }
  return LOGISTICS_ASSIST_PROMPT_V2;
}

export async function runLogisticsAssist(params: {
  input: AiAssistRequest;
  user: AuthenticatedUser;
  requestId: string;
}): Promise<AiAssistResponse> {
  assertSafeUserPrompt(params.input.query);
  if (params.input.requestedTool) {
    assertToolAllowed(params.user.role, params.input.requestedTool);
  }

  const cfg = getConfig();
  const startedAt = Date.now();
  const prompt = resolveLogisticsPrompt();
  const contextSummary = buildGroundedContext(params.user, params.input.shipmentId);
  const sanitizedQuery = redactSensitiveText(params.input.query);
  const userPrompt = prompt.buildUserPrompt({
    query: sanitizedQuery,
    role: params.user.role,
    contextSummary,
  });

  const mockProvider = new MockLlmProvider();
  const useLiveProvider = cfg.aiEnabled && cfg.aiProvider !== 'mock';
  const primaryProvider: LlmProvider = useLiveProvider
    ? new OpenAiCompatibleProvider(cfg.llmBaseUrl, cfg.llmApiKey)
    : mockProvider;

  let mode: 'live' | 'mock-fallback' = useLiveProvider ? 'live' : 'mock-fallback';
  let outcome: 'success' | 'fallback' | 'error' = useLiveProvider ? 'success' : 'fallback';
  let completion;

  try {
    completion = await executeWithBoundedRetry(
      () =>
        primaryProvider.complete({
          systemPrompt: prompt.systemPrompt,
          userPrompt,
          model: cfg.llmModel,
          maxTokens: cfg.llmMaxTokens,
          timeoutMs: cfg.llmTimeoutMs,
        }),
      useLiveProvider ? cfg.llmMaxRetries : 0
    );
  } catch (err) {
    logWarn('ai_provider_fallback', {
      requestId: params.requestId,
      provider: primaryProvider.name,
      reason: err instanceof Error ? err.message : 'Provider unavailable',
    });

    mode = 'mock-fallback';
    outcome = 'fallback';
    completion = await mockProvider.complete({
      systemPrompt: prompt.systemPrompt,
      userPrompt,
      model: 'mock-model',
      maxTokens: cfg.llmMaxTokens,
      timeoutMs: cfg.llmTimeoutMs,
    });
  }

  const structured = parseStructuredOutput(completion.rawText);

  store.aiAuditLogs.push({
    requestId: params.requestId,
    promptVersion: `${prompt.id}@${prompt.version}`,
    provider: completion.provider,
    model: completion.model,
    mode,
    outcome,
    latencyMs: Date.now() - startedAt,
    tokenEstimate: completion.tokenEstimate,
    userRole: params.user.role,
    timestamp: new Date().toISOString(),
  });

  return {
    ...structured,
    promptVersion: `${prompt.id}@${prompt.version}`,
    provider: completion.provider,
    model: completion.model,
    mode,
    correlationId: params.requestId,
  };
}

export function getAiStatus() {
  const cfg = getConfig();
  const activePrompt = resolveLogisticsPrompt();
  return {
    aiEnabled: cfg.aiEnabled,
    provider: cfg.aiEnabled ? cfg.aiProvider : 'mock',
    model: cfg.llmModel,
    promptVersion: `${activePrompt.id}@${activePrompt.version}`,
    auditCount: store.aiAuditLogs.length,
  };
}

export function createApprovalProposal(
  user: AuthenticatedUser,
  input: {
    actionType: 'CANCEL_SHIPMENT' | 'REASSIGN_ROUTE';
    targetId: string;
    rationale: string;
  }
): AiApprovalProposal {
  const tool =
    input.actionType === 'CANCEL_SHIPMENT'
      ? 'propose_shipment_cancel'
      : 'propose_route_reassign';
  assertToolAllowed(user.role, tool);

  const proposal: AiApprovalProposal = {
    id: `PROP-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: user.tenantId,
    proposedByUserId: user.sub,
    proposedByRole: user.role,
    actionType: input.actionType,
    targetId: input.targetId,
    rationale: redactSensitiveText(input.rationale),
    status: 'PENDING_APPROVAL',
    approvedByUserId: null,
    approvedAt: null,
    createdAt: new Date().toISOString(),
  };

  store.aiApprovalProposals.push(proposal);
  return proposal;
}

export function decideApprovalProposal(
  user: AuthenticatedUser,
  proposalId: string,
  decision: 'APPROVED' | 'REJECTED'
): AiApprovalProposal {
  const proposal = store.aiApprovalProposals.find((p) => p.id === proposalId);
  if (!proposal) {
    throw new AppError(404, 'PROPOSAL_NOT_FOUND', `Proposal ${proposalId} was not found.`);
  }
  assertSameTenant(user, proposal.tenantId);

  if (proposal.status !== 'PENDING_APPROVAL') {
    throw new AppError(
      400,
      'PROPOSAL_ALREADY_DECIDED',
      `Proposal ${proposalId} is already ${proposal.status}.`
    );
  }

  proposal.status = decision;
  proposal.approvedByUserId = user.sub;
  proposal.approvedAt = new Date().toISOString();

  if (decision === 'APPROVED' && proposal.actionType === 'CANCEL_SHIPMENT') {
    const shipment = store.shipments.find(
      (s) => s.id === proposal.targetId && s.tenantId === user.tenantId
    );
    if (shipment && shipment.status !== 'DELIVERED') {
      shipment.status = 'CANCELLED';
      shipment.updatedAt = new Date().toISOString();
    }
  }

  return proposal;
}

export function listApprovalProposals(user: AuthenticatedUser): AiApprovalProposal[] {
  return store.aiApprovalProposals.filter((p) => p.tenantId === user.tenantId);
}
