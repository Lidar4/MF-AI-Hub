/** Configuration is read once from the environment; secrets never leave the server. */
import { randomBytes } from 'node:crypto';

export type ProviderId = 'openai' | 'openrouter' | 'anthropic';

export type ProviderConfig = {
  id: ProviderId;
  label: string;
  baseUrl: string;
  keyEnv: string;
  defaultModel: string;
  models: string[];
};

/**
 * Provider adapters are described declaratively so the UI can list what is
 * genuinely configured. A provider with no key is reported as unconfigured and
 * the chat endpoint refuses to invent a response.
 */
export const PROVIDERS: Record<ProviderId, ProviderConfig> = {
  openai: {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: env('OPENAI_BASE_URL', 'https://api.openai.com/v1'),
    keyEnv: 'OPENAI_API_KEY',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o']
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: env('OPENROUTER_BASE_URL', 'https://openrouter.ai/api/v1'),
    keyEnv: 'OPENROUTER_API_KEY',
    defaultModel: 'openai/gpt-4o-mini',
    models: ['openai/gpt-4o-mini', 'anthropic/claude-3.5-sonnet', 'meta-llama/llama-3.1-70b-instruct']
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    baseUrl: env('ANTHROPIC_BASE_URL', 'https://api.anthropic.com/v1'),
    keyEnv: 'ANTHROPIC_API_KEY',
    defaultModel: 'claude-3-5-sonnet-latest',
    models: ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest']
  }
};

function env(key: string, fallback = ''): string {
  return process.env[key] ?? fallback;
}

function parseOrigins(raw: string): string[] {
  return raw.split(',').map(s => s.trim()).filter(Boolean);
}

export const config = {
  nodeEnv: env('NODE_ENV', 'development'),
  get isProduction() { return this.nodeEnv === 'production'; },
  port: Number(env('PORT', '8787')),
  databasePath: env('DATABASE_PATH', 'data/mf-ai-hub.db'),
  /** Comma-separated origins permitted to call the API from a browser. */
  allowedOrigins: parseOrigins(env('ALLOWED_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173')),
  sessionTtlMs: Number(env('SESSION_TTL_HOURS', '168')) * 60 * 60 * 1000,
  sessionCookieName: env('SESSION_COOKIE_NAME', 'mf_session'),
  /** GitHub OAuth app credentials, only needed for the GitHub integration. */
  github: {
    clientId: env('GITHUB_CLIENT_ID'),
    clientSecret: env('GITHUB_CLIENT_SECRET'),
    /** Optional fixed callback; derived from the request origin when unset. */
    redirectUri: env('GITHUB_REDIRECT_URI')
  },
  /**
   * Key used to encrypt stored connection tokens at rest. Generated per-process
   * when unset so no insecure default is ever baked in; that means stored tokens
   * cannot be decrypted across restarts until a stable key is supplied.
   */
  encryptionKeyHex: env('TOKEN_ENCRYPTION_KEY'),
  get encryptionKey(): Buffer {
    const raw = this.encryptionKeyHex;
    if (raw && /^[0-9a-f]{64}$/i.test(raw)) return Buffer.from(raw, 'hex');
    if (this.isProduction) {
      throw new Error('TOKEN_ENCRYPTION_KEY must be a 64-character hex string in production');
    }
    return randomBytes(32);
  },
  get providerKeys(): Record<ProviderId, string> {
    return {
      openai: env(PROVIDERS.openai.keyEnv),
      openrouter: env(PROVIDERS.openrouter.keyEnv),
      anthropic: env(PROVIDERS.anthropic.keyEnv)
    };
  }
} as const;

/** Which providers have a server-side key available. Never exposes the key value. */
export function providerStatus(): { id: ProviderId; label: string; configured: boolean; models: string[]; defaultModel: string }[] {
  const keys = config.providerKeys;
  return Object.values(PROVIDERS).map(p => ({
    id: p.id,
    label: p.label,
    configured: Boolean(keys[p.id]),
    models: p.models,
    defaultModel: p.defaultModel
  }));
}
