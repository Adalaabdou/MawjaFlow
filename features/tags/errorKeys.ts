/**
 * The translation keys of the errors of the NFC session.
 *
 * The codes come from the native layer and from the database, the keys are
 * checked by the compiler: a code without a translation would be a mistake.
 */
import type { TagErrorCode } from '@/features/nfc/tagErrors';

const TAG_ERROR_KEYS = {
  cancelled: 'tag.errors.cancelled',
  timeout: 'tag.errors.timeout',
  radio_disabled: 'tag.errors.radio_disabled',
  not_supported: 'tag.errors.not_supported',
  no_tag: 'tag.errors.no_tag',
  read_only: 'tag.errors.read_only',
  too_small: 'tag.errors.too_small',
  write_failed: 'tag.errors.write_failed',
  verify_failed: 'tag.errors.verify_failed',
  tag_changed: 'tag.errors.tag_changed',
  unknown: 'tag.errors.unknown',
} as const;

export type TagErrorKey = (typeof TAG_ERROR_KEYS)[keyof typeof TAG_ERROR_KEYS];

const ERROR_LOOKUP: Record<string, TagErrorKey> = TAG_ERROR_KEYS;

/** The translation key of an error of the NFC session. */
export function tagErrorKey(code: TagErrorCode | string | null | undefined): TagErrorKey {
  if (!code) {
    return 'tag.errors.unknown';
  }

  return ERROR_LOOKUP[code] ?? 'tag.errors.unknown';
}

/** The translation key of an error of the database. */
export function tagDatabaseErrorKey(
  code: string | null | undefined,
): 'tag.errors.alreadyRegistered' | 'tag.errors.locked' | 'tag.errors.save' {
  // 23505: the unique constraint of the sticker identifier is broken.
  if (code === '23505') {
    return 'tag.errors.alreadyRegistered';
  }

  // 23514: the trigger of the locked sticker refused the change.
  if (code === '23514') {
    return 'tag.errors.locked';
  }

  return 'tag.errors.save';
}
