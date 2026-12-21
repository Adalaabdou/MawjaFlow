/**
 * The data of the analytics screens.
 *
 * Every query goes through the client of the app, so the Row Level Security of
 * the database decides what the user may read. The two views behind them
 * (`sales_movements` and `batch_last_movement`) are `security invoker`: the
 * policies of the tables below them still apply.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { fetchCatalogue, type Catalogue } from '@/features/products/queries';

/** How many rows are read at a time. */
const PAGE_SIZE = 1000;

/** A period of time, as two dates. */
export interface AnalyticsRange {
  /** The first day, `YYYY-MM-DD`. */
  from: string;
  /** The last day, `YYYY-MM-DD`. */
  to: string;
}

/** One sale, with the variant and the product it belongs to. */
export interface AnalyticsSaleRow {
  id: string;
  created_at: string;
  qty: number;
  variant_id: string;
  batch_id: string;
  sku: string | null;
  size: string | null;
  colour: string | null;
  cost: number;
  price: number;
  product_id: string;
  product_name: string;
  category: string | null;
}

/** One batch of the business, with the moment of its last movement. */
export interface AnalyticsBatchRow {
  id: string;
  variant_id: string;
  lot_code: string | null;
  qty: number;
  expiry_date: string | null;
  last_movement_at: string | null;
}

/** The sales of a period. */
export async function fetchAnalyticsSales(
  client: SupabaseClient,
  businessId: string,
  range: AnalyticsRange,
): Promise<{ rows: AnalyticsSaleRow[]; error: string | null }> {
  const rows: AnalyticsSaleRow[] = [];
  let offset = 0;

  for (;;) {
    const { data, error } = await client
      .from('sales_movements')
      .select(
        'id, created_at, qty, variant_id, batch_id, sku, size, colour, cost, price, product_id, product_name, category',
      )
      .eq('business_id', businessId)
      .gte('created_at', `${range.from}T00:00:00.000Z`)
      .lte('created_at', `${range.to}T23:59:59.999Z`)
      .order('created_at', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      return { rows: [], error: error.message };
    }

    const page = (data ?? []) as (Omit<AnalyticsSaleRow, 'qty' | 'cost' | 'price'> & {
      qty: number;
      cost: number;
      price: number;
    })[];

    for (const sale of page) {
      rows.push({
        ...sale,
        qty: Number(sale.qty),
        cost: Number(sale.cost),
        price: Number(sale.price),
      });
    }

    if (page.length < PAGE_SIZE) {
      break;
    }

    offset += PAGE_SIZE;
  }

  return { rows, error: null };
}

/** The batches of the business, with the moment of their last movement. */
export async function fetchAnalyticsBatches(
  client: SupabaseClient,
  businessId: string,
): Promise<{ rows: AnalyticsBatchRow[]; error: string | null }> {
  const { data: batchRows, error: batchError } = await client
    .from('batches')
    .select('id, variant_id, lot_code, qty, expiry_date')
    .eq('business_id', businessId);

  if (batchError) {
    return { rows: [], error: batchError.message };
  }

  const { data: movementRows, error: movementError } = await client
    .from('batch_last_movement')
    .select('batch_id, last_movement_at')
    .eq('business_id', businessId);

  if (movementError) {
    return { rows: [], error: movementError.message };
  }

  const lastMovements = new Map<string, string | null>();

  for (const row of (movementRows ?? []) as {
    batch_id: string;
    last_movement_at: string | null;
  }[]) {
    lastMovements.set(row.batch_id, row.last_movement_at);
  }

  const rows: AnalyticsBatchRow[] = (batchRows ?? []).map((batch) => ({
    id: batch.id,
    variant_id: batch.variant_id,
    lot_code: batch.lot_code,
    qty: Number(batch.qty),
    expiry_date: batch.expiry_date,
    last_movement_at: lastMovements.get(batch.id) ?? null,
  }));

  return { rows, error: null };
}

/** The catalogue of the business, with the category of the products. */
export async function fetchAnalyticsCatalogue(
  client: SupabaseClient,
  businessId: string,
): Promise<{ catalogue: Catalogue; error: string | null }> {
  return fetchCatalogue(client, businessId);
}
