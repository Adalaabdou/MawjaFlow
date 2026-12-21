/**
 * The data of the labels.
 *
 * The queries go through the client of the app, so the Row Level Security of
 * the database decides what the user may read.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

/** One batch of a variant: what is printed on the label of the batch. */
export interface LabelBatch {
  id: string;
  lotCode: string | null;
  qty: number;
  expiryDate: string | null;
}

/** The batches of a variant. */
export async function fetchLabelBatches(
  client: SupabaseClient,
  businessId: string,
  variantId: string,
): Promise<{ rows: LabelBatch[]; error: string | null }> {
  const { data, error } = await client
    .from('batches')
    .select('id, lot_code, qty, expiry_date')
    .eq('business_id', businessId)
    .eq('variant_id', variantId)
    .order('expiry_date', { ascending: true, nullsFirst: false });

  if (error) {
    return { rows: [], error: error.message };
  }

  const rows: LabelBatch[] = (data ?? []).map((row) => ({
    id: row.id,
    lotCode: row.lot_code,
    qty: Number(row.qty),
    expiryDate: row.expiry_date,
  }));

  return { rows, error: null };
}
