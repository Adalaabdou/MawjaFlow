/**
 * The alerts of the stock.
 *
 * The function reads the rows of the database and turns them into the alerts
 * that are sent to the phones. This module is pure: it has no database and no
 * network, so it can be tested on its own.
 */

/** The kind of alert. */
export type AlertKind = 'low_stock' | 'reorder' | 'expiring' | 'expired';

/** The languages the app speaks. */
export type AlertLanguage = 'en' | 'fr' | 'ar';

/** One variant of the "stock of the variants" view. */
export interface StockRow {
  variant_id: string;
  business_id: string;
  product_id: string;
  sku: string | null;
  size: string | null;
  colour: string | null;
  low_stock_threshold: number | null;
  stock_qty: number;
  sold_qty_30d: number;
  avg_daily_sales: number;
  days_of_cover: number | null;
  suggested_qty: number;
  is_low_stock: boolean;
  needs_reorder: boolean;
}

/** One batch of the "batches that expire" view. */
export interface ExpiryRow {
  batch_id: string;
  business_id: string;
  variant_id: string;
  product_id: string;
  lot_code: string | null;
  qty: number;
  expiry_date: string;
  days_left: number;
  status: 'expired' | 'expiring_soon' | 'ok';
}

/** One alert, ready to be sent. */
export interface Alert {
  kind: AlertKind;
  businessId: string;
  variantId: string | null;
  batchId: string | null;
  title: string;
  body: string;
  /** What the phone does with the notification. */
  data: Record<string, string>;
}

/** The texts of the alerts, in the three languages of the app. */
const MESSAGES: Record<
  AlertLanguage,
  {
    lowStockTitle: string;
    lowStockBody: (name: string, qty: number, threshold: number) => string;
    reorderTitle: string;
    reorderBody: (name: string, qty: number, suggested: number) => string;
    expiringTitle: string;
    expiringBody: (lot: string, days: number, qty: number) => string;
    expiredTitle: string;
    expiredBody: (lot: string, days: number, qty: number) => string;
  }
> = {
  en: {
    lowStockTitle: 'Low stock',
    lowStockBody: (name, qty, threshold) => `${name}: ${qty} left (threshold ${threshold}).`,
    reorderTitle: 'Time to reorder',
    reorderBody: (name, qty, suggested) => `${name}: ${qty} left, order ${suggested}.`,
    expiringTitle: 'Expiring soon',
    expiringBody: (lot, days, qty) => `${lot} expires in ${days} days (${qty} left).`,
    expiredTitle: 'Expired',
    expiredBody: (lot, days, qty) => `${lot} expired ${days} days ago (${qty} left).`,
  },
  fr: {
    lowStockTitle: 'Stock faible',
    lowStockBody: (name, qty, threshold) => `${name} : il reste ${qty} (seuil ${threshold}).`,
    reorderTitle: 'Il faut commander',
    reorderBody: (name, qty, suggested) => `${name} : il reste ${qty}, commandez ${suggested}.`,
    expiringTitle: 'Père bientôt',
    expiringBody: (lot, days, qty) => `${lot} expire dans ${days} jours (${qty} restants).`,
    expiredTitle: 'Périmé',
    expiredBody: (lot, days, qty) => `${lot} est périmé depuis ${days} jours (${qty} restants).`,
  },
  ar: {
    lowStockTitle: 'مخزون منخفض',
    lowStockBody: (name, qty, threshold) => `${name}: بقي ${qty} (الحد ${threshold}).`,
    reorderTitle: 'حان وقت الطلب',
    reorderBody: (name, qty, suggested) => `${name}: بقي ${qty}، اطلب ${suggested}.`,
    expiringTitle: 'قارب على الانتهاء',
    expiringBody: (lot, days, qty) => `${lot} ينتهي بعد ${days} يومًا (بقي ${qty}).`,
    expiredTitle: 'منتهي الصلاحية',
    expiredBody: (lot, days, qty) => `${lot} منتهي الصلاحية منذ ${days} يومًا (بقي ${qty}).`,
  },
};

