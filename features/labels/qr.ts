/**
 * The QR code of a label.
 *
 * The package `qrcode` only computes the matrix of the code: the SVG is built
 * here, so the label can be put in an HTML page without a picture and without
 * a canvas.
 */
import QRCode from 'qrcode';

/** The square matrix of a code. */
export interface QrMatrix {
  /** The width and the height of the matrix, in modules. */
  size: number;
  /** The modules, row by row: true is a dark module. */
  modules: boolean[][];
}

/**
 * The matrix of the code of a text.
 *
 * The correction of the errors is "M": a code on a label is printed on
 * paper, in a shop, and it has to survive a little dirt.
 */
export function buildQrMatrix(text: string): QrMatrix {
  const code = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const size = code.modules.size;

  const modules: boolean[][] = [];

  for (let row = 0; row < size; row += 1) {
    const line: boolean[] = [];

    for (let column = 0; column < size; column += 1) {
      line.push(code.modules.data[row * size + column] === 1);
    }

    modules.push(line);
  }

  return { size, modules };
}

/**
 * The code of a text, as an SVG that can be put in an HTML page.
 *
 * The quiet zone of two modules is kept around the code: without it a
 * scanner cannot find the code.
 */
export function qrToSvg(
  matrix: QrMatrix,
  options: { sizeMm: number; marginModules?: number },
): string {
  const margin = options.marginModules ?? 2;
  const total = matrix.size + margin * 2;

  const path: string[] = [];

  matrix.modules.forEach((line, row) => {
    line.forEach((dark, column) => {
      if (dark) {
        path.push(`M${column + margin} ${row + margin}h1v1h-1z`);
      }
    });
  });

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${options.sizeMm.toFixed(2)}mm" ` +
    `height="${options.sizeMm.toFixed(2)}mm" viewBox="0 0 ${total} ${total}" ` +
    `shape-rendering="crispEdges"><path d="${path.join('')}" fill="#000000"/></svg>`
  );
}

/** The code of a text, as an SVG, in one call. */
export function qrSvg(text: string, options: { sizeMm: number }): string {
  return qrToSvg(buildQrMatrix(text), options);
}
