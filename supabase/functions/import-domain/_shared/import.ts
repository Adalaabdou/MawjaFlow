/**
 * The import itself.
 *
 * The strategies are tried in this order and the first one that returns
 * products wins:
 *
 *   a. Shopify      /products.json
 *   b. WooCommerce  /wp-json/wc/store/v1/products
 *   c. sitemap.xml  -> the product pages -> the schema.org JSON-LD of the page
 *   d. fallback     the text of the pages -> a language model
 *
 * Every request goes through the robots.txt of the site and through the SSRF
 * guard, and the whole import is bounded in time, in pages and in products.
 */
import { extractLinks, htmlToText } from './html.ts';
import { HttpError, safeFetch, type SafeFetchOptions, type SafeResponse } from './http.ts';
import { extractProductsWithLlm } from './llm/extract.ts';
import type { LlmProvider } from './llm/provider.ts';
import { extractJsonLdProducts } from './platforms/jsonld.ts';
import { parseShopifyProducts } from './platforms/shopify.ts';
import { looksLikeProductUrl, parseSitemap } from './platforms/sitemap.ts';
import { parseWooCommerceProducts } from './platforms/woocommerce.ts';
import { isPathAllowed, parseRobots, type RobotsRules } from './robots.ts';
import { originOf, type HostResolver } from './ssrf.ts';
import { REVIEW_REASONS, type NormalizedProduct, type Platform } from './types.ts';

export type ImportStage = 'detecting' | 'fetching' | 'normalizing';

export interface ImportOptions {
  /** The site to import, for example "shop.example.com". */
  domain: string;
  /** The currency of the business, used to flag the prices of another currency. */
  businessCurrency: string;
  maxProducts?: number;
  maxPages?: number;
  /** How many pages are read for the language model fallback. */
  maxPagesForLlm?: number;
  /** The whole import must not run longer than this. */
  maxDurationMs?: number;
  userAgent?: string;
  timeoutMs?: number;
  throttleMs?: number;
  fetchImpl?: typeof fetch;
  resolver?: HostResolver;
  /** The model of the fallback, null when no provider is configured. */
  llmProvider?: LlmProvider | null;
  onStage?: (stage: ImportStage, detail?: string) => void;
}

export interface ImportOutcome {
  platform: Platform;
  products: NormalizedProduct[];
  pagesFetched: number;
  truncated: boolean;
  warnings: string[];
}

export const DEFAULT_MAX_PRODUCTS = 500;
export const DEFAULT_MAX_PAGES = 20;
export const DEFAULT_MAX_PAGES_FOR_LLM = 10;
export const DEFAULT_MAX_DURATION_MS = 100_000;

/** Raised when the import cannot go on. The code is translated by the app. */
export class ImportError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ImportError';
    this.code = code;
  }
}

/** The state shared by the strategies. */
class ImportRun {
  readonly options: Required<
    Pick<
      ImportOptions,
      'domain' | 'businessCurrency' | 'maxProducts' | 'maxPages' | 'maxPagesForLlm'
    >
  > &
    ImportOptions;

  readonly origin: string;
  readonly warnings: string[] = [];

  robots: RobotsRules = { allow: [], disallow: [], crawlDelayMs: null };
  pagesFetched = 0;
  startedAt = Date.now();
  deadline = Number.POSITIVE_INFINITY;

  constructor(options: ImportOptions) {
    this.options = {
      maxProducts: DEFAULT_MAX_PRODUCTS,
      maxPages: DEFAULT_MAX_PAGES,
      maxPagesForLlm: DEFAULT_MAX_PAGES_FOR_LLM,
      ...options,
    };

    this.origin = originOf(options.domain);
    this.deadline = this.startedAt + (options.maxDurationMs ?? DEFAULT_MAX_DURATION_MS);
  }

  get remainingMs(): number {
    return this.deadline - Date.now();
  }

  get expired(): boolean {
    return Date.now() >= this.deadline;
  }

  stage(name: ImportStage, detail?: string): void {
    this.options.onStage?.(name, detail);
  }

  /** Fetches a page when robots.txt allows it. */
  async fetchPage(url: string): Promise<SafeResponse> {
    const parsed = new URL(url);
    const path = `${parsed.pathname}${parsed.search}`;

    if (!isPathAllowed(this.robots, path)) {
      throw new HttpError('robots_denied', `robots.txt forbids ${path}`);
    }

    const fetchOptions: SafeFetchOptions = {
      fetchImpl: this.options.fetchImpl,
      resolver: this.options.resolver,
      userAgent: this.options.userAgent,
      timeoutMs: this.options.timeoutMs,
      throttleMs: this.options.throttleMs,
    };

    const response = await safeFetch(url, fetchOptions);

    this.pagesFetched += 1;

    return response;
  }

