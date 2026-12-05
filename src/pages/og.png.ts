/**
 * The Open Graph image (1200×630): a 2×2 collage of the first four project
 * screenshots, made at build time. It has no text, so it never goes stale when the
 * name or pitch changes; the title and description come from the page's meta tags.
 */
import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { orderedProjects } from '../data/projects';

const WIDTH = 1200;
const HEIGHT = 630;
const GAP = 28;
const BG = '#1b1a18';

export const GET: APIRoute = async () => {
  const shots = orderedProjects()
    .filter((p) => p.image)
    .slice(0, 4);
  const tileW = Math.floor((WIDTH - GAP * 3) / 2);
  const tileH = Math.floor((HEIGHT - GAP * 3) / 2);
  const radius = 10;
  const mask = Buffer.from(
    `<svg width="${tileW}" height="${tileH}"><rect width="${tileW}" height="${tileH}" rx="${radius}"/></svg>`,
  );

  const tiles = await Promise.all(
    shots.map(async (p, i) => {
      const input = await sharp(`src/assets/projects/${p.image}`)
        .resize(tileW, tileH, { fit: 'cover', position: 'left top' })
        .composite([{ input: mask, blend: 'dest-in' }])
        .png()
        .toBuffer();
      return {
        input,
        left: GAP + (i % 2) * (tileW + GAP),
        top: GAP + Math.floor(i / 2) * (tileH + GAP),
      };
    }),
  );

  const png = await sharp({ create: { width: WIDTH, height: HEIGHT, channels: 4, background: BG } })
    .composite(tiles)
    .png({ compressionLevel: 9 })
    .toBuffer();
  return new Response(new Uint8Array(png).buffer, { headers: { 'Content-Type': 'image/png' } });
};
