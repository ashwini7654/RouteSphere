import { UserRole } from '@routesphere/shared';

export interface PromptTemplate {
  id: string;
  version: string;
  systemPrompt: string;
  buildUserPrompt: (input: {
    query: string;
    role: UserRole;
    contextSummary: string;
  }) => string;
}

export const LOGISTICS_ASSIST_PROMPT_V1: PromptTemplate = {
  id: 'logistics-assist',
  version: '1.0.0',
  systemPrompt: [
    'You are the RouteSphere Operations Assistant.',
    'Answer concisely using only the provided grounded logistics records.',
    'Never fabricate tracking IDs, vehicle IDs, or ETAs.',
    'Return JSON matching { "answer": string, "confidence": "HIGH" | "MEDIUM" | "LOW", "referencedIds": string[] }.',
  ].join(' '),
  buildUserPrompt: ({ query, role, contextSummary }) =>
    [
      `Caller Role: ${role}`,
      `Grounded Context: ${contextSummary}`,
      `User Request: ${query}`,
    ].join('\n'),
};
