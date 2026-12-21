/**
 * The rule of the expiry of the batches.
 *
 * The rule lives in the SQL view `expiring_batches` of the database: this file
 * is the same rule in TypeScript, so a screen can tell the state of a batch
 * without waiting for the view.
 *
 * Every day is read in UTC: the number of days between two days must not
 * change with the time zone of the phone.
 */

/** The number of days before the expiry when a batch is "expiring soon". */
export const EXPIRING_SOON_DAYS = 30;

/** The state of a batch compared to its expiry date. */
export type ExpiryStatus = 'expired' | 'expiring_soon' | 'ok';

/** The state of a batch and the number of days left before its expiry. */
export interface ExpiryState {
  /** The number of days before the expiry, negative when the batch is expired. */
  daysLeft: number;
  /** The state of the batch. */
  status: ExpiryStatus;
}

/**
 * The number of days since the epoch, of a `YYYY-MM-DD` day.
 *
 * Returns null when the text is not a day: the caller then shows the batch
 * without a date instead of breaking.
 */
function epochDay(day: string): number | null {
  const value = day.trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const date = Number(value.slice(8, 10));
  const time = Date.UTC(year, month - 1, date);

  // The thirty first of February is not a day: the date would roll over to the
  // next month, so the text is refused.
  if (new Date(time).toISOString().slice(0, 10) !== value) {
    return null;
  }

  return Math.floor(time / 86_400_000);
}

/**
 * Compares two dates without the collation of the phone.
 *
 * The dates are `YYYY-MM-DD`, so the order of the characters is the order of
 * the days.
 */
function compareText(left: string, right: string): number {
  if (left < right) {
    return -1;
  }

  if (left > right) {
    return 1;
  }

  return 0;
}

/**
 * The state of a batch compared to its expiry date.
 *
 * The rule is the one of the SQL view: a batch is expired when its expiry day
 * is before today, it expires soon when the day is today or inside the next
 * thirty days, and it is fine after that. The number of days is negative when
 * the batch is expired.
 *
 * A date that cannot be read gives no warning: the state is `ok` and the number
 * of days is zero, so a broken date never hides a batch.
 */
export function expiryStatus(expiryDate: string, today: string): ExpiryState {
  const expiryDay = epochDay(expiryDate);
  const todayDay = epochDay(today);

  if (expiryDay === null || todayDay === null) {
    return { daysLeft: 0, status: 'ok' };
  }

  const daysLeft = expiryDay - todayDay;

  if (daysLeft < 0) {
    return { daysLeft, status: 'expired' };
  }

  if (daysLeft <= EXPIRING_SOON_DAYS) {
    return { daysLeft, status: 'expiring_soon' };
  }

  return { daysLeft, status: 'ok' };
}

/**
 * The batches that are expired and the ones that expire soon.
 *
 * A batch without an expiry date is left out: it never expires. A batch
 * without pieces is left out too: there is nothing to throw away. A batch with
 * a date that cannot be read is left out as well. Each group is sorted by the
 * expiry date, the oldest first.
 */
export function partitionExpiring<T extends { expiry_date: string | null; qty: number }>(
  rows: T[],
  today: string,
): { expired: T[]; expiringSoon: T[] } {
  const expired: T[] = [];
  const expiringSoon: T[] = [];

  for (const row of rows) {
    if (!row.expiry_date || row.qty <= 0) {
      continue;
    }

    const { status } = expiryStatus(row.expiry_date, today);

    if (status === 'expired') {
      expired.push(row);
      continue;
    }

    if (status === 'expiring_soon') {
      expiringSoon.push(row);
    }
  }

  expired.sort((left, right) => compareText(left.expiry_date ?? '', right.expiry_date ?? ''));
  expiringSoon.sort((left, right) => compareText(left.expiry_date ?? '', right.expiry_date ?? ''));

  return { expired, expiringSoon };
}
