/**
 * Shopify: the catalogue is read from the public `/products.json` endpoint.
 *
 * No authentication and no API key: every store exposes this file.
 */
import { htmlToText } from '../html.ts';
import { parseCurrency, parsePrice } from '../price.ts';
import { assignVariantOptions } from '../variant-options.ts';
import type { NormalizedProduct, NormalizedVariant } from '../types.ts';

interface ShopifyImage {
  src?: unknown;
}

interface ShopifyVariant {
  id?: unknown;
  title?: unknown;
  option1?: unknown;
  option2?: unknown;
  option3?: unknown;
  sku?: unknown;
  price?: unknown;
  barcode?: unknown;
}

interface ShopifyProduct {
  id?: unknown;
  title?: unknown;
  handle?: unknown;
  body_html?: unknown;
  product_type?: unknown;
  tags?: unknown;
  vendor?: unknown;
  price?: unknown;
  images?: ShopifyImage[];
  variants?: ShopifyVariant[];
}

function asText(value: unknown, max = 300): string | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value).slice(0, max) : null;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();

  if (trimmed === '' || trimmed.length > max) {
    return null;
  }

  return trimmed;
}

/** Keeps only the URLs that can be stored. */
export function safeImageUrl(value: unknown): string | null {
  const text = asText(value, 2000);

  if (!text) {
    return null;
  }

  try {
    const url = new URL(text);

    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Turns the variants of a Shopify product into the common shape. */
export function parseShopifyVariants(
  variants: ShopifyVariant[] | undefined,
  fallbackPrice: unknown,
): NormalizedVariant[] {
  const list = variants ?? [];

  if (list.length === 0) {
    return [
      {
        source_id: null,
        sku: null,
        size: null,
        colour: null,
        price: parsePrice(fallbackPrice as string | null),
        cost: null,
        currency: parseCurrency(asText(fallbackPrice)),
        barcode: null,
      },
    ];
  }

  return list.map((variant) => {
    const options = assignVariantOptions(
      {},
      [variant.option1, variant.option2, variant.option3]
        .map((option) => asText(option, 120))
        .filter((option): option is string => option !== null),
    );

    const price = parsePrice(asText(variant.price));

    return {
      source_id: asText(variant.id, 200),
      sku: asText(variant.sku, 120),
      size: options.size,
      colour: options.colour,
      price: price ?? parsePrice(asText(fallbackPrice)),
      cost: null,
      currency: parseCurrency(asText(variant.price) ?? asText(fallbackPrice)),
      barcode: asText(variant.barcode, 120),
    };
  });
}

/** Turns the payload of `/products.json` into the common shape. */
export function parseShopifyProducts(payload: unknown, origin: string): NormalizedProduct[] {
  if (!payload || typeof payload !== 'object') {
    return [];
  }

  const products = (payload as { products?: unknown }).products;

  if (!Array.isArray(products)) {
    return [];
  }

  const result: NormalizedProduct[] = [];

  for (const raw of products as ShopifyProduct[]) {
    const name = asText(raw.title, 300);

    if (!name) {
      continue;
    }

    const handle = asText(raw.handle, 200);
    const tags = asText(raw.tags, 300);
    const firstTag = tags ? tags.split(',')[0].trim() : null;

    const image = Array.isArray(raw.images) ? raw.images[0]?.src : undefined;

    result.push({
      source_id: asText(raw.id, 200),
      name,
      category: asText(raw.product_type, 200) ?? firstTag ?? asText(raw.vendor, 200),
      description:
        typeof raw.body_html === 'string' ? htmlToText(raw.body_html).slice(0, 4000) : null,
      image_url: safeImageUrl(image),
      source_url: handle ? `${origin}/products/${handle}` : null,
      variants: parseShopifyVariants(raw.variants, raw.price),
      extraction: 'platform',
      needs_review: false,
      review_reasons: [],
    });
  }

  return result;
}
