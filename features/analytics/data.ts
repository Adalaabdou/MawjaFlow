/**
 * The data of the analytics, ready for the computations.
 *
 * The screens read the rows of the database and hand them to the pure
 * computations: the same numbers are shown on every screen.
 */
import type {
  AnalyticsBatch,
  AnalyticsMovement,
  AnalyticsProduct,
  AnalyticsVariant,
} from './reports.ts';
import type { AnalyticsBatchRow, AnalyticsSaleRow } from './queries.ts';
import type { Catalogue } from '@/features/products/queries';

/** The label of a variant: the size, the colour and the key. */
export function variantLabel(
  size: string | null,
  colour: string | null,
  sku: string | null,
): string {
  const parts = [size, colour, sku].filter((part) => !!part);

  return parts.length > 0 ? parts.join(' · ') : '—';
}

/** Everything the computations need. */
export interface AnalyticsData {
  products: AnalyticsProduct[];
  variants: AnalyticsVariant[];
  movements: AnalyticsMovement[];
  batches: AnalyticsBatch[];
}

/** Turns the rows of the database into the input of the computations. */
export function toAnalyticsData(input: {
  catalogue: Catalogue;
  sales: AnalyticsSaleRow[];
  batches: AnalyticsBatchRow[];
}): AnalyticsData {
  const products: AnalyticsProduct[] = input.catalogue.products.map((product) => ({
    id: product.id,
    name: product.name,
    category: product.category,
  }));

  const variants: AnalyticsVariant[] = input.catalogue.variants.map((variant) => ({
    id: variant.id,
    productId: variant.product_id,
    sku: variant.sku ?? '',
    size: variant.size,
    colour: variant.colour,
    cost: variant.cost ?? 0,
    price: variant.price ?? 0,
  }));

  const movements: AnalyticsMovement[] = input.sales.map((sale) => ({
    id: sale.id,
    createdAt: sale.created_at,
    type: 'sell',
    variantId: sale.variant_id,
    batchId: sale.batch_id,
    qty: sale.qty,
  }));

  const batches: AnalyticsBatch[] = input.batches.map((batch) => ({
    id: batch.id,
    variantId: batch.variant_id,
    qty: batch.qty,
    lotCode: batch.lot_code,
    expiryDate: batch.expiry_date,
    lastMovementAt: batch.last_movement_at,
  }));

  return { products, variants, movements, batches };
}
