/**
 * MawjaFlow — the `product-ideas` Edge Function.
 *
 * It asks a language model for the products a shop could add, from the
 * anonymous patterns of its sales. The suggestions are stored as suggestions:
 * the owner dismisses the ones they do not want, and nothing is ever added to
 * the catalogue by the model.
 *
 * The identity of the user comes from the JWT of the request, the business is
 * resolved from the database (never from the body of the request), and the
 * model only ever receives the categories of the shop and their counts: no
 * product name, no price, no name of the business and no customer.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { getEnv, getNumberEnv } from './_shared/env.ts';
import {
  isValidAnswer,
  keepIdeas,
  MAX_IDEAS,
  OTHER_CATEGORY,
  summarizePatterns,
  systemPrompt,
  userPrompt,
  type SalesRow,
} from './_shared/ideas.ts';
import { createLlmProvider, LlmError, type LlmProvider } from './_shared/llm.ts';
import { createUserClient } from './_shared/supabase.ts';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/** The number of days of the patterns, and of the period before. */
const PATTERN_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

interface IdeasRequestBody {
  business_id?: unknown;
  /** The language the app shows: the suggestions are written in it. */
  language?: unknown;
}

interface SalesMovementRow {
  created_at: string;
  qty: number;
  product_id: string;
  category: string | null;
}

interface ProductCategoryRow {
  category: string | null;
}

interface IdeaTitleRow {
  title: string;
}

interface IdeaRow {
  id: string;
  title: string;
  reason: string;
  category: string | null;
  created_at: string;
}

type BusinessResult =
  { ok: true; businessId: string } | { ok: false; status: number; error: string };

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

/**
 * The language model of the suggestions.
 *
 * The key lives in the secrets of the function. Without a key the suggestions
 * are simply not available: the app says the AI is not configured and nothing
 * else changes.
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

/**
 * Resolves the business of the request.
 *
 * The body only says which business the app is showing: the database says
 * whether the user is a member of it.
 */
async function resolveBusiness(
  client: SupabaseClient,
  userId: string,
  requested: unknown,
): Promise<BusinessResult> {
  if (typeof requested === 'string' && requested.length > 0) {
    // The Row Level Security of `business_members` only lets a member read the
    // rows of their business.
    const { data: memberRows } = await client
      .from('business_members')
      .select('business_id')
      .eq('business_id', requested)
      .eq('user_id', userId)
      .limit(1);

    if (memberRows && memberRows.length > 0) {
      return { ok: true, businessId: requested };
    }

    // The creator of a business is a member before the first row exists.
    const { data: businessRows } = await client
      .from('businesses')
      .select('id')
      .eq('id', requested)
      .eq('created_by', userId)
      .limit(1);

    if (businessRows && businessRows.length > 0) {
      return { ok: true, businessId: requested };
    }

    return { ok: false, status: 403, error: 'forbidden' };
  }

  // Without a business in the body, the user works on their only business.
  const { data: businesses } = await client.from('businesses').select('id');

  if (!businesses || businesses.length === 0) {
    return { ok: false, status: 404, error: 'not_found' };
  }

  if (businesses.length > 1) {
    return { ok: false, status: 409, error: 'several_businesses' };
  }

  return { ok: true, businessId: (businesses[0] as { id: string }).id };
}

/**
 * The kinds of products of the business.
 *
 * They tell the model what kind of shop this is. The products without a
 * category are the same group as in the patterns.
 */
