/**
 * The HTTP client of the import function.
 *
 * Every request goes through the SSRF guard, follows at most three redirects
 * (each hop is checked again), is limited in time and in size, and is throttled
 * per host so a site is never hammered.
 */
import { resolveAndCheckUrl, type HostResolver } from './ssrf.ts';

export type HttpErrorCode =
  | 'invalid_url'
  | 'unsupported_scheme'
  | 'unsupported_port'
  | 'credentials_in_url'
  | 'blocked_host'
  | 'dns_failure'
  | 'no_address'
  | 'timeout'
  | 'too_large'
  | 'too_many_redirects'
  | 'http_error'
  | 'network_error'
  | 'robots_denied';

export class HttpError extends Error {
  readonly code: HttpErrorCode;

  constructor(code: HttpErrorCode, message: string) {
    super(message);
    this.name = 'HttpError';
    this.code = code;
  }
}

export interface SafeFetchOptions {
  fetchImpl?: typeof fetch;
  resolver?: HostResolver;
  userAgent?: string;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  /** Minimum delay between two requests to the same host, in milliseconds. */
  throttleMs?: number;
  /** Extra headers, for example an Accept header. */
  headers?: Record<string, string>;
}

export interface SafeResponse {
  /** The URL that answered, after the redirects. */
  url: string;
  status: number;
  contentType: string | null;
  text: string;
  bytes: number;
}

export const DEFAULT_USER_AGENT = 'MawjaFlowBot/1.0 (+https://mawjaflow.app; catalogue import)';
export const DEFAULT_TIMEOUT_MS = 15_000;
export const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
export const DEFAULT_MAX_REDIRECTS = 3;
export const DEFAULT_THROTTLE_MS = 1_000;

/** The last request time per host, so a site is not hammered. */
const lastRequestAt = new Map<string, number>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Waits until the host is allowed to receive a new request. */
async function throttle(host: string, throttleMs: number): Promise<void> {
  if (throttleMs <= 0) {
    return;
  }

  const previous = lastRequestAt.get(host) ?? 0;
  const wait = previous + throttleMs - Date.now();

  if (wait > 0) {
    await sleep(wait);
  }

  lastRequestAt.set(host, Date.now());
}

/** Reads a response body and stops when it grows past the size limit. */
async function readCapped(
  response: Response,
  maxBytes: number,
  controller: AbortController,
): Promise<{ text: string; bytes: number }> {
  const body = response.body;

  if (!body) {
    const text = await response.text();
    const bytes = new TextEncoder().encode(text).byteLength;

    if (bytes > maxBytes) {
      throw new HttpError('too_large', `The answer is larger than ${maxBytes} bytes`);
    }

    return { text, bytes };
  }

  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8');

  let text = '';
  let bytes = 0;

  for (;;) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    bytes += value.byteLength;

    if (bytes > maxBytes) {
      await reader.cancel();
      controller.abort();
      throw new HttpError('too_large', `The answer is larger than ${maxBytes} bytes`);
    }

    text += decoder.decode(value, { stream: true });
  }

  text += decoder.decode();

  return { text, bytes };
}

/**
 * Fetches a URL with the protections of the import function.
 *
 * The fetch function and the resolver can be replaced, which is how the tests
 * run without touching the network.
 */
export async function safeFetch(
  rawUrl: string,
  options: SafeFetchOptions = {},
): Promise<SafeResponse> {
  const {
    fetchImpl = fetch,
    resolver,
    userAgent = DEFAULT_USER_AGENT,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxBytes = DEFAULT_MAX_BYTES,
    maxRedirects = DEFAULT_MAX_REDIRECTS,
    throttleMs = DEFAULT_THROTTLE_MS,
    headers = {},
  } = options;

  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const check = await resolveAndCheckUrl(currentUrl, resolver);

    if (!check.ok || !check.value) {
      throw new HttpError(check.reason ?? 'invalid_url', check.message ?? 'The URL was refused');
    }

    const { url } = check.value;

    await throttle(url.hostname, throttleMs);

    // One controller for the request and for the reading of the body: the
    // timeout covers the whole exchange.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      let response: Response;

      try {
        response = await fetchImpl(url.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': userAgent,
            Accept: '*/*',
            ...headers,
          },
        });
      } catch (error) {
        if (controller.signal.aborted) {
          throw new HttpError('timeout', `The request to ${url.hostname} timed out`);
        }

        throw new HttpError(
          'network_error',
          `The request to ${url.hostname} failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      const isRedirect = [301, 302, 303, 307, 308].includes(response.status);
      const location = response.headers.get('location');

      if (isRedirect) {
        if (!location) {
          throw new HttpError(
            'http_error',
            `The server answered ${response.status} without a location`,
          );
        }

        // The target of the redirect is checked exactly like the first URL.
        let nextUrl: string;

        try {
          nextUrl = new URL(location, url).toString();
        } catch {
          throw new HttpError('invalid_url', `The redirect to "${location}" is not a valid URL`);
        }

        currentUrl = nextUrl;
        continue;
      }

      if (response.status >= 400) {
        throw new HttpError('http_error', `The server answered ${response.status}`);
      }

      const { text, bytes } = await readCapped(response, maxBytes, controller);

      return {
        url: url.toString(),
        status: response.status,
        contentType: response.headers.get('content-type'),
        text,
        bytes,
      };
    } catch (error) {
      if (error instanceof HttpError) {
        throw error;
      }

      if (controller.signal.aborted) {
        throw new HttpError('timeout', `The request to ${url.hostname} timed out`);
      }

      throw new HttpError(
        'network_error',
        `The request to ${url.hostname} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new HttpError('too_many_redirects', `More than ${maxRedirects} redirects`);
}
