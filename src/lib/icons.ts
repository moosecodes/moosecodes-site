import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

/** Renders public/favicon.svg to a square PNG (for favicon-32.png and apple-touch-icon.png). */
export async function faviconPng(size: number): Promise<ArrayBuffer> {
  const svg = await readFile('public/favicon.svg');
  const png = await sharp(svg, { density: 72 * Math.ceil(size / 32) })
    .resize(size, size)
    .png()
    .toBuffer();
  return new Uint8Array(png).buffer;
}
