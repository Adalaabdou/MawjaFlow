/**
 * The stickers of the business and the stock they are attached to.
 *
 * Every query goes through the Supabase client of the app, so the Row Level
 * Security of the database decides what the user may read and write.
 *
 * The identifier of a sticker (its UID) is unique in the world: a sticker
 * belongs to one business only. The database refuses a second business that
 * tries to use it, which is why the identifier is reserved **before** the
 * sticker is written.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export interface TagRow {
  id: string;
  business_id: string;
  uid: string;
  short_id: string;
  tag_url: string | null;
  variant_id: string | null;
  batch_id: string | null;
  status: 'empty' | 'assigned' | 'retired';
  written_at: string | null;
  locked_at: string | null;
  created_at: string;
  updated_at: string;
}

const TAG_COLUMNS =
  'id, business_id, uid, short_id, tag_url, variant_id, batch_id, status, written_at, locked_at, created_at, updated_at';

/**
 * Reads the sticker of this identifier.
 *
 * The identifier is looked up with its two forms: with the colons of the
 * database and without. A sticker of another business is simply not visible:
 * Row Level Security hides it, and the reservation below is what refuses it.
 */
export async function findTagByUid(
  client: SupabaseClient,
  uid: string,
): Promise<{ tag: TagRow | null; error: string | null }> {
  const forms = uid.includes(':') ? [uid, uid.replace(/:/g, '')] : [uid];

  const { data, error } = await client.from('tags').select(TAG_COLUMNS).in('uid', forms).limit(1);

  if (error) {
    return { tag: null, error: error.message };
  }

  return { tag: (data?.[0] as TagRow | undefined) ?? null, error: null };
}

/**
 * Reserves the identifier of a sticker.
 *
 * The reservation happens before the write: a sticker that is already used by
 * another business is refused here, before anything is written on it.
 */
export async function reserveTag(
  client: SupabaseClient,
  businessId: string,
  values: { uid: string; shortId: string; tagUrl: string },
): Promise<{ tagId: string | null; error: string | null; code: string | null }> {
  const { data, error } = await client
    .from('tags')
    .insert({
      business_id: businessId,
      uid: values.uid,
      short_id: values.shortId,
      tag_url: values.tagUrl,
      status: 'empty',
    })
    .select('id')
    .single();

  if (error || !data) {
    return { tagId: null, error: error?.message ?? 'unknown', code: error?.code ?? null };
  }

  return { tagId: (data as { id: string }).id, error: null, code: null };
}

/** Removes a reservation that was not used, after a failed write. */
export async function releaseTag(client: SupabaseClient, tagId: string): Promise<void> {
  await client.from('tags').delete().eq('id', tagId);
}

/** Links the sticker to a variant and to a batch. */
export async function assignTag(
  client: SupabaseClient,
  tagId: string,
  values: { variantId: string; batchId: string; tagUrl: string },
): Promise<{ error: string | null; code: string | null }> {
  const { error } = await client
    .from('tags')
    .update({
      variant_id: values.variantId,
      batch_id: values.batchId,
      tag_url: values.tagUrl,
      status: 'assigned',
      written_at: new Date().toISOString(),
    })
    .eq('id', tagId);

  return { error: error?.message ?? null, code: error?.code ?? null };
}

/**
 * Locks a sticker, or takes the lock off.
 *
 * The lock of the database is the decision of the user: the app never writes
 * over a locked sticker. The physical lock of the tag, when the phone was able
 * to do it, cannot be taken off.
 */
export async function setTagLock(
  client: SupabaseClient,
  tagId: string,
  locked: boolean,
): Promise<{ error: string | null; code: string | null }> {
  const { error } = await client
    .from('tags')
    .update({ locked_at: locked ? new Date().toISOString() : null })
    .eq('id', tagId);

  return { error: error?.message ?? null, code: error?.code ?? null };
}

