import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  decideTagAction,
  findTagUrl,
  type ExistingTagSummary,
  type TagScanSummary,
} from '../features/tags/decision.ts';

/** A sticker that holds nothing. */
function emptyScan(uid = '04:A1:B2:C3'): TagScanSummary {
  return { uid, hasContent: false, content: '', url: null };
}

/** A sticker that holds an address. */
function scanWithUrl(url: string): TagScanSummary {
  return { uid: '04:A1:B2:C3', hasContent: true, content: url, url };
}

/** A row of the database. */
function existing(overrides: Partial<ExistingTagSummary> = {}): ExistingTagSummary {
  return {
    uid: '04:A1:B2:C3',
    shortId: 'ABCD2345',
    status: 'empty',
    lockedAt: null,
    productName: null,
    batchLot: null,
    ...overrides,
  };
}

test('an empty sticker that is unknown is written', () => {
  assert.deepEqual(decideTagAction(emptyScan(), null), { kind: 'write' });
});

test('a sticker that holds something asks for a confirmation', () => {
  const decision = decideTagAction(scanWithUrl('https://example.com/hello'), null);

  assert.equal(decision.kind, 'confirm');

  if (decision.kind === 'confirm') {
    assert.deepEqual(decision.reasons, ['tag_content']);
  }
});

test('a sticker that holds one of our addresses is told apart', () => {
  const decision = decideTagAction(scanWithUrl('https://mawjaflow.app/t/ABCD234567'), null);

  assert.equal(decision.kind, 'confirm');

  if (decision.kind === 'confirm') {
    assert.deepEqual(decision.reasons, ['own_content']);
  }
});

test('a sticker that is already linked to a product asks for a confirmation', () => {
  const decision = decideTagAction(
    emptyScan(),
    existing({ status: 'assigned', productName: 'Olive oil' }),
  );

  assert.equal(decision.kind, 'confirm');

  if (decision.kind === 'confirm') {
    assert.deepEqual(decision.reasons, ['already_linked']);
    assert.equal(decision.existing?.productName, 'Olive oil');
  }
});

test('a sticker that holds something and is linked asks for both reasons', () => {
  const decision = decideTagAction(
    scanWithUrl('https://example.com/hello'),
    existing({ status: 'assigned' }),
  );

  assert.equal(decision.kind, 'confirm');

  if (decision.kind === 'confirm') {
    assert.deepEqual(decision.reasons, ['tag_content', 'already_linked']);
  }
});

test('a locked sticker is never written', () => {
  const decision = decideTagAction(
    scanWithUrl('https://example.com/hello'),
    existing({ status: 'assigned', lockedAt: '2026-12-21T10:00:00.000Z' }),
  );

  assert.deepEqual(decision, { kind: 'refuse', reason: 'locked' });
});

test('a sticker that is only reserved is written without a confirmation', () => {
  const decision = decideTagAction(emptyScan(), existing({ status: 'empty' }));

  assert.deepEqual(decision, { kind: 'write' });
});

test('the address of the sticker is the first one of type U', () => {
  const url = findTagUrl([
    { type: 'T', text: 'hello' },
    { type: 'U', text: 'https://mawjaflow.app/t/ABCD234567' },
    { type: 'U', text: 'https://example.com/other' },
  ]);

  assert.equal(url, 'https://mawjaflow.app/t/ABCD234567');
});

test('a text record that holds an address is found too', () => {
  const url = findTagUrl([
    { type: 'T', text: 'hello' },
    { type: 'T', text: 'https://mawjaflow.app/t/ABCD234567' },
  ]);

  assert.equal(url, 'https://mawjaflow.app/t/ABCD234567');
});

test('a sticker without any address gives no address', () => {
  assert.equal(findTagUrl([]), null);
  assert.equal(findTagUrl([{ type: 'T', text: 'hello' }]), null);
});
