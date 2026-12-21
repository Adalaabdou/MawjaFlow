/**
 * The NFC session of the app.
 *
 * The rule of the product: **the sticker is always read before it is written.**
 * The session reads the NDEF message of the sticker, the caller decides what to
 * do with it, and only then the same sticker is written and read back.
 *
 * The errors of the library are mapped to stable codes, the screens translate
 * them and never show the raw message of the native layer.
 */
import NfcManager, {
  Ndef,
  NfcAdapter,
  NfcEvents,
  NdefStatus,
  type NdefRecord,
  type TagEvent,
} from 'react-native-nfc-manager';

import { TagError, mapTagError } from './tagErrors';
import { formatUid, isSameUid, normalizeUid } from './tagUid';

/** One NDEF record of a sticker, ready to be shown. */
export interface TagRecordInfo {
  /** `U` for an address, `T` for a text, `?` when the type is unknown. */
  type: string;
  /** The decoded content of the record, null when it is not a text. */
  text: string | null;
  /** The raw payload, for the records that cannot be decoded. */
  hex: string;
}

/** What the app knows about a sticker after reading it. */
export interface TagScanResult {
  /** The identifier of the sticker, formatted with colons: `04:A1:B2:…`. */
  uid: string;
  /** The raw identifier, without separators. */
  rawUid: string;
  records: TagRecordInfo[];
  /** The capacity of the sticker in bytes, null when the phone does not know it. */
  maxSize: number | null;
  /** False when the sticker refuses to be written. */
  isWritable: boolean | null;
  /** True when the sticker can be locked for good (Android only). */
  canMakeReadOnly: boolean | null;
  /** True when the sticker already has a NDEF message. */
  hasContent: boolean;
}

export interface ScanOptions {
  /** How long the app waits for a sticker. */
  timeoutMs?: number;
  /** The message of the system dialog (iOS and Android). */
  alertMessage?: string;
}

export const DEFAULT_SCAN_TIMEOUT_MS = 45_000;

/** What the session does with the sticker that was presented. */
type TagSessionHandler = (event: TagEvent) => Promise<TagScanResult>;

/**
 * Cancels the running session, when there is one.
 *
 * The screen calls it when the user gives up: the pending promise is rejected
 * at once, the user does not wait for the timeout.
 */
let cancelActiveSession: (() => void) | null = null;

/** Decodes one NDEF record. */
export function describeRecord(record: NdefRecord): TagRecordInfo {
  const payload = new Uint8Array(record.payload);
  const type = typeof record.type === 'string' ? record.type : '?';
  const hex = Ndef.util.bytesToHexString(record.payload);

  if (record.tnf === Ndef.TNF_WELL_KNOWN && type === 'U') {
    return { type: 'U', text: Ndef.uri.decodePayload(payload), hex };
  }

  if (record.tnf === Ndef.TNF_WELL_KNOWN && type === 'T') {
    return { type: 'T', text: Ndef.text.decodePayload(payload), hex };
  }

  return { type: type === '?' ? '?' : type, text: null, hex };
}

/** Reads the records of a discovered sticker. */
export function describeTag(event: TagEvent): TagScanResult {
  const rawUid = normalizeUid(event.id ?? '');
  const records = (event.ndefMessage ?? []).map(describeRecord);

  return {
    uid: formatUid(rawUid),
    rawUid,
    records,
    maxSize: event.maxSize ?? null,
    isWritable: event.isWritable ?? null,
    canMakeReadOnly: event.canMakeReadOnly ?? null,
    hasContent: records.length > 0,
  };
}

/** The readable content of a sticker, for the screen. */
export function describeContent(result: TagScanResult): string {
  if (result.records.length === 0) {
    return '';
  }

  return result.records.map((record) => record.text ?? `${record.type}:${record.hex}`).join('\n');
}

/**
 * Opens a session and waits for a sticker.
 *
 * The session is closed before the function returns: the caller decides what to
 * do with the content, the user can put the sticker down while it decides.
 */
async function runTagSession(
  handler: TagSessionHandler,
  options: ScanOptions,
): Promise<TagScanResult> {
  const { timeoutMs = DEFAULT_SCAN_TIMEOUT_MS, alertMessage } = options;

  await NfcManager.start();

  return new Promise<TagScanResult>((resolve, reject) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (action: () => void) => {
      if (settled) {
        return;
      }

      settled = true;

      if (timer) {
        clearTimeout(timer);
      }

      cancelActiveSession = null;
      NfcManager.setEventListener(NfcEvents.DiscoverTag, null);
      NfcManager.setEventListener(NfcEvents.SessionClosed, null);
      void NfcManager.unregisterTagEvent().catch(() => undefined);
      action();
    };

    const cancel = () => {
      finish(() => reject(new TagError('cancelled', 'The scan was cancelled')));
    };

    cancelActiveSession = cancel;

    timer = setTimeout(() => {
      finish(() => reject(new TagError('timeout', 'No sticker was scanned')));
    }, timeoutMs);

    NfcManager.setEventListener(NfcEvents.DiscoverTag, (event) => {
      if (settled) {
        return;
      }

      void handler(event)
        .then((result) => finish(() => resolve(result)))
        .catch((error: unknown) =>
          finish(() =>
            reject(
              error instanceof TagError
                ? error
                : new TagError(mapTagError(error), 'The sticker could not be read'),
            ),
          ),
        );
    });

    NfcManager.setEventListener(NfcEvents.SessionClosed, (error) => {
      finish(() => {
        if (error) {
          reject(new TagError(mapTagError(error), 'The NFC session was closed'));
          return;
        }

        reject(new TagError('cancelled', 'The session was closed'));
      });
    });

    void NfcManager.registerTagEvent({
      alertMessage,
      // The session stays open: the write needs the sticker to stay connected.
      invalidateAfterFirstRead: false,
      isReaderModeEnabled: false,
      readerModeFlags:
        NfcAdapter.FLAG_READER_NFC_A |
        NfcAdapter.FLAG_READER_NFC_B |
        NfcAdapter.FLAG_READER_NFC_F |
        NfcAdapter.FLAG_READER_NFC_V,
    }).catch((error: unknown) => {
      finish(() => reject(new TagError(mapTagError(error), 'The NFC session could not start')));
    });
  });
}

