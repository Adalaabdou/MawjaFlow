/**
 * Generates the placeholder app icons without any image dependency.
 *
 * The Expo template icons are Expo branded and large binaries, so MawjaFlow ships its own
 * neutral placeholder instead: a solid brand tile with a white NFC ring.
 * Run `npm run assets:icons` to regenerate them.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const IMAGES_DIR = join(ROOT, 'assets', 'images');

const BRAND = [0x1d, 0x4e, 0xd8, 0xff]; // #1D4ED8
const WHITE = [0xff, 0xff, 0xff, 0xff];
const TRANSPARENT = [0x00, 0x00, 0x00, 0x00];

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  // The CRC covers the chunk type and its data.
  const typed = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typed), 0);
  return Buffer.concat([length, typed, crc]);
}

function encodePng(width, height, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // colour type: RGBA
  header[10] = 0; // deflate
  header[11] = 0; // adaptive filtering
  header[12] = 0; // no interlace

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter type "none"
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Creates an RGBA buffer filled with one colour. */
function fill(width, height, colour) {
  const pixels = Buffer.alloc(width * height * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = colour[0];
    pixels[i + 1] = colour[1];
    pixels[i + 2] = colour[2];
    pixels[i + 3] = colour[3];
  }
  return pixels;
}

/** Draws a white NFC ring (an annulus) in the middle of the tile. */
function drawRing(pixels, width, height, radius, thickness) {
  const cx = width / 2;
  const cy = height / 2;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const distance = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (distance > radius - thickness / 2 && distance < radius + thickness / 2) {
        const offset = (y * width + x) * 4;
        pixels[offset] = WHITE[0];
        pixels[offset + 1] = WHITE[1];
        pixels[offset + 2] = WHITE[2];
        pixels[offset + 3] = WHITE[3];
      }
    }
  }
}

function write(name, buffer) {
  mkdirSync(IMAGES_DIR, { recursive: true });
  writeFileSync(join(IMAGES_DIR, name), buffer);
  console.log(`assets/images/${name} (${Math.round(buffer.length / 1024)} KB)`);
}

// Main app icon: brand tile with the NFC ring.
const iconSize = 1024;
const icon = fill(iconSize, iconSize, BRAND);
drawRing(icon, iconSize, iconSize, iconSize * 0.28, iconSize * 0.035);
write('icon.png', encodePng(iconSize, iconSize, icon));

// Android adaptive icon: a solid background and a transparent foreground with the ring.
const adaptiveSize = 432;
const background = fill(adaptiveSize, adaptiveSize, BRAND);
write('android-icon-background.png', encodePng(adaptiveSize, adaptiveSize, background));

const foreground = fill(adaptiveSize, adaptiveSize, TRANSPARENT);
drawRing(foreground, adaptiveSize, adaptiveSize, adaptiveSize * 0.26, adaptiveSize * 0.035);
write('android-icon-foreground.png', encodePng(adaptiveSize, adaptiveSize, foreground));

const monochrome = fill(adaptiveSize, adaptiveSize, TRANSPARENT);
drawRing(monochrome, adaptiveSize, adaptiveSize, adaptiveSize * 0.26, adaptiveSize * 0.035);
write('android-icon-monochrome.png', encodePng(adaptiveSize, adaptiveSize, monochrome));

// Splash icon: the ring alone on a transparent background.
const splashSize = 512;
const splash = fill(splashSize, splashSize, TRANSPARENT);
drawRing(splash, splashSize, splashSize, splashSize * 0.3, splashSize * 0.045);
write('splash-icon.png', encodePng(splashSize, splashSize, splash));

// Web favicon.
const faviconSize = 64;
const favicon = fill(faviconSize, faviconSize, BRAND);
drawRing(favicon, faviconSize, faviconSize, faviconSize * 0.28, faviconSize * 0.05);
write('favicon.png', encodePng(faviconSize, faviconSize, favicon));
