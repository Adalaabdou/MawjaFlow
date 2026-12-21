/**
 * The calls to the `import-domain` Edge Function.
 *
 * The function is called with the token of the signed in user: the function
 * resolves the business from the database, never from the body of the request.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { env } from '@/lib/env';
import type { ImportJob, ImportResult } from './types';

export interface ImportCallError {
  /** The stable code of the error, the app translates it. */
  code: string;
  message: string;
}

export interface ImportCall {
  ok: boolean;
  result: ImportResult | null;
  error: ImportCallError | null;
}

/** Calls the function and reads its answer. */
export async function callImportFunction(
  client: SupabaseClient,
  body: { domain: string; requestId: string; businessId: string },
): Promise<ImportCall> {
  const { data: sessionData, error: sessionError } = await client.auth.getSession();

  if (sessionError || !sessionData.session) {
    return { ok: false, result: null, error: { code: 'unauthorized', message: 'No session' } };
  }

  let response: Response;

  try {
    response = await fetch(`${env.supabaseUrl}/functions/v1/import-domain`, {
      method: 'POST',
      headers: {
        apikey: env.supabaseAnonKey,
        Authorization: `Bearer ${sessionData.session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        domain: body.domain,
        request_id: body.requestId,
        business_id: body.businessId,
      }),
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
    job_id?: string;
    business?: { id: string; name: string };
    platform?: ImportResult['platform'];
    products?: ImportResult['products'];
    pages_fetched?: number;
    truncated?: boolean;
    warnings?: string[];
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
      job_id: payload.job_id ?? body.requestId,
      business: payload.business ?? { id: body.businessId, name: '' },
      platform: payload.platform ?? 'unknown',
      products: payload.products ?? [],
      pages_fetched: payload.pages_fetched ?? 0,
      truncated: payload.truncated ?? false,
      warnings: payload.warnings ?? [],
    },
    error: null,
  };
}

/** Reads the progress of an import. */
export async function fetchImportJob(
  client: SupabaseClient,
  jobId: string,
): Promise<ImportJob | null> {
  const { data, error } = await client
    .from('import_jobs')
    .select(
      'id, business_id, domain, platform, stage, status, products_found, products_saved, error_code, created_at',
    )
    .eq('id', jobId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data as ImportJob;
}

/**
 * Stores the website of the business and the confirmation of its ownership.
 *
 * Only an owner of the business can do it: the database refuses the update for
 * the other members.
 */
export async function confirmDomain(
  client: SupabaseClient,
  businessId: string,
  domain: string,
): Promise<{ error: string | null; code?: string }> {
  const { error } = await client
    .from('businesses')
    .update({ source_domain: domain, domain_confirmed_at: new Date().toISOString() })
    .eq('id', businessId);

  return { error: error?.message ?? null, code: error?.code };
}

/** Reads the website of a business and the moment it was confirmed. */
export async function fetchDomain(
  client: SupabaseClient,
  businessId: string,
): Promise<{ domain: string | null; confirmedAt: string | null }> {
  const { data, error } = await client
    .from('businesses')
    .select('source_domain, domain_confirmed_at')
    .eq('id', businessId)
    .maybeSingle();

  if (error || !data) {
    return { domain: null, confirmedAt: null };
  }

  const row = data as { source_domain: string | null; domain_confirmed_at: string | null };

  return { domain: row.source_domain, confirmedAt: row.domain_confirmed_at };
}