/** The language of a token, when it is one the function knows. */
export function normalizeLanguage(value: string | null | undefined): AlertLanguage {
  if (value === 'fr' || value === 'ar') {
    return value;
  }

  return 'en';
}

/** The name of a variant: size, colour, then the SKU. */
export function variantLabel(row: {
  sku: string | null;
  size: string | null;
  colour: string | null;
}): string {
  return [row.size, row.colour, row.sku].filter((part) => !!part).join(' · ');
}

/**
 * Turns the rows of the database into the alerts.
 *
 * A variant gives one alert only: when it is low the alert is "low stock",
 * otherwise it is "reorder". A business is never flooded with two
 * notifications for the same variant.
 */
export function buildAlerts(input: {
  language: AlertLanguage;
  productNames: Record<string, string>;
  variants: StockRow[];
  batches: ExpiryRow[];
}): Alert[] {
  const messages = MESSAGES[input.language];
  const alerts: Alert[] = [];

  for (const row of input.variants) {
    const name = input.productNames[row.product_id] ?? variantLabel(row);

    if (row.is_low_stock && row.low_stock_threshold !== null) {
      alerts.push({
        kind: 'low_stock',
        businessId: row.business_id,
        variantId: row.variant_id,
        batchId: null,
        title: messages.lowStockTitle,
        body: messages.lowStockBody(name, row.stock_qty, row.low_stock_threshold),
        data: {
          kind: 'low_stock',
          variant_id: row.variant_id,
          stock_qty: String(row.stock_qty),
          threshold: String(row.low_stock_threshold),
        },
      });

      continue;
    }

    if (row.needs_reorder && row.suggested_qty > 0) {
      alerts.push({
        kind: 'reorder',
        businessId: row.business_id,
        variantId: row.variant_id,
        batchId: null,
        title: messages.reorderTitle,
        body: messages.reorderBody(name, row.stock_qty, row.suggested_qty),
        data: {
          kind: 'reorder',
          variant_id: row.variant_id,
          stock_qty: String(row.stock_qty),
          suggested_qty: String(row.suggested_qty),
        },
      });
    }
  }

  // The alerts of the batches go from the oldest to the newest: the batch that
  // expired first is the most urgent one. The rows of the view come in any
  // order (the view has no ORDER BY), so they are sorted here.
  const orderedBatches = [...input.batches].sort(
    (left, right) => left.days_left - right.days_left || compareText(left.batch_id, right.batch_id),
  );

  for (const row of orderedBatches) {
    const name = input.productNames[row.product_id] ?? row.lot_code ?? '';
    const lot = row.lot_code ? `${name} (${row.lot_code})` : name;

    if (row.status === 'expired') {
      alerts.push({
        kind: 'expired',
        businessId: row.business_id,
        variantId: row.variant_id,
        batchId: row.batch_id,
        title: messages.expiredTitle,
        body: messages.expiredBody(lot, Math.abs(row.days_left), row.qty),
        data: {
          kind: 'expired',
          batch_id: row.batch_id,
          expiry_date: row.expiry_date,
        },
      });

      continue;
    }

    if (row.status === 'expiring_soon') {
      alerts.push({
        kind: 'expiring',
        businessId: row.business_id,
        variantId: row.variant_id,
        batchId: row.batch_id,
        title: messages.expiringTitle,
        body: messages.expiringBody(lot, row.days_left, row.qty),
        data: {
          kind: 'expiring',
          batch_id: row.batch_id,
          expiry_date: row.expiry_date,
        },
      });
    }
  }

  return alerts;
}

/** The key of an alert: the same alert is never sent twice on the same day. */
export function alertKey(alert: Alert): string {
  return [alert.businessId, alert.kind, alert.variantId ?? '', alert.batchId ?? ''].join('|');
}

/** The alerts that were not sent yet today. */
export function filterAlreadySent(alerts: Alert[], sentKeys: Set<string>): Alert[] {
  return alerts.filter((alert) => !sentKeys.has(alertKey(alert)));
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
