/**
 * The pure computations of the analytics screens.
 *
 * The screen asks the database for the rows of the period and gives them to
 * these functions: they only group, sort and add numbers. The words of the
 * language are added later, by the screen.
 *
 * Every day is read in UTC: the day of a movement is the `YYYY-MM-DD` part of
 * its date, so the numbers never change with the time zone of the phone.
 */

/** A product of the catalogue. */
export interface AnalyticsProduct {
  id: string;
  name: string;
  /** The category of the product: it groups the products in the screens. */
  category: string | null;
}

/** A variant of a product, the thing that is really bought and sold. */
export interface AnalyticsVariant {
  id: string;
  productId: string;
  sku: string;
  size: string | null;
  colour: string | null;
  /** The purchase cost of one piece, in the currency of the business. */
  cost: number;
  /** The selling price of one piece. */
  price: number;
}

/** A batch of pieces of a variant, the thing that carries the lot code. */
export interface AnalyticsBatch {
  id: string;
  variantId: string;
  /** The quantity still in the batch. */
  qty: number;
  lotCode: string | null;
  expiryDate: string | null;
  /** The date of the last movement of this batch, null when it never moved. */
  lastMovementAt: string | null;
}

/** One movement of the history of the stock. */
export interface AnalyticsMovement {
  id: string;
  /** The date and time of the movement, in UTC (ISO 8601). */
  createdAt: string;
  type: 'receive' | 'sell' | 'count' | 'adjust';
  variantId: string;
  batchId: string;
  qty: number;
}

/** One line of the margin of a product. */
export interface MarginLine {
  productId: string;
  product: string;
  category: string | null;
  /** The pieces sold in the period. */
  qtySold: number;
  /** What the sales brought in: the pieces sold times the selling price. */
  revenue: number;
  /** What the goods cost: the pieces sold times the purchase cost. */
  costOfGoods: number;
  /** What is left: the revenue minus the cost of the goods. */
  margin: number;
  /** The margin as a share of the revenue: null when nothing was sold. */
  marginRate: number | null;
}

/** One line of the best sellers: one variant that sold something. */
export interface BestSellerLine {
  variantId: string;
  product: string;
  /** The size, the colour and the key of the variant, joined with " · ". */
  variant: string;
  qtySold: number;
  revenue: number;
  /** The share of the pieces sold, between 0 and 1. */
  share: number;
}

/** One line of the dead stock: one batch that did not move. */
export interface DeadStockLine {
  batchId: string;
  product: string;
  variant: string;
  lotCode: string | null;
  qty: number;
  /** What the pieces still on the shelf are worth: the quantity times the cost. */
  value: number;
  /** The days since the last movement, null when the batch never moved. */
  daysSinceLastMovement: number | null;
  lastMovementAt: string | null;
}

/** One month of the history of the sales. */
export interface MonthlyPoint {
  /** The month, `YYYY-MM`. */
  month: string;
  qtySold: number;
  revenue: number;
}

/** The season of the business, when the history is long enough to show it. */
export interface SeasonalityResult {
  /** The months of the history, oldest first, without a gap. */
  months: MonthlyPoint[];
  /**
   * The seasonal factor of each calendar month (1 to 12): how much that month
   * sells compared to an average month. Null when the history is too short.
   */
  factors: { month: number; factor: number }[] | null;
  /** Why there is no factor, as a machine key. */
  reason: 'not_enough_history' | null;
}

/** One line of the forecast of the demand. */
export interface ForecastLine {
  variantId: string;
  product: string;
  variant: string;
  /** The average number of pieces sold per day, over the recent window. */
  averageDailySales: number;
  /** The seasonal factor of the current month: 1 when there is no season yet. */
  seasonalFactor: number;
  /** What is expected in the next seven days. */
  forecast7Days: number;
  /** The number of days of history the average is computed on. */
  historyDays: number;
  /** False when there is not enough history to say anything. */
  enoughData: boolean;
}

/** The sales of one variant: the pieces and the money they brought. */
interface VariantSales {
  variant: AnalyticsVariant;
  qty: number;
  revenue: number;
  cost: number;
}

