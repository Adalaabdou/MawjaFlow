import assert from 'node:assert/strict';
import { test } from 'node:test';

import { friendlyErrorKey, isNetworkError } from '../features/ui/errorMessage.ts';

/**
 * The sentence to show for an error.
 *
 * The errors of the database and of the network are in English and full of
 * technical words: the shopkeeper never reads them.
 */
test('a failure of the network has its own sentence', () => {
  assert.equal(isNetworkError('TypeError: Network request failed'), true);
  assert.equal(isNetworkError('Failed to fetch'), true);
  assert.equal(isNetworkError('fetch failed'), true);
  assert.equal(isNetworkError('timeout of 10000 ms exceeded'), true);
  assert.equal(isNetworkError('net::ERR_INTERNET_DISCONNECTED'), false);
});

test('an error of the database is not a failure of the network', () => {
  assert.equal(isNetworkError('relation "public.products" does not exist'), false);
  assert.equal(isNetworkError('duplicate key value violates unique constraint'), false);
  assert.equal(isNetworkError('new row violates row-level security policy'), false);
});

test('the key of the sentence depends on the kind of the error', () => {
  assert.equal(friendlyErrorKey('Failed to fetch'), 'common.errors.network');
  assert.equal(friendlyErrorKey('Failed to fetch'), 'common.errors.network');
  assert.equal(friendlyErrorKey('permission denied for table products'), 'common.errors.generic');
});

test('no error means no sentence', () => {
  assert.equal(friendlyErrorKey(null), null);
  assert.equal(friendlyErrorKey(''), null);
});
