/**
 * The shape of an accountant report.
 *
 * The same shape is written three ways: as a PDF, as a spreadsheet and on the
 * screen, so the three always show the same numbers in the same order.
 *
 * The words are translated by the screen before they reach this module: the
 * pure modules never know a language, they only move numbers around.
 */

/** One column of a report. */
export interface ReportColumn {
  /** Machine name of the column, used to find the cell of a row. */
  key: string;
  /** The translated header, shown above the column. */
  header: string;
  /** A number column is written as a number and aligned to the end. */
  numeric?: boolean;
  /** Width of the column, in characters. */
  width?: number;
}

/** One cell: a text, a number, or nothing. */
export type ReportCell = string | number | null;

/** One line of a report. The cells follow the order of the columns. */
export interface ReportRow {
  cells: ReportCell[];
}

/** A report, ready to be written. */
export interface Report {
  /** The translated title of the report. */
  title: string;
  /** The translated subtitle: the date range, the business, the total. */
  subtitle: string;
  /** The columns of the report. */
  columns: ReportColumn[];
  /** The lines of the report. */
  rows: ReportRow[];
  /** The totals, in the order of the columns. Nothing when there is no total. */
  totals?: ReportCell[];
  /** Right to left: the language of the report is Arabic. */
  rtl: boolean;
}

/**
 * The result of the pure computations, before the words are translated.
 *
 * The rows are keyed by the machine name of the column, so the screen can put
 * the translated header on top of them.
 */
export interface ReportData {
  /** The machine names of the columns, in order. */
  columns: { key: string; numeric?: boolean; width?: number }[];
  /** The lines, keyed by the machine name of the column. */
  rows: Record<string, ReportCell>[];
  /** The totals, keyed by the machine name of the column. */
  totals?: Record<string, ReportCell>;
}

/**
 * Puts the translated headers on a computed report.
 *
 * @param data The computed rows and totals.
 * @param options The translated title, subtitle and headers, and the direction.
 */
export function toReport(
  data: ReportData,
  options: {
    title: string;
    subtitle: string;
    headers: Record<string, string>;
    rtl: boolean;
  },
): Report {
  const columns: ReportColumn[] = data.columns.map((column) => ({
    key: column.key,
    header: options.headers[column.key] ?? column.key,
    numeric: column.numeric,
    width: column.width,
  }));

  const rows: ReportRow[] = data.rows.map((row) => ({
    cells: columns.map((column) => row[column.key] ?? null),
  }));

  const totals = data.totals
    ? columns.map((column) => data.totals?.[column.key] ?? null)
    : undefined;

  return {
    title: options.title,
    subtitle: options.subtitle,
    columns,
    rows,
    totals,
    rtl: options.rtl,
  };
}

/**
 * Rounds a number to two decimals and drops the trailing zeros.
 *
 * The quantities of the database can hold three decimals, but an accountant
 * reads a price of 12.50, not 12.500.
 */
export function roundAmount(value: number): number {
  return Math.round(value * 100) / 100;
}

/** The sum of a list of numbers, rounded to two decimals. */
export function sumAmounts(values: number[]): number {
  return roundAmount(values.reduce((total, value) => total + value, 0));
}
