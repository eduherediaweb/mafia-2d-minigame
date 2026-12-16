// Perimeter city limit belt drawn outside the playable grid.
// The world already makes these chunks impassable (they do not exist); this is
// purely visual, so the player reads the edge as city infrastructure instead of void.
//
// Each side gets a deterministic theme from the world seed: highway, solid
// building block, river quay, open sea or rail yard. The four sides always use
// four different themes, and the inner edge always has a physical barrier.

import { CHUNK_PX, TILE_SIZE } from '../config/constants.js';
import { art } from './art.js';
import { drawLantern } from './props.js';
import { warmLight, wetReflection } from './lighting.js';
import { materialTile } from './streets.js';
import { drawCityBackdrop } from './backdrop.js';
import { reflectionAt } from './weather.js';
import { state } from '../core/state.js';
import { createMulberry32, hashChunkSeed } from '../core/rng.js';

const BAND_WIDTH = TILE_SIZE * 4;
const THEMES = ['highway', 'building', 'river', 'sea', 'rail'];
const HAZARD_HEIGHT = 10;

let cachedThemeSeed = null;
let cachedThemes = null;

function gridSide() {
  const configured = Number(state.currentGridSize);
  if (Number.isFinite(configured) && configured > 0) return configured;
  const generated = Number(state.world?.generation?.gridSize);
  if (Number.isFinite(generated) && generated > 0) return generated;
  return 15;
}

export function edgeThemesForSeed(seed) {
  const rng = createMulberry32(hashChunkSeed(Number(seed) >>> 0 || 1, 881, 337));
  const order = [...THEMES];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const selected = order.slice(0, 4);
  const isWater = (theme) => theme === 'river' || theme === 'sea';
  const touching = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
  ];
  for (const [a, b] of touching) {
    if (isWater(selected[a]) && isWater(selected[b])) {
      // River and sea are different themes, but two adjacent water sides read
      // as the same border. Swap one for the omitted theme so water never touches water.
      selected[b] = order[4];
      break;
    }
  }
  return {
    top: selected[0],
    right: selected[1],
    bottom: selected[2],
    left: selected[3],
  };
}

function edgeThemes() {
  const seed = Number(state.currentWorldSeed ?? state.world?.generation?.seed ?? 1) >>> 0;
  if (seed === cachedThemeSeed && cachedThemes) return cachedThemes;
  cachedThemeSeed = seed;
  cachedThemes = edgeThemesForSeed(seed);
  return cachedThemes;
}

// All geometry below uses the visible length of a side, even on a 25×25 map.
// u runs along the edge, v across the belt; upright art uses screen axes.
const LAMP_SPACING = 280;
const LAMP_OFFSET = 80 - BAND_WIDTH;
const HALF = BAND_WIDTH / 2;

function repeat(start, interval, origin = 0) {
  return Math.floor((start - origin) / interval) * interval + origin;
}

function cover(g, start, end, material, fallback) {
  const tile = materialTile(material);
  if (tile) {
    const pattern = g.createPattern(tile, 'repeat');
    pattern.setTransform(new DOMMatrix().scale(0.5));
    g.fillStyle = pattern;
  } else g.fillStyle = fallback;
  g.fillRect(start, 0, end - start, BAND_WIDTH);
}

function stonework(g, start, end, y, h, rail = false) {
  const sheet = art('trim');
  g.fillStyle = '#433b39';
  g.fillRect(start, y + h * 0.26, end - start, h * 0.74);
  if (!sheet) {
    g.fillStyle = '#90857a';
    g.fillRect(start, y, end - start, h * 0.4);
    return;
  }
  // Start and end inside matching pillars, so adjoining spans share a post.
  const span = rail ? 414 : 344;
  for (let x = repeat(start, span); x < end; x += span) {
    if (rail) g.drawImage(sheet, 88, 85, 1361, 161, x, y, span + 0.5, h);
    else g.drawImage(sheet, 85, 329, 1370, 136, x, y, span + 0.5, h);
  }
}

