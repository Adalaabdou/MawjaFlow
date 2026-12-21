/**
 * The types of the import.
 *
 * They mirror the schema of the Edge Function (`_shared/types.ts`). The app
 * cannot import the files of the function: they run on Deno and zod is not
 * part of the bundle of the app.
 */

export interface ImportedVariant {
  source_id: string | null;
  sku: string | null;
  size: string | null;
  colour: string | null;
  price: number | null;
  cost: number | null;
  currency: string | null;
  barcode: string | null;
}

export interface ImportedProduct {
  source_id: string | null;
  name: string;
  category: string | null;
  description: string | null;
  image_url: string | null;
  source_url: string | null;
  variants: ImportedVariant[];
  extraction: 'platform' | 'llm';
  needs_review: boolean;
  review_reasons: string[];
}

export type ImportPlatform = 'shopify' | 'woocommerce' | 'jsonld' | 'llm' | 'unknown';

export interface ImportResult {
  job_id: string;
  business: { id: string; name: string };
  platform: ImportPlatform;
  products: ImportedProduct[];
  pages_fetched: number;
  truncated: boolean;
  warnings: string[];
}

export type ImportStage = 'detecting' | 'fetching' | 'normalizing' | 'done' | 'failed';

export interface ImportJob {
  id: string;
  business_id: string;
  domain: string;
  platform: string | null;
  stage: ImportStage;
  status: 'running' | 'done' | 'failed';
  products_found: number;
  products_saved: number;
  error_code: string | null;
  created_at: string;
}

/** What the user does with a product of the import. */
export type ImportAction = 'skip' | 'merge' | 'keep';

/** A product of the import, with the decision of the user. */
export interface ReviewProduct extends ImportedProduct {
  /** A local id, the rows of the review list are not the ones of the database. */
  key: string;
  action: ImportAction;
  /** The product of the catalogue the merge writes into. */
  mergeProductId: string | null;
  selected: boolean;
}
