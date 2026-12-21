/**
 * The data of the accountant exports.
 *
 * Every query goes through the client of the app, so the Row Level Security
 * of the database decides what the user may read. The rows are joined with
 * the catalogue here, so the pure modules only have to move numbers around.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { fetchCatalogue } from '@/features/products/queries';

/** How many rows are read at a time. */
const PAGE_SIZE = 1000;

/** A period of time, as two dates. */
export interface ExportRange {
  /** The first day, `YYYY-MM-DD`. */
  from: string;
  /** The last day, `YYYY-MM-DD`. */
  to: string;
}

/** One variant of the catalogue, with the name of its product. */
export interface ExportVariant {
  id: string;
  product: string;
  /** The size and the colour, written the way a label writes them. */
  variant: string;
  sku: string;
  cost: number;
  price: number;
}

/** One batch of the business. */
export interface ExportBatch {
  id: string;
  variantId: string;
  lotCode: string | null;
  qty: number;
  expiryDate: string | null;
}

/** The catalogue and the batches, together. */
export interface ExportContext {
  variants: Map<string, ExportVariant>;
  batches: Map<string, ExportBatch>;
}

/**
 * The label of a variant: the size and the colour, or the key when the
 * variant has neither.
 */
export function variantLabel(size: string | null, colour: string | null, sku: string): string {
  const parts = [size, colour].filter((part) => !!part);

  return parts.length > 0 ? parts.join(' · ') : sku;
}

/** Reads the catalogue and the batches of the business. */
export async function loadExportContext(
  client: SupabaseClient,
  businessId: string,
): Promise<{ context: ExportContext; error: string | null }> {
  const catalogue = await fetchCatalogue(client, businessId);

  if (catalogue.error) {
    return { context: { variants: new Map(), batches: new Map() }, error: catalogue.error };
  }

  const { data: batchRows, error: batchError } = await client
    .from('batches')
    .select('id, variant_id, lot_code, qty, expiry_date')
    .eq('business_id', businessId);

  if (batchError) {
    return { context: { variants: new Map(), batches: new Map() }, error: batchError.message };
  }

  const variants = new Map<string, ExportVariant>();

  for (const variant of catalogue.catalogue.variants) {
    const product = catalogue.catalogue.products.find((entry) => entry.id === variant.product_id);

    variants.set(variant.id, {
      id: variant.id,
      product: product?.name ?? '',
      variant: variantLabel(variant.size, variant.colour, variant.sku ?? ''),
      sku: variant.sku ?? '',
      cost: variant.cost ?? 0,
      price: variant.price ?? 0,
    });
  }

  const batches = new Map<string, ExportBatch>();

  for (const row of (batchRows ?? []) as {
    id: string;
    variant_id: string;
    lot_code: string | null;
    qty: number;
    expiry_date: string | null;
  }[]) {
    batches.set(row.id, {
      id: row.id,
      variantId: row.variant_id,
      lotCode: row.lot_code,
      qty: Number(row.qty),
      expiryDate: row.expiry_date,
    });
  }

  return { context: { variants, batches }, error: null };
}

/** One line of the valuation: what a variant is worth. */
export interface ValuationInput {
  product: string;
  variant: string;
  sku: string;
  qty: number;
  cost: number;
}

/** One line of the movements of a period. */
export interface MovementInput {
  id: string;
  createdAt: string;
  type: 'receive' | 'sell' | 'count' | 'adjust';
  product: string;
  variant: string;
  sku: string;
  batch: string | null;
  qty: number;
  note: string | null;
}

/** One line of the batches that expire. */
export interface ExpiringInput {
  product: string;
  variant: string;
  sku: string;
  batch: string | null;
  qty: number;
  expiryDate: string;
  daysLeft: number;
}

/** One line of the sales of a period. */
export interface SaleInput {
  id: string;
  createdAt: string;
  product: string;
  variant: string;
  sku: string;
  qty: number;
  price: number;
}

/** The lines of the valuation: one line per batch of the business. */
export async function fetchValuationInputs(
  client: SupabaseClient,
  businessId: string,
): Promise<{ rows: ValuationInput[]; error: string | null }> {
  const { context, error } = await loadExportContext(client, businessId);

  if (error) {
    return { rows: [], error };
  }

  const rows: ValuationInput[] = [];

  for (const batch of context.batches.values()) {
    const variant = context.variants.get(batch.variantId);

    if (!variant) {
      continue;
    }

    rows.push({
      product: variant.product,
      variant: variant.variant,
      sku: variant.sku,
      qty: batch.qty,
      cost: variant.cost,
    });
  }

  return { rows, error: null };
}

