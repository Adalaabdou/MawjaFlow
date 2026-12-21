import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  type AnalyticsBatch,
  type AnalyticsMovement,
  type AnalyticsProduct,
  type AnalyticsVariant,
  computeBestSellers,
  computeDeadStock,
  computeForecast,
  computeMarginPerProduct,
  computeSeasonality,
} from '../features/analytics/reports.ts';

const products: AnalyticsProduct[] = [
  { id: 'p1', name: 'Huile d olives', category: 'Épicerie' },
  { id: 'p2', name: 'Thé vert', category: 'Boissons' },
  { id: 'p3', name: 'Savon de Marseille', category: null },
];

const variants: AnalyticsVariant[] = [
  { id: 'v1', productId: 'p1', sku: 'HUILE-1L', size: '1 L', colour: null, cost: 8, price: 12.5 },
  { id: 'v2', productId: 'p1', sku: 'HUILE-5L', size: '5 L', colour: null, cost: 30, price: 45 },
  { id: 'v3', productId: 'p2', sku: 'THE-25', size: '25', colour: 'Vert', cost: 2, price: 4 },
];

/** A sale of a variant, on a day of the history. */
function sale(id: string, variantId: string, qty: number, day: string): AnalyticsMovement {
  return { id, createdAt: `${day}T09:00:00Z`, type: 'sell', variantId, batchId: 'b1', qty };
}

const sales: AnalyticsMovement[] = [
  sale('m1', 'v1', 3, '2026-03-02'),
  sale('m2', 'v2', 1, '2026-03-03'),
  sale('m3', 'v3', 10, '2026-03-04'),
  {
    id: 'm4',
    createdAt: '2026-03-05T09:00:00Z',
    type: 'receive',
    variantId: 'v1',
    batchId: 'b1',
    qty: 5,
  },
];

test('the margin of a product is what the sale brought minus what it cost', () => {
  const lines = computeMarginPerProduct({ products, variants, movements: sales });

  assert.deepEqual(lines[0], {
    productId: 'p1',
    product: 'Huile d olives',
    category: 'Épicerie',
    qtySold: 4,
    revenue: 82.5,
    costOfGoods: 54,
    margin: 28.5,
    marginRate: 0.3455,
  });
});

test('the margin rate is the share of the revenue', () => {
  const lines = computeMarginPerProduct({ products, variants, movements: sales });

  assert.equal(lines[1].productId, 'p2');
  assert.equal(lines[1].margin, 20);
  assert.equal(lines[1].marginRate, 0.5);
});

test('a product that sold nothing is left out of the margin', () => {
  const lines = computeMarginPerProduct({ products, variants, movements: sales });

  assert.equal(lines.length, 2);
  assert.equal(
    lines.some((line) => line.productId === 'p3'),
    false,
    'the soap never sold, it has no margin',
  );
});

test('a sale at a price of zero has no margin rate', () => {
  const freeVariants: AnalyticsVariant[] = [
    { id: 'v4', productId: 'p3', sku: 'SAVON', size: null, colour: null, cost: 5, price: 0 },
  ];

  const lines = computeMarginPerProduct({
    products,
    variants: freeVariants,
    movements: [sale('m5', 'v4', 2, '2026-03-06')],
  });

  assert.equal(lines.length, 1);
  assert.equal(lines[0].revenue, 0);
  assert.equal(lines[0].margin, -10);
  assert.equal(lines[0].marginRate, null);
});

test('the products are sorted by margin', () => {
  const lines = computeMarginPerProduct({ products, variants, movements: sales });

  assert.deepEqual(
    lines.map((line) => line.productId),
    ['p1', 'p2'],
    'the oil has a bigger margin than the tea',
  );
});

test('the best sellers are grouped by variant', () => {
  const lines = computeBestSellers({ products, variants, movements: sales });

  assert.deepEqual(
    lines.map((line) => line.variantId),
    ['v3', 'v1', 'v2'],
  );
  assert.equal(lines[1].qtySold, 3);
  assert.equal(lines[1].revenue, 37.5);
  assert.equal(lines[1].variant, '1 L · HUILE-1L');
  assert.equal(lines[0].variant, '25 · Vert · THE-25');
});

