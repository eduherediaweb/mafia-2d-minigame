// Street furniture is anchored at the same depth-sorted points as the old
// silhouettes. Cars and dumpsters take their dimensions from world/geometry.
import { TILE_SIZE } from '../config/constants.js';
import { PropType } from '../config/enums.js';
import { art } from './art.js';
import { warmLight } from './lighting.js';

const furniture = {
  tree: [24, 15, 225, 241, 61, 68],
  elm: [518, 5, 227, 251, 57, 64],
  hydrant: [62, 282, 146, 219, 14, 21],
  newsbox: [305, 278, 155, 227, 16, 23],
  trash: [570, 284, 138, 219, 14, 21],
  bench: [4, 561, 248, 188, 39, 27],
  meter: [598, 514, 80, 250, 10, 30],
};

const cars = [
  [49, 73, 547, 229], [675, 73, 534, 224],
  [45, 368, 550, 219], [664, 369, 553, 220],
  [49, 653, 533, 238], [661, 662, 557, 231],
];

const liveries = {
  '#0b0f14': 0, '#1f2937': 0, '#4b5563': 5, '#9ca3af': 5, '#e5e7eb': 4,
  '#b91c1c': 1, '#7f1d1d': 1, '#1d4ed8': 3, '#1e3a8a': 3, '#166534': 2,
  '#0f766e': 2, '#b45309': 4,
};

function shadow(g, x, y, w, h, opacity) {
  g.fillStyle = `rgba(6,11,20,${opacity})`;
  g.beginPath();
  g.ellipse(x, y, w, h, 0.19, 0, Math.PI * 2);
  g.fill();
}

export function drawLantern(g, x, y, height, light) {
  const sprite = art('street');
  if (!sprite) return;
  shadow(g, x + height * 0.13, y, height * 0.23, height * 0.05, 0.48);
  const lensY = y - height * 0.75;
  warmLight(g, x, lensY, height * 1.65, height * 1.52, light * 0.8);
  g.drawImage(sprite, 341, 7, 86, 249, x - height * 0.173, y - height, height * 0.346, height);
  if (light < 1) {
    g.fillStyle = `rgba(88,97,102,${0.83 * (1 - light)})`;
    g.beginPath();
    g.ellipse(x, lensY, height * 0.083, height * 0.092, 0, 0, Math.PI * 2);
    g.fill();
  }
  warmLight(g, x, lensY, height * 0.62, height * 0.62, light);
}

export function drawFurniture(g, kind, x, y, vertical = false) {
  const sprite = art('street');
  const bounds = furniture[kind];
  if (!sprite || !bounds) return false;
  const [sx, sy, sw, sh, w, h] = bounds;
  const tree = kind === 'tree' || kind === 'elm';
  const base = tree ? y + 6 : y;
  shadow(g, x + h * 0.2, base, w * 0.49, h * 0.16, 0.35);
  shadow(g, x, base - 1, w * 0.28, h * 0.07, 0.55);
  if (vertical) {
    g.save();
    g.translate(x, y - h / 3);
    g.rotate(Math.PI / 2);
    g.drawImage(sprite, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
    g.restore();
  } else {
    g.drawImage(sprite, sx, sy, sw, sh, x - w / 2, base - h, w, h);
  }
  return true;
}

export function drawPaintedProp(g, item, rect, light) {
  const { wx, wy, prop, color, vertical } = item;
  const x = wx + TILE_SIZE / 2;
  const y = wy + TILE_SIZE * 0.6;
  if (prop === PropType.CAR && rect && art('transport')) {
    const { x: left, y: top, w, h } = rect;
    const length = vertical ? h : w;
    const width = vertical ? w : h;
    g.save();
    g.fillStyle = 'rgba(4,8,13,.48)';
    g.beginPath();
    g.roundRect(left + 5, top + 5, w, h, 10);
    g.fill();
    g.translate(left + w / 2, top + h / 2);
    if (vertical) g.rotate(Math.PI / 2);
    const crop = cars[liveries[color] ?? 0];
    g.drawImage(art('transport'), ...crop, -length / 2, -width / 2, length, width);
    g.restore();
    return true;
  }
  const sheet = art('street');
  if (!sheet) return false;
  if (prop === PropType.STREETLIGHT) drawLantern(g, x, y, 61, light);
  else if (prop === PropType.TREE) {
    const variant = ((wx + wy) / TILE_SIZE) % 3;
    drawFurniture(g, variant ? 'tree' : 'elm', x, y);
  } else if (prop === PropType.HYDRANT) drawFurniture(g, 'hydrant', x, y);
  else if (prop === PropType.DUMPSTER && rect) {
    shadow(g, x + 3, rect.y + rect.h, rect.w * 0.65, 4, 0.46);
    g.drawImage(sheet, 270, 546, 238, 204, rect.x, rect.y - 3, rect.w, rect.h + 3);
  } else return false;
  return true;
}
