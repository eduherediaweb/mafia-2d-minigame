import { assetUrl } from '../core/assetUrl.js';

const key = 'mafia.combatAudio';
const groups = {
  death: ['Aliento'],
  eliminated: ['Veredicto'],
  glock: ['Glock', 'GlockB'],
  mp9: ['MP9', 'MP9b'],
  ricochet: ['Rebote', 'ReboteB'],
  miss: ['Fallo'],
  hit: ['Impacto'],
  throw: ['Lanzamiento'],
  ignite: ['Molotov', 'Fuego'],
};

export function readCombatMode() {
  try {
    if (localStorage.getItem(key) === 'original') return 'original';
  } catch { /* Storage can be disabled. */ }
  return 'realistic';
}

let mode = readCombatMode();
export function setCombatMode(value) {
  mode = value === 'original' ? 'original' : 'realistic';
  try { localStorage.setItem(key, mode); } catch { /* Session only. */ }
}

// Decode once per context. A missing file must never silence a combat event.
const banks = new WeakMap();
export function prepareCombatSamples(ctx) {
  if (!ctx || mode === 'original') return;
  if (banks.has(ctx)) return banks.get(ctx).ready;
  const bank = { buffers: new Map(), next: new Map() };
  banks.set(ctx, bank);
  bank.ready = Promise.all(Object.values(groups).flat().map(async name => {
    try {
      const response = await fetch(assetUrl('sfx/' + name + '.wav'));
      if (!response.ok) return;
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      bank.buffers.set(name, buffer);
    } catch { /* Keep the synthesized effect. */ }
  }));
  return bank.ready;
}

export function playCombatSample(ctx, dest, kind) {
  if (mode === 'original') return false;
  if (!banks.has(ctx)) prepareCombatSamples(ctx);
  const { buffers, next } = banks.get(ctx);
  const names = groups[kind];
  if (!names.every(name => buffers.has(name))) return false;

  const start = ctx.currentTime;
  const play = (name, delay = 0) => {
    const source = ctx.createBufferSource();
    source.buffer = buffers.get(name);
    source.connect(dest);
    source.start(start + delay);
  };
  if (kind === 'ignite') {
    play(names[0]);
    play(names[1], 0.17);
  } else {
    const index = next.get(kind) || 0;
    play(names[index]);
    next.set(kind, (index + 1) % names.length);
  }
  return true;
}