/** Rounds an amount of money to two decimals. */
function roundAmount(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Rounds a share to four decimals, so the sum of the shares stays close to one. */
function roundRatio(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Compares two words without the collation of the phone.
 *
 * The order of the lines must be the same on every device, so the comparison
 * stays on the characters and not on the language of the system.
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

/** The rows of a list, indexed by their identifier. */
function indexBy<T extends { id: string }>(rows: T[]): Map<string, T> {
  return new Map(rows.map((row) => [row.id, row]));
}

/** The day of a timestamp, in UTC. */
function dayOf(timestamp: string): string {
  return timestamp.slice(0, 10);
}

/** The month of a day, in UTC. */
function monthOf(day: string): string {
  return day.slice(0, 7);
}

/**
 * The number of days since the epoch, of a `YYYY-MM-DD` day.
 *
 * The days are counted in UTC: the number of days between two days must not
 * change with the time zone of the phone.
 */
function epochDay(day: string): number {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  const date = Number(day.slice(8, 10));

  return Math.floor(Date.UTC(year, month - 1, date) / 86_400_000);
}

/** The number of days between two days: the second day minus the first one. */
function daysBetween(from: string, to: string): number {
  return epochDay(to) - epochDay(from);
}

/** Moves a day by a number of days, in UTC. */
function shiftDay(day: string, offset: number): string {
  return new Date((epochDay(day) + offset) * 86_400_000).toISOString().slice(0, 10);
}

/** Moves a month by a number of months, over the year boundaries. */
function shiftMonth(month: string, offset: number): string {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7)) - 1 + offset;

  // Date.UTC counts the months from January, so a negative index goes back to
  // December of the year before.
  return new Date(Date.UTC(year, index, 1)).toISOString().slice(0, 7);
}

/**
 * The name of a variant, as the screens show it.
 *
 * The size, the colour and the key of the variant tell the owner which piece
 * is meant; the parts that are empty are left out.
 */
function variantLabel(variant: AnalyticsVariant): string {
  return [variant.size, variant.colour, variant.sku]
    .filter((part): part is string => part !== null && part !== '')
    .join(' · ');
}

/**
 * The sales of the variants, added together.
 *
 * Only the sales count: a reception, a count or an adjustment never brings
 * money in. The movements of a variant that is unknown are left out, the
 * database already refuses them.
 */
function salesByVariant(
  variantsById: Map<string, AnalyticsVariant>,
  movements: AnalyticsMovement[],
): Map<string, VariantSales> {
  const sales = new Map<string, VariantSales>();

  for (const movement of movements) {
    if (movement.type !== 'sell') {
      continue;
    }

    const variant = variantsById.get(movement.variantId);

    if (!variant) {
      continue;
    }

    const sale = sales.get(variant.id);

    if (sale) {
      sale.qty += movement.qty;
      sale.revenue += movement.qty * variant.price;
      sale.cost += movement.qty * variant.cost;
      continue;
    }

    sales.set(variant.id, {
      variant,
      qty: movement.qty,
      revenue: movement.qty * variant.price,
      cost: movement.qty * variant.cost,
    });
  }

  return sales;
}

/**
 * The margin of every product that sold something.
 *
 * The price and the cost are the ones of today: the database does not keep the
 * price of the day of a sale. A product that sold nothing is left out, it has
 * no margin to show.
 */
export function computeMarginPerProduct(input: {
  products: AnalyticsProduct[];
  variants: AnalyticsVariant[];
  movements: AnalyticsMovement[];
}): MarginLine[] {
  const productsById = indexBy(input.products);
  const variantsById = indexBy(input.variants);
  const sales = salesByVariant(variantsById, input.movements);

  const totals = new Map<string, { qty: number; revenue: number; cost: number }>();

  for (const sale of sales.values()) {
    const product = productsById.get(sale.variant.productId);

    if (!product) {
      continue;
    }

    const total = totals.get(product.id) ?? { qty: 0, revenue: 0, cost: 0 };

    total.qty += sale.qty;
    total.revenue += sale.revenue;
    total.cost += sale.cost;
    totals.set(product.id, total);
  }

  const lines: MarginLine[] = [];

  for (const [productId, total] of totals) {
    const product = productsById.get(productId);

    if (!product) {
      continue;
    }

    const revenue = roundAmount(total.revenue);
    const costOfGoods = roundAmount(total.cost);
    const margin = roundAmount(revenue - costOfGoods);

    lines.push({
      productId,
      product: product.name,
      category: product.category,
      qtySold: roundAmount(total.qty),
      revenue,
      costOfGoods,
      margin,
      // A sale at a price of zero brings nothing: the rate would not mean
      // anything, so it stays empty.
      marginRate: revenue === 0 ? null : roundRatio(margin / revenue),
    });
  }

  lines.sort(
    (left, right) => right.margin - left.margin || compareText(left.product, right.product),
  );

  return lines;
}

/**
 * The variants that sold the most pieces.
 *
 * The share is the part of all the pieces sold: the owner sees how much of the
 * sales one variant carries.
 */
