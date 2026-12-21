import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TagError, mapTagError } from '../features/nfc/tagErrors.ts';

/** The errors of the native layer are classes: the name of the class is what tells them apart. */
class UserCancel extends Error {}
class Timeout extends Error {}
class RadioDisabled extends Error {}
class UnsupportedFeature extends Error {}
class TagNotWritable extends Error {}
class TagSizeTooSmall extends Error {}
class TagUpdateFailure extends Error {}

test('the user who gives up is not an error', () => {
  assert.equal(mapTagError(new UserCancel()), 'cancelled');
});

test('a session that waits for nothing ends with a timeout', () => {
  assert.equal(mapTagError(new Timeout()), 'timeout');
});

test('the radio of the phone has to be switched on', () => {
  assert.equal(mapTagError(new RadioDisabled()), 'radio_disabled');
});

test('a device without NFC is refused', () => {
  assert.equal(mapTagError(new UnsupportedFeature()), 'not_supported');
});

test('a read only sticker is refused', () => {
  assert.equal(mapTagError(new TagNotWritable()), 'read_only');
});

test('a sticker that is too small is refused', () => {
  assert.equal(mapTagError(new TagSizeTooSmall()), 'too_small');
});

test('a write that failed is a failure', () => {
  assert.equal(mapTagError(new TagUpdateFailure()), 'write_failed');
});

test('the message of the native layer is used when the class is unknown', () => {
  assert.equal(mapTagError(new Error('the operation was cancelled')), 'cancelled');
  assert.equal(mapTagError(new Error('the tag is too small')), 'too_small');
  assert.equal(mapTagError(new Error('the tag is read only')), 'read_only');
  assert.equal(mapTagError(new Error('the tag could not be written')), 'write_failed');
  assert.equal(mapTagError(new Error('the request timed out')), 'timeout');
});

test('an error that says nothing is an unknown error', () => {
  assert.equal(mapTagError(new Error('something odd happened')), 'unknown');
  assert.equal(mapTagError('not an error'), 'unknown');
  assert.equal(mapTagError(undefined), 'unknown');
});

test('an error of the app keeps its own code', () => {
  assert.equal(
    mapTagError(new TagError('verify_failed', 'The sticker did not answer')),
    'verify_failed',
  );
  assert.equal(mapTagError(new TagError('tag_changed', 'Another sticker')), 'tag_changed');
});
