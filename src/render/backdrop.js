// Subtle, deterministic city decoration drawn behind the generated map.
// It fills the world around the playable chunks, so the camera never sees a flat void.

import { art } from './art.js';

const PATTERN_SIZE = 192;
const patternCache = new WeakMap();

function backdropReady() {
  return art('materials') && art('trim') && art('frontages');
}

export function createCityBackdropCanvas() {
  const surface = document.createElement('canvas');
  surface.width = PATTERN_SIZE;
  surface.height = PATTERN_SIZE;
  const g = surface.getContext('2d');

  g.fillStyle = '#060608';
  g.fillRect(0, 0, PATTERN_SIZE, PATTERN_SIZE);

  if (backdropReady()) {
    // Recede into smaller, dimly lit blocks beyond the playable city.
    g.drawImage(art('materials'), 0, 0, 528, 528, 0, 0, 192, 192);
    for (const [x, y, w, h] of [[4, 5, 116, 87], [130, 5, 58, 87], [4, 104, 78, 82], [92, 104, 96, 82]]) {
      g.fillStyle = 'rgba(0,0,9,.62)';
      g.fillRect(x + 3, y + 4, w, h);
      g.drawImage(art('materials'), 0, 528, w * 3, h * 3, x, y, w, h);
      g.drawImage(art('frontages'), 0, y === 5 ? 512 : 0, w * 8, 320, x, y + h - 22, w, 22);
      g.drawImage(art('trim'), 80, 330, 688, 127, x, y + h - 25, w, 5);
      g.drawImage(art('trim'), 436, 550, 296, 187, x + w * 0.3, y + w * 0.2, 13, 9);
    }
    g.fillStyle = 'rgba(4,8,17,.83)';
    g.fillRect(0, 0, PATTERN_SIZE, PATTERN_SIZE);
    return surface;
  }

  // Four-by-four blocks with 12px streets between them.
  const cell = PATTERN_SIZE / 4;
  for (let by = 0; by < 4; by++) {
    for (let bx = 0; bx < 4; bx++) {
      const x = bx * cell + 6;
      const y = by * cell + 6;
      const w = cell - 12;
      const h = cell - 12;

      g.fillStyle = '#0a0a10';
      g.fillRect(x, y, w, h);
      g.strokeStyle = '#0d0d15';
      g.lineWidth = 1;
      g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      // Faint roof details / windows.
      g.fillStyle = '#141b28';
      for (let wy = y + 7; wy < y + h - 5; wy += 13) {
        for (let wx = x + 7; wx < x + w - 5; wx += 15) {
          if ((wx + wy) % 3 === 0) g.fillRect(wx, wy, 3, 2);
        }
      }
    }
  }

  // Sparse street markings.
  g.fillStyle = '#11111a';
  for (let i = 0; i < 4; i++) {
    const at = i * cell;
    g.fillRect(at + 18, 0, 3, 5);
    g.fillRect(at + 18, PATTERN_SIZE - 5, 3, 5);
    g.fillRect(0, at + 18, 5, 3);
    g.fillRect(PATTERN_SIZE - 5, at + 18, 5, 3);
  }

  return surface;
}

/** Fill a world-space rect with the cached backdrop pattern. */
export function drawCityBackdrop(ctx, left, top, width, height) {
  if (!ctx || typeof document === 'undefined') return;
  let entry = patternCache.get(ctx);
  const ready = Boolean(backdropReady());
  if (!entry || entry.ready !== ready) {
    const pattern = ctx.createPattern(createCityBackdropCanvas(), 'repeat');
    if (!pattern) return;
    entry = { pattern, ready };
    patternCache.set(ctx, entry);
  }
  ctx.save();
  ctx.fillStyle = entry.pattern;
  ctx.fillRect(left, top, width, height);
  ctx.restore();
}
