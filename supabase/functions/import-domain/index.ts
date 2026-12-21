/**
 * MawjaFlow — the `import-domain` Edge Function.
 *
 * It imports the catalogue of a website into the business of the signed in
 * user. The identity of the user comes from the JWT of the request, the
 * business is resolved from the database (never from the body of the request),
 * and the website has to be confirmed by an owner beforehand.
 *
 * The function never sends the HTML it fetched back to the app: only the
 * normalised products travel back.
 */
import { getEnv, getNumberEnv } from './_shared/env.ts';
import { HttpError } from './_shared/http.ts';
import { ImportError, runImport } from './_shared/import.ts';
import { createOpenAiCompatibleProvider } from './_shared/llm/openai-compatible.ts';
import {
  createLlmProvider,
  registerLlmProvider,
  type LlmProvider,
} from './_shared/llm/provider.ts';
import { normalizeDomain } from './_shared/ssrf.ts';
import { createUserClient } from './_shared/supabase.ts';

registerLlmProvider('openai-compatible', createOpenAiCompatibleProvider);

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ImportRequestBody {
  domain?: unknown;
  request_id?: unknown;
  business_id?: unknown;
}

interface BusinessRow {
  id: string;
  name: string;
  currency: string | null;
  source_domain: string | null;
  domain_confirmed_at: string | null;
}

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

/**
 * The language model of the fallback.
 *
 * The key lives in the secrets of the function. Without a key the fallback is
 * simply not available, the other strategies still work.
 */
function buildLlmProvider(): LlmProvider | null {
  const apiKey = getEnv('LLM_API_KEY');
  const baseUrl = getEnv('LLM_BASE_URL');
  const model = getEnv('LLM_MODEL');

  if (!apiKey || !baseUrl || !model) {
    return null;
  }

  try {
    return createLlmProvider({
      provider: getEnv('LLM_PROVIDER') ?? 'openai-compatible',
      apiKey,
      baseUrl,
      model,
    });
  } catch {
    return null;
  }
}

/** The status of the answer for an error code. */
function statusForError(code: string): number {
  switch (code) {
    case 'unauthorized':
      return 401;
    case 'forbidden':
    case 'robots_denied':
    case 'blocked_host':
      return 403;
    case 'not_found':
      return 404;
    case 'invalid_domain':
    case 'invalid_body':
    case 'domain_not_confirmed':
      return 400;
    case 'several_businesses':
      return 409;
    case 'rate_limited':
      return 429;
    case 'timeout':
      return 504;
    case 'llm_not_configured':
      return 503;
    default:
      return 502;
  }
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (request.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' });
  }

  let body: ImportRequestBody;

  try {
    body = (await request.json()) as ImportRequestBody;
  } catch {
    return json(400, { error: 'invalid_body' });
  }

  const authorization = request.headers.get('Authorization');

  if (!authorization || !authorization.toLowerCase().startsWith('bearer ')) {
    return json(401, { error: 'unauthorized' });
  }

  const accessToken = authorization.slice('bearer '.length).trim();
  const client = createUserClient(accessToken);

  // The JWT is verified by Supabase Auth, the user of the token is the user of
  // the request.
  const { data: userData, error: userError } = await client.auth.getUser(accessToken);

  if (userError || !userData.user) {
    return json(401, { error: 'unauthorized' });
  }

  const user = userData.user;

  const domain = normalizeDomain(typeof body.domain === 'string' ? body.domain : '');

  if (!domain) {
    return json(400, { error: 'invalid_domain' });
  }

  // Row Level Security gives only the businesses of the signed in user.
  const { data: businessRows, error: businessError } = await client
    .from('businesses')
    .select('id, name, currency, source_domain, domain_confirmed_at');

  if (businessError) {
    return json(502, { error: 'database_error' });
  }

  const candidates = ((businessRows ?? []) as BusinessRow[]).filter(
    (business) => business.source_domain === domain && business.domain_confirmed_at !== null,
  );

  let business: BusinessRow | null = null;

  if (typeof body.business_id === 'string') {
    // A business given by the client is only accepted when the database says
    // the user is a member and the website is confirmed for it.
    business = candidates.find((candidate) => candidate.id === body.business_id) ?? null;

    if (!business) {
      return json(403, { error: 'forbidden' });
    }
  } else if (candidates.length === 0) {
    return json(400, { error: 'domain_not_confirmed' });
  } else if (candidates.length > 1) {
    return json(409, { error: 'several_businesses' });
  } else {
    business = candidates[0];
  }

  if (!business) {
    return json(400, { error: 'domain_not_confirmed' });
  }

  // Rate limits: per user and per business, per hour.
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const maxPerUser = getNumberEnv('IMPORT_MAX_PER_USER_HOUR', 10);
  const maxPerBusiness = getNumberEnv('IMPORT_MAX_PER_BUSINESS_HOUR', 30);

  const { count: userJobs } = await client
    .from('import_jobs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gte('created_at', oneHourAgo);

  if ((userJobs ?? 0) >= maxPerUser) {
    return json(429, { error: 'rate_limited' });
  }

  const { count: businessJobs } = await client
    .from('import_jobs')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', business.id)
    .gte('created_at', oneHourAgo);

  if ((businessJobs ?? 0) >= maxPerBusiness) {
    return json(429, { error: 'rate_limited' });
  }

  const jobId =
    typeof body.request_id === 'string' && UUID_PATTERN.test(body.request_id)
      ? body.request_id
      : crypto.randomUUID();

  const { error: insertError } = await client.from('import_jobs').insert({
    id: jobId,
    business_id: business.id,
    user_id: user.id,
    domain,
    stage: 'detecting',
    status: 'running',
  });

  if (insertError) {
    return json(502, { error: 'database_error' });
  }

  const updateJob = async (values: Record<string, unknown>) => {
    await client.from('import_jobs').update(values).eq('id', jobId);
  };

  try {
    const outcome = await runImport({
      domain,
      businessCurrency: business.currency ?? 'TND',
      llmProvider: buildLlmProvider(),
      onStage: (stage) => {
        void updateJob({ stage });
      },
    });

    await updateJob({
      stage: 'done',
      status: 'done',
      platform: outcome.platform,
      products_found: outcome.products.length,
    });

    return json(200, {
      job_id: jobId,
      business: { id: business.id, name: business.name },
      platform: outcome.platform,
      products: outcome.products,
      pages_fetched: outcome.pagesFetched,
      truncated: outcome.truncated,
      warnings: outcome.warnings,
    });
  } catch (error) {
    const code =
      error instanceof ImportError
        ? error.code
        : error instanceof HttpError
          ? error.code
          : 'import_failed';

    await updateJob({
      stage: 'failed',
      status: 'failed',
      error_code: code,
      error_message:
        error instanceof Error ? error.message.slice(0, 500) : String(error).slice(0, 500),
    });

    return json(statusForError(code), { job_id: jobId, error: code });
  }
});
