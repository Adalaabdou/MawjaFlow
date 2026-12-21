import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CODE128_PATTERNS,
  barcodeToSvg,
  encodeCode128b,
  isBarcodeEncodable,
} from '../features/labels/barcode.ts';
import { buildQrMatrix, qrToSvg } from '../features/labels/qr.ts';
import {
  buildSheetHtml,
  clampGrid,
  DEFAULT_GRID,
  labelsPerSheet,
  sheetCount,
} from '../features/labels/sheet.ts';
import { buildLabelContent, pickBarcodeText } from '../features/labels/label.ts';
import { escapeHtml, formatNumber } from '../lib/html.ts';
import { currencyDecimals, formatMoney } from '../lib/money.ts';

/** The widths of the runs of bars and spaces of a slice of modules. */
function runsOf(modules: boolean[]): number[] {
  const runs: number[] = [];
  let current = modules[0];
  let width = 0;

  for (const module of modules) {
    if (module === current) {
      width += 1;
      continue;
    }

    runs.push(width);
    current = module;
    width = 1;
  }

  runs.push(width);

  return runs;
}

/**
 * Reads a barcode back from the SVG of the encoder.
 *
 * The bars are read as modules, the symbols are looked up in the table of the
 * standard and the check symbol is verified: a table or a checksum that is
 * wrong makes the reading fail.
 */
function decodeBarcode(svg: string): string {
  const rects = [...svg.matchAll(/<rect x="(\d+)" y="0" width="(\d+)"/g)].map((match) => ({
    x: Number(match[1]),
    width: Number(match[2]),
  }));

  // The quiet zone at the left is ten modules.
  const quiet = 10;
  const modules: boolean[] = [];

  for (const rect of rects) {
    while (modules.length < rect.x) {
      modules.push(false);
    }

    for (let index = 0; index < rect.width; index += 1) {
      modules.push(true);
    }
  }

  const reverse = new Map<string, number>();

  CODE128_PATTERNS.forEach((pattern, value) => {
    reverse.set(pattern, value);
  });

  // The stop pattern is the stop symbol and the bar that closes it.
  reverse.set('2331112', 106);

  const values: number[] = [];
  let position = quiet;

  while (position < modules.length) {
    // A symbol is 11 modules wide, the stop is 13.
    const longRuns = runsOf(modules.slice(position, position + 13));
    const longPattern = longRuns.join('');

    let value = reverse.get(longPattern);
    let width = longRuns.reduce((total, run) => total + run, 0);

    if (value === undefined) {
      const shortRuns = runsOf(modules.slice(position, position + 11));
      const shortPattern = shortRuns.join('');

      value = reverse.get(shortPattern);
      width = shortRuns.reduce((total, run) => total + run, 0);

      assert.ok(value !== undefined, `the pattern ${shortPattern} is not a symbol of the standard`);
    }

    values.push(value);
    position += width;

    // The stop symbol closes the barcode.
    if (value === 106) {
      break;
    }
  }

  assert.equal(values[0], 104, 'the barcode starts with the start symbol of the code set B');

  const stop = values[values.length - 1];
  assert.equal(stop, 106, 'the barcode ends with the stop symbol');

  // The check symbol: the weighted sum of the values, modulo 103.
  let checksum = values[0];

  values.slice(1, -2).forEach((value, index) => {
    checksum += value * (index + 1);
  });

  assert.equal(values[values.length - 2], checksum % 103, 'the check symbol is right');

  return values
    .slice(1, -2)
    .map((value) => String.fromCharCode(value + 32))
    .join('');
}

test('the patterns of the standard are the ones of the standard', () => {
  assert.equal(CODE128_PATTERNS.length, 107, 'there are 107 symbols');

  CODE128_PATTERNS.forEach((pattern, value) => {
    assert.equal(pattern.length, 6, `the symbol ${value} has six elements`);

    const widths = [...pattern].map(Number);

    widths.forEach((width) => {
      assert.ok(width >= 1 && width <= 4, `the symbol ${value} has a width of 1 to 4 modules`);
    });

    assert.equal(
      widths.reduce((total, width) => total + width, 0),
      11,
      `the symbol ${value} is 11 modules wide`,
    );

    // The bars are the elements 0, 2 and 4: their total is even.
    const bars = widths[0] + widths[2] + widths[4];
    const spaces = widths[1] + widths[3] + widths[5];

    assert.equal(bars % 2, 0, `the bars of the symbol ${value} add up to an even number`);
    assert.equal(spaces % 2, 1, `the spaces of the symbol ${value} add up to an odd number`);
  });
});

test('the check symbol follows the rule of the standard', () => {
  // The example of the standard: the code 128 A of "PJJ123C" has the check
  // symbol 54.
  const values = [103, 48, 42, 42, 17, 18, 19, 35];
  let checksum = values[0];

  values.slice(1).forEach((value, index) => {
    checksum += value * (index + 1);
  });

  assert.equal(checksum, 878);
  assert.equal(checksum % 103, 54);
});

test('a barcode starts with B, holds the text and ends with the stop', () => {
  assert.deepEqual(encodeCode128b('AB'), [104, 33, 34, 102, 106]);
  // The check symbol of "A" is (104 + 33) mod 103 = 34.
  assert.deepEqual(encodeCode128b('A'), [104, 33, 34, 106]);
});

test('only the characters of the code set B can be written', () => {
  assert.equal(isBarcodeEncodable('AB-12'), true);
  assert.equal(isBarcodeEncodable(' '), true);
  assert.equal(isBarcodeEncodable('~'), true);
  assert.equal(isBarcodeEncodable(''), false);
  assert.equal(isBarcodeEncodable('منتج'), false);
});

