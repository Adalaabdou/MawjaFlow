import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildTagUrl,
  encodeBase32,
  extractShortId,
  generateShortId,
  isValidShortId,
  SHORT_ID_LENGTH,
} from '../lib/tag-id.ts';

/** A source of random bytes that always gives the same bytes. */
function fixedBytes(...values: number[]): (length: number) => Uint8Array {
  return (length: number) => {
    const bytes = new Uint8Array(length);

    for (let index = 0; index < length; index += 1) {
      bytes[index] = values[index % values.length];
    }

    return bytes;
  };
}

test('the bytes are encoded in base32', () => {
  assert.equal(encodeBase32(new Uint8Array([0])), '00');
  assert.equal(encodeBase32(new Uint8Array([255])), 'ZW');
  assert.equal(encodeBase32(new Uint8Array([0, 0])), '0000');
});

test('the alphabet has no letter that can be mistaken for another one', () => {
  const encoded = encodeBase32(new Uint8Array([0xff, 0xee, 0xdd, 0xcc, 0xbb]));

  assert.equal(/[ILOU]/.test(encoded), false);
});

test('a short identifier has the expected length and alphabet', () => {
  const shortId = generateShortId(fixedBytes(1, 2, 3, 4, 5, 6, 7, 8));

  assert.equal(shortId.length, SHORT_ID_LENGTH);
  assert.equal(isValidShortId(shortId), true);
});

test('two short identifiers never look the same', () => {
  const ids = new Set<string>();

  for (let index = 0; index < 2000; index += 1) {
    // The bytes change at every draw, the way the random source does.
    const bytes = new Uint8Array(8);

    crypto.getRandomValues(bytes);

    ids.add(generateShortId(() => bytes));
  }

  assert.equal(ids.size, 2000);
});

test('the address of a sticker is built from the base address', () => {
  assert.equal(
    buildTagUrl('https://mawjaflow.app', 'ABCD234567'),
    'https://mawjaflow.app/t/ABCD234567',
  );
  assert.equal(
    buildTagUrl('https://mawjaflow.app/', 'ABCD234567'),
    'https://mawjaflow.app/t/ABCD234567',
  );
  assert.equal(
    buildTagUrl('  https://mawjaflow.app  ', 'ABCD234567'),
    'https://mawjaflow.app/t/ABCD234567',
  );
});

test('the short identifier is read back from one of our addresses', () => {
  assert.equal(extractShortId('https://mawjaflow.app/t/ABCD234567'), 'ABCD234567');
  assert.equal(extractShortId('https://mawjaflow.app/t/ABCD234567/'), 'ABCD234567');
  assert.equal(extractShortId('https://mawjaflow.app/t/abcd234567'), 'ABCD234567');
});

test('the address of another application is not one of ours', () => {
  assert.equal(extractShortId('https://example.com/other'), null);
  assert.equal(extractShortId('https://mawjaflow.app/t/short'), null);
  assert.equal(extractShortId('https://mawjaflow.app/t/ABCD234567?x=1'), null);
});

test('an identifier with a forbidden letter is refused', () => {
  assert.equal(isValidShortId('ABCDEFGHIJ'), false);
  assert.equal(isValidShortId('ABCDEFGHJK'), true);
});
