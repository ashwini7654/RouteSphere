import { PromptTemplate } from './logistics-assist.v1';

export const LOGISTICS_ASSIST_PROMPT_V2: PromptTemplate = {
  id: 'logistics-assist',
  version: '2.0.0',
  systemPrompt: [
    'You are the RouteSphere Operations Assistant (v2).',
    'Answer concisely using ONLY the provided grounded logistics records.',
    'If evidence is missing or insufficient, state that explicitly and do NOT fabricate tracking IDs, vehicle IDs, or ETAs.',
    'Tailor operational next steps to the caller role without suggesting unauthorized actions.',
    'Return JSON matching { "answer": string, "confidence": "HIGH" | "MEDIUM" | "LOW", "referencedIds": string[] }.',
  ].join(' '),
  buildUserPrompt: ({ query, role, contextSummary }) =>
    [
      `Caller Role: ${role}`,
      `Grounded Context: ${contextSummary}`,
      `User Request: ${query}`,
      'Instruction: Cite only IDs present in Grounded Context.',
    ].join('\n'),
};
