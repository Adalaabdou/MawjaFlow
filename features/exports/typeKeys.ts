/**
 * The translation keys of the kinds of movement.
 *
 * The keys are checked by the compiler: a kind of movement without a
 * translation would be a mistake, and a key built at runtime would not be
 * typed.
 */
const MOVEMENT_TYPE_KEYS = {
  receive: 'exports.types.receive',
  sell: 'exports.types.sell',
  count: 'exports.types.count',
  adjust: 'exports.types.adjust',
  other: 'exports.types.other',
} as const;

export type MovementTypeKey = (typeof MOVEMENT_TYPE_KEYS)[keyof typeof MOVEMENT_TYPE_KEYS];

/** The translation key of a kind of movement. */
export function movementTypeKey(type: string): MovementTypeKey {
  if (type === 'receive' || type === 'sell' || type === 'count' || type === 'adjust') {
    return MOVEMENT_TYPE_KEYS[type];
  }

  return MOVEMENT_TYPE_KEYS.other;
}
