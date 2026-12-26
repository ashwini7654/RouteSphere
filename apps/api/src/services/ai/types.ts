import { z } from 'zod';

export const aiAssistRequestSchema = z.object({
  query: z
    .string()
    .trim()
    .min(3, 'Query must be at least 3 characters.')
    .max(500, 'Query cannot exceed 500 characters.'),
  shipmentId: z.string().trim().optional(),
});

export type AiAssistRequest = z.infer<typeof aiAssistRequestSchema>;

export const aiStructuredOutputSchema = z.object({
  answer: z.string().min(1),
  confidence: z.enum(['HIGH', 'MEDIUM', 'LOW']),
  referencedIds: z.array(z.string()),
});

export type AiStructuredOutput = z.infer<typeof aiStructuredOutputSchema>;

export interface LlmCompletionInput {
  systemPrompt: string;
  userPrompt: string;
  model: string;
  maxTokens: number;
  timeoutMs: number;
}

export interface LlmCompletionResult {
  rawText: string;
  tokenEstimate: number;
  provider: string;
  model: string;
}

export interface LlmProvider {
  readonly name: string;
  complete(input: LlmCompletionInput): Promise<LlmCompletionResult>;
}
