/**
 * The Code 128 barcode of a label.
 *
 * The encoder is Code 128 B: the characters of a SKU are ASCII, so one symbol
 * per character is enough and no code set switch is needed.
 *
 * The patterns are the ones of the standard (ISO/IEC 15417): every symbol is
 * three bars and three spaces of 1 to 4 modules, and the widths of a symbol
 * always add up to 11 modules. The stop pattern has seven elements and 13
 * modules.
 *
 * The table is checked by the unit tests: every symbol must have three bars
 * of an even total, three spaces of an odd total, and 11 modules.
 */

/** The value of the start symbol of the code set B. */
const START_B = 104;

/** The value of the stop symbol. */
const STOP = 106;

/** The stop pattern: the stop symbol and the bar that closes the barcode. */
const STOP_PATTERN = '2331112';

/** The quiet zone on both sides of the barcode, in modules. */
const QUIET_MODULES = 10;

/** The height of the bars, in modules. */
const BAR_HEIGHT_MODULES = 40;

/**
 * The width of the six elements of every symbol, in modules.
 *
 * The index is the value of the symbol. The elements alternate bar, space,
 * bar, space, bar, space: the first one is always a bar.
 *
 * The table is exported so the tests can read a barcode back and check that
 * the encoder writes what the standard says.
 */
export const CODE128_PATTERNS: readonly string[] = [
  '212222',
  '222122',
  '222221',
  '121223',
  '121322',
  '131222',
  '122213',
  '122312',
  '132212',
  '221213',
  '221312',
  '231212',
  '112232',
  '122132',
  '122231',
  '113222',
  '123122',
  '123221',
  '223211',
  '221132',
  '221231',
  '213212',
  '223112',
  '312131',
  '311222',
  '321122',
  '321221',
  '312212',
  '322112',
  '322211',
  '212123',
  '212321',
  '232121',
  '111323',
  '131123',
  '131321',
  '112313',
  '132113',
  '132311',
  '211313',
  '231113',
  '231311',
  '112133',
  '112331',
  '132131',
  '113123',
  '113321',
  '133121',
  '313121',
  '211331',
  '231131',
  '213113',
  '213311',
  '213131',
  '311123',
  '311321',
  '331121',
  '312113',
  '312311',
  '332111',
  '314111',
  '221411',
  '431111',
  '111224',
  '111422',
  '121124',
  '121421',
  '141122',
  '141221',
  '112214',
  '112412',
  '122114',
  '122411',
  '142112',
  '142211',
  '241211',
  '221114',
  '413111',
  '241112',
  '134111',
  '111242',
  '121142',
  '121241',
  '114212',
  '124112',
  '124211',
  '411212',
  '421112',
  '421211',
  '212141',
  '214121',
  '412121',
  '111143',
  '111341',
  '131141',
  '114113',
  '114311',
  '411113',
  '411311',
  '113141',
  '114131',
  '311141',
  '411131',
  '211412',
  '211214',
  '211232',
  '233111',
];

/**
 * Tells whether a text can be written in a Code 128 B barcode.
 *
 * The code set B holds the ASCII characters 32 to 126: a SKU written in
 * Arabic has to fall back on another value.
 */
export function isBarcodeEncodable(text: string): boolean {
  if (text.length === 0) {
    return false;
  }

  return [...text].every((character) => {
    const code = character.charCodeAt(0);

    return code >= 32 && code <= 126;
  });
}

/**
 * The values of the symbols of a barcode: the start symbol, the text, the
 * check symbol and the stop symbol.
 *
 * The check symbol is the weighted sum of the values, modulo 103, where the
 * start symbol counts for one and the first character of the text counts for
 * one too.
 */
export function encodeCode128b(text: string): number[] {
  const values = [START_B, ...[...text].map((character) => character.charCodeAt(0) - 32)];

  let checksum = START_B;

  values.slice(1).forEach((value, index) => {
    checksum += value * (index + 1);
  });

  return [...values, checksum % 103, STOP];
}

/**
 * The barcode of a text, as an SVG that can be put in an HTML page.
 *
 * The SVG is drawn in millimetres, so the printed size is known before the
 * page is rendered. It returns nothing when the text cannot be encoded.
 */
export function barcodeToSvg(text: string, options: { moduleWidthMm: number }): string | null {
  if (!isBarcodeEncodable(text)) {
    return null;
  }

  const values = encodeCode128b(text);
  const bars: string[] = [];

  let x = QUIET_MODULES;

  for (const value of values) {
    const pattern = value === STOP ? STOP_PATTERN : CODE128_PATTERNS[value];

    for (let index = 0; index < pattern.length; index += 1) {
      const width = Number(pattern[index]);

      // The elements alternate: an even index is a bar, an odd one a space.
      if (index % 2 === 0) {
        bars.push(`<rect x="${x}" y="0" width="${width}" height="${BAR_HEIGHT_MODULES}"/>`);
      }

      x += width;
    }
  }

  const totalModules = x + QUIET_MODULES;
  const widthMm = totalModules * options.moduleWidthMm;
  const heightMm = BAR_HEIGHT_MODULES * options.moduleWidthMm;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm.toFixed(2)}mm" ` +
    `height="${heightMm.toFixed(2)}mm" viewBox="0 0 ${totalModules} ${BAR_HEIGHT_MODULES}" ` +
    `shape-rendering="crispEdges"><g fill="#000000">${bars.join('')}</g></svg>`
  );
}
