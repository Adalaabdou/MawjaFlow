import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  alertKey,
  buildAlerts,
  filterAlreadySent,
  normalizeLanguage,
  type ExpiryRow,
  type StockRow,
} from '../_shared/alerts.ts';

/** A variant of the view. */
function variant(overrides: Partial<StockRow> = {}): StockRow {
  return {
    variant_id: 'variant-1',
    business_id: 'business-1',
    product_id: 'product-1',
    sku: 'OLIVE-1',
    size: null,
    colour: null,
    low_stock_threshold: null,
    stock_qty: 10,
    sold_qty_30d: 0,
    avg_daily_sales: 0,
    days_of_cover: null,
    suggested_qty: 0,
    is_low_stock: false,
    needs_reorder: false,
    ...overrides,
  };
}

/** A batch of the view. */
function batch(overrides: Partial<ExpiryRow> = {}): ExpiryRow {
  return {
    batch_id: 'batch-1',
    business_id: 'business-1',
    variant_id: 'variant-1',
    product_id: 'product-1',
    lot_code: 'LOT-1',
    qty: 5,
    expiry_date: '2026-12-31',
    days_left: 10,
    status: 'expiring_soon',
    ...overrides,
  };
}

test('a variant that is low gives one low stock alert', () => {
  const alerts = buildAlerts({
    language: 'en',
    productNames: { 'product-1': 'Olive oil' },
    variants: [
      variant({
        low_stock_threshold: 12,
        stock_qty: 3,
        is_low_stock: true,
        needs_reorder: true,
      }),
    ],
    batches: [],
  });

  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, 'low_stock');
  assert.equal(alerts[0].title, 'Low stock');
  assert.match(alerts[0].body, /Olive oil/);
  assert.match(alerts[0].body, /3/);
  assert.equal(alerts[0].data.kind, 'low_stock');
});

test('a variant that has to be ordered gives one reorder alert', () => {
  const alerts = buildAlerts({
    language: 'en',
    productNames: { 'product-1': 'Olive oil' },
    variants: [
      variant({
        stock_qty: 4,
        suggested_qty: 26,
        needs_reorder: true,
        avg_daily_sales: 1,
        days_of_cover: 4,
      }),
    ],
    batches: [],
  });

  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, 'reorder');
  assert.equal(alerts[0].title, 'Time to reorder');
  assert.match(alerts[0].body, /order 26/);
});

test('a variant that is fine gives no alert', () => {
  const alerts = buildAlerts({
    language: 'en',
    productNames: {},
    variants: [variant()],
    batches: [],
  });

  assert.deepEqual(alerts, []);
});

test('the batches give the expiry alerts, the oldest first', () => {
  const alerts = buildAlerts({
    language: 'en',
    productNames: { 'product-1': 'Olive oil' },
    variants: [],
    batches: [
      // The rows of the view come in any order: the alert of the batch that
      // expired first has to be the first one.
      batch({ batch_id: 'b1', status: 'expiring_soon', days_left: 5 }),
      batch({ batch_id: 'b2', status: 'expired', days_left: -3 }),
    ],
  });

  assert.equal(alerts.length, 2);

  // The oldest expiry date first: the batch that expired three days ago comes
  // before the one that expires in five days.
  assert.equal(alerts[0].kind, 'expired');
  assert.match(alerts[0].body, /3 days ago/);
  assert.equal(alerts[1].kind, 'expiring');
  assert.match(alerts[1].body, /LOT-1/);
  assert.match(alerts[1].body, /expires in 5 days/);
});

test('the alert is written in the language of the phone', () => {
  const alerts = buildAlerts({
    language: 'fr',
    productNames: { 'product-1': 'Huile d’olive' },
    variants: [variant({ low_stock_threshold: 5, stock_qty: 1, is_low_stock: true })],
    batches: [],
  });

  assert.equal(alerts[0].title, 'Stock faible');
  assert.match(alerts[0].body, /il reste 1/);
});

test('the language of a token falls back to English', () => {
  assert.equal(normalizeLanguage('fr'), 'fr');
  assert.equal(normalizeLanguage('ar'), 'ar');
  assert.equal(normalizeLanguage('en'), 'en');
  assert.equal(normalizeLanguage('de'), 'en');
  assert.equal(normalizeLanguage(null), 'en');
});

test('an alert that was sent today is not sent again', () => {
  const alerts = buildAlerts({
    language: 'en',
    productNames: {},
    variants: [variant({ low_stock_threshold: 5, stock_qty: 1, is_low_stock: true })],
    batches: [],
  });

  const sent = new Set([alertKey(alerts[0])]);

  assert.equal(filterAlreadySent(alerts, sent).length, 0);
  assert.equal(filterAlreadySent(alerts, new Set()).length, 1);
});

test('the key of an alert is the same for the same alert', () => {
  const alerts = buildAlerts({
    language: 'en',
    productNames: {},
    variants: [variant({ low_stock_threshold: 5, stock_qty: 1, is_low_stock: true })],
    batches: [],
  });

  assert.equal(alertKey(alerts[0]), 'business-1|low_stock|variant-1|');
});
