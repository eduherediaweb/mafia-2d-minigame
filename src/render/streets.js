// Ground finishes are rasterized into the existing patch cache, never per frame.
import { CHUNK_PX, CHUNK_SIZE, TILE_SIZE } from '../config/constants.js';
import { TileType } from '../config/enums.js';
import { createMulberry32, hashChunkSeed } from '../core/rng.js';
import { art } from './art.js';

const tiles = new Map();

// The four quadrants of materials are asphalt, paving stones, roofing and lawn.
export function materialTile(index, tint = '') {
  const sheet = art('materials');
  if (!sheet) return null;
  const key = index + tint;
  if (tiles.has(key)) return tiles.get(key);
  const tile = document.createElement('canvas');
  const size = sheet.naturalWidth / 2;
  tile.width = tile.height = size;
  const g = tile.getContext('2d');
  g.drawImage(sheet, (index % 2) * size, Math.floor(index / 2) * size, size, size, 0, 0, size, size);
  if (tint) {
    g.fillStyle = tint;
    g.fillRect(0, 0, size, size);
  }
  tiles.set(key, tile);
  return tile;
}

// Break up the white paint at the scale of the aggregate underneath it.
// One tile of alpha variations, reused across crossings and cache rebuilds.
function crossingPaint() {
  if (tiles.has('paint')) return tiles.get('paint');
  const tile = document.createElement('canvas');
  tile.width = tile.height = TILE_SIZE * 2;
  const g = tile.getContext('2d');
  const image = g.createImageData(tile.width, tile.height);
  const rng = createMulberry32(0x711f48);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = 250;
    image.data[i + 1] = 235;
    image.data[i + 2] = 228;
    image.data[i + 3] = rng() < 0.045 ? 35 : 111 + rng() * 109;
  }
  g.putImageData(image, 0, 0);
  tiles.set('paint', tile);
  return tile;
}

export function groundSurfaces(g, originX, originY, chunk) {
  if (!art('materials')) return null;
  // Align the pattern at the world origin even across patch bleeds and chunks.
  const x = originX - chunk.cx * CHUNK_PX;
  const y = originY - chunk.cy * CHUNK_PX;
  function pattern(tile, repeatTiles = 4) {
    const brush = g.createPattern(tile, 'repeat');
    brush.setTransform(new DOMMatrix().translate(x, y).scale(TILE_SIZE * repeatTiles / tile.width));
    return brush;
  }
  const earth = pattern(materialTile(3, 'rgba(126,79,56,.29)'));
  return {
    asphalt: pattern(materialTile(0)),
    crossing: pattern(crossingPaint(), 1),
    concrete: pattern(materialTile(1)),
    pavers: pattern(materialTile(1, 'rgba(177,121,73,.18)'), 2),
    alley: pattern(materialTile(1, 'rgba(16,23,34,.5)'), 2),
    grass: pattern(materialTile(3)),
    dirt: earth,
    sand: earth,
  };
}