/** The batch of this lot, or a new one. */
export async function findOrCreateBatch(
  client: SupabaseClient,
  businessId: string,
  values: { variantId: string; lotCode: string | null; expiryDate: string | null },
): Promise<{ batchId: string | null; error: string | null; code: string | null }> {
  let query = client
    .from('batches')
    .select('id')
    .eq('business_id', businessId)
    .eq('variant_id', values.variantId)
    .limit(1);

  query = values.lotCode ? query.eq('lot_code', values.lotCode) : query.is('lot_code', null);

  query = values.expiryDate
    ? query.eq('expiry_date', values.expiryDate)
    : query.is('expiry_date', null);

  const { data, error } = await query;

  if (error) {
    return { batchId: null, error: error.message, code: error.code };
  }

  if (data && data.length > 0) {
    return { batchId: (data[0] as { id: string }).id, error: null, code: null };
  }

  // The quantity of a batch is always the sum of its movements: a new batch
  // starts at zero and the reception movement below gives it its quantity.
  const { data: created, error: insertError } = await client
    .from('batches')
    .insert({
      business_id: businessId,
      variant_id: values.variantId,
      lot_code: values.lotCode,
      expiry_date: values.expiryDate,
      qty: 0,
    })
    .select('id')
    .single();

  if (insertError || !created) {
    return {
      batchId: null,
      error: insertError?.message ?? 'unknown',
      code: insertError?.code ?? null,
    };
  }

  return { batchId: (created as { id: string }).id, error: null, code: null };
}

/**
 * Records a reception of stock.
 *
 * The movement log is the source of truth of the quantity: this movement is
 * what gives its quantity to the batch.
 */
export async function recordReceive(
  client: SupabaseClient,
  values: {
    businessId: string;
    variantId: string;
    batchId: string;
    qty: number;
    userId: string;
    note: string | null;
  },
): Promise<{ error: string | null; code: string | null }> {
  const { error } = await client.from('stock_movements').insert({
    business_id: values.businessId,
    variant_id: values.variantId,
    batch_id: values.batchId,
    type: 'receive',
    qty: values.qty,
    user_id: values.userId,
    note: values.note,
  });

  return { error: error?.message ?? null, code: error?.code ?? null };
}

/** The batch a sticker is linked to, with its lot and its quantity. */
export async function findBatch(
  client: SupabaseClient,
  businessId: string,
  batchId: string,
): Promise<{
  lot: string | null;
  expiry: string | null;
  qty: number | null;
  error: string | null;
}> {
  const { data, error } = await client
    .from('batches')
    .select('lot_code, expiry_date, qty')
    .eq('business_id', businessId)
    .eq('id', batchId)
    .limit(1);

  if (error) {
    return { lot: null, expiry: null, qty: null, error: error.message };
  }

  const batch = data?.[0] as
    { lot_code: string | null; expiry_date: string | null; qty: number } | undefined;

  return {
    lot: batch?.lot_code ?? null,
    expiry: batch?.expiry_date ?? null,
    qty: batch?.qty ?? null,
    error: null,
  };
}

/**
 * The default variant of a product, created when the product has none.
 *
 * A sticker always points at a variant: a product without one gets a variant
 * without a size and without a colour, so the flow never gets stuck.
 */
export async function ensureDefaultVariant(
  client: SupabaseClient,
  businessId: string,
  product: { id: string; name: string },
): Promise<{ variantId: string | null; error: string | null }> {
  const base =
    product.name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'PRODUCT';

  let sku = `${base}-DEF`;

  // The SKU is unique inside the business: a second default variant gets a
  // number at the end.
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    const { data, error } = await client
      .from('variants')
      .select('id')
      .eq('business_id', businessId)
      .eq('sku', sku)
      .limit(1);

    if (error) {
      return { variantId: null, error: error.message };
    }

    if (!data || data.length === 0) {
      const { data: created, error: insertError } = await client
        .from('variants')
        .insert({ business_id: businessId, product_id: product.id, sku })
        .select('id')
        .single();

      if (insertError || !created) {
        return { variantId: null, error: insertError?.message ?? 'unknown' };
      }

      return { variantId: (created as { id: string }).id, error: null };
    }

    sku = `${base}-DEF-${attempt + 1}`;
  }

  return { variantId: null, error: 'sku_conflict' };
}
