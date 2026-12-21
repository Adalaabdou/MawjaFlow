/**
 * The chat call to the language model.
 *
 * The API of OpenAI is the most common shape: a `chat/completions` endpoint
 * that takes a list of messages and answers with the content of the first
 * choice. MiniMax, OpenRouter, Groq, Together and others speak the same
 * protocol, so only the base URL and the model change.
 *
 * The configuration comes from the secrets of the function, never from the app
 * and never from the request of the client.
 */

export interface LlmConfig {
  /** The provider identifier, for example `openai-compatible`. */
  provider: string;
  apiKey: string;
  /** The base URL of the API, without the path of the endpoint. */
  baseUrl: string;
  model: string;
}

export type LlmErrorCode = 'not_configured' | 'request_failed' | 'bad_answer';

export class LlmError extends Error {
  readonly code: LlmErrorCode;

  constructor(code: LlmErrorCode, message: string) {
    super(message);
    this.name = 'LlmError';
    this.code = code;
  }
}

/** The two messages of the call: the instructions and the data. */
export interface LlmMessages {
  system: string;
  user: string;
}

export interface LlmProvider {
  /** The identifier of the provider, for the logs. */
  readonly id: string;
  /** The model that answers. */
  readonly model: string;
  /**
   * Sends the messages to the model and returns its answer.
   *
   * The answer is not trusted: the caller validates it against the schema.
   */
  chat(messages: LlmMessages): Promise<unknown>;
}

/**
 * Builds the provider of the configuration.
 *
 * An unknown provider is refused: the function answers "not configured"
 * instead of calling something else.
 */
export function createLlmProvider(config: LlmConfig): LlmProvider {
  if (config.provider !== 'openai-compatible') {
    throw new LlmError(
      'not_configured',
      `Unknown language model provider "${config.provider}". Available: openai-compatible`,
    );
  }

  return createOpenAiCompatibleProvider(config);
}

interface ChatCompletionResponse {
  choices?: { message?: { content?: unknown } }[];
  error?: { message?: unknown };
}

function createOpenAiCompatibleProvider(config: LlmConfig): LlmProvider {
  const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;

  const call = async (messages: LlmMessages, withJsonMode: boolean): Promise<string> => {
    const body: Record<string, unknown> = {
      model: config.model,
      temperature: 0,
      messages: [
        { role: 'system', content: messages.system },
        { role: 'user', content: messages.user },
      ],
    };

    // Some providers do not know the json mode: the answer is validated
    // anyway, so the call is repeated without it.
    if (withJsonMode) {
      body.response_format = { type: 'json_object' };
    }

    let response: Response;

    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify(body),
      });
    } catch (error) {
      throw new LlmError(
        'request_failed',
        `The language model could not be reached: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    const raw = await response.text();

    if (!response.ok) {
      if (withJsonMode && response.status === 400) {
        return call(messages, false);
      }

      let detail = raw.slice(0, 300);

      try {
        const parsed = JSON.parse(raw) as ChatCompletionResponse;

        if (typeof parsed.error?.message === 'string') {
          detail = parsed.error.message;
        }
      } catch {
        // The answer is not JSON, the raw text is the best detail.
      }

      throw new LlmError(
        'request_failed',
        `The language model answered ${response.status}: ${detail}`,
      );
    }

    let parsed: ChatCompletionResponse;

    try {
      parsed = JSON.parse(raw) as ChatCompletionResponse;
    } catch {
      throw new LlmError('bad_answer', 'The answer of the language model is not JSON');
    }

    const content = parsed.choices?.[0]?.message?.content;

    if (typeof content !== 'string') {
      throw new LlmError('bad_answer', 'The answer of the language model has no content');
    }

    return content;
  };

  return {
    id: 'openai-compatible',
    model: config.model,

    async chat(messages: LlmMessages): Promise<unknown> {
      const content = await call(messages, true);

      try {
        return JSON.parse(content) as unknown;
      } catch {
        throw new LlmError('bad_answer', 'The answer of the language model is not JSON');
      }
    },
  };
}
