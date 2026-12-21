import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkMovement, MOVEMENT_TYPES } from '../features/stock/movements.ts';

test('the four operations are the ones of the database', () => {
  assert.deepEqual(MOVEMENT_TYPES, ['receive', 'sell', 'count', 'adjust']);
});

test('a reception and a sale take a positive quantity', () => {
  for (const type of ['receive', 'sell'] as const) {
    assert.deepEqual(checkMovement(type, '12'), { ok: true, qty: 12, error: null });
    assert.equal(checkMovement(type, '0').ok, false);
    assert.equal(checkMovement(type, '-3').ok, false);
    assert.equal(checkMovement(type, '-3').error, 'not_positive');
  }
});

test('a count takes the counted quantity, zero is allowed', () => {
  assert.deepEqual(checkMovement('count', '0'), { ok: true, qty: 0, error: null });
  assert.deepEqual(checkMovement('count', '7'), { ok: true, qty: 7, error: null });
  assert.equal(checkMovement('count', '-1').ok, false);
});

test('an adjustment is signed but never zero', () => {
  assert.deepEqual(checkMovement('adjust', '-5'), { ok: true, qty: -5, error: null });
  assert.deepEqual(checkMovement('adjust', '5'), { ok: true, qty: 5, error: null });
  assert.equal(checkMovement('adjust', '0').ok, false);
});

test('an empty or impossible quantity is refused', () => {
  assert.equal(checkMovement('receive', '').error, 'empty');
  assert.equal(checkMovement('receive', '   ').error, 'empty');
  assert.equal(checkMovement('receive', 'abc').error, 'not_a_number');
  assert.equal(checkMovement('receive', '12abc').error, 'not_a_number');
});

test('a comma is a decimal point', () => {
  assert.deepEqual(checkMovement('receive', '2,5'), { ok: true, qty: 2.5, error: null });
  assert.deepEqual(checkMovement('receive', ' 2.5 '), { ok: true, qty: 2.5, error: null });
});
