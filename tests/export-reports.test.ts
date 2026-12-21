import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  computeExpiring,
  computeMovements,
  computeSales,
  computeValuation,
  EXPIRING_COLUMNS,
  MOVEMENT_COLUMNS,
  SALES_COLUMNS,
  VALUATION_COLUMNS,
  type ExpiringInput,
  type MovementInput,
  type SaleInput,
  type ValuationInput,
} from '../features/exports/reports.ts';

test('the machine names of the columns are the ones of the screen', () => {
  assert.deepEqual(VALUATION_COLUMNS, ['product', 'variant', 'sku', 'qty', 'unitCost', 'total']);
  assert.deepEqual(MOVEMENT_COLUMNS, [
    'date',
    'type',
    'product',
    'variant',
    'sku',
    'batch',
    'qty',
    'note',
  ]);
  assert.deepEqual(EXPIRING_COLUMNS, [
    'product',
    'variant',
    'sku',
    'batch',
    'qty',
    'expiryDate',
    'daysLeft',
  ]);
  assert.deepEqual(SALES_COLUMNS, ['date', 'product', 'variant', 'sku', 'qty', 'revenue']);
});

test('the valuation adds the lines of the same variant', () => {
  const rows: ValuationInput[] = [
    { product: 'Coffee', variant: '250 g', sku: 'CAF-250', qty: 10, cost: 12.5 },
    { product: 'Coffee', variant: '250 g', sku: 'CAF-250', qty: 5, cost: 12.5 },
    { product: 'Tea', variant: 'Box', sku: 'TEA-01', qty: 4, cost: 3 },
  ];

  const data = computeValuation(rows);

  assert.equal(data.rows.length, 2);
  assert.deepEqual(data.rows[0], {
    product: 'Coffee',
    variant: '250 g',
    sku: 'CAF-250',
    qty: 15,
    unitCost: 12.5,
    total: 187.5,
  });
  assert.deepEqual(data.rows[1], {
    product: 'Tea',
    variant: 'Box',
    sku: 'TEA-01',
    qty: 4,
    unitCost: 3,
    total: 12,
  });
});

test('the valuation puts the biggest value first', () => {
  const rows: ValuationInput[] = [
    { product: 'Tea', variant: 'Box', sku: 'TEA-01', qty: 4, cost: 3 },
    { product: 'Coffee', variant: '250 g', sku: 'CAF-250', qty: 10, cost: 12.5 },
    { product: 'Dates', variant: 'Box', sku: 'DAT-01', qty: 4, cost: 3 },
  ];

  const data = computeValuation(rows);

  assert.deepEqual(
    data.rows.map((row) => row.product),
    ['Coffee', 'Dates', 'Tea'],
  );
  assert.deepEqual(data.totals, { qty: 18, total: 149 });
});

test('the valuation gives its columns and no total when there is nothing', () => {
  const data = computeValuation([]);

  assert.deepEqual(
    data.columns.map((column) => column.key),
    [...VALUATION_COLUMNS],
  );
  assert.deepEqual(data.rows, []);
  assert.equal(data.totals, undefined);
});

test('the movements keep only the period, the borders included', () => {
  const rows: MovementInput[] = [
    {
      id: '5',
      createdAt: '2026-01-05T08:00:00Z',
      type: 'receive',
      product: 'Tea',
      variant: 'Box',
      sku: 'TEA-01',
      batch: null,
      qty: 4,
      note: null,
    },
    {
      id: '3',
      createdAt: '2026-01-03T08:00:00Z',
      type: 'count',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: null,
      qty: 7,
      note: null,
    },
    {
      id: '1',
      createdAt: '2026-01-01T08:00:00Z',
      type: 'receive',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: 'L1',
      qty: 10,
      note: null,
    },
    {
      id: '4',
      createdAt: '2026-01-04T23:59:59Z',
      type: 'adjust',
      product: 'Tea',
      variant: 'Box',
      sku: 'TEA-01',
      batch: null,
      qty: -2,
      note: null,
    },
    {
      id: '2',
      createdAt: '2026-01-02T08:00:00Z',
      type: 'sell',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: null,
      qty: 3,
      note: 'sold',
    },
  ];

  const data = computeMovements(rows, { from: '2026-01-02', to: '2026-01-04' });

  assert.equal(data.rows.length, 3);
  assert.deepEqual(
    data.rows.map((row) => row.date),
    ['2026-01-02', '2026-01-03', '2026-01-04'],
  );
});

test('the quantity of a movement is its effect on the stock', () => {
  const rows: MovementInput[] = [
    {
      id: '1',
      createdAt: '2026-01-02T08:00:00Z',
      type: 'receive',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: 'L1',
      qty: 10,
      note: null,
    },
    {
      id: '2',
      createdAt: '2026-01-02T09:00:00Z',
      type: 'sell',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: null,
      qty: 3,
      note: 'sold',
    },
    {
      id: '3',
      createdAt: '2026-01-02T10:00:00Z',
      type: 'count',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: null,
      qty: 7,
      note: null,
    },
    {
      id: '4',
      createdAt: '2026-01-02T11:00:00Z',
      type: 'adjust',
      product: 'Tea',
      variant: 'Box',
      sku: 'TEA-01',
      batch: null,
      qty: -2,
      note: null,
    },
  ];

  const data = computeMovements(rows, { from: '2026-01-02', to: '2026-01-02' });

  assert.deepEqual(
    data.rows.map((row) => row.qty),
    [10, -3, 7, -2],
  );
  assert.deepEqual(
    data.rows.map((row) => row.type),
    ['receive', 'sell', 'count', 'adjust'],
  );
});

