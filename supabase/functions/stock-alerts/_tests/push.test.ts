import assert from 'node:assert/strict';
import { test } from 'node:test';

import { EXPO_PUSH_URL, sendPush, type PushMessage } from '../_shared/push.ts';

/** A message for the tests. */
function message(to: string): PushMessage {
  return {
    to,
    title: 'Low stock',
    body: 'Olive oil: 3 left.',
    data: { kind: 'low_stock' },
  };
}

/**
 * A fetch that answers the way Expo does: one ticket per message of the
 * request, and the same ticket for every message.
 *
 * The tickets of the array are the answers of the first messages: the last one
 * is repeated for the rest, so a request of any size gets as many tickets as
 * it has messages.
 */
function fakeFetch(
  tickets: { status: string; id?: string; message?: string; details?: { error?: string } }[],
) {
  const calls: { url: string; headers: Record<string, string>; body: unknown }[] = [];

  const impl = async (url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));

    calls.push({
      url: String(url),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body,
    });

    const count = Array.isArray(body.messages) ? body.messages.length : 0;
    const answers = Array.from({ length: count }, (_, index) => {
      const ticket = tickets[Math.min(index, tickets.length - 1)];

      return ticket ?? { status: 'ok' };
    });

    return new Response(JSON.stringify({ data: answers }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  return { impl: impl as unknown as typeof fetch, calls };
}

test('the messages are sent to the service of Expo', async () => {
  const fetchMock = fakeFetch([{ status: 'ok', id: '1' }]);

  const result = await sendPush([message('token-a'), message('token-b')], {
    fetchImpl: fetchMock.impl,
  });

  assert.equal(result.sent, 2);
  assert.equal(result.failed, 0);
  assert.equal(fetchMock.calls.length, 1);
  assert.equal(fetchMock.calls[0].url, EXPO_PUSH_URL);

  const body = fetchMock.calls[0].body as { messages: { to: string; title: string }[] };

  assert.equal(body.messages.length, 2);
  assert.equal(body.messages[0].to, 'token-a');
  assert.equal(body.messages[0].title, 'Low stock');
});

test('the access token of Expo is sent when there is one', async () => {
  const fetchMock = fakeFetch([{ status: 'ok' }]);

  await sendPush([message('token-a')], {
    fetchImpl: fetchMock.impl,
    accessToken: 'secret-token',
  });

  assert.equal(fetchMock.calls[0].headers.Authorization, 'Bearer secret-token');
});

test('a message that Expo refuses is a failure', async () => {
  const fetchMock = fakeFetch([{ status: 'error', message: 'Message rate limit exceeded' }]);

  const result = await sendPush([message('token-a')], { fetchImpl: fetchMock.impl });

  assert.equal(result.sent, 0);
  assert.equal(result.failed, 1);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /rate limit/);
});

test('a phone that does not exist any more is reported', async () => {
  const fetchMock = fakeFetch([
    { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
  ]);

  const result = await sendPush([message('token-a')], { fetchImpl: fetchMock.impl });

  assert.equal(result.failed, 1);
  assert.deepEqual(result.invalidTokens, ['token-a']);
});

test('the messages are sent by hundreds', async () => {
  const fetchMock = fakeFetch([{ status: 'ok' }]);

  const messages = Array.from({ length: 250 }, (_, index) => message(`token-${index}`));

  const result = await sendPush(messages, { fetchImpl: fetchMock.impl });

  // Expo takes a hundred messages per request: 250 messages are three
  // requests, and every message of every request is answered.
  assert.equal(fetchMock.calls.length, 3);

  const chunks = fetchMock.calls.map(
    (call) => (call.body as { messages: unknown[] }).messages.length,
  );

  assert.deepEqual(chunks, [100, 100, 50]);

  assert.equal(result.sent, 250);
  assert.equal(result.failed, 0);
});

test('a message the service does not answer for is not sent', async () => {
  // The service answers for one message only: the other one was never
  // confirmed, so it cannot be counted as sent.
  const impl = (async () =>
    new Response(JSON.stringify({ data: [{ status: 'ok' }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as unknown as typeof fetch;

  const result = await sendPush([message('token-a'), message('token-b')], { fetchImpl: impl });

  assert.equal(result.sent, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /did not answer/);
});

test('a service that does not answer is a failure, not a crash', async () => {
  const impl = (async () => {
    throw new Error('the network is down');
  }) as unknown as typeof fetch;

  const result = await sendPush([message('token-a')], { fetchImpl: impl });

  assert.equal(result.failed, 1);
  assert.match(result.errors[0], /network/);
});

test('nothing is sent when there is no message', async () => {
  let called = false;

  const impl = (async () => {
    called = true;

    return new Response('{}');
  }) as unknown as typeof fetch;

  const result = await sendPush([], { fetchImpl: impl });

  assert.equal(called, false);
  assert.equal(result.sent, 0);
});
