/**
 * The rules of the four stock movements.
 *
 * The quantities are checked here, before the request: the database refuses
 * the movements that do not make sense, but the user deserves a clear message
 * before the round trip.
 */
import type { MovementType } from './queries';

/** Why a quantity is refused. */
export type MovementError = 'empty' | 'not_a_number' | 'not_positive' | 'not_negative';

/** The result of the check of a quantity. */
export interface MovementCheck {
  /** True when the movement can be written. */
  ok: boolean;
  /** The quantity, null when the value is not usable. */
  qty: number | null;
  /** The reason of the refusal, null when the movement is valid. */
  error: MovementError | null;
}

/**
 * Checks the quantity of a movement.
 *
 * - `receive` and `sell` take a positive quantity;
 * - `count` takes the counted quantity, zero is allowed;
 * - `adjust` takes a signed difference, zero means nothing to do.
 */
export function checkMovement(type: MovementType, rawQty: string): MovementCheck {
  const value = rawQty.trim();

  if (value === '') {
    return { ok: false, qty: null, error: 'empty' };
  }

  // The number is parsed strictly: "12abc" is a typing mistake, not twelve.
  const qty = Number(value.replace(',', '.'));

  if (!Number.isFinite(qty)) {
    return { ok: false, qty: null, error: 'not_a_number' };
  }

  if (type === 'count') {
    if (qty < 0) {
      return { ok: false, qty: null, error: 'not_positive' };
    }

    return { ok: true, qty, error: null };
  }

  if (type === 'adjust') {
    if (qty === 0) {
      return { ok: false, qty: null, error: 'not_positive' };
    }

    return { ok: true, qty, error: null };
  }

  if (qty <= 0) {
    return { ok: false, qty: null, error: 'not_positive' };
  }

  return { ok: true, qty, error: null };
}

/** The four operations, in the order they are shown on the screen. */
export const MOVEMENT_TYPES: MovementType[] = ['receive', 'sell', 'count', 'adjust'];
