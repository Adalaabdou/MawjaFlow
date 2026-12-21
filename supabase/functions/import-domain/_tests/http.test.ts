import assert from 'node:assert/strict';
import { test } from 'node:test';

import { HttpError, safeFetch } from '../_shared/http.ts';
import { parseIpv4, parseIpv6 } from '../_shared/ip.ts';
import type { HostResolver } from '../_shared/ssrf.ts';

const PUBLIC_IP = '93.184.216.34';

/** A resolver that never touches the network. */
const resolver: HostResolver = async (hostname) => {
  if (parseIpv4(hostname) || parseIpv6(hostname)) {
    return [hostname];
  }

  return [PUBLIC_IP];
};

const options = { resolver, throttleMs: 0, timeoutMs: 1_000 };

test('a redirect to a private address is refused', async () => {
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);

    if (url.includes('redirect')) {
      return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/admin' } });
    }

    return new Response('never reached', { status: 200 });
  };

  await assert.rejects(
    () => safeFetch('https://shop.example.com/redirect', { ...options, fetchImpl }),
    (error: unknown) => error instanceof HttpError && error.code === 'blocked_host',
  );
});

test('a redirect to another public address is followed', async () => {
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);

    if (url.includes('/start')) {
      return new Response(null, { status: 301, headers: { location: '/final' } });
    }

    return new Response('the final page', { status: 200 });
  };

  const response = await safeFetch('https://shop.example.com/start', { ...options, fetchImpl });

  assert.equal(response.status, 200);
  assert.equal(response.text, 'the final page');
  assert.equal(response.url, 'https://shop.example.com/final');
});

test('more than three redirects are refused', async () => {
  const fetchImpl: typeof fetch = async () =>
    new Response(null, { status: 302, headers: { location: '/again' } });

  await assert.rejects(
    () => safeFetch('https://shop.example.com/loop', { ...options, fetchImpl }),
    (error: unknown) => error instanceof HttpError && error.code === 'too_many_redirects',
  );
});

test('an answer that is too large is refused', async () => {
  const fetchImpl: typeof fetch = async () => new Response('x'.repeat(2_000), { status: 200 });

  await assert.rejects(
    () => safeFetch('https://shop.example.com/big', { ...options, fetchImpl, maxBytes: 1_000 }),
    (error: unknown) => error instanceof HttpError && error.code === 'too_large',
  );
});

test('a request that never answers is stopped by the timeout', async () => {
  const fetchImpl: typeof fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new Error('aborted'));
      });
    });

  await assert.rejects(
    () => safeFetch('https://shop.example.com/slow', { ...options, fetchImpl, timeoutMs: 50 }),
    (error: unknown) => error instanceof HttpError && error.code === 'timeout',
  );
});

test('an error of the server is refused', async () => {
  const fetchImpl: typeof fetch = async () => new Response('not found', { status: 404 });

  await assert.rejects(
    () => safeFetch('https://shop.example.com/missing', { ...options, fetchImpl }),
    (error: unknown) => error instanceof HttpError && error.code === 'http_error',
  );
});

test('the user agent and the accept header are sent', async () => {
  let seen: Record<string, string> = {};

  const fetchImpl: typeof fetch = async (_input, init) => {
    seen = (init?.headers ?? {}) as Record<string, string>;
    return new Response('ok', { status: 200 });
  };

  await safeFetch('https://shop.example.com/', { ...options, fetchImpl });

  assert.match(seen['User-Agent'] ?? '', /MawjaFlowBot/);
  assert.equal(seen.Accept, '*/*');
});
