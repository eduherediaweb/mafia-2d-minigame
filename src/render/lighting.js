// Small reusable light passes. Keep highlights separate from the ground cache
// so the clock can change continuously without repainting a district.
import { art } from './art.js';

let reflection;
let glow;

function makeGlow() {
  const surface = document.createElement('canvas');
  surface.width = surface.height = 160;
  const g = surface.getContext('2d');
  const bloom = g.createRadialGradient(80, 80, 0, 80, 80, 80);
  bloom.addColorStop(0, '#ffde8a');
  bloom.addColorStop(0.17, 'rgba(255,169,61,.64)');
  bloom.addColorStop(0.52, 'rgba(252,144,36,.19)');
  bloom.addColorStop(1, 'rgba(247,122,24,0)');
  g.fillStyle = bloom;
  g.fillRect(0, 0, 160, 160);
  return surface;
}

function makeReflection(sheet) {
  const surface = document.createElement('canvas');
  surface.width = 196;
  surface.height = 480;
  const g = surface.getContext('2d');
  g.drawImage(sheet, 182, 632, 325, 612, 0, 0, surface.width, surface.height);
  // Feather the edges of the streak. A bright flexible centre carries the
  // broken highlights down any material, including a change at the curb.
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createLinearGradient(0, 0, 196, 0);
  mask.addColorStop(0, 'transparent');
  mask.addColorStop(0.3, '#000');
  mask.addColorStop(0.7, '#000');
  mask.addColorStop(1, 'transparent');
  g.fillStyle = mask;
  g.fillRect(0, 0, 196, 480);
  const falloff = g.createLinearGradient(0, 0, 0, 480);
  falloff.addColorStop(0, 'transparent');
  falloff.addColorStop(0.19, '#000');
  falloff.addColorStop(0.62, '#000');
  falloff.addColorStop(1, 'transparent');
  g.fillStyle = falloff;
  g.fillRect(0, 0, 196, 480);
  return surface;
}

export function warmLight(g, x, y, w, h, opacity) {
  if (opacity <= 0.01) return;
  if (!glow) glow = makeGlow();
  g.save();
  g.globalCompositeOperation = 'screen';
  g.globalAlpha *= opacity;
  g.drawImage(glow, x - w / 2, y - h / 2, w, h);
  g.restore();
}

export function wetReflection(g, x, y, w, h, opacity) {
  const sheet = art('waterfront');
  if (!sheet || opacity <= 0.01) return;
  if (!reflection) reflection = makeReflection(sheet);
  g.save();
  g.globalAlpha *= opacity;
  g.globalCompositeOperation = 'screen';
  g.drawImage(reflection, x - w / 2, y - h * 0.2, w, h);
  g.restore();
}
