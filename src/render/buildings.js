// The roof plane, parapets and frontage are composed into a cached tile.
// Door positions, floor count and the exposed sides come from the footprint.
import { FLOOR_HEIGHT_PX, GROUND_FLOOR_HEIGHT_PX, TILE_SIZE } from '../config/constants.js';
import { art } from './art.js';

const vents = [
  [112, 555, 190, 182, 11, 11],
  [436, 550, 296, 187, 20, 13],
  [853, 528, 272, 217, 16, 13],
  [1250, 511, 197, 232, 11, 14],
];
const roofColors = ['#566a802b', '#a16e3526', '#1d365449', '#6673913b'];

function parapet(g, trim, x, y, angle, thickness) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  const shade = g.createLinearGradient(0, 0, 0, thickness + 7);
  shade.addColorStop(0, 'rgba(0,0,9,.78)');
  shade.addColorStop(0.5, 'rgba(2,7,18,.48)');
  shade.addColorStop(1, 'rgba(6,9,15,0)');
  g.fillStyle = shade;
  g.fillRect(0, 0, TILE_SIZE, thickness + 7);
  g.drawImage(trim, 81, 330, 688, 127, 0, -1, TILE_SIZE, thickness + 1);
  g.restore();
}

function roof(g, item, cutaway, hash) {
  const size = TILE_SIZE;
  const trim = art('trim');
  // Sample a continuous, world-aligned section of slate across all tiles.
  const x = (item.wx % (4 * size)) * 2;
  const y = (item.wy % (4 * size)) * 2;
  g.drawImage(art('materials'), x, 528 + y, size * 2, size * 2, 0, 0, size, size);
  g.fillStyle = roofColors[item.style] || roofColors[0];
  g.fillRect(0, 0, size, size);

  if (hash % 10 < 4) {
    const [sx, sy, sw, sh, width, height] = vents[(hash >>> 6) % vents.length];
    const left = 10 + (hash >>> 9) % (size - width - 21);
    const top = 10 + (hash >>> 16) % (size - height - 23);
    // A soft contact shadow is baked once into the cached roof tile.
    g.save();
    const density = g.getTransform().a;
    g.shadowColor = 'rgba(3,8,19,.83)';
    g.shadowBlur = 3.5 * density;
    g.shadowOffsetX = 3 * density;
    g.shadowOffsetY = 4 * density;
    g.drawImage(trim, sx, sy, sw, sh, left, top, width, height);
    g.restore();
  }

  if (!item.hasNorthBuilding) parapet(g, trim, 0, 0, 0, 7);
  if (!item.hasWestBuilding) parapet(g, trim, 0, size, -Math.PI / 2, 5);
  if (!item.hasEastBuilding) parapet(g, trim, size, 0, Math.PI / 2, 5);
  if (!item.hasSouthBuilding) {
    g.drawImage(trim, 81, 330, 688, 127, 0, size - 5, size, 8);
  }
  if (cutaway) {
    // Reduce the opacity once for the complete roof, including its ornaments.
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = 'rgba(0,0,0,.1)';
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(255,244,218,.7)';
    if (!item.hasNorthBuilding) g.fillRect(0, 0, size, 1);
    if (!item.hasWestBuilding) g.fillRect(0, 0, 1, size);
    if (!item.hasEastBuilding) g.fillRect(size - 1, 0, 1, size);
    if (!item.hasSouthBuilding) g.fillRect(0, size - 1, size, 1);
  }
}

// Each upper storey contains two bays, separated by a brick pier. Glass is
// overlaid separately in world.js so the light changes without a new sprite.
export const GLASS_X = [11, 44];
export const GLASS_WIDTH = 11;
export const GLASS_HEIGHT = 10;

function facade(g, item, wallHeight) {
  const front = art('frontages');
  const brick = item.style % 2 ? 0 : 512;
  const base = TILE_SIZE + wallHeight;
  const ground = base - GROUND_FLOOR_HEIGHT_PX;
  const shadow = g.createLinearGradient(0, base, 0, base + 11);
  shadow.addColorStop(0, 'rgba(3,7,14,.82)');
  shadow.addColorStop(0.42, 'rgba(5,9,17,.47)');
  shadow.addColorStop(1, 'rgba(7,12,20,0)');
  g.fillStyle = shadow;
  g.fillRect(3, base, TILE_SIZE, 11);
  for (let y = TILE_SIZE; y < ground; y += FLOOR_HEIGHT_PX) {
    g.drawImage(front, 272, brick + 52, 388, 128, 0, y, TILE_SIZE, FLOOR_HEIGHT_PX);
    for (const x of GLASS_X) {
      // Warm spill from the street behind the unlit sash is deliberately dim.
      g.globalAlpha = 0.85;
      g.drawImage(front, 344, 596, 60, 72, x, y + 4.5, GLASS_WIDTH, GLASS_HEIGHT);
      g.globalAlpha = 1;
    }
  }

  if (item.isDoorTile !== false) {
    g.drawImage(front, 569, brick + 280, 400, 232, 0, ground - 4, TILE_SIZE, GROUND_FLOOR_HEIGHT_PX + 4);
  } else {
    g.drawImage(front, 208, brick + 319, 396, 193, 0, ground, TILE_SIZE, GROUND_FLOOR_HEIGHT_PX);
    if (item.style !== 1) {
      // Shopfront canopies keep the side bays distinct from the main door.
      g.fillStyle = item.style === 3 ? '#512323' : '#173231';
      g.fillRect(1, ground + 3, TILE_SIZE - 2, 4);
      g.fillStyle = '#bf9364';
      g.fillRect(1, ground + 3, TILE_SIZE - 2, 0.8);
    }
  }
  if (item.style === 2 || item.style === 1) {
    g.fillStyle = item.style === 2 ? 'rgba(15,35,65,.2)' : 'rgba(116,72,48,.13)';
    g.fillRect(0, TILE_SIZE, TILE_SIZE, wallHeight);
  }
  g.fillStyle = 'rgba(8,9,18,.39)';
  g.fillRect(0, TILE_SIZE, TILE_SIZE, 5);
  if (!item.hasWestBuilding) g.drawImage(front, 8, brick, 46, 512, 0, TILE_SIZE, 5, wallHeight);
  if (!item.hasEastBuilding) g.drawImage(front, 1480, brick, 46, 512, TILE_SIZE - 5, TILE_SIZE, 5, wallHeight);
}

export function paintBuilding(g, item, wallHeight, cutaway, hash) {
  const h = TILE_SIZE + (item.hasSouthBuilding ? 0 : wallHeight);
  if (!item.hasEastBuilding) {
    const shade = g.createLinearGradient(TILE_SIZE, 0, TILE_SIZE + 12, 0);
    shade.addColorStop(0, 'rgba(6,10,19,.54)');
    shade.addColorStop(1, 'rgba(7,11,18,0)');
    g.fillStyle = shade;
    g.fillRect(TILE_SIZE, 4, 12, h);
  }
  if (!item.hasSouthBuilding && wallHeight > 0) facade(g, item, wallHeight);
  roof(g, item, cutaway, hash);
}