  /** Fetches a page and ignores the errors, for the pages that are optional. */
  async tryFetchPage(url: string): Promise<SafeResponse | null> {
    try {
      return await this.fetchPage(url);
    } catch (error) {
      if (error instanceof HttpError && error.code === 'robots_denied') {
        this.warnings.push('robots_denied');
      }

      return null;
    }
  }
}

/** Reads the robots.txt of the site. */
async function loadRobots(run: ImportRun): Promise<void> {
  const response = await run.tryFetchPage(`${run.origin}/robots.txt`);

  if (!response) {
    // A robots.txt that cannot be read does not block the import, but the
    // warning keeps the trace of it.
    run.warnings.push('robots_unreadable');
    return;
  }

  run.robots = parseRobots(response.text, run.options.userAgent ?? 'MawjaFlowBot');
}

/** Strategy a: the public JSON of a Shopify store. */
async function tryShopify(run: ImportRun): Promise<NormalizedProduct[] | null> {
  const products: NormalizedProduct[] = [];

  for (let page = 1; page <= run.options.maxPages; page += 1) {
    if (run.expired) {
      break;
    }

    const url = `${run.origin}/products.json?limit=250&page=${page}`;
    const response = await run.tryFetchPage(url);

    if (!response) {
      break;
    }

    let payload: unknown;

    try {
      payload = JSON.parse(response.text);
    } catch {
      break;
    }

    if (
      !payload ||
      typeof payload !== 'object' ||
      !Array.isArray((payload as { products?: unknown }).products)
    ) {
      return null;
    }

    const parsed = parseShopifyProducts(payload, run.origin);

    if (parsed.length === 0) {
      break;
    }

    products.push(...parsed);

    if (products.length >= run.options.maxProducts) {
      break;
    }
  }

  return products.length > 0 ? products.slice(0, run.options.maxProducts) : null;
}

/** Strategy b: the public Store API of a WooCommerce shop. */
async function tryWooCommerce(run: ImportRun): Promise<NormalizedProduct[] | null> {
  const products: NormalizedProduct[] = [];

  for (let page = 1; page <= run.options.maxPages; page += 1) {
    if (run.expired) {
      break;
    }

    const url = `${run.origin}/wp-json/wc/store/v1/products?per_page=100&page=${page}`;
    const response = await run.tryFetchPage(url);

    if (!response) {
      break;
    }

    let payload: unknown;

    try {
      payload = JSON.parse(response.text);
    } catch {
      break;
    }

    if (!Array.isArray(payload)) {
      return null;
    }

    const parsed = parseWooCommerceProducts(payload);

    if (parsed.length === 0) {
      break;
    }

    products.push(...parsed);

    if (products.length >= run.options.maxProducts) {
      break;
    }
  }

  return products.length > 0 ? products.slice(0, run.options.maxProducts) : null;
}

/** The product pages of the sitemap, or of the links of the home page. */
async function findCandidatePages(run: ImportRun): Promise<string[]> {
  const sitemap = await run.tryFetchPage(`${run.origin}/sitemap.xml`);

  if (sitemap) {
    const { pages, sitemaps } = parseSitemap(sitemap.text);

    if (sitemaps.length > 0) {
      // A sitemap index: the first sitemaps are read.
      const collected: string[] = [];

      for (const sitemapUrl of sitemaps.slice(0, 3)) {
        const child = await run.tryFetchPage(sitemapUrl);

        if (child) {
          collected.push(...parseSitemap(child.text).pages);
        }
      }

      const productPages = collected.filter(looksLikeProductUrl);

      if (productPages.length > 0) {
        return productPages;
      }

      if (collected.length > 0) {
        return collected;
      }
    }

    const productPages = pages.filter(looksLikeProductUrl);

    if (productPages.length > 0) {
      return productPages;
    }

    if (pages.length > 0) {
      return pages;
    }
  }

  const home = await run.tryFetchPage(`${run.origin}/`);

  if (!home) {
    return [];
  }

  const links = extractLinks(home.text, home.url).filter(looksLikeProductUrl);

  return [...new Set(links)];
}

