/**
 * schema.org: the products of a page are read from the JSON-LD blocks.
 *
 * Many shops put a `Product` object in a `<script type="application/ld+json">`
 * block. The object can be alone, in an array or inside an `@graph`.
 */
import { htmlToText } from '../html.ts';
import { parseCurrency, parsePrice } from '../price.ts';
import { assignVariantOptions } from '../variant-options.ts';
import type { NormalizedProduct } from '../types.ts';
import { safeImageUrl } from './shopify.ts';

function asText(value: unknown, max = 300): string | null {
  if (typeof value === 'number') {
    return String(value).slice(0, max);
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

/** True when the node describes a product. */
function isProductNode(node: Record<string, unknown>): boolean {
  const type = node['@type'];

  if (typeof type === 'string') {
    return type.toLowerCase() === 'product';
  }

  if (Array.isArray(type)) {
    return type.some((entry) => typeof entry === 'string' && entry.toLowerCase() === 'product');
  }

  return false;
}

/** Collects every product node of a JSON-LD document. */
export function collectProductNodes(
  value: unknown,
  found: Record<string, unknown>[] = [],
): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    for (const entry of value) {
      collectProductNodes(entry, found);
    }

    return found;
  }

  if (!value || typeof value !== 'object') {
    return found;
  }

  const node = value as Record<string, unknown>;

  if (isProductNode(node)) {
    found.push(node);
    return found;
  }

  if (node['@graph']) {
    collectProductNodes(node['@graph'], found);
  }

  // A product can be nested in a mainEntity, an itemListElement or an offers list.
  for (const key of ['mainEntity', 'itemListElement', 'hasPart', 'subjectOf']) {
    if (node[key]) {
      collectProductNodes(node[key], found);
    }
  }

  return found;
}

/** The JSON-LD blocks of a page. */
export function extractJsonLdBlocks(html: string): unknown[] {
  const blocks: unknown[] = [];
  const pattern =
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

  for (const match of html.matchAll(pattern)) {
    const raw = match[1].trim();

    if (raw === '') {
      continue;
    }

    try {
      blocks.push(JSON.parse(raw));
    } catch {
      // A block that is not valid JSON is ignored, a shop can have several of
      // them and only one of them has to be usable.
    }
  }

  return blocks;
}

function firstImage(node: Record<string, unknown>): string | null {
  const image = node.image ?? node.logo;

  if (typeof image === 'string') {
    return safeImageUrl(image);
  }

  if (Array.isArray(image)) {
    for (const entry of image) {
      const url = firstImage({ image: entry });

      if (url) {
        return url;
      }
    }

    return null;
  }

  if (image && typeof image === 'object') {
    return safeImageUrl((image as { url?: unknown }).url);
  }

  return null;
}

function firstOffer(node: Record<string, unknown>): Record<string, unknown> | null {
  const offers = node.offers;

  if (Array.isArray(offers)) {
    for (const entry of offers) {
      if (entry && typeof entry === 'object') {
        return entry as Record<string, unknown>;
      }
    }

    return null;
  }

  if (offers && typeof offers === 'object') {
    return offers as Record<string, unknown>;
  }

  return null;
}

/** Turns a JSON-LD product node into the common shape. */
export function parseJsonLdProduct(
  node: Record<string, unknown>,
  pageUrl: string | null,
): NormalizedProduct | null {
  const name = asText(node.name, 300);

  if (!name) {
    return null;
  }

  const offer = firstOffer(node);
  const priceText =
    asText(offer?.price, 60) ?? asText(offer?.lowPrice, 60) ?? asText(offer?.highPrice, 60);
  const price = parsePrice(priceText);
  const currency = parseCurrency(priceText) ?? asText(offer?.priceCurrency, 10);

  const named: Record<string, string | null> = {
    size: asText(node.size, 120),
    colour: asText(node.color, 120) ?? asText(node.colour, 120),
  };

  if (Array.isArray(node.additionalProperty)) {
    for (const entry of node.additionalProperty) {
      if (!entry || typeof entry !== 'object') {
        continue;
      }

      const property = entry as { name?: unknown; value?: unknown };
      const propertyName = asText(property.name, 80);
      const propertyValue = asText(property.value, 120);

      if (propertyName && propertyValue) {
        named[propertyName] = propertyValue;
      }
    }
  }

  const options = assignVariantOptions(named);

  const brand = node.brand;
  const brandName =
    typeof brand === 'string'
      ? brand
      : brand && typeof brand === 'object'
        ? asText((brand as { name?: unknown }).name, 200)
        : null;

  const category = Array.isArray(node.category)
    ? asText(node.category[0], 200)
    : asText(node.category, 200);

  const reviewReasons: string[] = [];

  if (price === null) {
    reviewReasons.push('no_price');
  }

  // The address of the page comes from the product, then from the offer, and
  // the address of the page itself is the last resort.
  const sourceUrl =
    safeImageUrl(node.url) ?? safeImageUrl(offer?.url) ?? (pageUrl ? safeImageUrl(pageUrl) : null);

  return {
    source_id: asText(node.sku, 200) ?? asText(node.mpn, 200) ?? asText(node.productID, 200),
    name,
    // The brand is the category of last resort: a shop without a category
    // still shows something useful.
    category: category ?? brandName,
    description:
      typeof node.description === 'string' ? htmlToText(node.description).slice(0, 4000) : null,
    image_url: firstImage(node),
    source_url: sourceUrl,
    variants: [
      {
        source_id: asText(node.sku, 200),
        sku: asText(node.sku, 120) ?? asText(node.gtin13, 120) ?? asText(node.mpn, 120),
        size: options.size,
        colour: options.colour,
        price,
        cost: null,
        currency,
        barcode: asText(node.gtin13, 120),
      },
    ],
    extraction: 'platform',
    needs_review: reviewReasons.length > 0,
    review_reasons: reviewReasons,
  };
}

/** Reads every product of a page from its JSON-LD blocks. */
export function extractJsonLdProducts(
  html: string,
  pageUrl: string | null = null,
): NormalizedProduct[] {
  const nodes: Record<string, unknown>[] = [];

  for (const block of extractJsonLdBlocks(html)) {
    collectProductNodes(block, nodes);
  }

  const products: NormalizedProduct[] = [];

  for (const node of nodes) {
    const product = parseJsonLdProduct(node, pageUrl);

    if (product) {
      products.push(product);
    }
  }

  return products;
}
