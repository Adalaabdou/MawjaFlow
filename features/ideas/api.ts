/**
 * The call to the `product-ideas` Edge Function.
 *
 * The function is called with the token of the signed in user: the business is
 * resolved from the database, never from the body of the request.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { env } from '@/lib/env';

/** The answer of the function. */
export interface IdeaCallResult {
  /** The suggestions the function kept. */
  ideas: { id: string; title: string; reason: string; category: string | null }[];
  /** How many suggestions were kept. */
  kept: number;
}

export interface IdeaCallError {
  /** The stable code of the error, the app translates it. */
  code: string;
  message: string;
}

export interface IdeaCall {
  ok: boolean;
  result: IdeaCallResult | null;
  error: IdeaCallError | null;
}

/** Calls the function and reads its answer. */
export async function callProductIdeas(
  client: SupabaseClient,
  businessId: string,
  /** The language the app shows: the suggestions are written in it. */
  language: string,
): Promise<IdeaCall> {
  const { data: sessionData, error: sessionError } = await client.auth.getSession();

  if (sessionError || !sessionData.session) {
    return { ok: false, result: null, error: { code: 'unauthorized', message: 'No session' } };
  }

  let response: Response;

  try {
    response = await fetch(`${env.supabaseUrl}/functions/v1/product-ideas`, {
      method: 'POST',
      headers: {
        apikey: env.supabaseAnonKey,
        Authorization: `Bearer ${sessionData.session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ business_id: businessId, language }),
    });
  } catch (error) {
    return {
      ok: false,
      result: null,
      error: {
        code: 'network_error',
        message: error instanceof Error ? error.message : String(error),
      },
    };
  }

  let payload: {
    error?: string;
    ideas?: { id: string; title: string; reason: string; category: string | null }[];
    kept?: number;
  } = {};

  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    return {
      ok: false,
      result: null,
      error: {
        code: payload.error ?? 'unknown',
        message: `The function answered ${response.status}`,
      },
    };
  }

  return {
    ok: true,
    result: {
      ideas: payload.ideas ?? [],
      kept: payload.kept ?? payload.ideas?.length ?? 0,
    },
    error: null,
  };
}
