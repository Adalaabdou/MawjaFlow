/**
 * The technical errors, and the sentences the user reads instead.
 *
 * The messages of the database and of the network are in English and full of
 * technical words ("relation does not exist", "Failed to fetch"). The shopkeeper
 * does not need them: the screen shows a sentence he can act on, and the detail
 * stays in the logs of the server.
 */

/** The translation key of the sentence to show for an error. */
export type FriendlyErrorKey = 'common.errors.network' | 'common.errors.generic';

/**
 * The words of a failure of the network.
 *
 * They are the words of the fetch of React Native, of the browser and of the
 * client of Supabase.
 */
const NETWORK_WORDS = [
  'failed to fetch',
  'fetch failed',
  'network request failed',
  'network error',
  'timeout',
  'timed out',
  'econnrefused',
  'enotfound',
  'socket hang up',
  'aborted',
  'offline',
];

/** True when the error is a failure of the network. */
export function isNetworkError(error: string): boolean {
  const text = error.toLowerCase();

  return NETWORK_WORDS.some((word) => text.includes(word));
}

/**
 * The key of the sentence to show for an error.
 *
 * A failure of the network is the one the user can do something about (he can
 * check the connection), so it has its own sentence. Every other error is
 * shown as a failure of the app.
 *
 * Null when there is no error at all: the screen shows nothing.
 */
export function friendlyErrorKey(error: string | null): FriendlyErrorKey | null {
  if (!error) {
    return null;
  }

  return isNetworkError(error) ? 'common.errors.network' : 'common.errors.generic';
}

/**
 * The sentence to show for an error.
 *
 * The translator of the app is passed in, so the key stays typed: a sentence
 * that does not exist in the three languages cannot be shown.
 */
export function friendlyError(
  error: string | null,
  t: (key: FriendlyErrorKey) => string,
): string | null {
  const key = friendlyErrorKey(error);

  return key ? t(key) : null;
}
