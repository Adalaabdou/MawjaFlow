/**
 * The arithmetic of the stock movements.
 *
 * The quantity of a batch is always the sum of its movements: these functions
 * are the same rules as the trigger of the database, so the screen can tell the
 * user what the movement will do before it is written.
 *
 * The quantities are never rounded: the database keeps them as `numeric(12,3)`,
 * so a batch can hold one and a half piece.
 */
import type { MovementType } from './queries.ts';

/** The result of the check of a movement against the stock of the batch. */
export interface StockCheck {
  /** True when the movement can be written. */
  ok: boolean;
  /** The quantity of the movement, null when the movement is refused. */
  qty: number | null;
  /** The reason of the refusal, null when the movement is allowed. */
  error: 'negative_stock' | null;
  /** The quantity of the batch after the movement. */
  resultingQty: number;
}

/**
 * The effect of a movement on the quantity of the stock.
 *
 * A reception adds the pieces, a sale removes them, an adjustment is already
 * signed by the database. A count is not a flow of goods: it is the new
 * quantity of the batch, so it has no effect on a total and it returns zero.
 */
export function signedEffect(type: MovementType, qty: number): number {
  if (type === 'sell') {
    return -qty;
  }

  if (type === 'count') {
    return 0;
  }

  return qty;
}

/**
 * The quantity of the batch after the movement.
 *
 * A reception adds the pieces, a sale removes them and an adjustment adds its
 * signed difference. A count replaces the quantity of the batch by the counted
 * one: the pieces that were counted are the pieces that are there.
 */
export function applyMovement(currentQty: number, type: MovementType, qty: number): number {
  if (type === 'count') {
    return qty;
  }

  if (type === 'sell') {
    return currentQty - qty;
  }

  return currentQty + qty;
}

/**
 * Checks a movement against the quantity of the batch.
 *
 * A movement that would leave the batch below zero is refused: the stock of a
 * business is never negative. A count is never refused for that, the counted
 * quantity is checked on its own and a count of zero is allowed.
 */
export function checkStock(currentQty: number, type: MovementType, qty: number): StockCheck {
  const resultingQty = applyMovement(currentQty, type, qty);

  if (type !== 'count' && resultingQty < 0) {
    return { ok: false, qty: null, error: 'negative_stock', resultingQty };
  }

  return { ok: true, qty, error: null, resultingQty };
}
