/**
 * MawjaFlow — the `stock-alerts` Edge Function.
 *
 * It is called by a schedule, once a day. It reads the alerts of every
 * business (low stock, reorder, expiry) and sends them to the phones of the
 * members.
 *
 * The function runs with the service role key: it has to read every business
 * of the platform, not only the business of a signed in user. It is therefore
 * not callable from the app: only the schedule (and the person who holds the
 * service role key) can call it.
 */
import { createClient } from '@supabase/supabase-js';

import {
  alertKey,
  buildAlerts,
  filterAlreadySent,
  normalizeLanguage,
  type AlertLanguage,
  type ExpiryRow,
  type StockRow,
} from './_shared/alerts.ts';
import { getEnv, getRequiredEnv } from './_shared/env.ts';
import { sendPush, type PushMessage } from './_shared/push.ts';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface TokenRow {
  token: string;
  business_id: string;
  language: string | null;
}

interface ProductRow {
  id: string;
  business_id: string;
  name: string;
}

interface SentAlertRow {
  business_id: string;
  kind: string;
  variant_id: string | null;
  batch_id: string | null;
}

function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

/** The date of today, in the timezone of the database (UTC). */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (request.method !== 'POST') {
    return json(405, { error: 'method_not_allowed' });
  }

  const authorization = request.headers.get('Authorization');

  if (!authorization || !authorization.toLowerCase().startsWith('bearer ')) {
    return json(401, { error: 'unauthorized' });
  }

  const accessToken = authorization.slice('bearer '.length).trim();
  const serviceKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');

  // Only the schedule holds the service role key, so only the schedule (and
  // the administrator of the project) can call this function.
  if (!serviceKey || accessToken !== serviceKey) {
    return json(401, { error: 'unauthorized' });
  }

  const client = createClient(getRequiredEnv('SUPABASE_URL'), serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const [{ data: tokenRows }, { data: productRows }, { data: variantRows }, { data: batchRows }] =
    await Promise.all([
      client.from('push_tokens').select('token, business_id, language'),
      client.from('products').select('id, business_id, name'),
      client
        .from('variant_stock_summary')
        .select(
          'variant_id, business_id, product_id, sku, size, colour, low_stock_threshold, stock_qty, sold_qty_30d, avg_daily_sales, days_of_cover, suggested_qty, is_low_stock, needs_reorder',
        ),
      client
        .from('expiring_batches')
        .select(
          'batch_id, business_id, variant_id, product_id, sku, size, colour, lot_code, qty, expiry_date, days_left, status',
        ),
    ]);

  const tokens = (tokenRows ?? []) as TokenRow[];
  const products = (productRows ?? []) as ProductRow[];
  const variants = (variantRows ?? []) as StockRow[];
  const batches = (batchRows ?? []) as ExpiryRow[];

  // The names of the products, for the text of the alerts.
  const productNames: Record<string, string> = {};

  for (const product of products) {
    productNames[product.id] = product.name;
  }

  // The alerts that were already sent today are not sent again.
  const { data: sentRows } = await client
    .from('stock_alerts')
    .select('business_id, kind, variant_id, batch_id')
    .eq('alert_date', today());

  const sentKeys = new Set<string>();

  for (const row of (sentRows ?? []) as SentAlertRow[]) {
    sentKeys.add([row.business_id, row.kind, row.variant_id ?? '', row.batch_id ?? ''].join('|'));
  }

  const tokensByBusiness = new Map<string, TokenRow[]>();

  for (const token of tokens) {
    const list = tokensByBusiness.get(token.business_id) ?? [];

    list.push(token);
    tokensByBusiness.set(token.business_id, list);
  }

  const summary = {
    businesses: tokensByBusiness.size,
    alerts: 0,
    sent: 0,
    failed: 0,
    invalid_tokens: 0,
  };

  const toRecord: {
    business_id: string;
    kind: string;
    variant_id: string | null;
    batch_id: string | null;
    payload: Record<string, unknown>;
    alert_date: string;
  }[] = [];

  const invalidTokens = new Set<string>();

  for (const [businessId, businessTokens] of tokensByBusiness) {
    // The language of the alert follows the language of the phones.
    const languages = new Set<AlertLanguage>(
      businessTokens.map((token) => normalizeLanguage(token.language)),
    );

    const businessVariants = variants.filter((row) => row.business_id === businessId);
    const businessBatches = batches.filter((row) => row.business_id === businessId);

    for (const language of languages) {
      const alerts = buildAlerts({
        language,
        productNames,
        variants: businessVariants,
        batches: businessBatches,
      });

      const toSend = filterAlreadySent(alerts, sentKeys);

      summary.alerts += toSend.length;

      if (toSend.length === 0) {
        continue;
      }

      // The messages of this language go to the phones of this language.
      const receivers = businessTokens.filter(
        (token) => normalizeLanguage(token.language) === language,
      );

      const messages: PushMessage[] = [];

      for (const alert of toSend) {
        for (const receiver of receivers) {
          messages.push({
            to: receiver.token,
            title: alert.title,
            body: alert.body,
            data: alert.data,
          });
        }
      }

      const result = await sendPush(messages, {
        accessToken: getEnv('EXPO_ACCESS_TOKEN') ?? undefined,
      });

      summary.sent += result.sent;
      summary.failed += result.failed;

      for (const token of result.invalidTokens) {
        invalidTokens.add(token);
      }

      // The alerts are written once, whatever the number of phones.
      for (const alert of toSend) {
        sentKeys.add(alertKey(alert));

        toRecord.push({
          business_id: alert.businessId,
          kind: alert.kind,
          variant_id: alert.variantId,
          batch_id: alert.batchId,
          payload: { title: alert.title, body: alert.body, ...alert.data },
          alert_date: today(),
        });
      }
    }
  }

  if (toRecord.length > 0) {
    const { error } = await client.from('stock_alerts').insert(toRecord);

    if (error) {
      return json(502, { error: 'database_error', detail: error.message });
    }
  }

  // The phones that do not exist any more are removed.
  if (invalidTokens.size > 0) {
    summary.invalid_tokens = invalidTokens.size;

    await client
      .from('push_tokens')
      .delete()
      .in('token', [...invalidTokens]);
  }

  return json(200, summary);
});
