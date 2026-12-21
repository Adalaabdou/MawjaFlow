/**
 * The content of a label and its HTML.
 *
 * A label tells what a product is on the shelf: the name of the product, the
 * size, the colour, the price, the lot and the expiry date, with a QR code
 * and a barcode that carry the key of the variant.
 *
 * The HTML is built here and printed by `expo-print`: the printer of the
 * device turns it into a PDF, so the same page is used for the paper and for
 * the share sheet.
 */
import { barcodeToSvg, isBarcodeEncodable } from './barcode.ts';
import { buildQrMatrix, qrToSvg } from './qr.ts';
// The helpers are imported with their path: the unit tests of this module run
// on Node, which does not know the `@/` alias of the app.
import { escapeHtml } from '../../lib/html.ts';
import { formatMoney } from '../../lib/money.ts';

/** What is printed on a label. */
export interface LabelContent {
  /** The name of the business. */
  business: string;
  /** The name of the product. */
  product: string;
  /** The size of the variant, when it has one. */
  size: string | null;
  /** The colour of the variant, when it has one. */
  colour: string | null;
  /** The key of the variant. */
  sku: string;
  /** The selling price of the variant. */
  price: number | null;
  /** The currency of the business. */
  currency: string;
  /** The lot of the batch, when the label is for a batch. */
  lotCode: string | null;
  /** The expiry date of the batch, when the label is for a batch. */
  expiryDate: string | null;
  /** The text of the QR code: the key of the variant. */
  qrText: string;
  /** The text of the barcode, when the key can be written in a Code 128. */
  barcodeText: string | null;
}

/** The words of a label, already translated. */
export interface LabelWords {
  size: string;
  colour: string;
  lot: string;
  expiry: string;
  price: string;
  sku: string;
}

/**
 * The key that goes in the barcode.
 *
 * The key of the variant comes first. When it cannot be written in a Code 128
 * (a SKU in Arabic, for instance) the batch or the variant is used instead,
 * so the label always carries a code that can be scanned.
 */
export function pickBarcodeText(sku: string, fallback: string | null): string | null {
  if (isBarcodeEncodable(sku)) {
    return sku;
  }

  if (fallback && isBarcodeEncodable(fallback)) {
    return fallback;
  }

  return null;
}

/**
 * What is printed on a label, built from a variant and a batch.
 *
 * The QR code carries the key of the variant: it is read by a camera and it
 * can hold any text. The barcode carries the same key when it can be written
 * in a Code 128, and the batch or the variant otherwise, so the label always
 * has a code a laser scanner can read.
 */
export function buildLabelContent(input: {
  business: string;
  product: string;
  size: string | null;
  colour: string | null;
  sku: string;
  price: number | null;
  currency: string;
  variantId: string;
  batchId: string | null;
  lotCode: string | null;
  expiryDate: string | null;
}): LabelContent {
  return {
    business: input.business,
    product: input.product,
    size: input.size,
    colour: input.colour,
    sku: input.sku,
    price: input.price,
    currency: input.currency,
    lotCode: input.lotCode,
    expiryDate: input.expiryDate,
    qrText: input.sku,
    barcodeText: pickBarcodeText(input.sku, input.batchId ?? input.variantId),
  };
}

/**
 * The HTML of one label.
 *
 * The QR code and the barcode are SVG: they are drawn by the printer of the
 * device, so the label stays sharp whatever the size of the paper is.
 */
export function labelToHtml(content: LabelContent, words: LabelWords): string {
  const qr = qrToSvg(buildQrMatrix(content.qrText), { sizeMm: 18 });
  const barcode = content.barcodeText
    ? barcodeToSvg(content.barcodeText, { moduleWidthMm: 0.3 })
    : null;

  const fields: string[] = [];

  const add = (label: string, value: string | null): void => {
    if (!value) {
      return;
    }

    fields.push(
      `<span class="field"><span class="field-key">${escapeHtml(label)}</span>` +
        ` <span class="field-value">${escapeHtml(value)}</span></span>`,
    );
  };

  add(words.sku, content.sku);
  add(words.size, content.size);
  add(words.colour, content.colour);
  add(words.lot, content.lotCode);
  add(words.expiry, content.expiryDate);
  add(words.price, content.price === null ? null : formatMoney(content.price, content.currency));

  const variant = [content.size, content.colour].filter((part) => !!part).join(' · ');

  return (
    `<div class="label">` +
    `<div class="label-main">` +
    `<div class="label-product">${escapeHtml(content.product)}</div>` +
    (variant ? `<div class="label-variant">${escapeHtml(variant)}</div>` : '') +
    `<div class="label-fields">${fields.join('')}</div>` +
    `<div class="label-business">${escapeHtml(content.business)}</div>` +
    `</div>` +
    `<div class="label-codes">` +
    `<div class="label-qr">${qr}</div>` +
    (barcode ? `<div class="label-barcode">${barcode}</div>` : '') +
    `</div>` +
    `</div>`
  );
}
