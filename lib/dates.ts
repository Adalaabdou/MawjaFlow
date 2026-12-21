/**
 * The dates of the app.
 *
 * The dates are the ones of the database: everything is read in UTC, so the
 * first day of a period is the same for everybody, whatever the time zone of
 * the phone.
 */

/** Today, as `YYYY-MM-DD`. */
export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** The day of `days` days ago, as `YYYY-MM-DD`. */
export function daysAgoUtc(days: number): string {
  const now = new Date();

  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days))
    .toISOString()
    .slice(0, 10);
}

/** The first day of the month of `months` months ago, as `YYYY-MM-DD`. */
export function monthsAgoUtc(months: number): string {
  const now = new Date();

  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, 1))
    .toISOString()
    .slice(0, 10);
}

/**
 * Tells whether a text is a date the screens can use.
 *
 * The shape is `YYYY-MM-DD`, and the day has to exist: the 31st of February is
 * refused.
 */
export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    return false;
  }

  return parsed.toISOString().slice(0, 10) === value;
}
