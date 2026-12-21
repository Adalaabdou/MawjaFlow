import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  isValidAnswer,
  keepIdeas,
  summarizePatterns,
  systemPrompt,
  userPrompt,
  type CategoryPattern,
  type SalesRow,
} from '../_shared/ideas.ts';

/** A sale of the business, on a day of the period. */
function sale(overrides: Partial<SalesRow> = {}): SalesRow {
  return {
    createdAt: '2026-12-10T09:00:00.000Z',
    qty: 1,
    productId: 'product-1',
    productName: 'Huile d’olive extra vierge',
    category: 'Épicerie',
    ...overrides,
  };
}

test('the summary groups the sales by category', () => {
  const rows = [
    sale({ productId: 'p1', qty: 3 }),
    sale({ productId: 'p2', qty: 2 }),
    sale({ productId: 'p3', qty: 1, category: 'Boissons' }),
    sale({ productId: 'p4', qty: 4, category: null }),
  ];

  const summary = summarizePatterns(rows, { days: 90, today: '2026-12-21' });

  assert.equal(summary.totalQty, 10);

  // The biggest categories come first, the products without a category are
  // all in the group "other".
  assert.deepEqual(
    summary.categories.map((category) => category.category),
    ['Épicerie', 'other', 'Boissons'],
  );

  const [epicerie, other, boissons] = summary.categories;

  assert.equal(epicerie.products, 2);
  assert.equal(epicerie.qtySold, 5);
  assert.equal(other.products, 1);
  assert.equal(other.qtySold, 4);
  assert.equal(boissons.qtySold, 1);
});

test('the shares add up to 100', () => {
  const rows = [
    sale({ productId: 'p1', qty: 1, category: 'Épicerie' }),
    sale({ productId: 'p2', qty: 1, category: 'Boissons' }),
    sale({ productId: 'p3', qty: 1, category: 'other' }),
    sale({ productId: 'p4', qty: 7, category: 'Épicerie' }),
  ];

  const summary = summarizePatterns(rows, { days: 90, today: '2026-12-21' });
  const total = summary.categories.reduce((sum, category) => sum + category.share, 0);

  assert.equal(Math.round(total * 10) / 10, 100);

  // Every share is a percentage with one decimal.
  for (const category of summary.categories) {
    assert.equal(category.share, Math.round(category.share * 10) / 10);
    assert.ok(category.share >= 0);
  }
});

test('a category that sells more than before is rising', () => {
  const rows = [
    sale({ createdAt: '2026-12-10T09:00:00.000Z', qty: 12 }),
    sale({ createdAt: '2026-09-10T09:00:00.000Z', qty: 10 }),
  ];

  const summary = summarizePatterns(rows, { days: 90, today: '2026-12-21' });

  assert.equal(summary.categories[0].trend, 'rising');
  assert.equal(summary.categories[0].qtySold, 12);
});

test('a category that sells less than before is falling', () => {
  const rows = [
    sale({ createdAt: '2026-12-10T09:00:00.000Z', qty: 8 }),
    sale({ createdAt: '2026-09-10T09:00:00.000Z', qty: 10 }),
  ];

  const summary = summarizePatterns(rows, { days: 90, today: '2026-12-21' });

  assert.equal(summary.categories[0].trend, 'falling');
});

test('a category that sells the same is stable', () => {
  const rows = [
    sale({ createdAt: '2026-12-10T09:00:00.000Z', qty: 10 }),
    sale({ createdAt: '2026-09-10T09:00:00.000Z', qty: 10 }),
  ];

  const summary = summarizePatterns(rows, { days: 90, today: '2026-12-21' });

  assert.equal(summary.categories[0].trend, 'stable');
});

test('a category without a previous period is stable', () => {
  const rows = [sale({ createdAt: '2026-12-10T09:00:00.000Z', qty: 5 })];

  const summary = summarizePatterns(rows, { days: 90, today: '2026-12-21' });

  assert.equal(summary.categories[0].trend, 'stable');
});

test('a category without a sale is left out', () => {
  const rows = [
    sale({ productId: 'p1', qty: 5, category: 'Épicerie' }),
    sale({ productId: 'p2', qty: 0, category: 'Boissons' }),
  ];

  const summary = summarizePatterns(rows, { days: 90, today: '2026-12-21' });

  assert.deepEqual(
    summary.categories.map((category) => category.category),
    ['Épicerie'],
  );
  assert.equal(summary.totalQty, 5);
});

test('the sales of the period before the period are left out', () => {
  const rows = [
    sale({ createdAt: '2026-12-10T09:00:00.000Z', qty: 5 }),
    sale({ createdAt: '2026-01-10T09:00:00.000Z', qty: 50 }),
  ];

  const summary = summarizePatterns(rows, { days: 90, today: '2026-12-21' });

  assert.equal(summary.totalQty, 5);
});

test('the summary holds no product name and no product id', () => {
  const summary = summarizePatterns([sale()], { days: 90, today: '2026-12-21' });

  const text = JSON.stringify(summary);

  // Only the categories, the counts and the trends leave the function.
  assert.ok(!text.includes('product-1'));
  assert.ok(!text.includes('Huile d’olive extra vierge'));

  // The shape of a pattern is fixed: there is no room for a name or a price.
  assert.deepEqual(Object.keys(summary.categories[0] ?? {}).sort(), [
    'category',
    'products',
    'qtySold',
    'share',
    'trend',
  ]);
  assert.equal(summary.categories.length, 1);
  assert.equal(summary.categories[0]?.products, 1);
});