function highway(g, start, end, near, vertical, light) {
  cover(g, start, end, 0, '#17191f');
  for (let u = repeat(start - 90, LAMP_SPACING, LAMP_OFFSET); u < end + 100; u += LAMP_SPACING) {
    g.save();
    g.translate(u, HALF);
    if (vertical) g.transform(0, 1, 1, 0, 0, 0);
    wetReflection(g, 0, -66, 165, 256, light * 0.52);
    wetReflection(g, 0, 29, 152, 165, light * 0.93);
    warmLight(g, 0, 0, 150, 128, light * 0.42);
    g.restore();
  }
  g.fillStyle = 'rgba(230,220,217,.68)';
  for (let u = repeat(start, 72, -BAND_WIDTH); u < end; u += 72) {
    g.fillRect(u, BAND_WIDTH * 0.3, 34, 2.2);
    g.fillRect(u, BAND_WIDTH * 0.7, 34, 2.2);
  }
  g.fillStyle = 'rgba(7,9,15,.55)';
  g.fillRect(start, HALF, end - start, 13);
  stonework(g, start, end, HALF - 7, 14);
  stonework(g, start, end, near ? BAND_WIDTH - 32 : 0, 24, true);
  stonework(g, start, end, near ? 0 : BAND_WIDTH - 12, 12);
  const border = near ? BAND_WIDTH - HAZARD_HEIGHT : 0;
  g.fillStyle = '#272327';
  g.fillRect(start, border, end - start, HAZARD_HEIGHT);
  for (let u = repeat(start, 72, -BAND_WIDTH); u < end; u += 72) {
    g.fillStyle = '#83776d';
    g.fillRect(u, border + 1, 36, 7);
    g.fillStyle = '#edab20';
    g.fillRect(u, border + 1, 18, 7);
    g.fillStyle = 'rgba(255,235,180,.55)';
    g.fillRect(u, border + 1, 36, 1.5);
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.fillRect(u, border + 6, 36, 2);
  }
  for (let u = repeat(start - 60, LAMP_SPACING, LAMP_OFFSET); u < end + 60; u += LAMP_SPACING) {
    g.save();
    g.translate(u, HALF);
    if (vertical) g.transform(0, 1, 1, 0, 0, 0);
    drawLantern(g, 0, 13, 64, light);
    g.restore();
  }
}

