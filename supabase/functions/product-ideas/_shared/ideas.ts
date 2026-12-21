/**
 * The patterns of the sales, and the suggestions of the model.
 *
 * This module is pure: it has no database and no network, so it can be tested
 * on its own. It is also the privacy boundary of the function: only the
 * categories of the shop and their counts leave it, never a product name, a
 * price, the name of the business or a customer.
 */
import { z } from 'zod';

/** The number of suggestions the function keeps at most. */
export const MAX_IDEAS = 6;

/** The group of the products that have no category. */
export const OTHER_CATEGORY = 'other';

/**
 * The languages the suggestions can be written in.
 *
 * The app sends the language it shows, so the suggestions of the model are
 * read in the language of the shopkeeper.
 */
export const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  fr: 'French',
  ar: 'Arabic',
};

/** The name of a language, or null when the app did not send a known one. */
export function languageName(language: string | undefined): string | null {
  if (!language) {
    return null;
  }

  return LANGUAGE_NAMES[language] ?? null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** One category of the summary of the patterns. */
export interface CategoryPattern {
  category: string;
  /** The number of distinct products of the category. */
  products: number;
  /** The pieces sold in the period. */
  qtySold: number;
  /** The share of the sales, as a percentage. */
  share: number;
  /** The trend of the category, compared with the previous period. */
  trend: 'rising' | 'falling' | 'stable';
}

/** One sale of the business, as the view of the analytics gives it. */
export interface SalesRow {
  createdAt: string;
  qty: number;
  productId: string;
  /**
   * The name of the product.
   *
   * The function never reads it: the query of the movements does not even fetch
   * the names, so a product name cannot reach the patterns. The field stays
   * here only so the tests can prove that the summary drops it.
   */
  productName?: string;
  category: string | null;
}

/** A suggestion of the model. */
export interface ProductIdea {
  title: string;
  reason: string;
  category: string | null;
}

/** The envelope of the answer of the model: JSON only, with this shape. */
export const answerSchema = z.strictObject({
  ideas: z.array(z.unknown()).max(100),
});

/**
 * One suggestion of the model.
 *
 * The unknown fields are ignored: a model that adds a field does not lose its
 * suggestion.
 */
const ideaSchema = z.object({
  title: z.string().trim().min(1).max(200),
  reason: z.string().trim().min(1).max(1000),
  category: z.string().trim().max(200).nullable().optional(),
});

/** True when the answer of the model has the expected shape. */
export function isValidAnswer(answer: unknown): boolean {
  return answerSchema.safeParse(answer).success;
}

/**
 * Builds the anonymous summary of the patterns of the business.
 *
 * The sales of the last `days` days are grouped by category and compared with
 * the `days` days before. The result holds categories and counts only.
 */
export function summarizePatterns(
  rows: SalesRow[],
  options: { days: number; today: string },
): { categories: CategoryPattern[]; totalQty: number } {
  const days = Math.max(1, Math.floor(options.days));
  const end = dayStart(options.today) + DAY_MS;
  const recentStart = end - days * DAY_MS;
  const previousStart = recentStart - days * DAY_MS;

  const recent = new Map<string, { qty: number; products: Set<string> }>();
  const previous = new Map<string, number>();

  for (const row of rows) {
    const date = Date.parse(row.createdAt);

    if (Number.isNaN(date) || date < previousStart || date >= end) {
      continue;
    }

    // The quantity is a number in the database, but it can arrive as a text.
    const qty = Number(row.qty);

    // A sale of nothing says nothing about the demand.
    if (!Number.isFinite(qty) || qty <= 0) {
      continue;
    }

    const category = categoryOf(row.category);

    if (date >= recentStart) {
      const entry = recent.get(category) ?? { qty: 0, products: new Set<string>() };

      entry.qty += qty;
      entry.products.add(row.productId);
      recent.set(category, entry);
    } else {
      previous.set(category, (previous.get(category) ?? 0) + qty);
    }
  }

  const totalQty = [...recent.values()].reduce((sum, entry) => sum + entry.qty, 0);

  // The biggest categories come first: the model reads the list from the top.
  const sorted = [...recent.entries()]
    .filter(([, entry]) => entry.qty > 0)
    .sort((left, right) => right[1].qty - left[1].qty || left[0].localeCompare(right[0]));

  const shares = roundShares(
    sorted.map(([, entry]) => (totalQty > 0 ? (entry.qty / totalQty) * 100 : 0)),
  );

  const categories = sorted.map(([category, entry], index) => ({
    category,
    products: entry.products.size,
    qtySold: entry.qty,
    share: shares[index],
    trend: trendOf(entry.qty, previous.get(category) ?? 0),
  }));

  return { categories, totalQty };
}

/**
 * Keeps the suggestions that can be shown.
 *
 * The ones without a title or without a reason are dropped, the ones already
 * suggested are dropped, and the list is not longer than `max`.
 */
export function keepIdeas(
  ideas: unknown,
  options: { existingTitles: string[]; max: number },
): ProductIdea[] {
  const seen = new Set(options.existingTitles.map(normalizeTitle));
  const kept: ProductIdea[] = [];

  for (const entry of readList(ideas)) {
    if (kept.length >= Math.max(0, options.max)) {
      break;
    }

    const parsed = ideaSchema.safeParse(entry);

    if (!parsed.success) {
      continue;
    }

    const title = normalizeTitle(parsed.data.title);

    // The same idea is never stored twice for a business.
    if (seen.has(title)) {
      continue;
    }

    seen.add(title);

    kept.push({
      title: parsed.data.title,
      reason: parsed.data.reason,
      category: parsed.data.category ? parsed.data.category : null,
    });
  }

  return kept;
}

/** The instructions of the model. */
export function systemPrompt(max: number): string {
  return [
    'You suggest the products a small shop could add to its range.',
    '',
    'You receive the anonymous sales patterns of the shop: the categories it sells,',
    'the share of each one and whether it is rising or falling. Use them to suggest',
    'products that fit the shop and the demand they show.',
    '',
    'Rules:',
    `- at most ${max} suggestions,`,
    '- suggest one product per suggestion, a product the shop could add to its range,',
    '- never invent a fact about the shop: you only know the patterns you receive,',
    '- each suggestion carries a short reason that says which pattern led to it,',
    '- the reason is written for a shopkeeper, not for a data analyst: plain words, one short sentence,',
    '- write the suggestions in the language that the message asks for,',
    '- do not repeat a suggestion that is already in the list,',
    '',
    'Answer with JSON only, with this exact shape:',
    '{"ideas":[{"title":"string","reason":"string","category":"string|null"}]}',
  ].join('\n');
}

/** The message that carries the patterns of the business. */
export function userPrompt(input: {
  patterns: CategoryPattern[];
  existingTitles: string[];
  niche?: string[];
  /** The language the app shows, so the suggestions are read in it. */
  language?: string;
}): string {
  const niche = input.niche ?? [];
  const lines: string[] = [];

  // The suggestions are read by the shopkeeper: they are written in the
  // language of the app.
  const language = languageName(input.language);

  if (language) {
    lines.push(`Write the suggestions in ${language}.`);
    lines.push('');
  }

  // The kinds of products tell the model what kind of shop this is.
  if (niche.length > 0) {
    lines.push(`The kinds of products the shop sells: ${niche.join(', ')}.`);
    lines.push('');
  }

  lines.push('The anonymous patterns of its sales:');
  lines.push('');

  if (input.patterns.length === 0) {
    lines.push('- no sale recorded in the period');
  } else {
    for (const pattern of input.patterns) {
      lines.push(
        `- ${pattern.category}: ${pattern.share}% of the sales, trend ${pattern.trend}, ${pattern.products} products`,
      );
    }
  }

  lines.push('');

  if (input.existingTitles.length === 0) {
    lines.push('No suggestion was made yet.');
  } else {
    lines.push('Suggestions already made, never repeat them:');

    for (const title of input.existingTitles) {
      lines.push(`- ${title}`);
    }
  }

  return lines.join('\n');
}

/** The first millisecond of the day, in UTC. */
function dayStart(value: string): number {
  const parsed = Date.parse(`${value}T00:00:00.000Z`);

  return Number.isNaN(parsed) ? Date.now() : parsed;
}

/** The group of a sale: the products without a category are all together. */
function categoryOf(category: string | null): string {
  const trimmed = typeof category === 'string' ? category.trim() : '';

  return trimmed.length > 0 ? trimmed : OTHER_CATEGORY;
}

/** The trend of a category, against the previous period. */
function trendOf(recentQty: number, previousQty: number): CategoryPattern['trend'] {
  // Without a previous period there is nothing to compare with.
  if (previousQty <= 0) {
    return 'stable';
  }

  const ratio = recentQty / previousQty;

  if (ratio >= 1.1) {
    return 'rising';
  }

  if (ratio <= 0.9) {
    return 'falling';
  }

  return 'stable';
}

/**
 * The shares of the categories, rounded to one decimal.
 *
 * The last one takes the rest, so the shares always add up to 100 and the
 * rounding never shows 99.9 or 100.1.
 */
function roundShares(values: number[]): number[] {
  if (values.length === 0) {
    return [];
  }

  const rounded = values.map((value) => Math.round(value * 10) / 10);
  const last = rounded.length - 1;
  let rest = 0;

  for (let index = 0; index < last; index += 1) {
    rest += rounded[index];
  }

  rounded[last] = Math.round((100 - rest) * 10) / 10;

  if (rounded[last] < 0) {
    // A very small share among many categories: the correction goes to the
    // biggest one, a share is never negative.
    const biggest = rounded.indexOf(Math.max(...rounded));

    rounded[biggest] = Math.round((rounded[biggest] + rounded[last]) * 10) / 10;
    rounded[last] = 0;
  }

  return rounded;
}

/** The list of the suggestions of an answer, whatever its shape. */
function readList(answer: unknown): unknown[] {
  if (Array.isArray(answer)) {
    return answer;
  }

  if (isRecord(answer) && Array.isArray(answer.ideas)) {
    return answer.ideas;
  }

  return [];
}

/** The key of a title: the case and the spaces around it do not matter. */
function normalizeTitle(title: string): string {
  return title.trim().toLowerCase();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
