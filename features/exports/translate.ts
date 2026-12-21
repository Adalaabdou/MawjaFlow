/**
 * The words of a report.
 *
 * The computations of the reports only know the machine names of the
 * columns. Here they are given the language of the app, so the PDF and the
 * spreadsheet carry the same words as the screen.
 */
import { movementTypeKey, type MovementTypeKey } from './typeKeys.ts';
import type { Report } from './types.ts';

/**
 * Puts the translated words in the cells of a report.
 *
 * @param report The report, with its machine names.
 * @param headers The translated header of each column, by machine name.
 */
export function translateReport(report: Report, headers: Record<string, string>): Report {
  return {
    ...report,
    columns: report.columns.map((column) => ({
      ...column,
      header: headers[column.key] ?? column.header,
    })),
  };
}

/**
 * Puts the translated kind of movement in the rows of the report.
 *
 * @param report The report of the movements.
 * @param translate The translation of a kind of movement.
 */
export function translateMovementTypes(
  report: Report,
  translate: (key: MovementTypeKey) => string,
): Report {
  const index = report.columns.findIndex((column) => column.key === 'type');

  if (index < 0) {
    return report;
  }

  return {
    ...report,
    rows: report.rows.map((row) => ({
      cells: row.cells.map((cell, position) =>
        position === index && typeof cell === 'string' ? translate(movementTypeKey(cell)) : cell,
      ),
    })),
  };
}
