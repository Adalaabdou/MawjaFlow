/**
 * A small writer of `.xlsx` files.
 *
 * A spreadsheet is a zip of XML files. Writing them by hand keeps the app free
 * of a heavy library and gives exactly what the accountant needs: a frozen
 * header, bold totals and numbers that the spreadsheet reads as numbers and
 * not as text.
 */
import { buildZip, utf8Bytes, type ZipEntry } from './zip.ts';

import type { Report, ReportCell } from './types.ts';

/** The style of a plain text cell. */
const STYLE_TEXT = 0;
/** The style of a bold text cell: the header and the totals. */
const STYLE_BOLD = 1;
/** The style of a number cell. */
const STYLE_NUMBER = 2;
/** The style of a bold number cell: the totals. */
const STYLE_BOLD_NUMBER = 3;

/**
 * Builds the spreadsheet of a report.
 *
 * @param report The report, with its translated headers.
 * @returns The bytes of the file, ready to be written on the disk.
 */
export async function buildXlsx(report: Report): Promise<Uint8Array> {
  const entries: ZipEntry[] = [
    { name: '[Content_Types].xml', content: utf8Bytes(contentTypes()) },
    { name: '_rels/.rels', content: utf8Bytes(rootRelationships()) },
    { name: 'xl/workbook.xml', content: utf8Bytes(workbookXml(sheetName(report.title))) },
    { name: 'xl/_rels/workbook.xml.rels', content: utf8Bytes(workbookRelationships()) },
    { name: 'xl/styles.xml', content: utf8Bytes(stylesXml()) },
    { name: 'xl/worksheets/sheet1.xml', content: utf8Bytes(sheetXml(report)) },
  ];

  return buildZip(entries);
}

/**
 * The name of the sheet.
 *
 * Excel refuses the characters `\ / ? * [ ] :` and takes only the first 31
 * characters of the name.
 */
function sheetName(title: string): string {
  const cleaned = title.replace(/[\\/:*?[\]]/g, ' ').slice(0, 31);
  return cleaned.length > 0 ? cleaned : 'Sheet1';
}

/**
 * Escapes the characters that XML does not accept in a text.
 *
 * The names of the products and the notes of the accountant come from the
 * database: they can hold anything.
 */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** The name of a column of the sheet: A, B, C... */
function columnLetter(index: number): string {
  let letter = '';
  let remaining = index;

  do {
    letter = String.fromCharCode(65 + (remaining % 26)) + letter;
    remaining = Math.floor(remaining / 26) - 1;
  } while (remaining >= 0);

  return letter;
}

/** The address of a cell of the sheet, as `A1`. */
function cellRef(row: number, column: number): string {
  return `${columnLetter(column)}${row}`;
}

/** The text of a number, as the spreadsheet reads it. */
function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }

  return String(value);
}

/**
 * Writes one cell.
 *
 * A number is written as a number with the style that carries the number
 * format, a text as an inline string and nothing at all for a missing cell.
 */
function writeCell(ref: string, value: ReportCell | undefined, bold: boolean): string {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'number') {
    const style = bold ? STYLE_BOLD_NUMBER : STYLE_NUMBER;
    return `<c r="${ref}" s="${style}"><v>${formatNumber(value)}</v></c>`;
  }

  const style = bold ? STYLE_BOLD : STYLE_TEXT;
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

/** The rows of the sheet: the header, the lines and the totals. */
function sheetRows(report: Report): string[] {
  const rows: string[] = [];

  rows.push(
    `<row r="1">${report.columns
      .map((column, index) => writeCell(cellRef(1, index), column.header, true))
      .join('')}</row>`,
  );

  report.rows.forEach((row, rowIndex) => {
    const number = rowIndex + 2;

    rows.push(
      `<row r="${number}">${report.columns
        .map((column, index) => writeCell(cellRef(number, index), row.cells[index], false))
        .join('')}</row>`,
    );
  });

  const totals = report.totals;

  if (totals) {
    const number = report.rows.length + 2;

    rows.push(
      `<row r="${number}">${report.columns
        .map((column, index) => writeCell(cellRef(number, index), totals[index], true))
        .join('')}</row>`,
    );
  }

  return rows;
}

/** The sheet itself: the header, the lines and the totals. */
function sheetXml(report: Report): string {
  const rows = sheetRows(report);
  const lastColumn = columnLetter(Math.max(report.columns.length - 1, 0));
  const lastRow = rows.length;

  const widths = report.columns
    .map((column, index) =>
      column.width === undefined
        ? ''
        : `<col min="${index + 1}" max="${index + 1}" width="${column.width}" customWidth="1"/>`,
    )
    .join('');

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    `<dimension ref="A1:${lastColumn}${lastRow}"/>`,
    `<sheetViews><sheetView${report.rtl ? ' rightToLeft="1"' : ''} workbookViewId="0">`,
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>',
    '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/>',
    '</sheetView></sheetViews>',
    '<sheetFormatPr defaultRowHeight="15"/>',
    widths === '' ? '' : `<cols>${widths}</cols>`,
    `<sheetData>${rows.join('')}</sheetData>`,
    '</worksheet>',
  ].join('');
}

/** The list of the parts of the file, with their kind. */
function contentTypes(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    '</Types>',
  ].join('');
}

/** The link between the file and the book of the spreadsheets. */
function rootRelationships(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
    '</Relationships>',
  ].join('');
}

/** The book of the spreadsheets and its single sheet. */
function workbookXml(name: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    `<sheets><sheet name="${escapeXml(name)}" sheetId="1" r:id="rId1"/></sheets>`,
    '</workbook>',
  ].join('');
}

/** The links between the book, its sheet and its styles. */
function workbookRelationships(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>',
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
    '</Relationships>',
  ].join('');
}

/**
 * The styles of the cells.
 *
 * Four of them: a text, a bold text, a number and a bold number. The numbers
 * carry a format of two decimals, so the accountant reads `12.50` and the
 * spreadsheet still holds a number.
 */
function stylesXml(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.00"/></numFmts>',
    '<fonts count="2">',
    '<font><sz val="11"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><name val="Calibri"/></font>',
    '</fonts>',
    '<fills count="2">',
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '</fills>',
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="4">',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>',
    '<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>',
    '</cellXfs>',
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
    '</styleSheet>',
  ].join('');
}