test('a suggestion without a title or without a reason is dropped', () => {
  const ideas = keepIdeas(
    {
      ideas: [
        {
          title: 'Huile d’olive bio',
          reason: 'La catégorie épicerie progresse.',
          category: 'Épicerie',
        },
        { title: '', reason: 'Une raison.' },
        { title: 'Sans raison', reason: '   ' },
        { reason: 'Sans titre.' },
        'not an object',
      ],
    },
    { existingTitles: [], max: 6 },
  );

  assert.equal(ideas.length, 1);
  assert.equal(ideas[0].title, 'Huile d’olive bio');
  assert.equal(ideas[0].reason, 'La catégorie épicerie progresse.');
  assert.equal(ideas[0].category, 'Épicerie');
});

test('a suggestion that was already made is dropped', () => {
  const ideas = keepIdeas(
    {
      ideas: [
        { title: 'Olive oil', reason: 'Une raison.' },
        { title: '  olive OIL  ', reason: 'Une autre raison.' },
        { title: 'Thé vert bio', reason: 'Une raison.' },
      ],
    },
    { existingTitles: ['Olive oil'], max: 6 },
  );

  assert.equal(ideas.length, 1);
  assert.equal(ideas[0].title, 'Thé vert bio');
});

test('the same suggestion is never kept twice', () => {
  const ideas = keepIdeas(
    {
      ideas: [
        { title: 'Thé vert bio', reason: 'Une raison.' },
        { title: 'thé vert bio', reason: 'Une autre raison.' },
      ],
    },
    { existingTitles: [], max: 6 },
  );

  assert.equal(ideas.length, 1);
});

test('the list of suggestions is not longer than the maximum', () => {
  const many = Array.from({ length: 10 }, (_, index) => ({
    title: `Produit ${index}`,
    reason: 'Une raison.',
  }));

  const ideas = keepIdeas({ ideas: many }, { existingTitles: [], max: 6 });

  assert.equal(ideas.length, 6);
});

test('a wrong shape does not throw', () => {
  assert.deepEqual(keepIdeas(null, { existingTitles: [], max: 6 }), []);
  assert.deepEqual(keepIdeas('a string', { existingTitles: [], max: 6 }), []);
  assert.deepEqual(keepIdeas(42, { existingTitles: [], max: 6 }), []);
  assert.deepEqual(keepIdeas({ unexpected: true }, { existingTitles: [], max: 6 }), []);
  assert.deepEqual(keepIdeas({ ideas: 'not a list' }, { existingTitles: [], max: 6 }), []);
});

test('an answer with the wrong shape is refused', () => {
  assert.equal(isValidAnswer({ ideas: [] }), true);
  assert.equal(isValidAnswer({ ideas: [{ title: 'ok', reason: 'ok' }] }), true);
  assert.equal(isValidAnswer({ products: [] }), false);
  assert.equal(isValidAnswer({ ideas: 'not a list' }), false);
  assert.equal(isValidAnswer('a string'), false);
  assert.equal(isValidAnswer(null), false);
});

test('the instructions ask for JSON only', () => {
  const prompt = systemPrompt(6);

  assert.ok(prompt.includes('at most 6 suggestions'));
  assert.ok(
    prompt.includes('{"ideas":[{"title":"string","reason":"string","category":"string|null"}]}'),
  );
  assert.ok(prompt.includes('never invent a fact about the shop'));
});

test('the message holds the categories and their trends', () => {
  const patterns: CategoryPattern[] = [
    { category: 'Épicerie', products: 8, qtySold: 120, share: 45.5, trend: 'rising' },
    { category: 'Boissons', products: 5, qtySold: 80, share: 54.5, trend: 'falling' },
  ];

  const message = userPrompt({ patterns, existingTitles: ['Thé vert bio'] });

  assert.ok(message.includes('Épicerie'));
  assert.ok(message.includes('Boissons'));
  assert.ok(message.includes('45.5'));
  assert.ok(message.includes('54.5'));
  assert.ok(message.includes('rising'));
  assert.ok(message.includes('falling'));
  assert.ok(message.includes('8 products'));
  assert.ok(message.includes('Thé vert bio'));
});

test('the message holds no product name and no business name', () => {
  const summary = summarizePatterns([sale()], { days: 90, today: '2026-12-21' });

  const message = userPrompt({
    patterns: summary.categories,
    existingTitles: ['Thé vert bio'],
    niche: ['Épicerie', 'Boissons'],
  });

  assert.ok(!message.includes('Huile d’olive extra vierge'));
  assert.ok(!message.includes('product-1'));
  assert.ok(!message.includes('Le Palmier'));
});

test('the message holds the kinds of products of the shop', () => {
  const message = userPrompt({
    patterns: [],
    existingTitles: [],
    niche: ['Épicerie', 'Boissons'],
  });

  assert.ok(message.includes('Épicerie, Boissons'));
});

test('the message asks for the language of the app', () => {
  const message = userPrompt({
    patterns: [],
    existingTitles: [],
    language: 'fr',
  });

  assert.ok(message.includes('Write the suggestions in French.'));
});

test('a language the app does not know is left out', () => {
  const message = userPrompt({
    patterns: [],
    existingTitles: [],
    language: 'de',
  });

  assert.ok(!message.includes('Write the suggestions in'));
});

test('the instructions ask for the language of the message', () => {
  assert.ok(systemPrompt(6).includes('write the suggestions in the language'));
});
