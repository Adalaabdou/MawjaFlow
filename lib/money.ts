/**
 * The money of the business.
 *
 * The currency of the business is a code (TND, EUR, ...). The number of
 * decimals is not the same for every currency: the dinar is written with
 * three decimals and the euro with two.
 */

/** The number of decimals of the currencies we know. */
const CURRENCY_DECIMALS: Record<string, number> = {
  TND: 3,
  EUR: 2,
  USD: 2,
  GBP: 2,
};

/** The number of decimals of a currency. */
export function currencyDecimals(currency: string): number {
  return CURRENCY_DECIMALS[currency.trim().toUpperCase()] ?? 2;
}

/**
 * An amount with its currency, as it is written on a label.
 *
 * The number is written with a dot, the way the accountants read it, and the
 * currency is written after it.
 */
export function formatMoney(amount: number, currency: string): string {
  return `${amount.toFixed(currencyDecimals(currency))} ${currency.trim().toUpperCase()}`;
}
