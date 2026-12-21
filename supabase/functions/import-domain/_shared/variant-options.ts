/**
 * Finds the size and the colour of a variant.
 *
 * Shopify only gives the values of the options ("1L / Blue"), WooCommerce gives
 * the name of the attribute ("Size"). This module puts them back together.
 */

/** The colours a shop uses most often, in English and in French. */
const COLOUR_WORDS = [
  'black',
  'white',
  'red',
  'blue',
  'green',
  'yellow',
  'orange',
  'purple',
  'pink',
  'brown',
  'grey',
  'gray',
  'beige',
  'navy',
  'gold',
  'silver',
  'noir',
  'blanc',
  'rouge',
  'bleu',
  'vert',
  'jaune',
  'orange',
  'violet',
  'rose',
  'marron',
  'gris',
  'beige',
  'kaki',
];

/** The sizes a shop uses most often. */
const SIZE_PATTERN =
  /^(?:xxs|xs|s|m|l|xl|xxl|xxxl|\d+(?:\.\d+)?)\s*(?:mm|cm|m|ml|l|g|kg|oz|lb|cl)?$|^(?:one size|taille unique|unique)$/i;

export interface VariantOptions {
  size: string | null;
  colour: string | null;
}

function looksLikeColour(value: string): boolean {
  const normalized = value.trim().toLowerCase();

  return COLOUR_WORDS.some((word) => normalized === word || normalized.includes(word));
}

function looksLikeSize(value: string): boolean {
  return SIZE_PATTERN.test(value.trim());
}

/**
 * Assigns the free values of a variant to a size and a colour.
 *
 * The names of the attributes are used first: when an attribute is called
 * "Size" or "Couleur" the value goes straight to the right field.
 */
export function assignVariantOptions(
  named: Record<string, string | null | undefined>,
  values: string[] = [],
): VariantOptions {
  let size: string | null = null;
  let colour: string | null = null;

  const consider = (name: string | null | undefined, value: string | null | undefined) => {
    if (!value) {
      return;
    }

    const label = (name ?? '').toLowerCase();

    if (size === null && /(size|taille|dimension|volume|poids|weight)/.test(label)) {
      size = value;
      return;
    }

    if (colour === null && /(colou?r|couleur|coloris)/.test(label)) {
      colour = value;
      return;
    }

    if (size === null && looksLikeSize(value)) {
      size = value;
      return;
    }

    if (colour === null && looksLikeColour(value)) {
      colour = value;
    }
  };

  for (const [name, value] of Object.entries(named)) {
    consider(name, value);
  }

  for (const value of values) {
    consider(null, value);
  }

  return { size, colour };
}
