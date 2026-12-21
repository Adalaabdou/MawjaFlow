/**
 * A small writer of ZIP files.
 *
 * A spreadsheet is a ZIP of XML files. The entries are stored without
 * compression: the file is a little bigger, but the app needs no library to
 * compress it, and the format stays exactly the one the readers expect.
 *
 * The format is the one of the PKWARE specification: a header of the file, a
 * header of the directory, and the end of the directory.
 */

/** One file of the archive. */
export interface ZipEntry {
  /** The path of the file inside the archive. */
  name: string;
  /** The content of the file. */
  content: Uint8Array;
}

/** The signature of the header of a file. */
const LOCAL_HEADER = 0x04034b50;

/** The signature of the header of an entry of the directory. */
const CENTRAL_HEADER = 0x02014b50;

/** The signature of the end of the directory. */
const END_OF_DIRECTORY = 0x06054b50;

/** The version of the format that is written. */
const VERSION = 20;

/** The name of a file is written in UTF-8. */
const FLAG_UTF8 = 0x0800;

/** The date of every file: the first of January 1980, the oldest a ZIP can hold. */
const DOS_DATE = 33;

/** The time of every file: midnight. */
const DOS_TIME = 0;

/**
 * The bytes of a text, in UTF-8.
 *
 * The encoder is written here: the runtime of the phone cannot be trusted to
 * have one, and the names and the content of the files are UTF-8 anyway.
 */
export function utf8Bytes(text: string): Uint8Array {
  const bytes: number[] = [];

  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;

    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }

  return new Uint8Array(bytes);
}

/** The table of the CRC-32, computed once. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);

  for (let index = 0; index < 256; index += 1) {
    let value = index;

    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }

    table[index] = value >>> 0;
  }

  return table;
})();

/**
 * The CRC-32 of a content, as the ZIP format writes it.
 *
 * The reader of the archive checks it: a wrong value means a broken file.
 */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;

  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Builds a ZIP file that holds the entries.
 *
 * The entries are stored, not compressed, and the order is kept.
 */
export function buildZip(entries: ZipEntry[]): Uint8Array {
  const prepared = entries.map((entry) => ({
    name: utf8Bytes(entry.name),
    content: entry.content,
    crc: crc32(entry.content),
    offset: 0,
  }));

  const localSize = prepared.reduce(
    (total, entry) => total + 30 + entry.name.length + entry.content.length,
    0,
  );
  const centralSize = prepared.reduce((total, entry) => total + 46 + entry.name.length, 0);

  const output = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(output.buffer);

  let offset = 0;

  // The files, one after the other.
  for (const entry of prepared) {
    entry.offset = offset;

    view.setUint32(offset, LOCAL_HEADER, true);
    view.setUint16(offset + 4, VERSION, true);
    view.setUint16(offset + 6, FLAG_UTF8, true);
    view.setUint16(offset + 8, 0, true);
    view.setUint16(offset + 10, DOS_TIME, true);
    view.setUint16(offset + 12, DOS_DATE, true);
    view.setUint32(offset + 14, entry.crc, true);
    view.setUint32(offset + 18, entry.content.length, true);
    view.setUint32(offset + 22, entry.content.length, true);
    view.setUint16(offset + 26, entry.name.length, true);
    view.setUint16(offset + 28, 0, true);

    offset += 30;

    output.set(entry.name, offset);
    offset += entry.name.length;

    output.set(entry.content, offset);
    offset += entry.content.length;
  }

  const centralOffset = offset;

  // The directory: one entry per file.
  for (const entry of prepared) {
    view.setUint32(offset, CENTRAL_HEADER, true);
    view.setUint16(offset + 4, VERSION, true);
    view.setUint16(offset + 6, VERSION, true);
    view.setUint16(offset + 8, FLAG_UTF8, true);
    view.setUint16(offset + 10, 0, true);
    view.setUint16(offset + 12, DOS_TIME, true);
    view.setUint16(offset + 14, DOS_DATE, true);
    view.setUint32(offset + 16, entry.crc, true);
    view.setUint32(offset + 20, entry.content.length, true);
    view.setUint32(offset + 24, entry.content.length, true);
    view.setUint16(offset + 28, entry.name.length, true);
    view.setUint16(offset + 30, 0, true);
    view.setUint16(offset + 32, 0, true);
    view.setUint16(offset + 34, 0, true);
    view.setUint16(offset + 36, 0, true);
    view.setUint32(offset + 38, 0, true);
    view.setUint32(offset + 42, entry.offset, true);

    offset += 46;

    output.set(entry.name, offset);
    offset += entry.name.length;
  }

  // The end of the directory.
  view.setUint32(offset, END_OF_DIRECTORY, true);
  view.setUint16(offset + 4, 0, true);
  view.setUint16(offset + 6, 0, true);
  view.setUint16(offset + 8, prepared.length, true);
  view.setUint16(offset + 10, prepared.length, true);
  view.setUint32(offset + 12, offset - centralOffset, true);
  view.setUint32(offset + 16, centralOffset, true);
  view.setUint16(offset + 20, 0, true);

  return output;
}
