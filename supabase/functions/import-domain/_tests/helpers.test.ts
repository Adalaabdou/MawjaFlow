import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { decodeEntities, extractLinks, extractTitle, htmlToText } from '../_shared/html.ts';
import { parseCurrency, parsePrice } from '../_shared/price.ts';
import { isPathAllowed, parseRobots } from '../_shared/robots.ts';
import { assignVariantOptions } from '../_shared/variant-options.ts';

function fixture(name: string): string {
  return readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
}

test('the rules of robots.txt are read for the bot', () => {
  const rules = parseRobots(fixture('robots.txt'), 'MawjaFlowBot/1.0 (+https://mawjaflow.app)');

  assert.deepEqual(rules.disallow, ['/admin/', '/cart']);
  assert.deepEqual(rules.allow, ['/admin/public']);
});

test('the wildcard group is used for the other bots', () => {
  const rules = parseRobots(fixture('robots.txt'), 'SomeOtherBot');

  assert.deepEqual(rules.disallow, ['/private/']);
  assert.deepEqual(rules.allow, []);
});

test('the forbidden paths are refused and the allowed ones pass', () => {
  const rules = parseRobots(fixture('robots.txt'), 'MawjaFlowBot/1.0');

  assert.equal(isPathAllowed(rules, '/admin/orders'), false);
  assert.equal(isPathAllowed(rules, '/cart'), false);
  assert.equal(isPathAllowed(rules, '/admin/public/news'), true);
  assert.equal(isPathAllowed(rules, '/products/olive-oil'), true);
});

test('the longest rule wins and allow wins a tie', () => {
  const rules = parseRobots(
    ['User-agent: *', 'Disallow: /shop/', 'Allow: /shop/promotions/'].join('\n'),
    'MawjaFlowBot',
  );

  assert.equal(isPathAllowed(rules, '/shop/old'), false);
  assert.equal(isPathAllowed(rules, '/shop/promotions/today'), true);
});

test('the crawl delay is read', () => {
  const rules = parseRobots(['User-agent: *', 'Crawl-delay: 2'].join('\n'), 'MawjaFlowBot');

  assert.equal(rules.crawlDelayMs, 2_000);
});

test('a page is reduced to its visible text', () => {
  const text = htmlToText(fixture('plain-page.html'));

  assert.ok(text.includes('Huile d’olive extra vierge'));
  assert.ok(text.includes('18,90'));
  assert.ok(text.includes('Thé aux amandes'));
  assert.ok(!text.includes('ignore me'), 'the scripts are removed');
  assert.ok(!text.includes('a comment that must not be read'), 'the comments are removed');
  assert.ok(!text.includes('display: none'), 'the styles are removed');
});

test('the entities are decoded', () => {
  assert.equal(decodeEntities('a &amp; b'), 'a & b');
  assert.equal(decodeEntities('&eacute;t&eacute;'), 'été');
  assert.equal(decodeEntities('&#233;'), 'é');
  assert.equal(decodeEntities('&unknown;'), '&unknown;');
});

test('the links and the title of a page are read', () => {
  const html =
    '<html><head><title>Le Palmier</title></head><body><a href="/product/x">x</a><a href="https://other.example/y">y</a><a href="#anchor">a</a></body></html>';

  assert.equal(extractTitle(html), 'Le Palmier');
  assert.deepEqual(extractLinks(html, 'https://shop.example.com/'), [
    'https://shop.example.com/product/x',
    'https://other.example/y',
  ]);
});

test('the prices of every format are read', () => {
  assert.equal(parsePrice('18.90'), 18.9);
  assert.equal(parsePrice('18,90'), 18.9);
  assert.equal(parsePrice('18,90 €'), 18.9);
  assert.equal(parsePrice('1 299,00 TND'), 1299);
  assert.equal(parsePrice('1,299.00'), 1299);
  assert.equal(parsePrice('1.234'), 1234);
  assert.equal(parsePrice(12.5), 12.5);
  assert.equal(parsePrice('free'), null);
  assert.equal(parsePrice(''), null);
  assert.equal(parsePrice(null), null);
});

test('the currency of a price is read', () => {
  assert.equal(parseCurrency('18,90 €'), 'EUR');
  assert.equal(parseCurrency('1299,00 TND'), 'TND');
  assert.equal(parseCurrency('12.00 USD'), 'USD');
  assert.equal(parseCurrency('12.00'), null);
});

test('the size and the colour of a variant are found', () => {
  assert.deepEqual(assignVariantOptions({ Size: '1L', Colour: 'Blue' }), {
    size: '1L',
    colour: 'Blue',
  });
  assert.deepEqual(assignVariantOptions({ Color: 'Blue' }), { size: null, colour: 'Blue' });
  assert.deepEqual(assignVariantOptions({}, ['1L']), { size: '1L', colour: null });
  assert.deepEqual(assignVariantOptions({}, ['Blue']), { size: null, colour: 'Blue' });
});