/** The movements of a period, oldest first. */
export async function fetchMovementInputs(
  client: SupabaseClient,
  businessId: string,
  range: ExportRange,
): Promise<{ rows: MovementInput[]; error: string | null }> {
  const { context, error } = await loadExportContext(client, businessId);

  if (error) {
    return { rows: [], error };
  }

  const rows: MovementInput[] = [];
  let offset = 0;

  for (;;) {
    const { data, error: pageError } = await client
      .from('stock_movements')
      .select('id, created_at, type, qty, note, variant_id, batch_id')
      .eq('business_id', businessId)
      .gte('created_at', `${range.from}T00:00:00.000Z`)
      .lte('created_at', `${range.to}T23:59:59.999Z`)
      .order('created_at', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (pageError) {
      return { rows: [], error: pageError.message };
    }

    const page = (data ?? []) as {
      id: string;
      created_at: string;
      type: 'receive' | 'sell' | 'count' | 'adjust';
      qty: number;
      note: string | null;
      variant_id: string;
      batch_id: string;
    }[];

    for (const movement of page) {
      const variant = context.variants.get(movement.variant_id);
      const batch = context.batches.get(movement.batch_id);

      rows.push({
        id: movement.id,
        createdAt: movement.created_at,
        type: movement.type,
        product: variant?.product ?? '',
        variant: variant?.variant ?? '',
        sku: variant?.sku ?? '',
        batch: batch?.lotCode ?? null,
        qty: Number(movement.qty),
        note: movement.note,
      });
    }

    if (page.length < PAGE_SIZE) {
      break;
    }

    offset += PAGE_SIZE;
  }

  return { rows, error: null };
}

/** The sales of a period, oldest first. */
export async function fetchSaleInputs(
  client: SupabaseClient,
  businessId: string,
  range: ExportRange,
): Promise<{ rows: SaleInput[]; error: string | null }> {
  const { context, error } = await loadExportContext(client, businessId);

  if (error) {
    return { rows: [], error };
  }

  const rows: SaleInput[] = [];
  let offset = 0;

  for (;;) {
    const { data, error: pageError } = await client
      .from('stock_movements')
      .select('id, created_at, qty, variant_id')
      .eq('business_id', businessId)
      .eq('type', 'sell')
      .gte('created_at', `${range.from}T00:00:00.000Z`)
      .lte('created_at', `${range.to}T23:59:59.999Z`)
      .order('created_at', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (pageError) {
      return { rows: [], error: pageError.message };
    }

    const page = (data ?? []) as {
      id: string;
      created_at: string;
      qty: number;
      variant_id: string;
    }[];

    for (const sale of page) {
      const variant = context.variants.get(sale.variant_id);

      rows.push({
        id: sale.id,
        createdAt: sale.created_at,
        product: variant?.product ?? '',
        variant: variant?.variant ?? '',
        sku: variant?.sku ?? '',
        qty: Number(sale.qty),
        price: variant?.price ?? 0,
      });
    }

    if (page.length < PAGE_SIZE) {
      break;
    }

    offset += PAGE_SIZE;
  }

  return { rows, error: null };
}

/** The batches that have an expiry date and still hold pieces. */
export async function fetchExpiringInputs(
  client: SupabaseClient,
  businessId: string,
): Promise<{ rows: ExpiringInput[]; error: string | null }> {
  const { context, error } = await loadExportContext(client, businessId);

  if (error) {
    return { rows: [], error };
  }

  const { data, error: viewError } = await client
    .from('expiring_batches')
    .select('batch_id, variant_id, lot_code, qty, expiry_date, days_left')
    .eq('business_id', businessId)
    .order('expiry_date', { ascending: true });

  if (viewError) {
    return { rows: [], error: viewError.message };
  }

  const rows: ExpiringInput[] = [];

  for (const row of (data ?? []) as {
    batch_id: string;
    variant_id: string;
    lot_code: string | null;
    qty: number;
    expiry_date: string;
    days_left: number;
  }[]) {
    const variant = context.variants.get(row.variant_id);

    rows.push({
      product: variant?.product ?? '',
      variant: variant?.variant ?? '',
      sku: variant?.sku ?? '',
      batch: row.lot_code,
      qty: Number(row.qty),
      expiryDate: row.expiry_date,
      daysLeft: Number(row.days_left),
    });
  }

  return { rows, error: null };
}
