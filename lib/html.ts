/**
 * The HTML helpers.
 */

/** Escapes the characters that have a meaning in HTML. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * A number, as it is written in a report.
 *
 * The quantities and the amounts keep their exact value: a whole number is
 * written without a decimal, the other ones with the decimals they need.
 */
export function formatNumber(value: number): string {
  if (Number.isInteger(value)) {
    return String(value);
  }

  return String(Number(value.toFixed(3)));
}
