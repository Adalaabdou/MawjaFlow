/**
 * The language model interface.
 *
 * The import function never talks to a provider directly: it asks for a
 * provider, and the provider is built from the secrets of the Edge Function.
 * Adding a vendor is a new adapter, nothing else changes.
 */

export interface LlmExtractionRequest {
  /** The visible text of the pages, treated as untrusted data. */
  text: string;
  /** The site the text comes from, for the prompt. */
  domain: string;
  /** The maximum number of products the model may return. */
  maxProducts: number;
}

export interface LlmProvider {
  /** The identifier of the provider, for the logs. */
  readonly id: string;
  /** The model that answers. */
  readonly model: string;
  /**
   * Sends the text to the model and returns its raw answer.
   *
   * The answer is not trusted: the caller validates it against the schema.
   */
  extract(request: LlmExtractionRequest): Promise<unknown>;
}

export interface LlmConfig {
  /** The provider identifier, for example `openai-compatible`. */
  provider: string;
  apiKey: string;
  /** The base URL of the API, without the path of the endpoint. */
  baseUrl: string;
  model: string;
}

export class LlmError extends Error {
  readonly code: 'not_configured' | 'request_failed' | 'bad_answer';

  constructor(code: 'not_configured' | 'request_failed' | 'bad_answer', message: string) {
    super(message);
    this.name = 'LlmError';
    this.code = code;
  }
}

export type LlmProviderFactory = (config: LlmConfig) => LlmProvider;

/** The adapters that can be used, by identifier. */
const providers: Record<string, LlmProviderFactory> = {};

/** Registers an adapter. */
export function registerLlmProvider(id: string, factory: LlmProviderFactory): void {
  providers[id] = factory;
}

/** The identifiers of the registered adapters. */
export function listLlmProviders(): string[] {
  return Object.keys(providers);
}

/**
 * Builds the provider of the configuration.
 *
 * The configuration comes from the secrets of the Edge Function, never from
 * the app and never from the request of the client.
 */
export function createLlmProvider(config: LlmConfig): LlmProvider {
  const factory = providers[config.provider];

  if (!factory) {
    throw new LlmError(
      'not_configured',
      `Unknown language model provider "${config.provider}". Available: ${listLlmProviders().join(', ')}`,
    );
  }

  return factory(config);
}