test('a barcode can be read back', () => {
  const svg = barcodeToSvg('AB-12', { moduleWidthMm: 0.3 });

  assert.ok(svg);
  assert.equal(decodeBarcode(svg), 'AB-12');
});

test('a long barcode can be read back too', () => {
  const svg = barcodeToSvg('MFJ-2026-0042', { moduleWidthMm: 0.3 });

  assert.ok(svg);
  assert.equal(decodeBarcode(svg), 'MFJ-2026-0042');
});

test('a text that cannot be written has no barcode', () => {
  assert.equal(barcodeToSvg('منتج', { moduleWidthMm: 0.3 }), null);
});

test('the key of the barcode falls back on the batch', () => {
  assert.equal(pickBarcodeText('AB-12', 'batch-id'), 'AB-12');
  assert.equal(pickBarcodeText('منتج', 'batch-id'), 'batch-id');
  assert.equal(pickBarcodeText('منتج', 'دفعة'), null);
});

test('the QR code is a square matrix', () => {
  const matrix = buildQrMatrix('AB-12');

  assert.equal(matrix.modules.length, matrix.size);
  assert.ok(matrix.size >= 21, 'the smallest code is 21 modules wide');

  matrix.modules.forEach((line) => {
    assert.equal(line.length, matrix.size);
  });
});

test('the QR code of the same text is always the same', () => {
  const first = buildQrMatrix('AB-12');
  const second = buildQrMatrix('AB-12');

  assert.deepEqual(first.modules, second.modules);
});

test('the QR code is drawn with its quiet zone', () => {
  const matrix = buildQrMatrix('AB-12');
  const svg = qrToSvg(matrix, { sizeMm: 18 });

  assert.ok(svg.includes(`viewBox="0 0 ${matrix.size + 4} ${matrix.size + 4}"`));
  assert.ok(svg.includes('width="18.00mm"'));
  assert.ok(svg.includes('<path d="M'));
});

test('the grid stays inside the limits', () => {
  assert.deepEqual(clampGrid({ columns: 0, rows: 0 }), { columns: 1, rows: 1 });
  assert.deepEqual(clampGrid({ columns: 9, rows: 99 }), { columns: 3, rows: 8 });
  assert.deepEqual(clampGrid({ columns: 2.4, rows: 7.6 }), { columns: 2, rows: 8 });
});

test('the default grid holds fourteen labels', () => {
  assert.equal(labelsPerSheet(DEFAULT_GRID), 14);
  assert.equal(sheetCount(14, DEFAULT_GRID), 1);
  assert.equal(sheetCount(15, DEFAULT_GRID), 2);
  assert.equal(sheetCount(0, DEFAULT_GRID), 0);
});

test('the page of the labels holds the right number of labels', () => {
  const content = buildLabelContent({
    business: 'Épicerie Le Palmier',
    product: 'Huile d olives',
    size: '1 L',
    colour: null,
    sku: 'HUILE-1L',
    price: 12.5,
    currency: 'TND',
    variantId: 'variant-1',
    batchId: 'batch-1',
    lotCode: 'LOT-3',
    expiryDate: '2027-01-31',
  });

  const words = {
    size: 'Taille',
    colour: 'Couleur',
    lot: 'Lot',
    expiry: 'Expiration',
    price: 'Prix',
    sku: 'Référence',
  };

  const html = buildSheetHtml(
    Array.from({ length: 15 }, () => content),
    words,
    { grid: DEFAULT_GRID, rtl: false, language: 'fr' },
  );

  assert.ok(html.includes('lang="fr"'));
  assert.ok(html.includes('dir="ltr"'));
  assert.ok(html.includes('@page { size: A4 portrait; margin: 0; }'));
  assert.equal((html.match(/<div class="page">/g) ?? []).length, 2, 'two pages');
  assert.equal((html.match(/class="label"/g) ?? []).length, 15, 'fifteen labels');
});

test('the page of the labels follows the language', () => {
  const content = buildLabelContent({
    business: 'محلّة النخيل',
    product: 'زيت زيتون',
    size: null,
    colour: null,
    sku: 'HUILE-1L',
    price: 12.5,
    currency: 'TND',
    variantId: 'variant-1',
    batchId: null,
    lotCode: null,
    expiryDate: null,
  });

  const html = buildSheetHtml(
    [content],
    {
      size: 'المقاس',
      colour: 'اللون',
      lot: 'الدفعة',
      expiry: 'تاريخ الصلاحية',
      price: 'السعر',
      sku: 'المرجع',
    },
    { grid: DEFAULT_GRID, rtl: true, language: 'ar' },
  );

  assert.ok(html.includes('lang="ar"'));
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes('زيت زيتون'));
});

test('the money of the business keeps its currency', () => {
  assert.equal(currencyDecimals('TND'), 3);
  assert.equal(currencyDecimals('tnd'), 3);
  assert.equal(currencyDecimals('EUR'), 2);
  assert.equal(currencyDecimals('XXX'), 2);
  assert.equal(formatMoney(12.5, 'TND'), '12.500 TND');
  assert.equal(formatMoney(12.5, 'eur'), '12.50 EUR');
});

test('the characters of HTML are escaped', () => {
  assert.equal(escapeHtml('a & b'), 'a &amp; b');
  assert.equal(escapeHtml('<script>'), '&lt;script&gt;');
  assert.equal(escapeHtml('"quoted"'), '&quot;quoted&quot;');
});

test('a number is written without useless decimals', () => {
  assert.equal(formatNumber(10), '10');
  assert.equal(formatNumber(12.5), '12.5');
  assert.equal(formatNumber(12.4567), '12.457');
});
