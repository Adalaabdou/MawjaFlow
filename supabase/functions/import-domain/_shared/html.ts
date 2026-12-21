/**
 * Turns a HTML page into the text a human would read.
 *
 * The script, style and comment blocks are removed, the tags become spaces and
 * the entities are decoded. The result is the only thing that ever reaches the
 * language model.
 */

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  hellip: '…',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  euro: '€',
  pound: '£',
  dollar: '$',
  times: '×',
  divide: '÷',
  frac12: '½',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  euml: 'ë',
  agrave: 'à',
  acirc: 'â',
  auml: 'ä',
  ccedil: 'ç',
  icirc: 'î',
  iuml: 'ï',
  ocirc: 'ô',
  ouml: 'ö',
  ugrave: 'ù',
  uacute: 'ú',
  uuml: 'ü',
  yacute: 'ý',
  ntilde: 'ñ',
  szlig: 'ß',
  aring: 'å',
  oslash: 'ø',
  aelig: 'æ',
  oelig: 'œ',
};

/** Decodes the HTML entities of a text. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const isHex = entity[1] === 'x' || entity[1] === 'X';
      const code = Number.parseInt(isHex ? entity.slice(2) : entity.slice(1), isHex ? 16 : 10);

      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) {
        return match;
      }

      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }

    const decoded = ENTITIES[entity.toLowerCase()];

    return decoded ?? match;
  });
}

/** Removes the parts of a page that are not visible text. */
export function htmlToText(html: string): string {
  const withoutBlocks = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, ' ');

  const withoutTags = withoutBlocks.replace(/<[^>]*>/g, ' ');

  const text = decodeEntities(withoutTags)
    // The tags became spaces, so a space can be left in front of a punctuation.
    .replace(/\s+([,.;:!?%)\]}])/g, '$1')
    .replace(/([(\[{])\s+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

/** Extracts the links of a page. */
export function extractLinks(html: string, baseUrl: string): string[] {
  const links: string[] = [];
  const pattern = /<a\b[^>]*\shref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi;

  for (const match of html.matchAll(pattern)) {
    const href = match[2] ?? match[3] ?? match[4];

    if (
      !href ||
      href.startsWith('#') ||
      href.startsWith('javascript:') ||
      href.startsWith('mailto:')
    ) {
      continue;
    }

    try {
      const url = new URL(href, baseUrl);
      links.push(url.toString());
    } catch {
      // A link that cannot be resolved is ignored.
    }
  }

  return [...new Set(links)];
}

/** The title of a page, used when a product has no name. */
export function extractTitle(html: string): string | null {
  const match = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);

  if (!match) {
    return null;
  }

  const title = decodeEntities(match[1]).replace(/\s+/g, ' ').trim();

  return title === '' ? null : title;
}
