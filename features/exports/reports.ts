/**
 * The pure computations of the four accountant reports.
 *
 * The screen asks the database for the right period, then gives the rows to
 * these functions. They only group, sort and add numbers: the words of the
 * language are added later, by the screen, through `toReport`.
 */
import { type ReportData, roundAmount, sumAmounts } from './types.ts';

/** The machine names of the columns of the valuation report. */
export const VALUATION_COLUMNS = ['product', 'variant', 'sku', 'qty', 'unitCost', 'total'] as const;

/** The machine names of the columns of the movements report. */
export const MOVEMENT_COLUMNS = [
  'date',
  'type',
  'product',
  'variant',
  'sku',
  'batch',
  'qty',
  'note',
] as const;

/** The machine names of the columns of the expiring report. */
export const EXPIRING_COLUMNS = [
  'product',
  'variant',
  'sku',
  'batch',
  'qty',
  'expiryDate',
  'daysLeft',
] as const;

/** The machine names of the columns of the sales report. */
export const SALES_COLUMNS = ['date', 'product', 'variant', 'sku', 'qty', 'revenue'] as const;

/** One line of the stock of a variant, with its cost. */
export interface ValuationInput {
  /** Name of the product. */
  product: string;
  /** Name of the variant. */
  variant: string;
  /** Stock keeping unit of the variant. */
  sku: string;
  /** Quantity in stock. */
  qty: number;
  /** Cost of one unit. */
  cost: number;
}

/** One movement of the history of the stock. */
export interface MovementInput {
  /** Identifier of the movement. */
  id: string;
  /** Date and time of the movement, in UTC. */
  createdAt: string;
  /** The kind of movement. */
  type: 'receive' | 'sell' | 'count' | 'adjust';
  /** Name of the product. */
  product: string;
  /** Name of the variant. */
  variant: string;
  /** Stock keeping unit of the variant. */
  sku: string;
  /** Lot code of the batch, null when the movement has no batch. */
  batch: string | null;
  /** Quantity of the movement. */
  qty: number;
  /** Note of the movement, null when there is none. */
  note: string | null;
}

/** One batch that has an expiry date. */
export interface ExpiringInput {
  /** Name of the product. */
  product: string;
  /** Name of the variant. */
  variant: string;
  /** Stock keeping unit of the variant. */
  sku: string;
  /** Lot code of the batch, null when the batch has none. */
  batch: string | null;
  /** Quantity in the batch. */
  qty: number;
  /** Date of the expiry, as `YYYY-MM-DD`. */
  expiryDate: string;
  /** Number of days before the expiry, negative when it is past. */
  daysLeft: number;
}

/** One sale of the history of the stock. */
export interface SaleInput {
  /** Identifier of the sale. */
  id: string;
  /** Date and time of the sale, in UTC. */
  createdAt: string;
  /** Name of the product. */
  product: string;
  /** Name of the variant. */
  variant: string;
  /** Stock keeping unit of the variant. */
  sku: string;
  /** Quantity sold. */
  qty: number;
  /** Price of one unit. */
  price: number;
}

/** One line of the valuation report. */
type ValuationLine = {
  product: string;
  variant: string;
  sku: string;
  qty: number;
  unitCost: number;
  total: number;
};

/** The lines of the same variant, before the value is computed. */
type ValuationGroup = {
  product: string;
  variant: string;
  sku: string;
  qty: number;
  unitCost: number;
};

/** One line of the movements report. */
type MovementLine = {
  date: string;
  type: MovementInput['type'];
  product: string;
  variant: string;
  sku: string;
  batch: string;
  qty: number;
  note: string;
};

/** One line of the expiring report. */
type ExpiringLine = {
  product: string;
  variant: string;
  sku: string;
  batch: string;
  qty: number;
  expiryDate: string;
  daysLeft: number;
};

/** One line of the sales report. */
type SaleLine = {
  date: string;
  product: string;
  variant: string;
  sku: string;
  qty: number;
  revenue: number;
};

/** The columns that hold numbers, for the four reports. */
const VALUATION_NUMERIC = ['qty', 'unitCost', 'total'];
const MOVEMENT_NUMERIC = ['qty'];
const EXPIRING_NUMERIC = ['qty', 'daysLeft'];
const SALES_NUMERIC = ['qty', 'revenue'];

/**
 * Compares two words without depending on the language of the phone.
 *
 * The order of the lines must be the same on every phone, so the comparison
 * stays on the characters and not on the collation of the system.
 */
function compareText(left: string, right: string): number {
  if (left < right) {
    return -1;
  }

  if (left > right) {
    return 1;
  }

  return 0;
}

/** Builds the columns of a report from their machine names. */
function buildColumns(
  names: readonly string[],
  numericKeys: readonly string[],
): ReportData['columns'] {
  const numeric = new Set(numericKeys);

  return names.map((key) => (numeric.has(key) ? { key, numeric: true } : { key }));
}

/**
 * The effect of a movement on the quantity of the stock.
 *
 * A reception adds, a sale removes, an adjustment is already signed by the
 * database and a count is the new quantity of the stock, not a flow of goods.
 */
function signedQty(movement: MovementInput): number {
  if (movement.type === 'sell') {
    return -movement.qty;
  }

  return movement.qty;
}

/**
 * What the stock is worth.
 *
 * One line per variant: the quantities of the lines of the same variant are
 * added and the value is the quantity multiplied by the unit cost. The
 * biggest values come first, the accountant reads the important lines first.
 */
