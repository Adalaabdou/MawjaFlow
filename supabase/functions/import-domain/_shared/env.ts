/**
 * The environment of the Edge Function.
 *
 * The secrets live in Supabase, never in the app and never in the request of
 * the client. The helper works in Deno (the function) and in Node (the tests).
 */

interface DenoGlobal {
  env?: { get(key: string): string | undefined };
}

function denoGlobal(): DenoGlobal | undefined {
  return (globalThis as unknown as { Deno?: DenoGlobal }).Deno;
}

/** Reads an environment variable. */
export function getEnv(key: string): string | undefined {
  const deno = denoGlobal();

  if (deno?.env) {
    const value = deno.env.get(key);
    return value === '' ? undefined : value;
  }

  const nodeEnv = (
    globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env;

  const value = nodeEnv?.[key];

  return value === '' ? undefined : value;
}

/** Reads an environment variable that has to be there. */
export function getRequiredEnv(key: string): string {
  const value = getEnv(key);

  if (!value) {
    throw new Error(`The secret ${key} is missing. Set it with: supabase secrets set ${key}=...`);
  }

  return value;
}

/** Reads a numeric environment variable. */
export function getNumberEnv(key: string, fallback: number): number {
  const value = getEnv(key);

  if (value === undefined) {
    return fallback;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : fallback;
}
