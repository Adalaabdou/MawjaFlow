import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applyMovement, checkStock, signedEffect } from '../features/stock/math.ts';

test('a reception adds the pieces to the stock', () => {
  assert.equal(signedEffect('receive', 5), 5);
});

test('a sale removes the pieces from the stock', () => {
  assert.equal(signedEffect('sell', 5), -5);
});

test('an adjustment is already signed by the database', () => {
  assert.equal(signedEffect('adjust', 3), 3);
  assert.equal(signedEffect('adjust', -3), -3);
});

test('a count is not a flow of goods', () => {
  assert.equal(signedEffect('count', 12), 0, 'a count is the new quantity of the batch');
});

test('the quantity of the batch grows with a reception', () => {
  assert.equal(applyMovement(10, 'receive', 5), 15);
});

test('the quantity of the batch shrinks with a sale', () => {
  assert.equal(applyMovement(10, 'sell', 4), 6);
});

test('the counted quantity replaces the quantity of the batch', () => {
  assert.equal(applyMovement(10, 'count', 7), 7);
  assert.equal(applyMovement(10, 'count', 0), 0);
});

test('an adjustment adds its signed difference to the batch', () => {
  assert.equal(applyMovement(10, 'adjust', 3), 13);
  assert.equal(applyMovement(10, 'adjust', -3), 7);
});

test('a sale bigger than the stock is refused', () => {
  const check = checkStock(5, 'sell', 6);

  assert.equal(check.ok, false);
  assert.equal(check.error, 'negative_stock');
  assert.equal(check.qty, null);
  assert.equal(check.resultingQty, -1);
});

test('an adjustment that would empty the batch below zero is refused', () => {
  const check = checkStock(5, 'adjust', -6);

  assert.equal(check.ok, false);
  assert.equal(check.error, 'negative_stock');
  assert.equal(check.resultingQty, -1);
});

test('a sale that leaves exactly zero is allowed', () => {
  const check = checkStock(5, 'sell', 5);

  assert.equal(check.ok, true);
  assert.equal(check.error, null);
  assert.equal(check.qty, 5);
  assert.equal(check.resultingQty, 0);
});

test('a count of zero is allowed and empties the batch', () => {
  const check = checkStock(5, 'count', 0);

  assert.equal(check.ok, true);
  assert.equal(check.error, null);
  assert.equal(check.resultingQty, 0);
});

test('a reception is always allowed', () => {
  const check = checkStock(0, 'receive', 10);

  assert.equal(check.ok, true);
  assert.equal(check.error, null);
  assert.equal(check.resultingQty, 10);
});

test('the quantity of a batch can be a fraction', () => {
  assert.equal(applyMovement(1, 'receive', 1.5), 2.5);
  assert.equal(checkStock(2, 'sell', 1.5).ok, true);
  assert.equal(checkStock(2, 'sell', 1.5).resultingQty, 0.5);
  assert.equal(checkStock(1, 'sell', 1.5).ok, false);
  assert.equal(checkStock(1, 'sell', 1.5).error, 'negative_stock');
});
