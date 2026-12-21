/**
 * Finds the products of the shop that already exist in the catalogue.
 *
 * The SKU comes first: the same SKU is the same product. The name is the second
 * way, and the name is compared without its accents, its punctuation and its
 * case, so "Huile d'olive 1L" and "huile dhuile 1l" are the same product.
 */

/** The accent map, the same one as the slug of a business. */
const ACCENTS: Record<string, string> = {
  à: 'a',
  â: 'a',
  ä: 'a',
  é: 'e',
  è: 'e',
  ê: 'e',
  ë: 'e',
  î: 'i',
  ï: 'i',
  ô: 'o',
  ö: 'o',
  ù: 'u',
  û: 'u',
  ü: 'u',
  ç: 'c',
  ñ: 'n',
};

/** The name of a product, ready to be compared. */
export function normalizeProductName(name: string): string {
  let withoutAccents = '';

  for (const character of name.toLowerCase().trim()) {
    withoutAccents += ACCENTS[character] ?? character;
  }

  return withoutAccents
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The SKU of a variant, ready to be compared. */
export function normalizeSku(sku: string): string {
  return sku.trim().toLowerCase();
}

export interface MatchableProduct {
  id: string;
  name: string;
}

export interface MatchableVariant {
  id: string;
  product_id: string;
  sku: string | null;
}

export type MatchKind = 'sku' | 'name';

export interface ProductMatch {
  kind: MatchKind;
  /** The product of the catalogue that already exists. */
  productId: string;
  /** The variant that has the same SKU, when the match is a SKU. */
  variantId: string | null;
}

/**
 * Finds, for every imported product, the product of the catalogue it duplicates.
 *
 * The SKU is looked at first, then the name. The first match wins.
 */
export function matchImportedProducts(
  imported: { name: string; skus: string[] }[],
  existingProducts: MatchableProduct[],
  existingVariants: MatchableVariant[],
): (ProductMatch | null)[] {
  const productsByName = new Map<string, MatchableProduct>();

  for (const product of existingProducts) {
    const key = normalizeProductName(product.name);

    if (!productsByName.has(key)) {
      productsByName.set(key, product);
    }
  }

  const variantsBySku = new Map<string, MatchableVariant>();

  for (const variant of existingVariants) {
    if (!variant.sku) {
      continue;
    }

    const key = normalizeSku(variant.sku);

    if (!variantsBySku.has(key)) {
      variantsBySku.set(key, variant);
    }
  }

  return imported.map((entry) => {
    for (const sku of entry.skus) {
      const variant = variantsBySku.get(normalizeSku(sku));

      if (variant) {
        return {
          kind: 'sku' as MatchKind,
          productId: variant.product_id,
          variantId: variant.id,
        };
      }
    }

    const existing = productsByName.get(normalizeProductName(entry.name));

    if (existing) {
      return { kind: 'name' as MatchKind, productId: existing.id, variantId: null };
    }

    return null;
  });
}
