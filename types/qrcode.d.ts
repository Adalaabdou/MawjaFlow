/**
 * The typing of the `qrcode` package.
 *
 * The app only asks the package for the matrix of the code and draws the SVG
 * itself, so the package never has to draw anything and never needs a canvas.
 */
declare module 'qrcode' {
  /** The square matrix of the modules of a code. */
  export interface QrCodeBitMatrix {
    /** The width and the height of the matrix, in modules. */
    size: number;
    /** The modules, row by row: 1 is a dark module, 0 a light one. */
    data: Uint8Array;
  }

  /** A code, ready to be drawn. */
  export interface QrCode {
    modules: QrCodeBitMatrix;
    version: number;
    errorCorrectionLevel: number;
    maskPattern: number;
  }

  export interface QrCodeOptions {
    /** How much of the code can be lost and still be read. */
    errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
    /** The size of the code, 1 to 40. */
    version?: number;
  }

  /** Builds the matrix of a code, without drawing it. */
  export function create(text: string, options?: QrCodeOptions): QrCode;
}
