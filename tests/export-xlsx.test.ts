import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildXlsx } from '../features/exports/xlsx.ts';
import type { Report } from '../features/exports/types.ts';

/**
 * Reads the entries of a ZIP that was written by the app.
 *
 * The directory of the archive is read, and the content of every file is
 * taken from its own header: the archive is stored, not compressed.
 */
function readZip(bytes: Uint8Array): Record<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();

  let end = -1;

  for (let offset = bytes.length - 22; offset >= 0; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      end = offset;
      break;
    }
  }

  assert.ok(end >= 0, 'the archive has no end of directory');

  const count = view.getUint16(end + 10, true);
  const entries: Record<string, string> = {};

  let offset = view.getUint32(end + 16, true);

  for (let index = 0; index < count; index += 1) {
    assert.equal(view.getUint32(offset, true), 0x02014b50, 'the entry has a header');
    assert.equal(view.getUint16(offset + 10, true), 0, 'the entry is stored, not compressed');

    const size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));

    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLength + localExtraLength;

    entries[name] = decoder.decode(bytes.subarray(start, start + size));

    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

/** A report with translated headers, as the screen builds it. */
function sampleReport(overrides: Partial<Report> = {}): Report {
  const report: Report = {
    title: 'Valuation',
    subtitle: 'January 2026',
    columns: [
      { key: 'product', header: 'Product' },
      { key: 'qty', header: 'Quantity', numeric: true, width: 10 },
      { key: 'total', header: 'Total', numeric: true, width: 14 },
    ],
    rows: [{ cells: ['Coffee', 3, 37.5] }, { cells: ['Dates', 2, 20] }],
    totals: [null, 5, 57.5],
    rtl: false,
  };

  return { ...report, ...overrides };
}

/** Reads the sheet of the file. */
async function sheetOf(report: Report): Promise<string> {
  const entries = readZip(await buildXlsx(report));
  const sheet = entries['xl/worksheets/sheet1.xml'];

  assert.ok(sheet);

  return sheet;
}

/** Reads one row of the sheet. */
function rowOf(sheet: string, number: number): string {
  const match = new RegExp(`<row r="${number}"[^>]*>(.*?)</row>`).exec(sheet);

  assert.ok(match);

  return match[1];
}

test('the file is a spreadsheet with all its parts', async () => {
  const entries = readZip(await buildXlsx(sampleReport()));

  for (const part of [
    '[Content_Types].xml',
    '_rels/.rels',
    'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels',
    'xl/styles.xml',
    'xl/worksheets/sheet1.xml',
  ]) {
    assert.notEqual(entries[part], undefined, `${part} is missing`);
  }
});

test('the first row holds the translated headers', async () => {
  const sheet = await sheetOf(sampleReport());
  const header = rowOf(sheet, 1);

  assert.deepEqual(
    [...header.matchAll(/<t[^>]*>(.*?)<\/t>/g)].map((match) => match[1]),
    ['Product', 'Quantity', 'Total'],
  );
  assert.match(header, /s="1"/);
});

test('a number is written as a number and a text as an inline string', async () => {
  const sheet = await sheetOf(sampleReport());
  const row = rowOf(sheet, 2);

  assert.match(row, /<c r="B2"[^>]*><v>3<\/v><\/c>/);
  assert.equal(/<c r="B2"[^>]*\st="/.test(row), false);
  assert.match(row, /<c r="A2"[^>]*t="inlineStr"><is><t[^>]*>Coffee<\/t><\/is><\/c>/);
});

test('the characters of XML are escaped', async () => {
  const sheet = await sheetOf(
    sampleReport({
      rows: [{ cells: ['A & B <c> "d" \'e\'', 1, 2] }],
      totals: undefined,
    }),
  );

  assert.match(sheet, /A &amp; B &lt;c&gt; &quot;d&quot; &apos;e&apos;/);
  assert.equal(sheet.includes('A & B'), false);
});

test('a missing cell is not written', async () => {
  const sheet = await sheetOf(
    sampleReport({
      rows: [{ cells: ['Coffee', null, 37.5] }],
      totals: undefined,
    }),
  );
  const row = rowOf(sheet, 2);

  assert.equal(row.includes('r="B2"'), false);
  assert.match(row, /<c r="C2"[^>]*><v>37.5<\/v><\/c>/);
});

test('the sheet opens from right to left when the report is Arabic', async () => {
  const arabic = await sheetOf(sampleReport({ rtl: true }));

  assert.match(arabic, /<sheetView[^>]*rightToLeft="1"/);

  const french = await sheetOf(sampleReport({ rtl: false }));

  assert.equal(french.includes('rightToLeft'), false);
});

test('the totals are the last row and they are in bold', async () => {
  const sheet = await sheetOf(sampleReport());
  const totals = rowOf(sheet, 4);

  assert.match(totals, /<c r="C4"[^>]*><v>57.5<\/v><\/c>/);
  assert.match(totals, /s="3"/);
});

test('the header is frozen and the styles hold a number format', async () => {
  const sheet = await sheetOf(sampleReport());

  assert.match(sheet, /<pane ySplit="1"/);

  const entries = readZip(await buildXlsx(sampleReport()));
  const styles = entries['xl/styles.xml'];

  assert.ok(styles);
  assert.match(styles, /numFmtId="164"/);
  assert.match(styles, /formatCode="0.00"/);
});

test('the widths of the columns are written', async () => {
  const sheet = await sheetOf(sampleReport());

  assert.match(sheet, /<col min="2" max="2" width="10" customWidth="1"\/>/);
  assert.match(sheet, /<col min="3" max="3" width="14" customWidth="1"\/>/);
});

test('the name of the sheet takes no forbidden character', async () => {
  const entries = readZip(await buildXlsx(sampleReport({ title: 'A/B:C*D?E[F]G' })));
  const workbook = entries['xl/workbook.xml'];

  assert.ok(workbook);
  assert.match(workbook, /name="A B C D E F G"/);
});

test('the name of the sheet is not longer than 31 characters', async () => {
  const entries = readZip(await buildXlsx(sampleReport({ title: 'a'.repeat(60) })));
  const workbook = entries['xl/workbook.xml'];

  assert.ok(workbook);

  const name = /name="([^"]*)"/.exec(workbook);

  assert.ok(name);
  assert.equal(name[1]?.length, 31);
});

test('the file holds the Arabic words of the app', async () => {
  const entries = readZip(await buildXlsx(sampleReport({ title: 'تقييم المخزون' })));
  const workbook = entries['xl/workbook.xml'];

  assert.ok(workbook);
  assert.match(workbook, /name="تقييم المخزون"/);
});
