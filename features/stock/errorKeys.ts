/**
 * The translation keys of the stock screens.
 *
 * The keys are checked by the compiler: a code without a translation would be
 * a mistake, and a key built at runtime would not be typed.
 */
import type { MovementError } from './movements';
import type { MovementType } from './queries';

const OPERATION_KEYS = {
  receive: 'stock.operations.receive',
  sell: 'stock.operations.sell',
  count: 'stock.operations.count',
  adjust: 'stock.operations.adjust',
} as const;

export type StockOperationKey = (typeof OPERATION_KEYS)[keyof typeof OPERATION_KEYS];

/** The translation key of an operation. */
export function stockOperationKey(type: MovementType): StockOperationKey {
  return OPERATION_KEYS[type];
}

const HINT_KEYS = {
  receive: 'stock.hints.receive',
  sell: 'stock.hints.sell',
  count: 'stock.hints.count',
  adjust: 'stock.hints.adjust',
} as const;

export type StockHintKey = (typeof HINT_KEYS)[keyof typeof HINT_KEYS];

/** The translation key of the explanation of an operation. */
export function stockHintKey(type: MovementType): StockHintKey {
  return HINT_KEYS[type];
}

const QUANTITY_HINT_KEYS = {
  receive: 'stock.quantityHints.receive',
  sell: 'stock.quantityHints.sell',
  count: 'stock.quantityHints.count',
  adjust: 'stock.quantityHints.adjust',
} as const;

export type StockQuantityHintKey = (typeof QUANTITY_HINT_KEYS)[keyof typeof QUANTITY_HINT_KEYS];

/** The translation key of the explanation of the quantity of an operation. */
export function stockQuantityHintKey(type: MovementType): StockQuantityHintKey {
  return QUANTITY_HINT_KEYS[type];
}

const QUANTITY_ERROR_KEYS = {
  empty: 'stock.quantityErrors.empty',
  not_a_number: 'stock.quantityErrors.not_a_number',
  not_positive: 'stock.quantityErrors.not_positive',
  not_negative: 'stock.quantityErrors.not_negative',
} as const;

export type StockQuantityErrorKey = (typeof QUANTITY_ERROR_KEYS)[keyof typeof QUANTITY_ERROR_KEYS];

/** The translation key of a refused quantity. */
export function stockQuantityErrorKey(error: MovementError): StockQuantityErrorKey {
  return QUANTITY_ERROR_KEYS[error] ?? QUANTITY_ERROR_KEYS.not_a_number;
}