// A sandy spot fades into the same earth as its neighbours. Only the rim
// against paving gets a shadow and loose gravel. Seed in world coordinates
// so the two sides of a patch bleed always agree.
function finishPlot(g, chunk, i, j, x, y, material) {
  const size = TILE_SIZE;
  const rng = createMulberry32(hashChunkSeed(chunk.generation.seed,
    chunk.cx * CHUNK_SIZE + i, chunk.cy * CHUNK_SIZE + j));
  const grass = material === 'grass';
  const sand = material === 'sand';
  if (sand) {
    const cx = x + size / 2, cy = y + size / 2;
    const dust = g.createRadialGradient(cx, cy, 2, cx, cy, size / 2);
    dust.addColorStop(0, 'rgba(200,156,98,.38)');
    dust.addColorStop(1, 'rgba(176,132,88,0)');
    g.fillStyle = dust;
    g.fillRect(x, y, size, size);
  }
  const ground = chunk.groundMaterial;
  const neighbours = [ground[j - 1][i], ground[j][i + 1], ground[j + 1][i], ground[j][i - 1]];
  for (let k = 0; k < neighbours.length; k++) {
    const m = neighbours[k];
    if (m === 'grass' || m === 'dirt' || m === 'sand') continue;
    g.save();
    g.translate(x + size / 2, y + size / 2);
    g.rotate(k * Math.PI / 2);
    g.translate(-size / 2, -size / 2);
    const shade = g.createLinearGradient(0, 0, 0, 10);
    shade.addColorStop(0, 'rgba(12,9,10,.78)');
    shade.addColorStop(0.35, 'rgba(22,16,11,.42)');
    shade.addColorStop(1, 'rgba(30,18,14,0)');
    g.fillStyle = shade;
    g.fillRect(0, 0, size, 10);
    g.fillStyle = 'rgba(207,183,148,.33)';
    g.fillRect(0, 0, size, 0.9);
    for (let n = 0; n < 34; n++) {
      const px = rng() * (size - 3);
      const py = 2 + rng() * 6;
      g.fillStyle = n % 2 ? 'rgba(12,19,10,.48)' : grass ? '#a4a85888' : '#c1a17f80';
      g.fillRect(px, py, grass ? 0.8 : 0.8 + rng() * 2, grass ? -rng() * 5 : 1);
    }
    g.restore();
  }
}

// A single articulated stone lip on each exposed side of the pavement. Join
// adjacent sides with a radius at street corners, preserving the road width.
export function drawGroundEdges(g, x, y, chunk, width, height) {
  const t = TILE_SIZE;
  const last = CHUNK_SIZE - 2;
  const stone = new Path2D();
  const joints = new Path2D();
  const road = (i, j) => chunk.ground[j][i] === TileType.ASPHALT;
  const minX = Math.max(1, Math.floor(-x / t));
  const minY = Math.max(1, Math.floor(-y / t));
  const maxX = Math.min(last, Math.floor((width - x) / t));
  const maxY = Math.min(last, Math.floor((height - y) / t));
  for (let j = minY; j <= maxY; j++) {
    for (let i = minX; i <= maxX; i++) {
      if (road(i, j)) continue;
      const left = road(i - 1, j), right = road(i + 1, j);
      const above = road(i, j - 1), below = road(i, j + 1);
      const u = x + i * t, v = y + j * t;
      const material = chunk.groundMaterial[j][i];
      if (material === 'grass' || material === 'dirt' || material === 'sand') {
        finishPlot(g, chunk, i, j, u, v, material);
      }
      for (const dy of [0, t]) {
        if (dy ? !below : !above) continue;
        const sign = dy ? -1 : 1;
        const sy = v + dy + sign * 2;
        if (left) {
          stone.moveTo(u + 2, sy + sign * 10);
          stone.quadraticCurveTo(u + 2, sy, u + 12, sy);
        } else stone.moveTo(u, sy);
        stone.lineTo(u + t - (right ? 12 : 0), sy);
        if (right) stone.quadraticCurveTo(u + t - 2, sy, u + t - 2, sy + sign * 10);
        for (let k = 16; k < t; k += t / 2) {
          joints.moveTo(u + k, sy - 2);
          joints.lineTo(u + k, sy + 2);
        }
      }
      for (const dx of [0, t]) {
        if (dx ? !right : !left) continue;
        const sx = u + dx + (dx ? -2 : 2);
        stone.moveTo(sx, v + (above ? 12 : 0));
        stone.lineTo(sx, v + t - (below ? 12 : 0));
        for (let k = 16; k < t; k += t / 2) {
          joints.moveTo(sx - 2, v + k);
          joints.lineTo(sx + 2, v + k);
        }
      }
    }
  }
  g.save();
  g.lineWidth = 6;
  g.strokeStyle = '#2c292b';
  g.stroke(stone);
  g.lineWidth = 4;
  g.strokeStyle = '#9b8e82';
  g.stroke(stone);
  g.lineWidth = 1;
  g.strokeStyle = '#494145';
  g.stroke(joints);
  g.translate(-1, -1);
  g.strokeStyle = 'rgba(255,235,202,.59)';
  g.stroke(stone);
  g.restore();
}
