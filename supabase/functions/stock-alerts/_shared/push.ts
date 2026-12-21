/**
 * The push notifications of Expo.
 *
 * The function sends the messages to the Expo push service, which delivers
 * them to the phones. A token that Expo does not know any more is returned, so
 * the caller can remove it from the database.
 */

/** One message for one phone. */
export interface PushMessage {
  /** The Expo push token of the phone. */
  to: string;
  title: string;
  body: string;
  /** What the app does with the notification. */
  data: Record<string, string>;
  sound?: string;
}

/** What happened to the messages. */
export interface PushResult {
  /** The messages Expo accepted. */
  sent: number;
  /** The messages Expo refused. */
  failed: number;
  /** The tokens of the phones that do not exist any more. */
  invalidTokens: string[];
  /** The errors of the service. */
  errors: string[];
}

/** The address of the push service of Expo. */
export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** Expo accepts at most 100 messages per request. */
const MAX_MESSAGES_PER_REQUEST = 100;

/** The errors that mean the token has to be removed from the database. */
const INVALID_TOKEN_ERRORS = new Set([
  'DeviceNotRegistered',
  'DeviceNotFound',
  'MismatchSenderId',
  'InvalidRegistration',
]);

interface ExpoTicket {
  status?: string;
  id?: string;
  message?: string;
  details?: { error?: string };
}

/** Sends the messages, one request per hundred messages. */
export async function sendPush(
  messages: PushMessage[],
  options: { accessToken?: string; fetchImpl?: typeof fetch } = {},
): Promise<PushResult> {
  const result: PushResult = { sent: 0, failed: 0, invalidTokens: [], errors: [] };

  if (messages.length === 0) {
    return result;
  }

  const doFetch = options.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  for (let index = 0; index < messages.length; index += MAX_MESSAGES_PER_REQUEST) {
    const chunk = messages.slice(index, index + MAX_MESSAGES_PER_REQUEST);

    let response: Response;

    try {
      response = await doFetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: chunk.map((message) => ({
            to: message.to,
            title: message.title,
            body: message.body,
            data: message.data,
            sound: message.sound ?? 'default',
          })),
        }),
      });
    } catch (error) {
      result.failed += chunk.length;
      result.errors.push(error instanceof Error ? error.message : String(error));
      continue;
    }

    if (!response.ok) {
      result.failed += chunk.length;
      result.errors.push(`the push service answered ${response.status}`);
      continue;
    }

    let payload: { data?: ExpoTicket[] };

    try {
      payload = (await response.json()) as { data?: ExpoTicket[] };
    } catch {
      result.failed += chunk.length;
      result.errors.push('the answer of the push service was not understood');
      continue;
    }

    const tickets = payload.data ?? [];

    // The service answers one ticket per message. A message without a ticket
    // was never confirmed: it is not sent.
    let missing = 0;

    for (let position = 0; position < chunk.length; position += 1) {
      const ticket = tickets[position];

      if (!ticket) {
        missing += 1;
        result.failed += 1;
        continue;
      }

      if (ticket.status === 'ok') {
        result.sent += 1;
        continue;
      }

      result.failed += 1;

      const code = ticket.details?.error;

      if (code && INVALID_TOKEN_ERRORS.has(code)) {
        result.invalidTokens.push(chunk[position].to);
        continue;
      }

      result.errors.push(ticket.message ?? code ?? 'the message was refused');
    }

    if (missing > 0) {
      result.errors.push(
        `the push service did not answer for ${missing} message${missing > 1 ? 's' : ''}`,
      );
    }
  }

  return result;
}
