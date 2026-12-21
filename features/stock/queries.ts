/**
 * The stock operations and the alerts.
 *
 * Every query goes through the Supabase client of the app, so the Row Level
 * Security of the database decides what the user may read and write.
 *
 * The quantity of a batch is never written directly: it is always the sum of
 * the movements, so every operation of this screen writes one movement and
 * lets the trigger of the database update the batch.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

/** The four kinds of movement. */
export type MovementType = 'receive' | 'sell' | 'count' | 'adjust';

/** One line of the "stock of the variants" view. */
export interface VariantStockRow {
  variant_id: string;
  business_id: string;
  product_id: string;
  sku: string | null;
  size: string | null;
  colour: string | null;
  low_stock_threshold: number | null;
  stock_qty: number;
  sold_qty_30d: number;
  sale_count_30d: number;
  last_sale_at: string | null;
  avg_daily_sales: number;
  days_of_cover: number | null;
  suggested_qty: number;
  is_low_stock: boolean;
  needs_reorder: boolean;
}

/** One line of the "batches that expire" view. */
export interface ExpiringBatchRow {
  batch_id: string;
  business_id: string;
  variant_id: string;
  product_id: string;
  sku: string | null;
  size: string | null;
  colour: string | null;
  lot_code: string | null;
  qty: number;
  expiry_date: string;
  days_left: number;
  status: 'expired' | 'expiring_soon' | 'ok';
}

/** Writes one movement. The quantity of the batch follows from it. */
export async function recordMovement(
  client: SupabaseClient,
  values: {
    businessId: string;
    userId: string;
    variantId: string;
    batchId: string;
    type: MovementType;
    qty: number;
    note: string | null;
  },
): Promise<{ error: string | null; code: string | null }> {
  const { error } = await client.from('stock_movements').insert({
    business_id: values.businessId,
    variant_id: values.variantId,
    batch_id: values.batchId,
    type: values.type,
    qty: values.qty,
    user_id: values.userId,
    note: values.note,
  });

  return { error: error?.message ?? null, code: error?.code ?? null };
}

/** The stock, the sales speed and the reorder suggestion of every variant. */
export async function fetchStockSummary(
  client: SupabaseClient,
  businessId: string,
): Promise<{ rows: VariantStockRow[]; error: string | null }> {
  const { data, error } = await client
    .from('variant_stock_summary')
    .select(
      'variant_id, business_id, product_id, sku, size, colour, low_stock_threshold, stock_qty, sold_qty_30d, sale_count_30d, last_sale_at, avg_daily_sales, days_of_cover, suggested_qty, is_low_stock, needs_reorder',
    )
    .eq('business_id', businessId);

  if (error) {
    return { rows: [], error: error.message };
  }

  return { rows: (data ?? []) as VariantStockRow[], error: null };
}

/** The batches that have an expiry date, the oldest first. */
export async function fetchExpiringBatches(
  client: SupabaseClient,
  businessId: string,
): Promise<{ rows: ExpiringBatchRow[]; error: string | null }> {
  const { data, error } = await client
    .from('expiring_batches')
    .select(
      'batch_id, business_id, variant_id, product_id, sku, size, colour, lot_code, qty, expiry_date, days_left, status',
    )
    .eq('business_id', businessId)
    .order('expiry_date', { ascending: true });

  if (error) {
    return { rows: [], error: error.message };
  }

  return { rows: (data ?? []) as ExpiringBatchRow[], error: null };
}

/** Sets the threshold below which a variant is low. Null removes it. */
export async function setLowStockThreshold(
  client: SupabaseClient,
  variantId: string,
  threshold: number | null,
): Promise<{ error: string | null; code: string | null }> {
  const { error } = await client
    .from('variants')
    .update({ low_stock_threshold: threshold })
    .eq('id', variantId);

  return { error: error?.message ?? null, code: error?.code ?? null };
}

/** One batch of the business. */
export interface BatchRow {
  id: string;
  variant_id: string;
  lot_code: string | null;
  qty: number;
  expiry_date: string | null;
}

/** Reads several batches at once, for the stocktake. */
export async function fetchBatches(
  client: SupabaseClient,
  businessId: string,
  batchIds: string[],
): Promise<{ rows: BatchRow[]; error: string | null }> {
  if (batchIds.length === 0) {
    return { rows: [], error: null };
  }

  const { data, error } = await client
    .from('batches')
    .select('id, variant_id, lot_code, qty, expiry_date')
    .eq('business_id', businessId)
    .in('id', batchIds);

  if (error) {
    return { rows: [], error: error.message };
  }

  return { rows: (data ?? []) as BatchRow[], error: null };
}

/**
 * The number of stickers of every batch of the business.
 *
 * It is what the stocktake compares with the stickers that were scanned.
 */
export async function fetchTagCountsByBatch(
  client: SupabaseClient,
  businessId: string,
): Promise<{ counts: Record<string, number>; error: string | null }> {
  const { data, error } = await client
    .from('tags')
    .select('batch_id')
    .eq('business_id', businessId)
    .not('batch_id', 'is', null);

  if (error) {
    return { counts: {}, error: error.message };
  }

  const counts: Record<string, number> = {};

  for (const row of (data ?? []) as { batch_id: string | null }[]) {
    if (!row.batch_id) {
      continue;
    }

    counts[row.batch_id] = (counts[row.batch_id] ?? 0) + 1;
  }

  return { counts, error: null };
}
