/**
 * The translation keys of the exports.
 *
 * The keys are checked by the compiler: a report or a format without a
 * translation would be a mistake, and a key built at runtime would not be
 * typed.
 */
const KIND_KEYS = {
  valuation: 'exports.kind.valuation',
  movements: 'exports.kind.movements',
  expiring: 'exports.kind.expiring',
  sales: 'exports.kind.sales',
} as const;

export type ReportKindKey = (typeof KIND_KEYS)[keyof typeof KIND_KEYS];

/** The translation key of a report. */
export function reportKindKey(kind: string): ReportKindKey {
  if (kind === 'valuation' || kind === 'movements' || kind === 'expiring' || kind === 'sales') {
    return KIND_KEYS[kind];
  }

  return KIND_KEYS.valuation;
}

const FORMAT_KEYS = {
  xlsx: 'exports.formatLabel.xlsx',
  pdf: 'exports.formatLabel.pdf',
} as const;

export type FileFormatKey = (typeof FORMAT_KEYS)[keyof typeof FORMAT_KEYS];

/** The translation key of a format of file. */
export function fileFormatKey(format: string): FileFormatKey {
  if (format === 'xlsx' || format === 'pdf') {
    return FORMAT_KEYS[format];
  }

  return FORMAT_KEYS.xlsx;
}
