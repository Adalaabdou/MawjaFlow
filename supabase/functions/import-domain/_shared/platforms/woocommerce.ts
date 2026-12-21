/**
 * WooCommerce: the catalogue is read from the public Store API.
 *
 * `/wp-json/wc/store/v1/products` needs no key and returns the products with
 * their price, their images and their attributes.
 */
import { htmlToText } from '../html.ts';
import { parseCurrency, parsePrice } from '../price.ts';
import { assignVariantOptions } from '../variant-options.ts';
import type { NormalizedProduct } from '../types.ts';
import { safeImageUrl } from './shopify.ts';

interface WooAttribute {
  name?: unknown;
  options?: unknown;
}

interface WooProduct {
  id?: unknown;
  name?: unknown;
  slug?: unknown;
  permalink?: unknown;
  description?: unknown;
  short_description?: unknown;
  sku?: unknown;
  price?: unknown;
  regular_price?: unknown;
  sale_price?: unknown;
  images?: { src?: unknown }[];
  categories?: { name?: unknown }[];
  attributes?: WooAttribute[];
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

/** Turns the payload of the Store API into the common shape. */
export function parseWooCommerceProducts(payload: unknown): NormalizedProduct[] {
  if (!Array.isArray(payload)) {
    return [];
  }

  const result: NormalizedProduct[] = [];

  for (const raw of payload as WooProduct[]) {
    const name = asText(raw.name, 300);

    if (!name) {
      continue;
    }

    const attributes: Record<string, string | null> = {};
    const reviewReasons: string[] = [];

    for (const attribute of raw.attributes ?? []) {
      const attributeName = asText(attribute.name, 80);
      const options = Array.isArray(attribute.options)
        ? attribute.options
            .map((option) => asText(option, 120))
            .filter((option): option is string => option !== null)
        : [];

      if (!attributeName || options.length === 0) {
        continue;
      }

      if (options.length > 1) {
        // Several values for one attribute: the variants cannot be rebuilt
        // without the variations of the store.
        reviewReasons.push('several_options');
        attributes[attributeName] = options.join(' / ');
        continue;
      }

      attributes[attributeName] = options[0];
    }

    const options = assignVariantOptions(attributes);
    const priceText = asText(raw.price) ?? asText(raw.sale_price) ?? asText(raw.regular_price);
    const price = parsePrice(priceText);

    if (price === null) {
      reviewReasons.push('no_price');
    }

    const image = Array.isArray(raw.images) ? raw.images[0]?.src : undefined;

    result.push({
      source_id: asText(raw.id, 200),
      name,
      category: Array.isArray(raw.categories) ? asText(raw.categories[0]?.name, 200) : null,
      description:
        typeof raw.short_description === 'string'
          ? htmlToText(raw.short_description).slice(0, 4000)
          : typeof raw.description === 'string'
            ? htmlToText(raw.description).slice(0, 4000)
            : null,
      image_url: safeImageUrl(image),
      source_url: safeImageUrl(raw.permalink),
      variants: [
        {
          source_id: asText(raw.id, 200),
          sku: asText(raw.sku, 120),
          size: options.size,
          colour: options.colour,
          price,
          cost: null,
          currency: parseCurrency(priceText),
          barcode: null,
        },
      ],
      extraction: 'platform',
      needs_review: reviewReasons.length > 0,
      review_reasons: [...new Set(reviewReasons)],
    });
  }

  return result;
}
