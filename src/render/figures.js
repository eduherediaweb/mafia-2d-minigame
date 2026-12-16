// Screen-aligned, foot-anchored figures. Sheet columns identify organizations,
// rows are separate front/back paintings. Match state never contains art data.
import { art, preloadArt } from './art.js';

const organizations = [
  'COSA_NOSTRA', 'BRATVA', 'YAKUZA', 'TRIADS',
  'NDRANGHETA', 'CARTEL', 'NIGERIAN_AYE', 'MOCRO_MAFFIA',
];

// Tight source bounds (including a small transparent gutter) keep the shoes
// on the same baseline when turning. Front row followed by back row.
const frames = {
  'bosses-1': [
    [44, 22, 131, 241], [208, 20, 150, 243], [374, 31, 141, 232], [558, 25, 129, 238],
    [44, 276, 132, 245], [208, 277, 149, 244], [389, 288, 128, 233], [559, 281, 131, 240],
  ],
  'bosses-2': [
    [35, 24, 143, 242], [202, 16, 148, 250], [380, 14, 141, 252], [549, 21, 144, 245],
    [36, 281, 141, 246], [200, 275, 145, 252], [381, 272, 137, 255], [552, 280, 135, 247],
  ],
  'crew-1': [
    [46, 20, 124, 245], [208, 22, 144, 243], [371, 27, 143, 238], [558, 27, 128, 238],
    [46, 277, 128, 246], [206, 278, 147, 245], [385, 283, 131, 240], [560, 282, 131, 241],
  ],
  'crew-2': [
    [39, 26, 134, 241], [203, 27, 146, 241], [380, 27, 139, 240], [553, 25, 138, 243],
    [39, 278, 134, 245], [212, 280, 138, 243], [381, 279, 138, 243], [556, 277, 137, 246],
  ],
  extras: [
    [42, 17, 136, 251], [208, 24, 142, 244], [381, 28, 134, 240], [553, 26, 131, 242],
    [42, 272, 137, 258], [208, 279, 143, 251], [386, 285, 131, 244], [556, 283, 132, 246],
  ],
};

const cache = new Map();
const MAX_FIGURES = 96;
let warmup;

// Spread crew recolouring over idle periods. A new match supersedes any
// pending work. Visible figures can still be requested immediately.
export async function prepareCrew(teams) {
  if (typeof requestIdleCallback !== 'function') return;
  const pending = [];
  warmup = pending;
  await preloadArt();
  if (warmup !== pending) return;
  for (const { id, coat, skins } of teams) {
    for (const skinColor of skins) {
      for (let unitId = 0; unitId < (id === 'COSA_NOSTRA' ? 3 : 1); unitId++) {
        const config = { orgId: id, coatColor: coat, skinColor, unitId };
        pending.push([config, false], [config, true]);
      }
    }
  }
  function fill(deadline) {
    if (warmup !== pending) return;
    const end = performance.now() + 2;
    while (pending.length && deadline.timeRemaining() > 1 && performance.now() < end) {
      figureFor(...pending.pop());
    }
    if (pending.length) requestIdleCallback(fill);
    else warmup = null;
  }
  requestIdleCallback(fill);
}

function rgb(hex) {
  const packed = parseInt(hex.slice(1), 16);
  return [packed >> 16, (packed >> 8) & 255, packed & 255];
}

function tailor(sprite, config) {
  const g = sprite.getContext('2d', { willReadFrequently: true });
  const image = g.getImageData(0, 0, sprite.width, sprite.height);
  const pixels = image.data;
  const coat = rgb(config.coatColor || '#3f6212');
  const skin = rgb(config.skinColor || '#c99b72');
  const uniform = config.isCop || config.isSpecialForce;
  const skinBase = config.orgId === 'NIGERIAN_AYE' ? 100 : 207;
  // Preserve the artist's shadows, amber rim, shirt, metal trim and hair.
  // Only olive fabric takes the seat colour. Faces and hands keep the
  // deterministic skin-tone variation of the original renderer.
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    if (config.hitFlash) {
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
      continue;
    }
    const r = pixels[i], green = pixels[i + 1], b = pixels[i + 2];
    const y = i / (4 * sprite.width * sprite.height);
    const fabric = y > 0.38 || green > r * 1.18;
    if (!uniform && fabric && green > r * 0.77 && b < green * 0.68 && green > 8) {
      const strength = Math.min(1, (green / Math.max(1, r) - 0.77) * 8,
        (green * 0.68 - b) / 9, Math.max(0, (178 - r) / 48));
      const shade = (r + green) / 158;
      for (let k = 0; k < 3; k++) {
        const color = (coat[k] + 13) * shade + Math.max(0, green - 91) * 0.6;
        pixels[i + k] += (color - pixels[i + k]) * strength;
      }
    } else if (r > 55 && r > green * 1.18 && green > b * 1.13 &&
        ((y > 0.19 && y < 0.45) || (y > 0.69 && y < 0.82))) {
      const warmth = Math.min(1, (r - green) / 32);
      const tone = 1 + (skin[0] / skinBase - 1) * warmth * 0.8;
      pixels[i] *= tone;
      pixels[i + 1] *= tone;
      pixels[i + 2] *= tone;
    }
  }
  g.putImageData(image, 0, 0);
}

