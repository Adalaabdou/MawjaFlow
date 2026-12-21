/**
 * Price parsing.
 *
 * A shop writes its prices in many ways: "18.90", "18,90 €", "1 299,00 TND",
 * "12.50 USD". The parser returns a number, or null when there is no price.
 */

export function parsePrice(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) {
    return null;
  }

  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }

  let text = raw.trim();

  if (text === '') {
    return null;
  }

  // Keep the digits, the separators and a possible minus sign.
  text = text.replace(/[^\d,.-]/g, '');

  if (text === '' || text === '-') {
    return null;
  }

  const negative = text.startsWith('-');

  if (negative) {
    text = text.slice(1);
  }

  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');

  let normalized: string;

  if (lastComma !== -1 && lastDot !== -1) {
    // The separator that comes last is the decimal one.
    normalized =
      lastComma > lastDot ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '');
  } else if (lastComma !== -1) {
    const decimals = text.length - lastComma - 1;
    normalized =
      decimals === 1 || decimals === 2
        ? text.replace(/\./g, '').replace(',', '.')
        : text.replace(/[.,]/g, '');
  } else if (lastDot !== -1) {
    const decimals = text.length - lastDot - 1;
    // Three digits after a single dot are thousands: "1.234" is 1234.
    normalized = decimals === 3 ? text.replace(/\./g, '') : text;
  } else {
    normalized = text;
  }

  const value = Number.parseFloat(normalized);

  if (!Number.isFinite(value)) {
    return null;
  }

  return negative ? -value : value;
}

/**
 * Reads the currency of a price.
 *
 * The currency is detected from the symbol or from the three letter code that
 * surrounds the number.
 */
export function parseCurrency(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }

  const text = raw.trim();
  const code = /\b(TND|EUR|USD|GBP|CAD|CHF|MAD|DZD|TND|LYD)\b/i.exec(text);

  if (code) {
    return code[1].toUpperCase();
  }

  if (text.includes('€')) {
    return 'EUR';
  }

  if (text.includes('£')) {
    return 'GBP';
  }

  if (text.includes('$')) {
    return 'USD';
  }

  return null;
}
