/**
 * The translation keys of the errors of the suggestions.
 *
 * The keys are checked by the compiler: an error without a translation would
 * be a mistake, and a key built at runtime would not be typed.
 */
const ERROR_KEYS = {
  unauthorized: 'ideas.errors.unauthorized',
  forbidden: 'ideas.errors.forbidden',
  rate_limited: 'ideas.errors.rate_limited',
  llm_not_configured: 'ideas.errors.llm_not_configured',
  bad_answer: 'ideas.errors.bad_answer',
  network_error: 'ideas.errors.network_error',
  database_error: 'ideas.errors.database_error',
  invalid_body: 'ideas.errors.invalid_body',
  method_not_allowed: 'ideas.errors.method_not_allowed',
  not_found: 'ideas.errors.not_found',
  several_businesses: 'ideas.errors.several_businesses',
  llm_failed: 'ideas.errors.llm_failed',
  dismiss: 'ideas.errors.dismiss',
  unknown: 'ideas.errors.unknown',
} as const;

export type IdeaErrorKey = (typeof ERROR_KEYS)[keyof typeof ERROR_KEYS];

/** The translation key of an error of the function. */
export function ideaErrorKey(code: string): IdeaErrorKey {
  if (code in ERROR_KEYS) {
    return ERROR_KEYS[code as keyof typeof ERROR_KEYS];
  }

  return ERROR_KEYS.unknown;
}