/** Cache by visual identity, never unit id. Each variant is coloured just once. */
export function figureFor(config, facingUp) {
  const index = organizations.indexOf(config.orgId);
  let name = 'extras';
  let column = config.isSpecialForce ? 1 : 0;
  if (!config.isCop && !config.isSpecialForce) {
    if (index < 0) return null;
    const officer = config.isBoss || config.isUnderboss;
    const variant = !officer && !config.isCaptain && index === 0 ? config.unitId % 3 : 0;
    if (variant > 0) column = variant + 1;
    else {
      name = (officer ? 'bosses-' : 'crew-') + (index < 4 ? '1' : '2');
      column = index % 4;
    }
  }
  const sheet = art(name);
  if (!sheet) return null;
  const frame = column + (facingUp ? 4 : 0);
  const palette = config.hitFlash ? 'flash' : config.coatColor + config.skinColor;
  const key = name + frame + palette;
  if (cache.has(key)) return cache.get(key);
  const [x, y, w, h] = frames[name][frame];
  const sprite = document.createElement('canvas');
  sprite.width = w;
  sprite.height = h;
  const g = sprite.getContext('2d', { willReadFrequently: true });
  g.drawImage(sheet, x, y, w, h, 0, 0, w, h);
  tailor(sprite, config);
  if (cache.size >= MAX_FIGURES) cache.delete(cache.keys().next().value);
  cache.set(key, sprite);
  return sprite;
}

export function figureHeight(config) {
  if (config.isBoss) return 47;
  if (config.isUnderboss || config.isSpecialForce) return 43;
  return config.isCaptain || config.isCop ? 41 : 38;
}

// Cache the penumbra separately so light always comes from the upper left,
// even when the figure turns. The feet sit at (14, 6) in this small tile.
let shadow;

function makeShadow() {
  const tile = document.createElement('canvas');
  tile.width = 56 * 3;
  tile.height = 24 * 3;
  const g = tile.getContext('2d');
  g.scale(3, 3);
  g.translate(14, 6);
  g.shadowColor = 'rgba(5,12,22,.45)';
  g.shadowBlur = 4;
  g.fillStyle = 'rgba(7,14,25,.32)';
  g.beginPath();
  g.moveTo(-9, -1);
  g.quadraticCurveTo(-6, 4, 3, 7);
  g.quadraticCurveTo(6, 11, 18, 12);
  g.lineTo(22, 12);
  g.bezierCurveTo(25, 16, 43, 16, 38, 13);
  g.lineTo(34, 11);
  g.quadraticCurveTo(33, 9, 28, 8);
  g.lineTo(22, 4);
  g.lineTo(8, -2);
  g.lineTo(2, -1);
  g.lineTo(5, 1);
  g.lineTo(-2, -1);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(8,9,13,.25)';
  g.beginPath();
  g.ellipse(1, 0, 11, 2.4, -0.07, 0, Math.PI * 2);
  g.fill();
  return tile;
}

export function drawFigureShadow(g, h) {
  if (!shadow) shadow = makeShadow();
  const scale = h / 47;
  g.drawImage(shadow, -14 * scale, -6 * scale, 56 * scale, 24 * scale);
}

export function drawFigure(g, sprite, config, side, step) {
  const h = figureHeight(config);
  const w = h * sprite.width / sprite.height * (config.isBoss ? 1.08 : 1);
  g.save();
  g.scale(side, 1);
  // The sleeve on the leading side is articulated by the existing hand pass.
  // Cut out only the resting fist; the other hand stays in the painting.
  g.beginPath();
  g.moveTo(-w / 2, -h);
  g.lineTo(w / 2, -h);
  g.lineTo(w / 2, -h * 0.42);
  g.lineTo(w * 0.32, -h * 0.35);
  g.lineTo(w * 0.31, -h * 0.18);
  g.lineTo(w * 0.58, -h * 0.16);
  g.lineTo(w * 0.58, 0);
  g.lineTo(-w * 0.58, 0);
  g.closePath();
  g.clip();
  if (!step) {
    g.drawImage(sprite, -w / 2, -h, w, h);
  } else {
    // Separate trouser legs pivot under the hem; no scaling of the stride.
    const hem = Math.round(sprite.height * 0.805);
    const legH = h * (1 - hem / sprite.height);
    const split = Math.round(sprite.width / 2);
    for (const foot of [-1, 1]) {
      const stride = foot * step;
      g.save();
      g.translate(foot * w * 0.21, -legH - Math.max(0, stride) * 1.4);
      g.rotate(stride * 0.25);
      g.drawImage(sprite, foot === 1 ? split : 0, hem, split, sprite.height - hem,
        (foot === 1 ? 0 : -w / 2) - foot * w * 0.21, 0, w / 2, legH);
      g.restore();
    }
    g.drawImage(sprite, 0, 0, sprite.width, hem + 4, -w / 2, -h, w, h - legH + 0.75);
  }
  g.restore();
  if (config.isCaptain || config.isUnderboss) {
    g.fillStyle = config.isCaptain ? '#ebe6db' : '#f8c454';
    g.fillRect(-side * 6 - 2, -h * 0.53, 4, 1.3);
    if (config.isUnderboss) g.fillRect(-side * 6 - 2, -h * 0.53 + 2, 4, 1.3);
  }
  if (config.armor > 0 && !config.isSpecialForce) {
    g.strokeStyle = '#a4d5e8';
    g.lineWidth = 0.9;
    g.fillStyle = 'rgba(13,25,40,.72)';
    g.beginPath();
    g.roundRect(-5.3, -h * 0.48, 10.6, 8.5, 2);
    g.fill();
    g.stroke();
  }
}
