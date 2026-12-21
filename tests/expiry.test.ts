import assert from 'node:assert/strict';
import { test } from 'node:test';

import { EXPIRING_SOON_DAYS, expiryStatus, partitionExpiring } from '../features/stock/expiry.ts';

/** The day the screen was opened. */
const TODAY = '2026-12-21';

/** One batch of the stock. */
interface Batch {
  id: string;
  expiry_date: string | null;
  qty: number;
}

const batches: Batch[] = [
  { id: 'b1', expiry_date: '2026-12-10', qty: 4 },
  { id: 'b2', expiry_date: '2026-12-19', qty: 2 },
  { id: 'b3', expiry_date: '2026-12-25', qty: 1 },
  { id: 'b4', expiry_date: '2027-01-05', qty: 3 },
  { id: 'b5', expiry_date: null, qty: 5 },
  { id: 'b6', expiry_date: '2026-12-05', qty: 0 },
];

test('the limit of the warning is thirty days', () => {
  assert.equal(EXPIRING_SOON_DAYS, 30);
});

test('a batch that expired yesterday is expired', () => {
  assert.deepEqual(expiryStatus('2026-12-20', TODAY), { daysLeft: -1, status: 'expired' });
});

test('a batch that expires today expires soon', () => {
  assert.deepEqual(expiryStatus('2026-12-21', TODAY), { daysLeft: 0, status: 'expiring_soon' });
});

test('a batch that expires in thirty days still expires soon', () => {
  assert.deepEqual(expiryStatus('2027-01-20', TODAY), {
    daysLeft: 30,
    status: 'expiring_soon',
  });
});

test('a batch that expires in thirty one days is fine', () => {
  assert.deepEqual(expiryStatus('2027-01-21', TODAY), { daysLeft: 31, status: 'ok' });
});

test('the days are counted in UTC, not in the time zone of the phone', () => {
  assert.deepEqual(expiryStatus('2027-01-01', '2026-12-31'), {
    daysLeft: 1,
    status: 'expiring_soon',
  });
});

test('a date that cannot be read gives no warning and does not break', () => {
  assert.deepEqual(expiryStatus('not-a-date', TODAY), { daysLeft: 0, status: 'ok' });
  assert.deepEqual(expiryStatus('2026-02-31', TODAY), { daysLeft: 0, status: 'ok' });
});

test('the batches that are expired are told apart from the ones that expire soon', () => {
  const { expired, expiringSoon } = partitionExpiring(batches, TODAY);

  assert.deepEqual(
    expired.map((batch) => batch.id),
    ['b1', 'b2'],
  );
  assert.deepEqual(
    expiringSoon.map((batch) => batch.id),
    ['b3', 'b4'],
  );
});

test('a batch without an expiry date is left out', () => {
  const { expired, expiringSoon } = partitionExpiring(batches, TODAY);

  assert.equal(
    expired.some((batch) => batch.id === 'b5'),
    false,
    'a batch without a date never expires',
  );
  assert.equal(
    expiringSoon.some((batch) => batch.id === 'b5'),
    false,
  );
});

test('a batch without pieces is left out', () => {
  const { expired, expiringSoon } = partitionExpiring(batches, TODAY);

  assert.equal(
    expired.some((batch) => batch.id === 'b6'),
    false,
    'there is nothing to throw away',
  );
  assert.equal(
    expiringSoon.some((batch) => batch.id === 'b6'),
    false,
  );
});

test('each group is sorted by the expiry date, the oldest first', () => {
  const { expired, expiringSoon } = partitionExpiring(batches, TODAY);

  assert.deepEqual(
    expired.map((batch) => batch.expiry_date),
    ['2026-12-10', '2026-12-19'],
  );
  assert.deepEqual(
    expiringSoon.map((batch) => batch.expiry_date),
    ['2026-12-25', '2027-01-05'],
  );
});

test('a broken expiry date is left out and does not break the screen', () => {
  const broken: Batch[] = [{ id: 'b7', expiry_date: '2026-13-45', qty: 2 }];

  const { expired, expiringSoon } = partitionExpiring(broken, TODAY);

  assert.deepEqual(expired, []);
  assert.deepEqual(expiringSoon, []);
});
