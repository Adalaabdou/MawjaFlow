/**
 * Turns a shop name into a URL friendly slug.
 *
 * Kept dependency free on purpose: it runs on every keystroke in the onboarding form.
 */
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

export function slugify(value: string): string {
  const lowered = value.toLowerCase().trim();

  let withoutAccents = '';
  for (const character of lowered) {
    withoutAccents += ACCENTS[character] ?? character;
  }

  return withoutAccents
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63);
}
