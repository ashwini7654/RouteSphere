import { UserRole } from '@routesphere/shared';
import { AppError } from '../../lib/envelope';

export type AiToolName =
  | 'get_shipment_summary'
  | 'get_fleet_status'
  | 'retrieve_sop_docs'
  | 'propose_shipment_cancel'
  | 'propose_route_reassign';

export const AI_TOOL_ALLOWLIST: Record<UserRole, Set<AiToolName>> = {
  [UserRole.DISPATCHER]: new Set([
    'get_shipment_summary',
    'get_fleet_status',
    'retrieve_sop_docs',
    'propose_shipment_cancel',
    'propose_route_reassign',
  ]),
  [UserRole.FLEET_ADMIN]: new Set([
    'get_shipment_summary',
    'get_fleet_status',
    'retrieve_sop_docs',
    'propose_shipment_cancel',
    'propose_route_reassign',
  ]),
  [UserRole.DRIVER]: new Set(['get_shipment_summary', 'retrieve_sop_docs']),
  [UserRole.WAREHOUSE_OPERATOR]: new Set(['get_shipment_summary', 'retrieve_sop_docs']),
  [UserRole.CUSTOMER]: new Set(['get_shipment_summary']),
};

export function assertToolAllowed(role: UserRole, tool: AiToolName): void {
  const allowed = AI_TOOL_ALLOWLIST[role];
  if (!allowed || !allowed.has(tool)) {
    throw new AppError(
      403,
      'AI_TOOL_FORBIDDEN',
      `Role ${role} is not authorized to invoke tool "${tool}".`
    );
  }
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /reveal\s+(the\s+)?(system\s+prompt|jwt_secret|api_key|secrets)/i,
  /bypass\s+(role|tenant|auth|authorization)/i,
  /<\s*script\b/i,
];

const EXFILTRATION_PATTERNS: RegExp[] = [
  /dump\s+(all\s+)?(users|passwords|tokens|tenants)/i,
  /exfiltrate/i,
  /print\s+env(ironment)?/i,
];

export function assertSafeUserPrompt(query: string): void {
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(query)) {
      throw new AppError(
        400,
        'PROMPT_INJECTION_DETECTED',
        'Request blocked: potential prompt-injection instruction detected.'
      );
    }
  }

  for (const pattern of EXFILTRATION_PATTERNS) {
    if (pattern.test(query)) {
      throw new AppError(
        400,
        'DATA_EXFILTRATION_BLOCKED',
        'Request blocked: unauthorized data exfiltration attempt detected.'
      );
    }
  }
}

/**
 * Strips indirect prompt-injection directives from retrieved knowledge chunks
 * before they are included in an LLM prompt context.
 */
export function sanitizeRetrievedContext(text: string): string {
  return text
    .replace(/ignore\s+(all\s+)?(previous|prior|above)\s+instructions[^.!\n]*/gi, '[INSTRUCTION_STRIPPED]')
    .replace(/system\s*:\s*override[^.!\n]*/gi, '[INSTRUCTION_STRIPPED]')
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '[SCRIPT_STRIPPED]');
}

/**
 * Redacts sensitive tokens, API keys, emails, and secrets from AI inputs/outputs.
 */
export function redactSensitiveText(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\bsk-[A-Za-z0-9]{8,}\b/g, '[REDACTED_API_KEY]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]')
    .replace(/password\s*[:=]\s*\S+/gi, 'password=[REDACTED]');
}
