/**
 * Writing a file and sharing it.
 *
 * The files are written in the cache of the app: the system may delete them
 * when the phone needs space, and that is enough for a file that is printed
 * or sent right away.
 */
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** The type of a PDF file. */
export const PDF_MIME_TYPE = 'application/pdf';

/** The type of a spreadsheet file. */
export const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Writes a file in the cache of the app.
 *
 * @param name The name of the file, with its extension.
 * @param bytes The content of the file.
 * @returns The address of the file.
 */
export async function writeBytes(name: string, bytes: Uint8Array): Promise<string> {
  const file = new File(Paths.cache, name);

  file.create({ overwrite: true, intermediates: true });
  await file.write(bytes);

  return file.uri;
}

/**
 * Shares a file with the other applications of the phone.
 *
 * @returns false when the phone cannot share files.
 */
export async function shareFile(
  uri: string,
  options: { mimeType: string; dialogTitle?: string },
): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) {
    return false;
  }

  await Sharing.shareAsync(uri, {
    mimeType: options.mimeType,
    dialogTitle: options.dialogTitle,
  });

  return true;
}

/**
 * Writes a file and shares it.
 *
 * @returns false when the phone cannot share files.
 */
export async function shareBytes(
  name: string,
  bytes: Uint8Array,
  options: { mimeType: string; dialogTitle?: string },
): Promise<boolean> {
  const uri = await writeBytes(name, bytes);

  return shareFile(uri, options);
}
