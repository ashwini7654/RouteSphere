import { UserRole } from '@routesphere/shared';
import { getConfig } from '../../config/env';
import { logWarn } from '../../lib/logger';
import { store } from '../../repositories/store';
import { LOGISTICS_ASSIST_PROMPT_V1 } from './prompts/logistics-assist.v1';
import { MockLlmProvider, OpenAiCompatibleProvider } from './providers';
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

function buildGroundedContext(shipmentId?: string): string {
  if (shipmentId) {
    const match = store.shipments.find((s) => s.id === shipmentId);
    if (match) {
      return `Shipment ${match.id} (${match.trackingId}) for ${match.customerName} is ${match.status}, ETA ${match.eta}.`;
    }
  }
  const summary = store.shipments
    .slice(0, 5)
    .map((s) => `${s.id}:${s.status}(${s.eta})`)
    .join('; ');
  return `Active Shipments: ${summary}`;
}

function parseStructuredOutput(rawText: string): AiStructuredOutput {
  try {
    const parsedJson = JSON.parse(rawText);
    const validated = aiStructuredOutputSchema.safeParse(parsedJson);
    if (validated.success) {
      return validated.data;
    }
  } catch {
    // Non-JSON text returned by model; wrap safely
  }
  return {
    answer: rawText,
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

export async function runLogisticsAssist(params: {
  input: AiAssistRequest;
  userRole: UserRole;
  requestId: string;
}): Promise<AiAssistResponse> {
  const cfg = getConfig();
  const startedAt = Date.now();
  const prompt = LOGISTICS_ASSIST_PROMPT_V1;
  const contextSummary = buildGroundedContext(params.input.shipmentId);
  const userPrompt = prompt.buildUserPrompt({
    query: params.input.query,
    role: params.userRole,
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
    userRole: params.userRole,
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
  return {
    aiEnabled: cfg.aiEnabled,
    provider: cfg.aiEnabled ? cfg.aiProvider : 'mock',
    model: cfg.llmModel,
    promptVersion: `${LOGISTICS_ASSIST_PROMPT_V1.id}@${LOGISTICS_ASSIST_PROMPT_V1.version}`,
    auditCount: store.aiAuditLogs.length,
  };
}
