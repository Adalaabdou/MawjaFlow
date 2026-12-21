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

/** A fetch that answers with the given tickets. */
function fakeFetch(
  tickets: { status: string; id?: string; message?: string; details?: { error?: string } }[],
) {
  const calls: { url: string; headers: Record<string, string>; body: unknown }[] = [];

  const impl = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: JSON.parse(String(init?.body ?? '{}')),
    });

    return new Response(JSON.stringify({ data: tickets }), {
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
  const fetchMock = fakeFetch([{ status: 'ok' }, { status: 'ok' }, { status: 'ok' }]);

  const messages = Array.from({ length: 250 }, (_, index) => message(`token-${index}`));

  const result = await sendPush(messages, { fetchImpl: fetchMock.impl });

  assert.equal(fetchMock.calls.length, 3);
  assert.equal(result.sent, 3);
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
