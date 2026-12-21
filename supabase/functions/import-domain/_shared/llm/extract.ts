/**
 * Turns the answer of the language model into products.
 *
 * The answer is untrusted: it is validated against a strict schema, and a
 * product that does not match the schema is dropped instead of being saved.
 * Every product that comes from a model is flagged for a human check.
 */
import {
  llmExtractionSchema,
  llmProductSchema,
  REVIEW_REASONS,
  type LlmProduct,
  type NormalizedProduct,
} from '../types.ts';
import type { LlmExtractionRequest, LlmProvider } from './provider.ts';

export interface ExtractionResult {
  products: NormalizedProduct[];
  /** How many products of the answer were refused by the schema. */
  rejected: number;
}

/** Validates the answer of the model and turns it into products. */
export function normalizeLlmAnswer(answer: unknown): ExtractionResult {
  const envelope = llmExtractionSchema.safeParse(answer);

  if (!envelope.success) {
    return { products: [], rejected: 0 };
  }

  const products: NormalizedProduct[] = [];
  let rejected = 0;

  for (const entry of envelope.data.products) {
    const product = llmProductSchema.safeParse(entry);

    if (!product.success) {
      rejected += 1;
      continue;
    }

    products.push(toNormalizedProduct(product.data));
  }

  return { products, rejected };
}

/** Asks the model for the products of a text. */
export async function extractProductsWithLlm(
  provider: LlmProvider,
  request: LlmExtractionRequest,
): Promise<ExtractionResult> {
  const answer = await provider.extract(request);

  return normalizeLlmAnswer(answer);
}

/** The common shape of a product extracted by a model. */
function toNormalizedProduct(product: LlmProduct): NormalizedProduct {
  const reviewReasons: string[] = [REVIEW_REASONS.aiExtracted];

  if (product.price === null) {
    reviewReasons.push(REVIEW_REASONS.noPrice);
  }

  return {
    source_id: null,
    name: product.name.trim(),
    category: product.category?.trim() || null,
    description: product.description?.trim() || null,
    image_url: null,
    source_url: null,
    variants: [
      {
        source_id: null,
        sku: product.sku?.trim() || null,
        size: product.size?.trim() || null,
        colour: product.colour?.trim() || null,
        price: product.price,
        cost: null,
        currency: product.currency?.trim().toUpperCase() || null,
        barcode: null,
      },
    ],
    extraction: 'llm',
    needs_review: true,
    review_reasons: reviewReasons,
  };
}
