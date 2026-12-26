import { z } from 'zod';

export const aiAssistRequestSchema = z.object({
  query: z
    .string()
    .trim()
    .min(3, 'Query must be at least 3 characters.')
    .max(500, 'Query cannot exceed 500 characters.'),
  shipmentId: z.string().trim().optional(),
  requestedTool: z
    .enum([
      'get_shipment_summary',
      'get_fleet_status',
      'retrieve_sop_docs',
      'propose_shipment_cancel',
      'propose_route_reassign',
    ])
    .optional(),
});

export const aiProposalCreateSchema = z.object({
  actionType: z.enum(['CANCEL_SHIPMENT', 'REASSIGN_ROUTE']),
  targetId: z.string().trim().min(1, 'Target resource ID is required.'),
  rationale: z.string().trim().min(5, 'Rationale must be at least 5 characters.'),
});

export const aiProposalDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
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
