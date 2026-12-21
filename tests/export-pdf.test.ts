import assert from 'node:assert/strict';
import { test } from 'node:test';

import { reportToHtml } from '../features/exports/pdf.ts';
import { translateMovementTypes, translateReport } from '../features/exports/translate.ts';
import { movementTypeKey } from '../features/exports/typeKeys.ts';
import { toReport, type Report } from '../features/exports/types.ts';

/** A report of the movements, as the screen builds it. */
function movementsReport(): Report {
  return toReport(
    {
      columns: [{ key: 'date' }, { key: 'type' }, { key: 'qty', numeric: true }],
      rows: [
        { date: '2026-12-20', type: 'receive', qty: 10 },
        { date: '2026-12-21', type: 'sell', qty: -3 },
      ],
      totals: { date: null, type: null, qty: 7 },
    },
    {
      title: 'Movements',
      subtitle: 'From 2026-12-01 to 2026-12-21',
      headers: { date: 'Date', type: 'Type', qty: 'Quantity' },
      rtl: false,
    },
  );
}

test('the PDF of a report holds its title, its columns and its rows', () => {
  const html = reportToHtml(movementsReport(), { language: 'en' });

  assert.ok(html.includes('<h1>Movements</h1>'));
  assert.ok(html.includes('From 2026-12-01 to 2026-12-21'));
  assert.ok(html.includes('<th class="">Date</th>'));
  assert.ok(html.includes('<th class="num">Quantity</th>'));
  assert.ok(html.includes('<td class="num">-3</td>'));
  assert.ok(html.includes('<td class="num">7</td>'));
});

test('the PDF of a report follows the language of the app', () => {
  const report: Report = { ...movementsReport(), rtl: true };
  const html = reportToHtml(report, { language: 'ar' });

  assert.ok(html.includes('lang="ar"'));
  assert.ok(html.includes('dir="rtl"'));
});

test('the characters of a report are escaped', () => {
  const report: Report = {
    ...movementsReport(),
    title: 'Rapport <2026> & "co"',
  };

  const html = reportToHtml(report, { language: 'fr' });

  assert.ok(html.includes('Rapport &lt;2026&gt; &amp; &quot;co&quot;'));
  assert.ok(!html.includes('<2026>'));
});

test('the headers of a report are translated', () => {
  const report = translateReport(movementsReport(), {
    date: 'التاريخ',
    type: 'النوع',
    qty: 'الكمية',
  });

  assert.deepEqual(
    report.columns.map((column) => column.header),
    ['التاريخ', 'النوع', 'الكمية'],
  );
});

test('the kinds of movement are translated in the rows', () => {
  const report = translateMovementTypes(movementsReport(), (key) => {
    const words: Record<string, string> = {
      'exports.types.receive': 'استلام',
      'exports.types.sell': 'بيع',
      'exports.types.count': 'جرد',
      'exports.types.adjust': 'تعديل',
      'exports.types.other': 'أخرى',
    };

    return words[key] ?? key;
  });

  assert.deepEqual(
    report.rows.map((row) => row.cells[1]),
    ['استلام', 'بيع'],
  );
});

test('every kind of movement has a key', () => {
  assert.equal(movementTypeKey('receive'), 'exports.types.receive');
  assert.equal(movementTypeKey('sell'), 'exports.types.sell');
  assert.equal(movementTypeKey('count'), 'exports.types.count');
  assert.equal(movementTypeKey('adjust'), 'exports.types.adjust');
  assert.equal(movementTypeKey('something else'), 'exports.types.other');
});
