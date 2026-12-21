/**
 * sitemap.xml: the list of the pages of a site.
 *
 * A sitemap index lists other sitemaps, a plain sitemap lists the pages.
 */
export function parseSitemap(xml: string): { pages: string[]; sitemaps: string[] } {
  const locations = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((match) =>
    match[1].trim(),
  );

  const isIndex = /<sitemapindex[\s>]/i.test(xml);

  if (isIndex) {
    return { pages: [], sitemaps: locations };
  }

  return { pages: locations, sitemaps: [] };
}

/** True when the URL of a sitemap looks like a product page. */
export function looksLikeProductUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.toLowerCase();

    return (
      path.includes('/product') ||
      path.includes('/shop/') ||
      path.includes('/item/') ||
      path.includes('/boutique/') ||
      path.includes('/catalog/') ||
      path.includes('/catalogue/') ||
      path.includes('/collections/') ||
      path.includes('/p/')
    );
  } catch {
    return false;
  }
}