/** Strategy c: the schema.org JSON-LD of the product pages. */
async function tryJsonLd(run: ImportRun): Promise<NormalizedProduct[] | null> {
  const pages = await findCandidatePages(run);
  const products: NormalizedProduct[] = [];

  for (const page of pages) {
    if (run.expired || products.length >= run.options.maxProducts) {
      break;
    }

    if (products.length > 0 && run.pagesFetched > run.options.maxPages) {
      break;
    }

    const response = await run.tryFetchPage(page);

    if (!response) {
      continue;
    }

    products.push(...extractJsonLdProducts(response.text, response.url));
  }

  return products.length > 0 ? products.slice(0, run.options.maxProducts) : null;
}

/** Strategy d: the text of the pages, read by a language model. */
async function tryLlm(run: ImportRun): Promise<NormalizedProduct[] | null> {
  const provider = run.options.llmProvider;

  if (!provider) {
    throw new ImportError(
      'llm_not_configured',
      'No language model provider is configured for the fallback import',
    );
  }

  const pages = await findCandidatePages(run);
  const texts: string[] = [];

  for (const page of pages.slice(0, run.options.maxPagesForLlm)) {
    if (run.expired) {
      break;
    }

    const response = await run.tryFetchPage(page);

    if (!response) {
      continue;
    }

    const text = htmlToText(response.text);

    if (text !== '') {
      texts.push(text.slice(0, 20_000));
    }
  }

  if (texts.length === 0) {
    return null;
  }

  const result = await extractProductsWithLlm(provider, {
    text: texts.join('\n\n').slice(0, 60_000),
    domain: run.options.domain,
    maxProducts: Math.min(run.options.maxProducts, 100),
  });

  return result.products.length > 0 ? result.products : null;
}

/** Flags the prices that are not in the currency of the business. */
function applyCurrencyCheck(
  products: NormalizedProduct[],
  businessCurrency: string,
): NormalizedProduct[] {
  const business = businessCurrency.toUpperCase();

  return products.map((product) => {
    const reasons = [...product.review_reasons];
    const hasOtherCurrency = product.variants.some(
      (variant) => variant.currency !== null && variant.currency.toUpperCase() !== business,
    );

    if (hasOtherCurrency && !reasons.includes(REVIEW_REASONS.currencyMismatch)) {
      reasons.push(REVIEW_REASONS.currencyMismatch);
    }

    return {
      ...product,
      needs_review: product.needs_review || reasons.length > 0,
      review_reasons: reasons,
    };
  });
}

/** Removes the products that are the same inside the import. */
function removeDuplicates(products: NormalizedProduct[]): NormalizedProduct[] {
  const seenSkus = new Set<string>();
  const seenNames = new Set<string>();
  const result: NormalizedProduct[] = [];

  for (const product of products) {
    const sku =
      product.variants
        .find((variant) => variant.sku)
        ?.sku?.trim()
        .toLowerCase() ?? null;
    const name = product.name.trim().toLowerCase();

    if (sku !== null && seenSkus.has(sku)) {
      continue;
    }

    if (name !== '' && seenNames.has(name)) {
      continue;
    }

    if (sku !== null) {
      seenSkus.add(sku);
    }

    if (name !== '') {
      seenNames.add(name);
    }

    result.push(product);
  }

  return result;
}

/** Runs the whole import. */
export async function runImport(options: ImportOptions): Promise<ImportOutcome> {
  const run = new ImportRun(options);

  run.stage('detecting');

  await loadRobots(run);

  run.stage('fetching');

  let platform: Platform = 'unknown';
  let products: NormalizedProduct[] | null = null;

  products = await tryShopify(run);

  if (products) {
    platform = 'shopify';
  } else {
    products = await tryWooCommerce(run);

    if (products) {
      platform = 'woocommerce';
    } else {
      products = await tryJsonLd(run);

      if (products) {
        platform = 'jsonld';
      } else {
        products = await tryLlm(run);
        platform = products ? 'llm' : 'unknown';
      }
    }
  }

  run.stage('normalizing');

  const found = products ?? [];
  const truncated = found.length >= run.options.maxProducts;
  const normalized = applyCurrencyCheck(removeDuplicates(found), run.options.businessCurrency);

  return {
    platform,
    products: normalized,
    pagesFetched: run.pagesFetched,
    truncated,
    warnings: [...new Set(run.warnings)],
  };
}
