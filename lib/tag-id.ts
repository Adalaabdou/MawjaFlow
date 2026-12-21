/**
 * The short identifier that is written on a sticker.
 *
 * A sticker never carries product data: it carries a short address
 * (`https://<app>/t/<short id>`), and the database keeps the rest. The real
 * key of a sticker is its hardware identifier (its UID), the short id is only
 * what a person reads on the sticker.
 *
 * The encoding is Crockford base32: it has no I, L, O or U, so an identifier
 * copied by hand cannot be mistaken for another one.
 */

/** Source of random bytes. It is injected so the logic can be tested. */
export type RandomBytes = (length: number) => Uint8Array;

/** Number of characters of a short identifier. */
export const SHORT_ID_LENGTH = 10;

/** Number of random bytes used to build one. Eight bytes give 50 useful bits. */
const SHORT_ID_BYTES = 8;

/** Crockford base32 alphabet: the digits and the letters, without I, L, O and U. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Encodes bytes in Crockford base32, without padding. */
export function encodeBase32(bytes: Uint8Array): string {
  let output = '';
  let value = 0;
  let bits = 0;

  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;

    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    // The last group is padded with zeros on the right.
    output += ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

/** Builds a short identifier from the given source of random bytes. */
export function generateShortId(randomBytes: RandomBytes): string {
  return encodeBase32(randomBytes(SHORT_ID_BYTES)).slice(0, SHORT_ID_LENGTH);
}

/**
 * Builds a short identifier with the secure random source of the device.
 *
 * `expo-crypto` is native code: it is loaded only when a sticker is really
 * written, so this module stays testable on Node.
 */
export async function createShortId(): Promise<string> {
  const { getRandomBytes } = await import('expo-crypto');

  return generateShortId((length) => getRandomBytes(length));
}

/** The public address written on a sticker. */
export function buildTagUrl(baseUrl: string, shortId: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');

  return `${base}/t/${shortId}`;
}

/** True when the value has the shape of a short identifier. */
export function isValidShortId(value: string): boolean {
  return new RegExp(`^[${ALPHABET}]{${SHORT_ID_LENGTH}}$`).test(value);
}

/**
 * Reads the short identifier of one of our addresses.
 *
 * Returns null when the address is not one of ours, or when it is malformed:
 * the caller then knows the sticker carries a foreign address.
 */
export function extractShortId(url: string): string | null {
  const match = /\/t\/([0-9A-Za-z]+)\/?$/.exec(url.trim());

  if (!match) {
    return null;
  }

  const shortId = match[1].toUpperCase();

  return isValidShortId(shortId) ? shortId : null;
}
