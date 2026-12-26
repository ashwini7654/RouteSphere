export interface AppConfig {
  nodeEnv: string;
  port: number;
  jwtSecret: string;
  jwtRefreshSecret: string;
  jwtExpiresIn: string;
  jwtRefreshExpiresIn: string;
  aiEnabled: boolean;
  aiProvider: string;
  llmApiKey: string;
  llmModel: string;
  llmBaseUrl: string;
  llmTimeoutMs: number;
  llmMaxTokens: number;
  llmMaxRetries: number;
}

export function getConfig(): AppConfig {
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT) || 4000,
    jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-jwt-secret-change-me',
    jwtRefreshSecret:
      process.env.JWT_REFRESH_SECRET || 'dev-only-insecure-refresh-secret-change-me',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
    jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    aiEnabled: process.env.AI_ENABLED !== 'false',
    aiProvider: (process.env.AI_PROVIDER || 'mock').toLowerCase(),
    llmApiKey: process.env.LLM_API_KEY || '',
    llmModel: process.env.LLM_MODEL || 'mock-model',
    llmBaseUrl: process.env.LLM_BASE_URL || 'https://api.openai.com/v1',
    llmTimeoutMs: Number(process.env.LLM_TIMEOUT_MS) || 8000,
    llmMaxTokens: Number(process.env.LLM_MAX_TOKENS) || 400,
    llmMaxRetries: Number(process.env.LLM_MAX_RETRIES) || 2,
  };
}