export function computeBestSellers(input: {
  products: AnalyticsProduct[];
  variants: AnalyticsVariant[];
  movements: AnalyticsMovement[];
}): BestSellerLine[] {
  const productsById = indexBy(input.products);
  const variantsById = indexBy(input.variants);
  const sales = salesByVariant(variantsById, input.movements);

  const sold = Array.from(sales.values()).flatMap((sale) => {
    const product = productsById.get(sale.variant.productId);

    return product ? [{ sale, product }] : [];
  });

  const totalQty = sold.reduce((total, entry) => total + entry.sale.qty, 0);

  const lines: BestSellerLine[] = sold.map(({ sale, product }) => ({
    variantId: sale.variant.id,
    product: product.name,
    variant: variantLabel(sale.variant),
    qtySold: roundAmount(sale.qty),
    revenue: roundAmount(sale.revenue),
    share: totalQty === 0 ? 0 : roundRatio(sale.qty / totalQty),
  }));

  lines.sort(
    (left, right) =>
      right.qtySold - left.qtySold ||
      right.revenue - left.revenue ||
      compareText(left.product, right.product),
  );

  return lines;
}

/**
 * The batches that did not move for a long time.
 *
 * A batch that never moved is as old as the oldest stock of the business: it
 * is dead too. The days are whole days, from the day of the last movement to
 * the day the screen was opened.
 */
export function computeDeadStock(input: {
  products: AnalyticsProduct[];
  variants: AnalyticsVariant[];
  batches: AnalyticsBatch[];
  /** The number of days without a movement that makes a batch dead. */
  days: number;
  /** The day the screen was opened, `YYYY-MM-DD`. */
  today: string;
}): DeadStockLine[] {
  const productsById = indexBy(input.products);
  const variantsById = indexBy(input.variants);

  const lines: DeadStockLine[] = [];

  for (const batch of input.batches) {
    if (batch.qty <= 0) {
      continue;
    }

    const variant = variantsById.get(batch.variantId);

    if (!variant) {
      continue;
    }

    const product = productsById.get(variant.productId);

    if (!product) {
      continue;
    }

    const daysSinceLastMovement = batch.lastMovementAt
      ? daysBetween(dayOf(batch.lastMovementAt), input.today)
      : null;

    // A batch that moved exactly `days` days ago is still alive: the goods
    // have only just been waiting.
    if (daysSinceLastMovement !== null && daysSinceLastMovement <= input.days) {
      continue;
    }

    lines.push({
      batchId: batch.id,
      product: product.name,
      variant: variantLabel(variant),
      lotCode: batch.lotCode,
      qty: batch.qty,
      value: roundAmount(batch.qty * variant.cost),
      daysSinceLastMovement,
      lastMovementAt: batch.lastMovementAt,
    });
  }

  lines.sort((left, right) => right.value - left.value || compareText(left.product, right.product));

  return lines;
}

/**
 * The history of the sales, month by month, and the season of the business.
 *
 * The series has no gap: a month without a sale holds a zero, so the chart
 * does not lie about a month that was quiet. It starts at the first month with
 * a sale: the months before it would only be empty bars.
 *
 * The seasonal factor of a calendar month is its average over the years of the
 * history where that month appears, divided by the average month of the whole
 * history. A factor of two means the month sells twice as much as an average
 * month. A season needs two years: a month that appears once cannot show one.
 *
 * The revenue of a month needs the price of the pieces: when the input holds
 * no variant, the revenue stays at zero and the screen adds the money.
 */
