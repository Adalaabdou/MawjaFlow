/**
 * The translation keys of the errors of the import.
 *
 * The codes come from the Edge Function, the keys are checked by the compiler:
 * a code without a translation would be a mistake.
 */

const IMPORT_ERROR_KEYS = {
  invalid_domain: 'import.errors.invalid_domain',
  invalid_body: 'import.errors.invalid_body',
  unauthorized: 'import.errors.unauthorized',
  forbidden: 'import.errors.forbidden',
  domain_not_confirmed: 'import.errors.domain_not_confirmed',
  several_businesses: 'import.errors.several_businesses',
  rate_limited: 'import.errors.rate_limited',
  unreachable: 'import.errors.unreachable',
  blocked_host: 'import.errors.blocked_host',
  robots_denied: 'import.errors.robots_denied',
  timeout: 'import.errors.timeout',
  too_large: 'import.errors.too_large',
  too_many_redirects: 'import.errors.too_many_redirects',
  llm_not_configured: 'import.errors.llm_not_configured',
  database_error: 'import.errors.database_error',
  import_failed: 'import.errors.import_failed',
  network_error: 'import.errors.unreachable',
  unknown: 'import.errors.unknown',
} as const;

export type ImportErrorKey = (typeof IMPORT_ERROR_KEYS)[keyof typeof IMPORT_ERROR_KEYS];

const ERROR_LOOKUP: Record<string, ImportErrorKey> = IMPORT_ERROR_KEYS;

/** The translation key of an error code of the import. */
export function importErrorKey(code: string | null | undefined): ImportErrorKey {
  if (!code) {
    return 'import.errors.unknown';
  }

  return ERROR_LOOKUP[code] ?? 'import.errors.unknown';
}

const REVIEW_REASON_KEYS = {
  ai_extracted: 'import.reviewReasons.ai_extracted',
  currency_mismatch: 'import.reviewReasons.currency_mismatch',
  several_options: 'import.reviewReasons.several_options',
  no_price: 'import.reviewReasons.no_price',
} as const;

export type ReviewReasonKey = (typeof REVIEW_REASON_KEYS)[keyof typeof REVIEW_REASON_KEYS];

const REVIEW_REASON_LOOKUP: Record<string, ReviewReasonKey> = REVIEW_REASON_KEYS;

/** The translation key of a reason why a product has to be checked. */
export function reviewReasonKey(reason: string): ReviewReasonKey {
  return REVIEW_REASON_LOOKUP[reason] ?? 'import.reviewReasons.ai_extracted';
}