/**
 * Waits for a sticker and reads it.
 *
 * Nothing is written here: the caller reads the result and decides.
 */
export async function scanTag(options: ScanOptions = {}): Promise<TagScanResult> {
  return runTagSession(async (event) => describeTag(event), options);
}

/** Stops a running scan. */
export async function cancelScan(): Promise<void> {
  const cancel = cancelActiveSession;

  cancelActiveSession = null;

  if (cancel) {
    cancel();
  }

  try {
    await NfcManager.unregisterTagEvent();
  } catch {
    // The session was already closed.
  }
}

/**
 * Writes an address on a sticker and reads it back.
 *
 * The sticker is scanned again: the identifier has to be the one the user
 * confirmed, a different sticker is refused. After the write the content is
 * read back, a sticker that does not give the address back is a failure.
 */
export async function writeTagUrl(
  url: string,
  options: { expectedUid: string; timeoutMs?: number; alertMessage?: string } = { expectedUid: '' },
): Promise<TagScanResult> {
  const { expectedUid, timeoutMs = DEFAULT_SCAN_TIMEOUT_MS, alertMessage } = options;

  const record = Ndef.uriRecord(url);
  const bytes = Ndef.encodeMessage([record]);

  return runTagSession(
    async (event) => {
      const tag = describeTag(event);

      if (expectedUid && !isSameUid(tag.rawUid, expectedUid)) {
        throw new TagError('tag_changed', 'Another sticker was presented');
      }

      // The status of the sticker is asked before the write: a read only
      // sticker has to be refused before anything is tried.
      const status = await NfcManager.ndefHandler.getNdefStatus();

      if (status.status === NdefStatus.ReadOnly || status.status === NdefStatus.NotSupported) {
        throw new TagError('read_only', 'The sticker cannot be written');
      }

      if (status.capacity > 0 && bytes.length > status.capacity) {
        throw new TagError('too_small', 'The sticker is too small for this address');
      }

      await NfcManager.ndefHandler.writeNdefMessage(bytes, { reconnectAfterWrite: true });

      // The write is verified: the sticker has to give the address back.
      const message = await NfcManager.ndefHandler.getNdefMessage();
      const records = (message?.ndefMessage ?? []).map(describeRecord);
      const written = records.some((entry) => entry.text === url);

      if (!written) {
        throw new TagError('verify_failed', 'The sticker did not give the address back');
      }

      return { ...tag, records, hasContent: records.length > 0, isWritable: false };
    },
    { timeoutMs, alertMessage },
  );
}

/**
 * Makes a sticker read only for good.
 *
 * The phone writes the lock bits of the tag: it cannot be undone. This is why
 * the action is always behind a confirmation.
 *
 * The sticker has to stay connected, so the lock is done inside a session: the
 * user presents the sticker again.
 *
 * Only Android can do it: on iPhone the native layer refuses with
 * `not_supported`, and the app keeps its own lock in the database.
 */
export async function lockTag(options: ScanOptions = {}): Promise<TagScanResult> {
  return runTagSession(async (event) => {
    const tag = describeTag(event);

    try {
      await NfcManager.ndefHandler.makeReadOnly();
    } catch (error) {
      throw new TagError(mapTagError(error), 'The sticker could not be locked');
    }

    return { ...tag, isWritable: false };
  }, options);
}

/** Reads the status of the sticker that is presented. */
export async function readNdefStatus(): Promise<{
  status: 'read_write' | 'read_only' | 'unsupported' | 'unknown';
  capacity: number | null;
}> {
  await NfcManager.start();

  try {
    const result = await NfcManager.ndefHandler.getNdefStatus();

    if (result.status === NdefStatus.ReadOnly) {
      return { status: 'read_only', capacity: result.capacity };
    }

    if (result.status === NdefStatus.ReadWrite) {
      return { status: 'read_write', capacity: result.capacity };
    }

    return { status: 'unsupported', capacity: result.capacity };
  } catch {
    return { status: 'unknown', capacity: null };
  }
}