test('the total of the movements leaves the count out', () => {
  const rows: MovementInput[] = [
    {
      id: '1',
      createdAt: '2026-01-02T08:00:00Z',
      type: 'receive',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: 'L1',
      qty: 10,
      note: null,
    },
    {
      id: '2',
      createdAt: '2026-01-02T09:00:00Z',
      type: 'sell',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: null,
      qty: 3,
      note: 'sold',
    },
    {
      id: '3',
      createdAt: '2026-01-02T10:00:00Z',
      type: 'count',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: null,
      qty: 7,
      note: null,
    },
    {
      id: '4',
      createdAt: '2026-01-02T11:00:00Z',
      type: 'adjust',
      product: 'Tea',
      variant: 'Box',
      sku: 'TEA-01',
      batch: null,
      qty: -2,
      note: null,
    },
  ];

  const data = computeMovements(rows, { from: '2026-01-02', to: '2026-01-02' });

  assert.deepEqual(data.totals, { qty: 5 });
});

test('the batch and the note of a movement are never missing', () => {
  const rows: MovementInput[] = [
    {
      id: '1',
      createdAt: '2026-01-02T08:00:00Z',
      type: 'receive',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: 'L1',
      qty: 10,
      note: 'first reception',
    },
    {
      id: '2',
      createdAt: '2026-01-02T09:00:00Z',
      type: 'sell',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: null,
      qty: 3,
      note: null,
    },
  ];

  const data = computeMovements(rows, { from: '2026-01-02', to: '2026-01-02' });

  assert.equal(data.rows[0]?.batch, 'L1');
  assert.equal(data.rows[0]?.note, 'first reception');
  assert.equal(data.rows[1]?.batch, '');
  assert.equal(data.rows[1]?.note, '');
});

test('the expiring report puts the oldest expiry date first', () => {
  const rows: ExpiringInput[] = [
    {
      product: 'Tea',
      variant: 'Box',
      sku: 'TEA-01',
      batch: null,
      qty: 4,
      expiryDate: '2026-03-01',
      daysLeft: 70.4,
    },
    {
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      batch: 'L2',
      qty: 2,
      expiryDate: '2026-01-15',
      daysLeft: -25,
    },
  ];

  const data = computeExpiring(rows);

  assert.deepEqual(
    data.rows.map((row) => row.expiryDate),
    ['2026-01-15', '2026-03-01'],
  );
  assert.deepEqual(
    data.rows.map((row) => row.product),
    ['Coffee', 'Tea'],
  );
  assert.deepEqual(
    data.rows.map((row) => row.batch),
    ['L2', ''],
  );
  assert.deepEqual(
    data.rows.map((row) => row.daysLeft),
    [-25, 70],
  );
  assert.deepEqual(data.totals, { qty: 6 });
});

test('the expiring report gives its columns and no total when there is nothing', () => {
  const data = computeExpiring([]);

  assert.deepEqual(
    data.columns.map((column) => column.key),
    [...EXPIRING_COLUMNS],
  );
  assert.deepEqual(data.rows, []);
  assert.equal(data.totals, undefined);
});

test('the sales report adds the sales of the same day and variant', () => {
  const rows: SaleInput[] = [
    {
      id: '1',
      createdAt: '2026-01-02T09:00:00Z',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      qty: 2,
      price: 15,
    },
    {
      id: '2',
      createdAt: '2026-01-02T11:00:00Z',
      product: 'Coffee',
      variant: '250 g',
      sku: 'CAF-250',
      qty: 1,
      price: 15,
    },
    {
      id: '3',
      createdAt: '2026-01-03T09:00:00Z',
      product: 'Tea',
      variant: 'Box',
      sku: 'TEA-01',
      qty: 4,
      price: 3,
    },
    {
      id: '4',
      createdAt: '2026-01-05T09:00:00Z',
      product: 'Tea',
      variant: 'Box',
      sku: 'TEA-01',
      qty: 5,
      price: 3,
    },
  ];

  const data = computeSales(rows, { from: '2026-01-01', to: '2026-01-04' });

  assert.equal(data.rows.length, 2);
  assert.deepEqual(data.rows[0], {
    date: '2026-01-02',
    product: 'Coffee',
    variant: '250 g',
    sku: 'CAF-250',
    qty: 3,
    revenue: 45,
  });
  assert.deepEqual(data.rows[1], {
    date: '2026-01-03',
    product: 'Tea',
    variant: 'Box',
    sku: 'TEA-01',
    qty: 4,
    revenue: 12,
  });
  assert.deepEqual(data.totals, { qty: 7, revenue: 57 });
});

test('the sales report gives its columns and no total when there is nothing', () => {
  const data = computeSales([], { from: '2026-01-01', to: '2026-01-31' });

  assert.deepEqual(
    data.columns.map((column) => column.key),
    [...SALES_COLUMNS],
  );
  assert.deepEqual(data.rows, []);
  assert.equal(data.totals, undefined);
});
