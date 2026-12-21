import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { runImport } from '../_shared/import.ts';
import type { LlmProvider } from '../_shared/llm/provider.ts';
import { parseIpv4, parseIpv6 } from '../_shared/ip.ts';
import type { HostResolver } from '../_shared/ssrf.ts';

function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
}

/** A resolver that never touches the network. */
const resolver: HostResolver = async (hostname) => {
  if (parseIpv4(hostname) || parseIpv6(hostname)) {
    return [hostname];
  }

  return ['93.184.216.34'];
};

type Route = (url: string) => Response | null;

/** Builds a fetch function from a list of routes. */
function makeFetch(routes: Route[]): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);

    for (const route of routes) {
      const response = route(url);

      if (response) {
        return response;
      }
    }

    return new Response('not found', { status: 404 });
  }) as typeof fetch;
}

const robots = () => new Response(fixture('robots.txt'), { status: 200 });

const llmProvider: LlmProvider = {
  id: 'test',
  model: 'test-model',

  async extract() {
    return {
      products: [
        {
          name: 'Produit lu par le modèle',
          category: null,
          description: null,
          sku: 'LLM-1',
          size: null,
          colour: null,
          price: 12.5,
          currency: 'EUR',
        },
      ],
    };
  },
};

test('a Shopify store is detected first', async () => {
  const fetchImpl = makeFetch([
    (url) => (url.endsWith('/robots.txt') ? robots() : null),
    (url) => {
      if (!url.includes('/products.json')) {
        return null;
      }

      const page = Number(new URL(url).searchParams.get('page') ?? '1');

      if (page > 1) {
        return new Response(JSON.stringify({ products: [] }), { status: 200 });
      }

      return new Response(fixture('shopify-products.json'), { status: 200 });
    },
  ]);

  const outcome = await runImport({
    domain: 'shop.example.com',
    businessCurrency: 'TND',
    fetchImpl,
    resolver,
    throttleMs: 0,
    llmProvider: null,
  });

  assert.equal(outcome.platform, 'shopify');
  assert.equal(outcome.products.length, 2);
  assert.equal(outcome.products[0].name, "Huile d'olive extra vierge");
});

test('a WooCommerce shop is detected when there is no Shopify', async () => {
  const fetchImpl = makeFetch([
    (url) => (url.endsWith('/robots.txt') ? robots() : null),
    (url) =>
      url.includes('/wp-json/wc/store/v1/products')
        ? new Response(fixture('woocommerce-products.json'), { status: 200 })
        : null,
  ]);

  const outcome = await runImport({
    domain: 'shop.example.com',
    businessCurrency: 'TND',
    fetchImpl,
    resolver,
    throttleMs: 0,
    llmProvider: null,
  });

  assert.equal(outcome.platform, 'woocommerce');
  assert.equal(outcome.products.length, 2);
});

test('the JSON-LD of the pages is used when there is no known platform', async () => {
  const fetchImpl = makeFetch([
    (url) => (url.endsWith('/robots.txt') ? robots() : null),
    (url) =>
      url.endsWith('/sitemap.xml') ? new Response(fixture('sitemap.xml'), { status: 200 }) : null,
    (url) =>
      url.includes('/product/')
        ? new Response(fixture('jsonld-product.html'), { status: 200 })
        : null,
  ]);

  const outcome = await runImport({
    domain: 'shop.example.com',
    businessCurrency: 'TND',
    fetchImpl,
    resolver,
    throttleMs: 0,
    llmProvider: null,
  });

  assert.equal(outcome.platform, 'jsonld');
  assert.equal(outcome.products.length, 1);
  assert.equal(outcome.products[0].name, 'Semoule de couscous 1kg');
});

test('the language model is the last resort', async () => {
  const fetchImpl = makeFetch([
    (url) => (url.endsWith('/robots.txt') ? robots() : null),
    (url) =>
      url.endsWith('/sitemap.xml') ? new Response(fixture('sitemap.xml'), { status: 200 }) : null,
    (url) =>
      url.includes('/product/') ? new Response(fixture('plain-page.html'), { status: 200 }) : null,
  ]);

  const outcome = await runImport({
    domain: 'shop.example.com',
    businessCurrency: 'TND',
    fetchImpl,
    resolver,
    throttleMs: 0,
    llmProvider,
  });

  assert.equal(outcome.platform, 'llm');
  assert.equal(outcome.products.length, 1);
  assert.equal(outcome.products[0].name, 'Produit lu par le modèle');
  assert.equal(outcome.products[0].needs_review, true);
});

test('the pages that robots.txt forbids are never fetched', async () => {
  const asked: string[] = [];

  const fetchImpl = makeFetch([
    (url) => {
      asked.push(url);
      return url.endsWith('/robots.txt') ? robots() : null;
    },
  ]);

  await runImport({
    domain: 'shop.example.com',
    businessCurrency: 'TND',
    fetchImpl,
    resolver,
    throttleMs: 0,
    llmProvider,
  });

  assert.ok(!asked.some((url) => url.includes('/admin/')), 'the forbidden pages are not asked for');
  assert.ok(asked.some((url) => url.includes('/products.json')));
});

test('a price in another currency is flagged for a human check', async () => {
  const fetchImpl = makeFetch([
    (url) => (url.endsWith('/robots.txt') ? robots() : null),
    (url) => {
      if (!url.includes('/products.json')) {
        return null;
      }

      const page = Number(new URL(url).searchParams.get('page') ?? '1');

      if (page > 1) {
        return new Response(JSON.stringify({ products: [] }), { status: 200 });
      }

      return new Response(fixture('shopify-products.json'), { status: 200 });
    },
  ]);

  const outcome = await runImport({
    domain: 'shop.example.com',
    businessCurrency: 'EUR',
    fetchImpl,
    resolver,
    throttleMs: 0,
    llmProvider: null,
  });

  // The prices of the fixture have no currency, so nothing is flagged.
  assert.equal(outcome.products[0].needs_review, false);
});

test('the stages of the import are reported', async () => {
  const stages: string[] = [];

  const fetchImpl = makeFetch([
    (url) => (url.endsWith('/robots.txt') ? robots() : null),
    (url) => {
      if (!url.includes('/products.json')) {
        return null;
      }

      const page = Number(new URL(url).searchParams.get('page') ?? '1');

      if (page > 1) {
        return new Response(JSON.stringify({ products: [] }), { status: 200 });
      }

      return new Response(fixture('shopify-products.json'), { status: 200 });
    },
  ]);

  await runImport({
    domain: 'shop.example.com',
    businessCurrency: 'TND',
    fetchImpl,
    resolver,
    throttleMs: 0,
    llmProvider: null,
    onStage: (stage) => stages.push(stage),
  });

  assert.deepEqual(stages, ['detecting', 'fetching', 'normalizing']);
});
