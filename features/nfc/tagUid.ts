/**
 * The hardware identifier of a sticker (its UID).
 *
 * The phone gives the identifier without separators (`04A1B2C3…`), the
 * database stores it with colons (`04:A1:B2:C3…`), like the seed rows. The two
 * forms are converted here, in one place.
 */

/** The identifier without separators, in upper case. */
export function normalizeUid(rawUid: string): string {
  return rawUid.replace(/[^0-9a-f]/gi, '').toUpperCase();
}

/** The identifier with one colon between each byte, like the database. */
export function formatUid(rawUid: string): string {
  const clean = normalizeUid(rawUid);

  return (clean.match(/.{1,2}/g) ?? []).join(':');
}

/** True when the two identifiers are the same sticker, whatever their form. */
export function isSameUid(first: string, second: string): boolean {
  const left = normalizeUid(first);
  const right = normalizeUid(second);

  return left.length > 0 && left === right;
}