test('the share of a best seller is its part of the pieces sold', () => {
  const lines = computeBestSellers({ products, variants, movements: sales });

  assert.equal(lines[0].share, 0.7143);
  assert.equal(lines[1].share, 0.2143);
  assert.equal(lines[2].share, 0.0714);
});

test('the best sellers are sorted by the pieces sold', () => {
  const lines = computeBestSellers({ products, variants, movements: sales });

  assert.deepEqual(
    lines.map((line) => line.qtySold),
    [10, 3, 1],
  );
});

test('nothing sold gives no best seller', () => {
  const lines = computeBestSellers({ products, variants, movements: [] });

  assert.deepEqual(lines, []);
});

const batches: AnalyticsBatch[] = [
  {
    id: 'b1',
    variantId: 'v1',
    qty: 10,
    lotCode: 'LOT-1',
    expiryDate: '2027-01-31',
    lastMovementAt: '2026-03-09T08:00:00Z',
  },
  {
    id: 'b2',
    variantId: 'v2',
    qty: 4,
    lotCode: null,
    expiryDate: null,
    lastMovementAt: null,
  },
  {
    id: 'b3',
    variantId: 'v3',
    qty: 5,
    lotCode: 'LOT-3',
    expiryDate: null,
    lastMovementAt: '2026-02-08T10:00:00Z',
  },
  {
    id: 'b4',
    variantId: 'v3',
    qty: 2,
    lotCode: 'LOT-4',
    expiryDate: null,
    lastMovementAt: '2026-02-07T10:00:00Z',
  },
  {
    id: 'b5',
    variantId: 'v1',
    qty: 0,
    lotCode: 'LOT-5',
    expiryDate: null,
    lastMovementAt: '2026-01-01T10:00:00Z',
  },
  {
    id: 'b6',
    variantId: 'v-unknown',
    qty: 7,
    lotCode: 'LOT-6',
    expiryDate: null,
    lastMovementAt: '2026-01-01T10:00:00Z',
  },
];

test('a batch that moved recently is not dead', () => {
  const lines = computeDeadStock({ products, variants, batches, days: 30, today: '2026-03-10' });

  assert.equal(
    lines.some((line) => line.batchId === 'b1'),
    false,
    'the batch moved one day ago',
  );
});

test('a batch that never moved is dead', () => {
  const lines = computeDeadStock({ products, variants, batches, days: 30, today: '2026-03-10' });
  const line = lines.find((entry) => entry.batchId === 'b2');

  assert.ok(line, 'the batch never moved, it is dead');
  assert.equal(line.daysSinceLastMovement, null);
  assert.equal(line.lastMovementAt, null);
});

test('a batch that moved exactly the limit of days is not dead any more', () => {
  const lines = computeDeadStock({ products, variants, batches, days: 30, today: '2026-03-10' });

  assert.equal(
    lines.some((line) => line.batchId === 'b3'),
    false,
    'the batch moved thirty days ago, the limit is thirty days',
  );
  assert.equal(
    lines.some((line) => line.batchId === 'b4'),
    true,
    'the batch moved thirty one days ago',
  );
});

test('the value of the dead stock is the quantity times the cost', () => {
  const lines = computeDeadStock({ products, variants, batches, days: 30, today: '2026-03-10' });

  assert.equal(lines[0].value, 120);
  assert.equal(lines[0].qty, 4);
  assert.equal(lines[1].value, 4);
  assert.equal(lines[1].daysSinceLastMovement, 31);
});

test('the dead stock is sorted by value', () => {
  const lines = computeDeadStock({ products, variants, batches, days: 30, today: '2026-03-10' });

  assert.deepEqual(
    lines.map((line) => line.batchId),
    ['b2', 'b4'],
  );
});

test('the months of the history have no gap', () => {
  const result = computeSeasonality({
    movements: [
      sale('s1', 'v1', 10, '2025-01-15'),
      sale('s2', 'v1', 20, '2025-07-10'),
      sale('s3', 'v1', 30, '2026-01-20'),
      sale('s4', 'v1', 40, '2026-07-05'),
    ],
    months: 24,
    today: '2026-12-31',
  });

  assert.equal(result.months.length, 24);
  assert.equal(result.months[0].month, '2025-01');
  assert.equal(result.months[23].month, '2026-12');
  assert.equal(result.months[1].qtySold, 0, 'February 2025 had no sale');
  assert.equal(result.months[6].qtySold, 20, 'July 2025');
  assert.equal(result.months[12].qtySold, 30, 'January 2026');
});