export function computeSeasonality(input: {
  movements: AnalyticsMovement[];
  /** How many months of history are read, counting the current month. */
  months: number;
  /** The day the screen was opened, `YYYY-MM-DD`. */
  today: string;
  /** The variants, when the revenue of the months is wanted. */
  variants?: AnalyticsVariant[];
}): SeasonalityResult {
  const currentMonth = monthOf(input.today);
  const windowMonths = Math.max(1, Math.floor(input.months));
  const firstMonth = shiftMonth(currentMonth, -(windowMonths - 1));
  const variantsById = input.variants
    ? indexBy(input.variants)
    : new Map<string, AnalyticsVariant>();

  const sold = new Map<string, { qty: number; revenue: number }>();

  for (const movement of input.movements) {
    if (movement.type !== 'sell') {
      continue;
    }

    const month = monthOf(dayOf(movement.createdAt));

    if (month < firstMonth || month > currentMonth) {
      continue;
    }

    const total = sold.get(month) ?? { qty: 0, revenue: 0 };
    const variant = variantsById.get(movement.variantId);

    total.qty += movement.qty;

    if (variant) {
      total.revenue += movement.qty * variant.price;
    }

    sold.set(month, total);
  }

  let startMonth = currentMonth;

  for (const month of sold.keys()) {
    if (month < startMonth) {
      startMonth = month;
    }
  }

  const points: MonthlyPoint[] = [];

  for (let month = startMonth; month <= currentMonth; month = shiftMonth(month, 1)) {
    const total = sold.get(month);

    points.push({
      month,
      qtySold: roundAmount(total?.qty ?? 0),
      revenue: roundAmount(total?.revenue ?? 0),
    });
  }

  const years = new Set(points.map((point) => point.month.slice(0, 4)));

  if (years.size < 2) {
    return { months: points, factors: null, reason: 'not_enough_history' };
  }

  const totalQty = points.reduce((total, point) => total + point.qtySold, 0);
  const averagePerMonth = totalQty / points.length;

  const byCalendarMonth = new Map<number, { qty: number; occurrences: number }>();

  for (const point of points) {
    const calendarMonth = Number(point.month.slice(5, 7));
    const total = byCalendarMonth.get(calendarMonth) ?? { qty: 0, occurrences: 0 };

    total.qty += point.qtySold;
    total.occurrences += 1;
    byCalendarMonth.set(calendarMonth, total);
  }

  const factors = Array.from(byCalendarMonth.entries())
    .map(([month, total]) => ({
      month,
      factor:
        averagePerMonth === 0 ? 1 : roundAmount(total.qty / total.occurrences / averagePerMonth),
    }))
    .sort((left, right) => left.month - right.month);

  return { months: points, factors, reason: null };
}

/**
 * What the variants will sell in the next seven days.
 *
 * The average is taken over the last twenty eight days of the history: the
 * four last weeks say more about the present than an old sale does. A variant
 * that started to sell recently is averaged over its own history, which is
 * shorter.
 *
 * The season of the current month multiplies the average: a month that sells
 * twice as much as an average month doubles the forecast.
 */
export function computeForecast(input: {
  products: AnalyticsProduct[];
  variants: AnalyticsVariant[];
  movements: AnalyticsMovement[];
  /** How many days of history are read. */
  windowDays: number;
  /** The day the screen was opened, `YYYY-MM-DD`. */
  today: string;
  /** The seasonal factors, when the history is long enough. */
  factors: { month: number; factor: number }[] | null;
}): ForecastLine[] {
  const productsById = indexBy(input.products);
  const variantsById = indexBy(input.variants);

  const windowDays = Math.max(1, Math.floor(input.windowDays));
  const windowStart = shiftDay(input.today, -(windowDays - 1));

  const sales = new Map<string, { variant: AnalyticsVariant; days: Map<string, number> }>();

  for (const movement of input.movements) {
    if (movement.type !== 'sell') {
      continue;
    }

    const day = dayOf(movement.createdAt);

    if (day < windowStart || day > input.today) {
      continue;
    }

    const variant = variantsById.get(movement.variantId);

    if (!variant) {
      continue;
    }

    const sale = sales.get(variant.id) ?? { variant, days: new Map<string, number>() };
    sale.days.set(day, (sale.days.get(day) ?? 0) + movement.qty);
    sales.set(variant.id, sale);
  }

  const season = input.factors?.find((factor) => factor.month === Number(input.today.slice(5, 7)));
  const seasonalFactor = season ? season.factor : 1;

  const lines: ForecastLine[] = [];

  for (const sale of sales.values()) {
    const product = productsById.get(sale.variant.productId);

    if (!product) {
      continue;
    }

    const days = Array.from(sale.days.keys()).sort(compareText);
    const firstDay = days[0];

    if (firstDay === undefined) {
      continue;
    }

    // The history of the variant: from its first sale to today.
    const historyDays = daysBetween(firstDay, input.today) + 1;
    const averageDays = Math.min(28, historyDays);
    const averageStart = shiftDay(input.today, -(averageDays - 1));

    let soldInWindow = 0;

    for (const [day, qty] of sale.days) {
      if (day >= averageStart) {
        soldInWindow += qty;
      }
    }

    const averageDailySales = roundAmount(soldInWindow / averageDays);

    lines.push({
      variantId: sale.variant.id,
      product: product.name,
      variant: variantLabel(sale.variant),
      averageDailySales,
      seasonalFactor,
      forecast7Days: roundAmount(averageDailySales * seasonalFactor * 7),
      historyDays,
      // Two weeks of sales are needed to say anything about the future.
      enoughData: historyDays >= 14,
    });
  }

  lines.sort(
    (left, right) =>
      right.forecast7Days - left.forecast7Days || compareText(left.product, right.product),
  );

  return lines;
}
