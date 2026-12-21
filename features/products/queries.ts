/**
 * The catalogue of the business.
 *
 * Every query goes through the Supabase client of the app, so the Row Level
 * Security of the database decides what the user may read and write.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export interface ProductRow {
  id: string;
  business_id: string;
  name: string;
  category: string | null;
  description: string | null;
  image_url: string | null;
  source_domain: string | null;
  source_url: string | null;
  external_ref: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface VariantRow {
  id: string;
  business_id: string;
  product_id: string;
  sku: string | null;
  size: string | null;
  colour: string | null;
  cost: number | null;
  price: number | null;
  barcode: string | null;
}

export interface Catalogue {
  products: ProductRow[];
  variants: VariantRow[];
}

/** Reads the products of a business and their variants. */
export async function fetchCatalogue(
  client: SupabaseClient,
  businessId: string,
  options: { includeArchived?: boolean } = {},
): Promise<{ catalogue: Catalogue; error: string | null }> {
  let query = client
    .from('products')
    .select(
      'id, business_id, name, category, description, image_url, source_domain, source_url, external_ref, archived_at, created_at, updated_at',
    )
    .eq('business_id', businessId)
    .order('name', { ascending: true });

  if (!options.includeArchived) {
    query = query.is('archived_at', null);
  }

  const { data: productRows, error: productError } = await query;

  if (productError) {
    return { catalogue: { products: [], variants: [] }, error: productError.message };
  }

  const products = (productRows ?? []) as ProductRow[];

  if (products.length === 0) {
    return { catalogue: { products, variants: [] }, error: null };
  }

  const { data: variantRows, error: variantError } = await client
    .from('variants')
    .select('id, business_id, product_id, sku, size, colour, cost, price, barcode')
    .eq('business_id', businessId)
    .in(
      'product_id',
      products.map((product) => product.id),
    );

  if (variantError) {
    return { catalogue: { products, variants: [] }, error: variantError.message };
  }

  return { catalogue: { products, variants: (variantRows ?? []) as VariantRow[] }, error: null };
}

/**
 * Reads one product and its variants.
 *
 * The screen of a product does not need the whole catalogue of the business:
 * it reads the product it shows and its variants, nothing else. The archived
 * products are read too: a product can be archived and still be opened.
 */
export async function fetchProductWithVariants(
  client: SupabaseClient,
  businessId: string,
  productId: string,
): Promise<{ product: ProductRow | null; variants: VariantRow[]; error: string | null }> {
  const { data: productRow, error: productError } = await client
    .from('products')
    .select(
      'id, business_id, name, category, description, image_url, source_domain, source_url, external_ref, archived_at, created_at, updated_at',
    )
    .eq('business_id', businessId)
    .eq('id', productId)
    .maybeSingle();

  if (productError) {
    return { product: null, variants: [], error: productError.message };
  }

  const product = (productRow ?? null) as ProductRow | null;

  if (!product) {
    return { product: null, variants: [], error: null };
  }

  const { data: variantRows, error: variantError } = await client
    .from('variants')
    .select('id, business_id, product_id, sku, size, colour, cost, price, barcode')
    .eq('business_id', businessId)
    .eq('product_id', productId);

  if (variantError) {
    return { product, variants: [], error: variantError.message };
  }

  return { product, variants: (variantRows ?? []) as VariantRow[], error: null };
}

/** The values a product is written with. */
export interface ProductInput {
  name: string;
  category?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  sourceDomain?: string | null;
  sourceUrl?: string | null;
  externalRef?: string | null;
}

/** The values a variant is written with. */
export interface VariantInput {
  sku?: string | null;
  size?: string | null;
  colour?: string | null;
  cost?: number | null;
  price?: number | null;
  barcode?: string | null;
}

