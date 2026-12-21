/**
 * The shape of an import.
 *
 * Everything the function returns is described here, and the language model
 * output is validated against these schemas before it can reach the app.
 */
import { z } from 'zod';

/** The platform that answered, used to tell the user what happened. */
export const platformSchema = z.enum(['shopify', 'woocommerce', 'jsonld', 'llm', 'unknown']);

export const normalizedVariantSchema = z.object({
  source_id: z.string().max(200).nullable(),
  sku: z.string().max(120).nullable(),
  size: z.string().max(120).nullable(),
  colour: z.string().max(120).nullable(),
  price: z.number().nonnegative().nullable(),
  cost: z.number().nonnegative().nullable(),
  currency: z.string().max(10).nullable(),
  barcode: z.string().max(120).nullable(),
});

export const normalizedProductSchema = z.object({
  source_id: z.string().max(200).nullable(),
  name: z.string().min(1).max(300),
  category: z.string().max(200).nullable(),
  description: z.string().max(4000).nullable(),
  image_url: z.string().url().max(2000).nullable(),
  source_url: z.string().url().max(2000).nullable(),
  variants: z.array(normalizedVariantSchema).max(50),
  /** `platform` when the site was parsed, `llm` when a model extracted it. */
  extraction: z.enum(['platform', 'llm']),
  /** The product has to be checked by a human before it is saved. */
  needs_review: z.boolean(),
  /** Why the product has to be checked: `currency_mismatch`, `several_options`… */
  review_reasons: z.array(z.string().max(120)).max(10),
});

export const normalizedImportSchema = z.object({
  platform: platformSchema,
  products: z.array(normalizedProductSchema),
  pages_fetched: z.number().int().nonnegative(),
  /** True when the product limit stopped the import. */
  truncated: z.boolean(),
});

export type Platform = z.infer<typeof platformSchema>;
export type NormalizedVariant = z.infer<typeof normalizedVariantSchema>;
export type NormalizedProduct = z.infer<typeof normalizedProductSchema>;
export type NormalizedImport = z.infer<typeof normalizedImportSchema>;

/**
 * The strict schema of a product extracted by the language model.
 *
 * Unknown keys are refused: the model may not invent fields.
 */
export const llmProductSchema = z.strictObject({
  name: z.string().min(1).max(300),
  category: z.string().max(200).nullable().default(null),
  description: z.string().max(2000).nullable().default(null),
  sku: z.string().max(120).nullable().default(null),
  size: z.string().max(120).nullable().default(null),
  colour: z.string().max(120).nullable().default(null),
  price: z.number().nonnegative().nullable().default(null),
  currency: z.string().max(10).nullable().default(null),
});

/** The envelope of the answer of the language model. */
export const llmExtractionSchema = z.strictObject({
  products: z.array(z.unknown()).max(200),
});

export type LlmProduct = z.infer<typeof llmProductSchema>;

/** The reasons a product can be flagged for a human check. */
export const REVIEW_REASONS = {
  /** The model extracted it, a human has to confirm it. */
  aiExtracted: 'ai_extracted',
  /** The price of the site is not in the currency of the business. */
  currencyMismatch: 'currency_mismatch',
  /** The site has several options, the variants have to be completed by hand. */
  severalOptions: 'several_options',
  /** The site gave no price. */
  noPrice: 'no_price',
} as const;
