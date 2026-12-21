import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { extractJsonLdProducts } from '../_shared/platforms/jsonld.ts';
import { parseShopifyProducts } from '../_shared/platforms/shopify.ts';
import { looksLikeProductUrl, parseSitemap } from '../_shared/platforms/sitemap.ts';
import { parseWooCommerceProducts } from '../_shared/platforms/woocommerce.ts';

function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
}

test('the products of a Shopify store are read', () => {
  const payload = JSON.parse(fixture('shopify-products.json')) as unknown;
  const products = parseShopifyProducts(payload, 'https://shop.example.com');

  assert.equal(products.length, 2);

  const [huile, the] = products;

  assert.equal(huile.name, "Huile d'olive extra vierge");
  assert.equal(huile.category, 'Épicerie');
  assert.equal(huile.description, 'Huile extra vierge, pression à froid.');
  assert.equal(huile.image_url, 'https://cdn.shop.example.com/huile-1l.jpg');
  assert.equal(huile.source_url, 'https://shop.example.com/products/huile-dolive-extra-vierge');
  assert.equal(huile.source_id, '900001');
  assert.equal(huile.extraction, 'platform');
  assert.equal(huile.needs_review, false);

  assert.equal(huile.variants.length, 2);
  assert.equal(huile.variants[0].sku, 'HUILE-1L');
  assert.equal(huile.variants[0].size, '1L');
  assert.equal(huile.variants[0].price, 18.9);
  assert.equal(huile.variants[0].barcode, '1234567890123');
  assert.equal(huile.variants[1].sku, 'HUILE-5L');
  assert.equal(huile.variants[1].price, 79);

  assert.equal(the.name, 'Thé aux amandes');
  assert.equal(the.variants[0].size, '200g');
  assert.equal(the.image_url, null);
});

test('a payload that is not a Shopify answer gives no product', () => {
  assert.deepEqual(
    parseShopifyProducts({ products: 'not an array' }, 'https://shop.example.com'),
    [],
  );
  assert.deepEqual(parseShopifyProducts({ hello: 'world' }, 'https://shop.example.com'), []);
  assert.deepEqual(parseShopifyProducts(null, 'https://shop.example.com'), []);
});

test('the products of a WooCommerce shop are read', () => {
  const payload = JSON.parse(fixture('woocommerce-products.json')) as unknown;
  const products = parseWooCommerceProducts(payload);

  assert.equal(products.length, 2);

  const [lait, sweat] = products;

  assert.equal(lait.name, 'Lait entier 1L');
  assert.equal(lait.category, 'Frais');
  assert.equal(lait.description, 'Lait de vache entier, chaîne du froid.');
  assert.equal(lait.source_url, 'https://shop.example.com/product/lait-entier-1l/');
  assert.equal(lait.variants[0].sku, 'LAIT-1L');
  assert.equal(lait.variants[0].size, '1L');
  assert.equal(lait.variants[0].price, 1.8);
  assert.equal(lait.needs_review, false);

  assert.equal(sweat.name, 'Swehirt bio');
  assert.equal(sweat.variants[0].price, 39.9);
  // Several sizes: the variants have to be completed by hand.
  assert.equal(sweat.needs_review, true);
  assert.ok(sweat.review_reasons.includes('several_options'));
});

test('the products of a JSON-LD page are read', () => {
  const products = extractJsonLdProducts(
    fixture('jsonld-product.html'),
    'https://shop.example.com/product/semoule/',
  );

  assert.equal(products.length, 1);

  const [semoule] = products;

  assert.equal(semoule.name, 'Semoule de couscous 1kg');
  assert.equal(semoule.category, 'Épicerie');
  assert.equal(semoule.description, 'Semoule de couscous fine, sac de 1kg.');
  assert.equal(semoule.image_url, 'https://shop.example.com/semoule.jpg');
  assert.equal(semoule.variants[0].sku, 'SEMOULE-1KG');
  assert.equal(semoule.variants[0].size, '1kg');
  assert.equal(semoule.variants[0].colour, 'White');
  assert.equal(semoule.variants[0].price, 3.5);
  assert.equal(semoule.variants[0].currency, 'EUR');
  assert.equal(semoule.source_url, 'https://shop.example.com/product/semoule-de-couscous-1kg/');
});

test('a page without JSON-LD gives no product', () => {
  assert.deepEqual(
    extractJsonLdProducts(fixture('plain-page.html'), 'https://shop.example.com/'),
    [],
  );
  assert.deepEqual(extractJsonLdProducts('<html><body>hello</body></html>', null), []);
});

test('the sitemap gives the pages and the product pages', () => {
  const { pages, sitemaps } = parseSitemap(fixture('sitemap.xml'));

  assert.equal(sitemaps.length, 0);
  assert.equal(pages.length, 3);
  assert.equal(pages.filter(looksLikeProductUrl).length, 1, 'only the page of a product is kept');
});

test('a sitemap index gives the sitemaps', () => {
  const { pages, sitemaps } = parseSitemap(
    '<?xml version="1.0"?><sitemapindex><sitemap><loc>https://shop.example.com/sitemap-1.xml</loc></sitemap></sitemapindex>',
  );

  assert.equal(pages.length, 0);
  assert.deepEqual(sitemaps, ['https://shop.example.com/sitemap-1.xml']);
});
