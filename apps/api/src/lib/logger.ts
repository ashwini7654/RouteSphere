const REDACTED_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'refreshToken',
  'accessToken',
  'authorization',
  'apiKey',
  'llmApiKey',
  'secret',
]);

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(key)) {
      clean[key] = '[REDACTED]';
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export function logInfo(message: string, meta?: Record<string, unknown>): void {
  if (process.env.NODE_ENV === 'test') return;
  console.log(
    JSON.stringify({
      level: 'info',
      timestamp: new Date().toISOString(),
      message,
      ...sanitizeMeta(meta),
    })
  );
}

export function logWarn(message: string, meta?: Record<string, unknown>): void {
  if (process.env.NODE_ENV === 'test') return;
  console.warn(
    JSON.stringify({
      level: 'warn',
      timestamp: new Date().toISOString(),
      message,
      ...sanitizeMeta(meta),
    })
  );
}

export function logError(message: string, meta?: Record<string, unknown>): void {
  if (process.env.NODE_ENV === 'test') return;
  console.error(
    JSON.stringify({
      level: 'error',
      timestamp: new Date().toISOString(),
      message,
      ...sanitizeMeta(meta),
    })
  );
}