export function computeValuation(rows: ValuationInput[]): ReportData {
  const groups = new Map<string, ValuationGroup>();

  for (const row of rows) {
    const key = `${row.variant}|${row.sku}`;
    const group = groups.get(key);

    if (group) {
      group.qty += row.qty;
      continue;
    }

    // The first line of the group gives the unit cost: the database keeps one
    // cost per variant.
    groups.set(key, {
      product: row.product,
      variant: row.variant,
      sku: row.sku,
      qty: row.qty,
      unitCost: row.cost,
    });
  }

  const lines: ValuationLine[] = Array.from(groups.values()).map((group) => ({
    product: group.product,
    variant: group.variant,
    sku: group.sku,
    qty: roundAmount(group.qty),
    unitCost: roundAmount(group.unitCost),
    total: roundAmount(group.qty * group.unitCost),
  }));

  lines.sort(
    (left, right) =>
      right.total - left.total ||
      compareText(left.product, right.product) ||
      compareText(left.variant, right.variant) ||
      compareText(left.sku, right.sku),
  );

  const columns = buildColumns(VALUATION_COLUMNS, VALUATION_NUMERIC);

  if (lines.length === 0) {
    return { columns, rows: [] };
  }

  return {
    columns,
    rows: lines,
    totals: {
      qty: sumAmounts(lines.map((line) => line.qty)),
      total: sumAmounts(lines.map((line) => line.total)),
    },
  };
}

/**
 * The history of the stock over a period.
 *
 * Only the movements of the period are kept, the borders included, and the
 * quantity of the line is the effect of the movement on the stock.
 */
export function computeMovements(
  rows: MovementInput[],
  range: { from: string; to: string },
): ReportData {
  const kept = rows.filter((row) => {
    const date = row.createdAt.slice(0, 10);
    return date >= range.from && date <= range.to;
  });

  kept.sort((left, right) => compareText(left.createdAt, right.createdAt));

  const lines: MovementLine[] = kept.map((row) => ({
    date: row.createdAt.slice(0, 10),
    type: row.type,
    product: row.product,
    variant: row.variant,
    sku: row.sku,
    batch: row.batch ?? '',
    qty: roundAmount(signedQty(row)),
    note: row.note ?? '',
  }));

  const columns = buildColumns(MOVEMENT_COLUMNS, MOVEMENT_NUMERIC);

  if (lines.length === 0) {
    return { columns, rows: [] };
  }

  // A count corrects the stock, it never moves goods: the total only counts
  // the flows of the period.
  const flows = lines.filter((line) => line.type !== 'count');

  return {
    columns,
    rows: lines,
    totals: { qty: sumAmounts(flows.map((line) => line.qty)) },
  };
}

/**
 * What expires and when.
 *
 * The oldest expiry dates come first: the goods that are already past their
 * date are the ones the accountant has to act on first.
 */
export function computeExpiring(rows: ExpiringInput[]): ReportData {
  const lines: ExpiringLine[] = rows.map((row) => ({
    product: row.product,
    variant: row.variant,
    sku: row.sku,
    batch: row.batch ?? '',
    qty: roundAmount(row.qty),
    expiryDate: row.expiryDate,
    daysLeft: Math.round(row.daysLeft),
  }));

  lines.sort(
    (left, right) =>
      compareText(left.expiryDate, right.expiryDate) ||
      compareText(left.product, right.product) ||
      compareText(left.variant, right.variant),
  );

  const columns = buildColumns(EXPIRING_COLUMNS, EXPIRING_NUMERIC);

  if (lines.length === 0) {
    return { columns, rows: [] };
  }

  return {
    columns,
    rows: lines,
    totals: { qty: sumAmounts(lines.map((line) => line.qty)) },
  };
}

/**
 * What was sold over a period.
 *
 * One line per day and per variant: the quantities sold the same day are
 * added and the revenue is the sum of the lines, each with its own price.
 */
export function computeSales(rows: SaleInput[], range: { from: string; to: string }): ReportData {
  const groups = new Map<string, SaleLine>();

  for (const row of rows) {
    const date = row.createdAt.slice(0, 10);

    if (date < range.from || date > range.to) {
      continue;
    }

    const key = `${date}|${row.variant}|${row.sku}`;
    const group = groups.get(key);

    if (group) {
      group.qty += row.qty;
      group.revenue += row.qty * row.price;
      continue;
    }

    groups.set(key, {
      date,
      product: row.product,
      variant: row.variant,
      sku: row.sku,
      qty: row.qty,
      revenue: row.qty * row.price,
    });
  }

  const lines: SaleLine[] = Array.from(groups.values()).map((group) => ({
    date: group.date,
    product: group.product,
    variant: group.variant,
    sku: group.sku,
    qty: roundAmount(group.qty),
    revenue: roundAmount(group.revenue),
  }));

  lines.sort(
    (left, right) =>
      compareText(left.date, right.date) ||
      compareText(left.product, right.product) ||
      compareText(left.variant, right.variant),
  );

  const columns = buildColumns(SALES_COLUMNS, SALES_NUMERIC);

  if (lines.length === 0) {
    return { columns, rows: [] };
  }

  return {
    columns,
    rows: lines,
    totals: {
      qty: sumAmounts(lines.map((line) => line.qty)),
      revenue: sumAmounts(lines.map((line) => line.revenue)),
    },
  };
}
