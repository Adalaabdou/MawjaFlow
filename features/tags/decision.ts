/**
 * What the app does with a sticker after reading it.
 *
 * The rule of the product: a sticker is never written without being read
 * first. When the read shows something — a content on the sticker, or a
 * product already linked in the database — the user has to confirm before the
 * content is replaced.
 *
 * This file holds the rule itself, with no native code and no database: it
 * can be tested on its own.
 */
import { extractShortId } from '../../lib/tag-id.ts';

/** What was read on the sticker. */
export interface TagScanSummary {
  /** The identifier of the sticker. */
  uid: string;
  /** True when the sticker already holds a NDEF message. */
  hasContent: boolean;
  /** The readable content, for the screen. */
  content: string;
  /** The first address found on the sticker, null when there is none. */
  url: string | null;
}

/** What the database knows about this sticker. */
export interface ExistingTagSummary {
  /** The identifier of the sticker. */
  uid: string;
  /** The short identifier written on the sticker. */
  shortId: string;
  /** `empty`, `assigned` or `retired`. */
  status: 'empty' | 'assigned' | 'retired';
  /** When the sticker was locked, null when it is not locked. */
  lockedAt: string | null;
  /** The name of the product it is linked to, null when it is not linked. */
  productName: string | null;
  /** The lot of the batch it is linked to, null when it is not linked. */
  batchLot: string | null;
}

/** Why the user has to confirm before the sticker is written. */
export type ConfirmReason = 'tag_content' | 'own_content' | 'already_linked';

/** The decision taken after the sticker was read. */
export type TagDecision =
  /** The sticker is empty and unknown: it can be written. */
  | { kind: 'write' }
  /** The sticker holds something: the user has to confirm. */
  | { kind: 'confirm'; reasons: ConfirmReason[]; existing: ExistingTagSummary | null }
  /** The sticker is locked: it is never written again. */
  | { kind: 'refuse'; reason: 'locked' };

/**
 * The first address found on the sticker.
 *
 * A sticker can hold several records: the address is the one of type `U`, a
 * text record that looks like an address is accepted too.
 */
export function findTagUrl(records: { type: string; text: string | null }[]): string | null {
  const uri = records.find((record) => record.type === 'U' && record.text);

  if (uri?.text) {
    return uri.text;
  }

  const text = records.find((record) => record.text && /^https?:\/\//i.test(record.text));

  return text?.text ?? null;
}

/**
 * Decides what to do with a sticker that was just read.
 *
 * A locked sticker is refused first: the lock is a decision of the user and it
 * is not a question.
 */
export function decideTagAction(
  scan: TagScanSummary,
  existing: ExistingTagSummary | null,
): TagDecision {
  if (existing?.lockedAt) {
    return { kind: 'refuse', reason: 'locked' };
  }

  const reasons: ConfirmReason[] = [];

  if (scan.hasContent) {
    // A sticker that already holds one of our addresses is shown differently
    // from a sticker that holds something else, but both need a confirmation.
    reasons.push(extractShortId(scan.url ?? '') ? 'own_content' : 'tag_content');
  }

  if (existing && existing.status === 'assigned') {
    reasons.push('already_linked');
  }

  if (reasons.length === 0) {
    return { kind: 'write' };
  }

  return { kind: 'confirm', reasons, existing };
}
