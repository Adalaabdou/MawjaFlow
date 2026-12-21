/**
 * The PDF of an accountant report.
 *
 * The report is written as an HTML table and printed by `expo-print`: the
 * same table is used for the PDF and for the spreadsheet, so the numbers are
 * always the same.
 *
 * The page follows the language of the app: in Arabic the table is read from
 * right to left and the numbers are aligned to the left.
 */
// The helpers are imported with their path: the unit tests of this module run
// on Node, which does not know the `@/` alias of the app.
import { escapeHtml, formatNumber } from '../../lib/html.ts';

import type { Report, ReportCell } from './types.ts';

/** The font stack of the page: the system font of the device, then the Arabic ones. */
const FONT_STACK =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", "Noto Naskh Arabic", "Geeza Pro", Tahoma, sans-serif';

/** One cell of the table. */
function cellToHtml(value: ReportCell): string {
  if (value === null) {
    return '';
  }

  if (typeof value === 'number') {
    return escapeHtml(formatNumber(value));
  }

  return escapeHtml(value);
}

/** The HTML of a report, ready to be printed. */
export function reportToHtml(report: Report, options: { language: string }): string {
  const direction = report.rtl ? 'rtl' : 'ltr';

  const header = report.columns
    .map((column) => `<th class="${column.numeric ? 'num' : ''}">${escapeHtml(column.header)}</th>`)
    .join('');

  const body = report.rows
    .map(
      (row) =>
        `<tr>${report.columns
          .map(
            (column, index) =>
              `<td class="${column.numeric ? 'num' : ''}">${cellToHtml(row.cells[index] ?? null)}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');

  const footer = report.totals
    ? `<tfoot><tr>${report.columns
        .map(
          (column, index) =>
            `<td class="${column.numeric ? 'num' : ''}">${cellToHtml(report.totals?.[index] ?? null)}</td>`,
        )
        .join('')}</tr></tfoot>`
    : '';

  return (
    `<!DOCTYPE html><html lang="${escapeHtml(options.language)}" dir="${direction}"><head>` +
    `<meta charset="utf-8" />` +
    `<style>` +
    `@page { size: A4 portrait; margin: 12mm; }` +
    `* { box-sizing: border-box; }` +
    `body { margin: 0; font-family: ${FONT_STACK}; color: #101828; font-size: 9pt; }` +
    `h1 { font-size: 14pt; margin: 0 0 2mm; }` +
    `.subtitle { font-size: 9pt; color: #667085; margin: 0 0 4mm; }` +
    `table { width: 100%; border-collapse: collapse; }` +
    `thead { display: table-header-group; }` +
    `th, td { border: 0.2mm solid #b4b4b4; padding: 1.2mm 2mm; }` +
    `th { background: #f0f2f5; font-weight: 600; text-align: start; }` +
    `td { text-align: start; }` +
    `.num { text-align: end; font-variant-numeric: tabular-nums; }` +
    `tfoot td { font-weight: 700; background: #f7f8fa; }` +
    `</style></head><body>` +
    `<h1>${escapeHtml(report.title)}</h1>` +
    `<p class="subtitle">${escapeHtml(report.subtitle)}</p>` +
    `<table><thead><tr>${header}</tr></thead><tbody>${body}</tbody>${footer}</table>` +
    `</body></html>`
  );
}
