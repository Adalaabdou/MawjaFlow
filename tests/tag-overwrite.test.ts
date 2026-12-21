import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  decideTagAction,
  type ExistingTagSummary,
  type TagScanSummary,
} from '../features/tags/decision.ts';

/** The address the app writes on a sticker. */
const OWN_URL = 'https://mawjaflow.app/t/ABCD234567';

/** The deep link of the app for the same sticker. */
const OWN_DEEP_LINK = 'mawjaflow://t/ABCD234567';

/** The address of another application. */
const FOREIGN_URL = 'http://example.com/x';

/** A sticker that holds nothing. */
function emptyScan(): TagScanSummary {
  return { uid: '04:A1:B2:C3', hasContent: false, content: '', url: null };
}

/** A sticker that holds an address. */
function scanWithUrl(url: string): TagScanSummary {
  return { uid: '04:A1:B2:C3', hasContent: true, content: url, url };
}

/** A row of the database. */
function existing(overrides: Partial<ExistingTagSummary> = {}): ExistingTagSummary {
  return {
    uid: '04:A1:B2:C3',
    shortId: 'ABCD234567',
    status: 'empty',
    lockedAt: null,
    productName: null,
    batchLot: null,
    ...overrides,
  };
}

test('a sticker that holds a foreign address asks before its content is replaced', () => {
  const decision = decideTagAction(scanWithUrl(FOREIGN_URL), null);

  assert.equal(decision.kind, 'confirm');

  if (decision.kind === 'confirm') {
    assert.deepEqual(decision.reasons, ['tag_content']);
  }
});

test('a sticker that holds one of our addresses is not a foreign content', () => {
  const decision = decideTagAction(scanWithUrl(OWN_URL), null);

  assert.equal(decision.kind, 'confirm');

  if (decision.kind === 'confirm') {
    assert.deepEqual(decision.reasons, ['own_content']);
  }
});

test('the deep link of the app is one of our addresses too', () => {
  const decision = decideTagAction(scanWithUrl(OWN_DEEP_LINK), null);

  assert.equal(decision.kind, 'confirm');

  if (decision.kind === 'confirm') {
    assert.deepEqual(decision.reasons, ['own_content']);
  }
});

test('a sticker that is already linked to a product asks before its content is replaced', () => {
  const decision = decideTagAction(
    emptyScan(),
    existing({ status: 'assigned', productName: 'Olive oil', batchLot: 'LOT-1' }),
  );

  assert.equal(decision.kind, 'confirm');

  if (decision.kind === 'confirm') {
    assert.deepEqual(decision.reasons, ['already_linked']);
    assert.equal(decision.existing?.productName, 'Olive oil');
  }
});

test('a foreign address on a linked sticker asks for both reasons', () => {
  const decision = decideTagAction(
    scanWithUrl(FOREIGN_URL),
    existing({ status: 'assigned', productName: 'Olive oil' }),
  );

  assert.equal(decision.kind, 'confirm');

  if (decision.kind === 'confirm') {
    assert.deepEqual(decision.reasons, ['tag_content', 'already_linked']);
  }
});

test('a locked sticker is never written, even when it holds a content', () => {
  const decision = decideTagAction(
    scanWithUrl(FOREIGN_URL),
    existing({ status: 'assigned', lockedAt: '2026-12-21T10:00:00.000Z' }),
  );

  assert.deepEqual(decision, { kind: 'refuse', reason: 'locked' });
});

test('an empty sticker that is unknown is written without a warning', () => {
  assert.deepEqual(decideTagAction(emptyScan(), null), { kind: 'write' });
});

test('a retired sticker is not linked any more, so it is written', () => {
  const decision = decideTagAction(emptyScan(), existing({ status: 'retired' }));

  assert.deepEqual(decision, { kind: 'write' });
});