/** Creates a product with its variants. */
export async function createProduct(
  client: SupabaseClient,
  businessId: string,
  product: ProductInput,
  variants: VariantInput[],
): Promise<{ productId: string | null; error: string | null; code?: string }> {
  const { data, error } = await client
    .from('products')
    .insert({
      business_id: businessId,
      name: product.name,
      category: product.category ?? null,
      description: product.description ?? null,
      image_url: product.imageUrl ?? null,
      source_domain: product.sourceDomain ?? null,
      source_url: product.sourceUrl ?? null,
      external_ref: product.externalRef ?? null,
    })
    .select('id')
    .single();

  if (error || !data) {
    return { productId: null, error: error?.message ?? 'unknown', code: error?.code };
  }

  const productId = (data as { id: string }).id;

  if (variants.length === 0) {
    return { productId, error: null };
  }

  const { error: variantError } = await client.from('variants').insert(
    variants.map((variant) => ({
      business_id: businessId,
      product_id: productId,
      sku: variant.sku ?? null,
      size: variant.size ?? null,
      colour: variant.colour ?? null,
      cost: variant.cost ?? null,
      price: variant.price ?? null,
      barcode: variant.barcode ?? null,
    })),
  );

  if (variantError) {
    // The product is kept, but the variants are missing: the user can add them
    // again from the product screen.
    return { productId, error: variantError.message, code: variantError.code };
  }

  return { productId, error: null };
}

/** Updates the fields of a product. */
export async function updateProduct(
  client: SupabaseClient,
  productId: string,
  values: Partial<ProductInput>,
): Promise<{ error: string | null; code?: string }> {
  const payload: Record<string, unknown> = {};

  if (values.name !== undefined) {
    payload.name = values.name;
  }

  if (values.category !== undefined) {
    payload.category = values.category;
  }

  if (values.description !== undefined) {
    payload.description = values.description;
  }

  if (values.imageUrl !== undefined) {
    payload.image_url = values.imageUrl;
  }

  if (values.sourceDomain !== undefined) {
    payload.source_domain = values.sourceDomain;
  }

  if (values.sourceUrl !== undefined) {
    payload.source_url = values.sourceUrl;
  }

  if (values.externalRef !== undefined) {
    payload.external_ref = values.externalRef;
  }

  const { error } = await client.from('products').update(payload).eq('id', productId);

  return { error: error?.message ?? null, code: error?.code };
}

/** Creates, updates or removes the variants of a product. */
export async function saveVariants(
  client: SupabaseClient,
  businessId: string,
  productId: string,
  variants: (VariantInput & { id?: string })[],
): Promise<{ error: string | null; code?: string }> {
  const existing = variants.filter((variant) => variant.id);
  const created = variants.filter((variant) => !variant.id);

  for (const variant of existing) {
    const { error } = await client
      .from('variants')
      .update({
        sku: variant.sku ?? null,
        size: variant.size ?? null,
        colour: variant.colour ?? null,
        cost: variant.cost ?? null,
        price: variant.price ?? null,
        barcode: variant.barcode ?? null,
      })
      .eq('id', variant.id as string);

    if (error) {
      return { error: error.message, code: error.code };
    }
  }

  if (created.length > 0) {
    const { error } = await client.from('variants').insert(
      created.map((variant) => ({
        business_id: businessId,
        product_id: productId,
        sku: variant.sku ?? null,
        size: variant.size ?? null,
        colour: variant.colour ?? null,
        cost: variant.cost ?? null,
        price: variant.price ?? null,
        barcode: variant.barcode ?? null,
      })),
    );

    if (error) {
      return { error: error.message, code: error.code };
    }
  }

  return { error: null };
}

/** Removes the variants that are not in the list anymore. */
export async function deleteVariants(
  client: SupabaseClient,
  variantIds: string[],
): Promise<{ error: string | null; code?: string }> {
  if (variantIds.length === 0) {
    return { error: null };
  }

  const { error } = await client.from('variants').delete().in('id', variantIds);

  return { error: error?.message ?? null, code: error?.code };
}

/** Archives a product, or puts it back into the catalogue. */
export async function setArchived(
  client: SupabaseClient,
  productId: string,
  archived: boolean,
): Promise<{ error: string | null; code?: string }> {
  const { error } = await client
    .from('products')
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq('id', productId);

  return { error: error?.message ?? null, code: error?.code };
}

/**
 * Deletes a product.
 *
 * A product that has a stock history cannot be deleted: the database refuses
 * it and the product has to be archived instead.
 */
export async function deleteProduct(
  client: SupabaseClient,
  productId: string,
): Promise<{ error: string | null; code?: string }> {
  const { error } = await client.from('products').delete().eq('id', productId);

  return { error: error?.message ?? null, code: error?.code };
}