test('the history starts at the first month with a sale', () => {
  const result = computeSeasonality({
    movements: [sale('s1', 'v1', 10, '2025-03-15')],
    months: 24,
    today: '2025-06-30',
  });

  assert.deepEqual(
    result.months.map((point) => point.month),
    ['2025-03', '2025-04', '2025-05', '2025-06'],
  );
});

test('the factor of a month that appears in two years compares it to a month', () => {
  const result = computeSeasonality({
    movements: [
      sale('s1', 'v1', 10, '2025-01-15'),
      sale('s2', 'v1', 20, '2025-07-10'),
      sale('s3', 'v1', 30, '2026-01-20'),
      sale('s4', 'v1', 40, '2026-07-05'),
    ],
    months: 24,
    today: '2026-12-31',
  });

  assert.equal(result.reason, null);
  assert.ok(result.factors);

  // January sold twenty pieces a year, July thirty: the average month of the
  // history is a hundred pieces over twenty four months.
  assert.deepEqual(
    result.factors.find((factor) => factor.month === 1),
    { month: 1, factor: 4.8 },
  );
  assert.deepEqual(
    result.factors.find((factor) => factor.month === 7),
    { month: 7, factor: 7.2 },
  );
  assert.deepEqual(
    result.factors.map((factor) => factor.month),
    Array.from({ length: 12 }, (_, index) => index + 1),
    'the factors are sorted by the number of the month',
  );
});

test('one year of history is not enough to show a season', () => {
  const result = computeSeasonality({
    movements: [sale('s1', 'v1', 10, '2025-03-15')],
    months: 24,
    today: '2025-06-30',
  });

  assert.equal(result.factors, null);
  assert.equal(result.reason, 'not_enough_history');
});

const forecastSales: AnalyticsMovement[] = [
  sale('f1', 'v1', 10, '2026-03-30'),
  sale('f2', 'v1', 10, '2026-01-15'),
  sale('f3', 'v3', 6, '2026-03-30'),
];

test('the moving average is taken over the last twenty eight days', () => {
  const lines = computeForecast({
    products,
    variants,
    movements: forecastSales,
    windowDays: 90,
    today: '2026-03-31',
    factors: null,
  });

  const oil = lines.find((line) => line.variantId === 'v1');

  assert.ok(oil);
  // The sale of January is too old for the average: ten pieces over
  // twenty eight days.
  assert.equal(oil.averageDailySales, 0.36);
  assert.equal(oil.historyDays, 76);
  assert.equal(oil.enoughData, true);
});

test('the forecast is what the average promises in seven days', () => {
  const lines = computeForecast({
    products,
    variants,
    movements: forecastSales,
    windowDays: 90,
    today: '2026-03-31',
    factors: null,
  });

  const oil = lines.find((line) => line.variantId === 'v1');

  assert.ok(oil);
  assert.equal(oil.seasonalFactor, 1);
  assert.equal(oil.forecast7Days, 2.52);
});

test('the season of the month multiplies the forecast', () => {
  const lines = computeForecast({
    products,
    variants,
    movements: forecastSales,
    windowDays: 90,
    today: '2026-03-31',
    factors: [{ month: 3, factor: 1.5 }],
  });

  const oil = lines.find((line) => line.variantId === 'v1');

  assert.ok(oil);
  assert.equal(oil.seasonalFactor, 1.5);
  assert.equal(oil.forecast7Days, 3.78);
});

test('a short history is averaged over its own days and is not enough data', () => {
  const lines = computeForecast({
    products,
    variants,
    movements: forecastSales,
    windowDays: 90,
    today: '2026-03-31',
    factors: null,
  });

  const tea = lines.find((line) => line.variantId === 'v3');

  assert.ok(tea);
  assert.equal(tea.historyDays, 2);
  assert.equal(tea.averageDailySales, 3);
  assert.equal(tea.forecast7Days, 21);
  assert.equal(tea.enoughData, false);
});

test('the forecast is sorted by what it promises', () => {
  const lines = computeForecast({
    products,
    variants,
    movements: forecastSales,
    windowDays: 90,
    today: '2026-03-31',
    factors: null,
  });

  assert.deepEqual(
    lines.map((line) => line.variantId),
    ['v3', 'v1'],
  );
});
