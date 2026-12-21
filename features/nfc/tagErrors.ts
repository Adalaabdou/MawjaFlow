/**
 * The errors of the NFC session.
 *
 * The native layer throws its own classes. The screens never show the raw
 * message of the native layer: every error is mapped to a stable code, and
 * the code is translated.
 */

/** Why a scan or a write stopped. */
export type TagErrorCode =
  | 'cancelled'
  | 'timeout'
  | 'radio_disabled'
  | 'not_supported'
  | 'no_tag'
  | 'read_only'
  | 'too_small'
  | 'write_failed'
  | 'verify_failed'
  | 'tag_changed'
  | 'unknown';

/** The error of a scan or of a write. */
export class TagError extends Error {
  readonly code: TagErrorCode;

  constructor(code: TagErrorCode, message: string) {
    super(message);
    this.name = 'TagError';
    this.code = code;
  }
}

/**
 * The classes of `react-native-nfc-manager` and the code they mean.
 *
 * The library does not give a code to its exceptions, but the name of the
 * class is part of its public API, so it is used to recognise them.
 */
const ERROR_NAMES: Record<string, TagErrorCode> = {
  UserCancel: 'cancelled',
  SessionInvalidated: 'cancelled',
  Timeout: 'timeout',
  RadioDisabled: 'radio_disabled',
  UnsupportedFeature: 'not_supported',
  TagNotWritable: 'read_only',
  TagSizeTooSmall: 'too_small',
  ZeroLengthMessage: 'too_small',
  TagUpdateFailure: 'write_failed',
  TagNotConnected: 'write_failed',
  TagConnectionLost: 'write_failed',
  RetryExceeded: 'write_failed',
};

/** The words of the native message, used when the class is not known. */
const MESSAGE_HINTS: [RegExp, TagErrorCode][] = [
  [/cancel/, 'cancelled'],
  [/time\s?out|timed out/, 'timeout'],
  [/too small|size too small/, 'too_small'],
  [/read only|readonly|not writable/, 'read_only'],
  [/not supported|unsupported/, 'not_supported'],
  [/radio.*disabled|disabled/, 'radio_disabled'],
  [/writ/, 'write_failed'],
];

/** Maps an error of the native layer to a stable code. */
export function mapTagError(error: unknown): TagErrorCode {
  if (error instanceof TagError) {
    return error.code;
  }

  if (error instanceof Error) {
    const className = error.constructor?.name ?? '';

    if (className in ERROR_NAMES) {
      return ERROR_NAMES[className];
    }

    const message = error.message.toLowerCase();

    for (const [pattern, code] of MESSAGE_HINTS) {
      if (pattern.test(message)) {
        return code;
      }
    }
  }

  return 'unknown';
}
