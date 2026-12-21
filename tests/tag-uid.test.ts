import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatUid, isSameUid, normalizeUid } from '../features/nfc/tagUid.ts';

test('the identifier is formatted like the database stores it', () => {
  assert.equal(formatUid('04a1b2c3'), '04:A1:B2:C3');
  assert.equal(formatUid('04:A1:B2:C3'), '04:A1:B2:C3');
  assert.equal(formatUid('04A1B2C3D4E5F6'), '04:A1:B2:C3:D4:E5:F6');
});

test('the identifier without separators is in upper case', () => {
  assert.equal(normalizeUid('04a1b2c3'), '04A1B2C3');
  assert.equal(normalizeUid('04:A1:B2:C3'), '04A1B2C3');
  assert.equal(normalizeUid('zz'), '');
});

test('two forms of the same sticker are the same sticker', () => {
  assert.equal(isSameUid('04a1b2c3', '04:A1:B2:C3'), true);
  assert.equal(isSameUid('04A1B2C3', '04A1B2C4'), false);
});

test('an empty identifier is never the same sticker', () => {
  assert.equal(isSameUid('', ''), false);
  assert.equal(isSameUid('04', ''), false);
});