function nicheOf(rows: ProductCategoryRow[]): string[] {
  const niche = new Set<string>();
  let hasOther = false;

  for (const row of rows) {
    const category = typeof row.category === 'string' ? row.category.trim() : '';

    if (category.length === 0) {
      hasOther = true;
      continue;
    }

    niche.add(category);
  }

  if (hasOther) {
    niche.add(OTHER_CATEGORY);
  }

  return [...niche].sort((left, right) => left.localeCompare(right));
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (request.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' });
  }

  let body: IdeasRequestBody;

  try {
    body = (await request.json()) as IdeasRequestBody;
  } catch {
    return json(400, { error: 'invalid_body' });
  }

  // The language the app shows: the suggestions are written in it. An unknown
  // language is simply left out, the model then answers in the language of the
  // patterns.
  const language = typeof body.language === 'string' ? body.language : undefined;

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

  // Without a model there is nothing to suggest: the app says the AI is not
  // configured, and nothing is written.
  const provider = buildLlmProvider();

  if (!provider) {
    return json(503, { error: 'llm_not_configured' });
  }

  const business = await resolveBusiness(client, user.id, body.business_id);

  if (!business.ok) {
    return json(business.status, { error: business.error });
  }

  const businessId = business.businessId;

  // Rate limits: per user and per business, per hour. The count is the number
  // of suggestions created since an hour ago.
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const maxPerUser = getNumberEnv('IDEAS_MAX_PER_USER_HOUR', 3);
  const maxPerBusiness = getNumberEnv('IDEAS_MAX_PER_BUSINESS_HOUR', 10);

  const { count: businessIdeas } = await client
    .from('product_ideas')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', businessId)
    .gte('created_at', oneHourAgo);

  if ((businessIdeas ?? 0) >= maxPerBusiness) {
    return json(429, { error: 'rate_limited' });
  }

  const { data: memberRows } = await client
    .from('business_members')
    .select('business_id')
    .eq('user_id', user.id);

  const businessIds = ((memberRows ?? []) as { business_id: string }[]).map(
    (row) => row.business_id,
  );

  if (businessIds.length > 0) {
    const { count: userIdeas } = await client
      .from('product_ideas')
      .select('id', { count: 'exact', head: true })
      .in('business_id', businessIds)
      .gte('created_at', oneHourAgo);

    if ((userIdeas ?? 0) >= maxPerUser) {
      return json(429, { error: 'rate_limited' });
    }
  }

  // The patterns are built from the sales of the last 90 days and the 90 days
  // before: only the categories and their counts leave the function.
  const today = new Date().toISOString().slice(0, 10);
  const cutoff = new Date(
    Date.parse(`${today}T00:00:00.000Z`) - PATTERN_DAYS * 2 * DAY_MS,
  ).toISOString();

  // The names of the products are never read: the query does not even fetch
  // them, so only the categories and their counts leave the function.
  const { data: movementRows, error: movementError } = await client
    .from('sales_movements')
    .select('created_at, qty, product_id, category')
    .eq('business_id', businessId)
    .gte('created_at', cutoff);

  if (movementError) {
    return json(502, { error: 'database_error' });
  }

  const salesRows: SalesRow[] = ((movementRows ?? []) as SalesMovementRow[]).map((row) => ({
    createdAt: row.created_at,
    qty: row.qty,
    productId: row.product_id,
    category: row.category,
  }));

  const patterns = summarizePatterns(salesRows, { days: PATTERN_DAYS, today });

  // The niche: the categories of the catalogue of the business.
  const { data: productRows } = await client
    .from('products')
    .select('category')
    .eq('business_id', businessId);

  const niche = nicheOf((productRows ?? []) as ProductCategoryRow[]);

  // The suggestions that already exist, dismissed ones included: a dismissed
  // idea never comes back.
  const { data: ideaRows } = await client
    .from('product_ideas')
    .select('title')
    .eq('business_id', businessId);

  const existingTitles = ((ideaRows ?? []) as IdeaTitleRow[]).map((row) => row.title);

  let answer: unknown;

  try {
    answer = await provider.chat({
      system: systemPrompt(MAX_IDEAS),
      user: userPrompt({ patterns: patterns.categories, existingTitles, niche, language }),
    });
  } catch (error) {
    if (error instanceof LlmError) {
      if (error.code === 'not_configured') {
        return json(503, { error: 'llm_not_configured' });
      }

      if (error.code === 'bad_answer') {
        return json(502, { error: 'bad_answer' });
      }
    }

    return json(502, { error: 'llm_failed' });
  }

  // The answer of the model is never trusted: it has to have the expected
  // shape, and every suggestion is checked before it is stored.
  if (!isValidAnswer(answer)) {
    return json(502, { error: 'bad_answer' });
  }

  const ideas = keepIdeas(answer, { existingTitles, max: MAX_IDEAS });

  if (ideas.length === 0) {
    return json(200, { ideas: [], kept: 0 });
  }

  const { data: inserted, error: insertError } = await client
    .from('product_ideas')
    .insert(
      ideas.map((idea) => ({
        business_id: businessId,
        title: idea.title,
        reason: idea.reason,
        category: idea.category,
      })),
    )
    .select('id, title, reason, category, created_at');

  if (insertError) {
    return json(502, { error: 'database_error' });
  }

  const stored = ((inserted ?? []) as IdeaRow[]).map((row) => ({
    id: row.id,
    title: row.title,
    reason: row.reason,
    category: row.category,
    created_at: row.created_at,
  }));

  return json(200, { ideas: stored, kept: stored.length });
});