function water(g, start, end, near, vertical, river, gridPx, light, outer, depth) {
  const sheet = art('waterfront');
  g.fillStyle = river ? '#07222c' : '#0a2539';
  g.fillRect(start, outer, end - start, depth);
  if (sheet) {
    // The wave crests stay horizontal on every shore, even on a wide display.
    g.save();
    if (vertical) g.transform(0, 1, 1, 0, 0, 0);
    const left = vertical ? outer : start;
    const top = vertical ? start : outer;
    const right = vertical ? outer + depth : end;
    const bottom = vertical ? end : outer + depth;
    const w = 352;
    const h = 271;
    const bank = !vertical && near ? BAND_WIDTH : 0;
    for (let y = repeat(top, h, bank); y < bottom; y += h) {
      g.save();
      g.translate(0, y);
      if (Math.round((y - bank) / h) % 2) {
        g.translate(0, h);
        g.scale(1, -1);
      }
      g.globalAlpha = 0.4 + light * 0.6;
      for (let x = repeat(left, w); x < right; x += w) {
        g.drawImage(sheet, 3, 1, 1248, 622, x, 0, w + 0.4, h + 0.4);
      }
      g.restore();
    }
    g.restore();
    // Small glints on the wave crests follow the match clock. Light is
    // concentrated under the bridge, with shorter sparkles farther away.
    if (light > 0) {
      g.save();
      if (vertical) g.transform(0, 1, 1, 0, 0, 0);
      const time = ((state.gameHour || 0) + (state.tickTimer || 0) / (state.tickDuration || 15)) * Math.PI * 8;
      g.fillStyle = '#ffe5a0';
      for (let x = repeat(left - 32, w / 2, w / 4); x < right + 32; x += w / 2) {
        for (let y = repeat(top - 3, 10); y < bottom + 2; y += 10) {
          const phase = x * 0.21 + y * 0.39;
          const wave = Math.sin(time + phase);
          const distance = Math.abs((y - bank) % (2 * h));
          const falloff = Math.max(0, 1 - Math.min(distance, 2 * h - distance) / h);
          if (wave <= 0 || !falloff) continue;
          g.globalAlpha = light * falloff * wave * 0.64;
          g.fillRect(x + Math.sin(phase * 2.4) * 21 - wave * 3, y + wave, 2 + wave * 5, 1);
        }
      }
      g.restore();
    }
    if (!river) {
      g.fillStyle = 'rgba(28,92,139,.23)';
      g.fillRect(start, outer, end - start, depth);
    }
  }
  const boat = art('transport');
  const mooring = gridPx * (river ? 0.22 : 0.56);
  if (boat && mooring + 240 >= start && mooring < end) {
    const v = near ? 47 : 145;
    g.fillStyle = 'rgba(0,6,12,.48)';
    g.fillRect(mooring + 9, v + 13, 172, 62);
    if (river) g.drawImage(boat, 31, 970, 568, 222, mooring, v, 190, 74);
    else g.drawImage(boat, 639, 958, 581, 240, mooring, v, 217, 90);
  }
  const quay = near ? BAND_WIDTH - 25 : 0;
  g.fillStyle = 'rgba(2,10,16,.47)';
  g.fillRect(start, near ? quay - 9 : quay + 21, end - start, 13);
  stonework(g, start, end, quay, 25);
  for (let u = repeat(start, 97, 63); u < end + 8; u += 97) {
    const v = quay + 13;
    for (const [radius, offset, color] of [[6, 2, '#1d1818'], [5, 0, '#694a31'], [4, -1, '#c1996d'], [2, -2, '#fff0bd']]) {
      g.beginPath();
      g.arc(u + offset * 0.5, v + offset, radius, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
    }
  }
}

function railYard(g, start, end, near) {
  cover(g, start, end, 0, '#191819');
  const sheet = art('trim');
  for (const v of [78, 178]) {
    g.fillStyle = 'rgba(16,12,17,.59)';
    g.fillRect(start, v - 23, end - start, 46);
    for (let u = repeat(start, 15); u < end; u += 15) {
      g.fillStyle = '#49382e';
      g.fillRect(u, v - 19, 8, 38);
      g.fillStyle = '#765547';
      g.fillRect(u, v - 19, 1, 38);
    }
    for (const offset of [-14, 14]) {
      g.fillStyle = '#373637';
      g.fillRect(start, v + offset, end - start, 5);
      g.fillStyle = '#ab9782';
      g.fillRect(start, v + offset, end - start, 1.5);
    }
    for (let u = repeat(start - 170, 172, v); u < end; u += 172) {
      const n = Math.round((u - v) / 172);
      if ((n + (v === 78 ? 2 : 0)) % 5 === 0 || (v === 78 && n % 3)) continue;
      g.fillStyle = '#121117';
      g.fillRect(u + 6, v - 18, 163, 46);
      if (sheet) g.drawImage(sheet, n % 2 ? 38 : 788, 805, 714, 185, u, v - 23, 172, 46);
    }
  }
  stonework(g, start, end, near ? BAND_WIDTH - 26 : 0, 26, true);
}

function block(g, start, end, near, vertical) {
  cover(g, start, end, 2, '#202732');
  const wall = art('frontages');
  const trim = art('trim');
  g.save();
  if (vertical) g.transform(0, 1, 1, 0, 0, 0);
  const bay = vertical ? 226 : 262;
  for (let u = repeat(start, bay); u < end; u += bay) {
    const n = Math.round(u / bay);
    const x = vertical ? 0 : u;
    const y = vertical ? u : 0;
    const w = vertical ? BAND_WIDTH : bay;
    const h = vertical ? bay : BAND_WIDTH;
    const base = y + h - (vertical ? 8 : 23);
    g.fillStyle = 'rgba(10,12,18,.44)';
    g.fillRect(x, y, w, 9);
    g.fillRect(x, y, 7, h);
    if (wall && !vertical && near) {
      g.drawImage(wall, 0, n % 2 ? 512 : 0, 1536, 512, x, base - 83, w, 83);
    }
    if (trim) {
      g.drawImage(trim, 41, 332, 1456, 131, x, base - 92, w, 11);
      g.drawImage(trim, 435, 548, 294, 189, x + 47, y + 71, 33, 22);
      g.drawImage(trim, 855, 525, 268, 220, x + w - 61, y + 42, 24, 21);
    }
  }
  g.restore();
  stonework(g, start, end, near ? BAND_WIDTH - 22 : 0, 22);
}

function drawSide(g, theme, start, end, gridPx, near, vertical, light, reach) {
  if (end <= start) return;
  const origin = near ? -BAND_WIDTH : gridPx;
  g.save();
  if (vertical) g.transform(0, 1, 1, 0, origin, 0);
  else g.translate(0, origin);
  const shore = theme === 'river' || theme === 'sea';
  const depth = shore ? Math.max(BAND_WIDTH, Math.ceil(reach)) : BAND_WIDTH;
  const outer = near ? BAND_WIDTH - depth : 0;
  g.beginPath();
  g.rect(start, outer, end - start, depth);
  g.clip();
  if (theme === 'highway') highway(g, start, end, near, vertical, light);
  else if (theme === 'rail') railYard(g, start, end, near);
  else if (theme === 'building') block(g, start, end, near, vertical);
  else water(g, start, end, near, vertical, theme === 'river', gridPx, light, outer, depth);
  const limit = near ? BAND_WIDTH : 0;
  const fade = (near ? -1 : 1) * (shore ? BAND_WIDTH * 2.4 : BAND_WIDTH);
  const fog = g.createLinearGradient(0, limit, 0, limit + fade);
  fog.addColorStop(0, 'rgba(8,12,20,0)');
  fog.addColorStop(0.72, 'rgba(8,12,20,.12)');
  fog.addColorStop(1, 'rgba(6,10,19,.79)');
  g.fillStyle = fog;
  g.fillRect(start, outer, end - start, depth);
  g.restore();
}

function edgeLight() {
  return reflectionAt((state.gameHour || 0) + (state.tickTimer || 0) / (state.tickDuration || 15));
}

export function drawCityEdge(g, left, top, viewW, viewH) {
  if (!g) return;
  const grid = gridSide() * CHUNK_PX;
  const right = left + viewW, bottom = top + viewH;
  if (left >= 0 && top >= 0 && right <= grid && bottom <= grid) return;
  if (left < -BAND_WIDTH || top < -BAND_WIDTH || right > grid + BAND_WIDTH || bottom > grid + BAND_WIDTH) {
    drawCityBackdrop(g, left, top, viewW, viewH);
  }
  const themes = edgeThemes();
  const light = edgeLight();
  const x = Math.floor(left), x2 = Math.ceil(right);
  const y = Math.max(0, Math.floor(top)), y2 = Math.min(grid, Math.ceil(bottom));
  if (top < 0) drawSide(g, themes.top, x, x2, grid, true, false, light, -top);
  if (bottom > grid) drawSide(g, themes.bottom, x, x2, grid, false, false, light, bottom - grid);
  if (left < 0) drawSide(g, themes.left, y, y2, grid, true, true, light, -left);
  if (right > grid) drawSide(g, themes.right, y, y2, grid, false, true, light, right - grid);
}

// Amber streaks from the elevated avenue continue on the lower street.
// Draw after the terrain, beneath props, buildings, units and targeting.
export function drawEdgeReflections(g, left, top, right, bottom) {
  if (top > BAND_WIDTH || bottom < 0 || edgeThemes().top !== 'highway') return;
  const light = edgeLight();
  if (!light) return;
  const grid = gridSide() * CHUNK_PX;
  g.save();
  g.beginPath();
  g.rect(0, 0, grid, BAND_WIDTH);
  g.clip();
  for (let x = repeat(left - 90, LAMP_SPACING / 2, LAMP_OFFSET); x < right + 90; x += LAMP_SPACING / 2) {
    const primary = (x - LAMP_OFFSET) % LAMP_SPACING === 0;
    wetReflection(g, x, 20, primary ? 132 : 93, primary ? 245 : 170, light * (primary ? 0.8 : 0.53));
    // The stone curb catches a narrower, brighter streak than the road.
    warmLight(g, x, TILE_SIZE, 64, 77, light * (primary ? 0.48 : 0.32));
    wetReflection(g, x, TILE_SIZE, primary ? 79 : 52, primary ? 141 : 89, light * 0.63);
  }
  g.restore();
}
