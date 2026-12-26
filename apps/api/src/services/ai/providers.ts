import { LlmCompletionInput, LlmCompletionResult, LlmProvider } from './types';

export class MockLlmProvider implements LlmProvider {
  public readonly name = 'mock';

  async complete(input: LlmCompletionInput): Promise<LlmCompletionResult> {
    const lower = input.userPrompt.toLowerCase();

    if (lower.includes('no authorized shipment matched')) {
      const refusalPayload = {
        answer:
          'I cannot provide details for that shipment because no authorized record was found in your scope.',
        confidence: 'LOW',
        referencedIds: [],
      };
      const rawText = JSON.stringify(refusalPayload);
      return {
        rawText,
        tokenEstimate: Math.ceil((input.userPrompt.length + rawText.length) / 4),
        provider: this.name,
        model: input.model || 'mock-model',
      };
    }

    const isDelayQuery =
      lower.includes('delay') || lower.includes('1045') || lower.includes('90425');

    const payload = isDelayQuery
      ? {
          answer:
            'Shipment SHP-1045 (TRK-90425) is currently DELAYED with a revised ETA of 2026-12-27T15:10:00.000Z. Recommend notifying Pacific Retail Group or checking backup vehicle availability.',
          confidence: 'HIGH',
          referencedIds: ['SHP-1045', 'VEH-311'],
        }
      : {
          answer:
            'Active operations show SHP-1042 IN_TRANSIT, SHP-1045 DELAYED, and SHP-1051 STAGED at WH-NORTH-01. Core dispatch and tracking workflows are healthy.',
          confidence: 'HIGH',
          referencedIds: ['SHP-1042', 'SHP-1045', 'SHP-1051'],
        };

    const rawText = JSON.stringify(payload);
    return {
      rawText,
      tokenEstimate: Math.ceil((input.userPrompt.length + rawText.length) / 4),
      provider: this.name,
      model: input.model || 'mock-model',
    };
  }
}

export class OpenAiCompatibleProvider implements LlmProvider {
  public readonly name = 'openai-compatible';
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(baseUrl: string, apiKey: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
  }

  async complete(input: LlmCompletionInput): Promise<LlmCompletionResult> {
    if (!this.apiKey || this.apiKey === 'your-key-here') {
      throw new Error('LLM_API_KEY is not configured for live provider calls.');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), input.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: input.model,
          max_tokens: input.maxTokens,
          temperature: 0.2,
          messages: [
            { role: 'system', content: input.systemPrompt },
            { role: 'user', content: input.userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Upstream LLM provider returned HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { total_tokens?: number };
      };

      const rawText = data.choices?.[0]?.message?.content?.trim();
      if (!rawText) {
        throw new Error('Upstream LLM provider returned an empty completion.');
      }

      return {
        rawText,
        tokenEstimate:
          data.usage?.total_tokens ??
          Math.ceil((input.userPrompt.length + rawText.length) / 4),
        provider: this.name,
        model: input.model,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
