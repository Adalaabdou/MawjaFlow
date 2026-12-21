/**
 * Printing an HTML page.
 *
 * `expo-print` hands the page to the printer of the device: it can either
 * open the print window of the system, or write a PDF that is then shared.
 */
import * as Print from 'expo-print';

/** The width of an A4 page, in pixels, at 72 pixels per inch. */
export const A4_WIDTH_PX = 595;

/** The height of an A4 page, in pixels, at 72 pixels per inch. */
export const A4_HEIGHT_PX = 842;

/**
 * Opens the print window of the system with the page.
 *
 * The promise is resolved once the printing starts.
 */
export async function printHtml(html: string): Promise<void> {
  await Print.printAsync({
    html,
    width: A4_WIDTH_PX,
    height: A4_HEIGHT_PX,
  });
}

/**
 * Writes the page as a PDF.
 *
 * @returns The address of the PDF, in the cache of the app.
 */
export async function htmlToPdf(html: string): Promise<string> {
  const result = await Print.printToFileAsync({
    html,
    width: A4_WIDTH_PX,
    height: A4_HEIGHT_PX,
  });

  return result.uri;
}
