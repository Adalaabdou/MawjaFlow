/**
 * The sheet of labels: the A4 page and the grid of labels on it.
 *
 * The page is printed by `expo-print`, which turns the HTML into a PDF with
 * the printer of the device. The grid is the one of the label paper of the
 * shop: fourteen labels on an A4 page by default, which is the usual paper.
 */
// The helper is imported with its path: the unit tests of this module run on
// Node, which does not know the `@/` alias of the app.
import { escapeHtml } from '../../lib/html.ts';

import { labelToHtml, type LabelContent, type LabelWords } from './label.ts';

/** The width of an A4 page, in millimetres. */
export const A4_WIDTH_MM = 210;

/** The height of an A4 page, in millimetres. */
export const A4_HEIGHT_MM = 297;

/** The margin of the page, in millimetres. */
const PAGE_MARGIN_MM = 10;

/** The space between two labels, in millimetres. */
const GAP_MM = 2;

/** The grid of the labels of a page. */
export interface SheetGrid {
  columns: number;
  rows: number;
}

/** The default grid: fourteen labels on an A4 page, the usual label paper. */
export const DEFAULT_GRID: SheetGrid = { columns: 2, rows: 7 };

/** The biggest grid the app accepts. */
export const MAX_COLUMNS = 3;

/** The biggest number of rows the app accepts. */
export const MAX_ROWS = 8;

/** Keeps a grid inside the limits of the app. */
export function clampGrid(grid: SheetGrid): SheetGrid {
  const columns = Math.min(Math.max(Math.round(grid.columns), 1), MAX_COLUMNS);
  const rows = Math.min(Math.max(Math.round(grid.rows), 1), MAX_ROWS);

  return { columns, rows };
}

/** The number of labels on one page. */
export function labelsPerSheet(grid: SheetGrid): number {
  return grid.columns * grid.rows;
}

/** The number of pages needed for a number of labels. */
export function sheetCount(labelCount: number, grid: SheetGrid): number {
  if (labelCount <= 0) {
    return 0;
  }

  return Math.ceil(labelCount / labelsPerSheet(grid));
}

/** The font stack of the page: the system font of the device, then the Arabic ones. */
const FONT_STACK =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", "Noto Naskh Arabic", "Geeza Pro", Tahoma, sans-serif';

/** The style of a page of labels. */
function sheetStyle(grid: SheetGrid): string {
  return `
    .sheet {
      display: grid;
      grid-template-columns: repeat(${grid.columns}, 1fr);
      grid-template-rows: repeat(${grid.rows}, 1fr);
      gap: ${GAP_MM}mm;
      height: 100%;
    }
    .label {
      display: flex;
      flex-direction: row;
      gap: 2mm;
      padding: 2mm;
      border: 0.2mm dashed #b4b4b4;
      overflow: hidden;
      break-inside: avoid;
    }
    .label-main {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-width: 0;
    }
    .label-product {
      font-size: 10pt;
      font-weight: 700;
      line-height: 1.2;
      overflow: hidden;
    }
    .label-variant {
      font-size: 8pt;
      color: #444;
      margin-top: 0.5mm;
    }
    .label-fields {
      font-size: 7.5pt;
      line-height: 1.35;
    }
    .field { margin-right: 2mm; }
    /* In Arabic the fields are read from right to left: the space between two
       fields is on the other side. */
    [dir="rtl"] .field { margin-right: 0; margin-left: 2mm; }
    .field-key { color: #666; }
    .field-value { font-weight: 600; }
    .label-business {
      font-size: 6.5pt;
      color: #888;
    }
    .label-codes {
      width: 22mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
    }
    .label-qr {
      width: 18mm;
      height: 18mm;
    }
    .label-barcode {
      width: 100%;
      height: 8mm;
    }
    .label-barcode svg { width: 100%; height: 100%; }
    .label-qr svg { width: 100%; height: 100%; }
  `;
}

/**
 * The HTML of the pages of labels.
 *
 * One page per sheet of paper: the labels are laid out on a grid and the
 * printer of the device cuts the page where the borders are.
 */
export function buildSheetHtml(
  contents: LabelContent[],
  words: LabelWords,
  options: { grid: SheetGrid; rtl: boolean; language: string },
): string {
  const grid = clampGrid(options.grid);
  const perSheet = labelsPerSheet(grid);
  const pages = sheetCount(contents.length, grid);

  const pagesHtml: string[] = [];

  for (let page = 0; page < pages; page += 1) {
    const slice = contents.slice(page * perSheet, (page + 1) * perSheet);

    const labels = slice.map((content) => labelToHtml(content, words)).join('');

    pagesHtml.push(`<div class="page"><div class="sheet">${labels}</div></div>`);
  }

  const direction = options.rtl ? 'rtl' : 'ltr';

  return (
    `<!DOCTYPE html><html lang="${escapeHtml(options.language)}" dir="${direction}"><head>` +
    `<meta charset="utf-8" />` +
    `<style>` +
    `@page { size: A4 portrait; margin: 0; }` +
    `* { box-sizing: border-box; }` +
    `body { margin: 0; font-family: ${FONT_STACK}; color: #000; -webkit-print-color-adjust: exact; }` +
    `.page { width: ${A4_WIDTH_MM}mm; height: ${A4_HEIGHT_MM}mm; padding: ${PAGE_MARGIN_MM}mm; ` +
    `page-break-after: always; overflow: hidden; }` +
    `.page:last-child { page-break-after: auto; }` +
    sheetStyle(grid) +
    `</style></head><body>${pagesHtml.join('')}</body></html>`
  );
}
