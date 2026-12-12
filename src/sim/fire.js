// Molotov cocktail: arc impact, persistent fire zones and the lingering burn.
// Host-authoritative like every other sim system: guests read fires from the
// snapshot and never tick them. Fire ignores armor and damages every faction.

import { MOLOTOV } from '../config/balance.js';
import { state, forEachUnit } from '../core/state.js';
import { emit } from '../core/events.js';
import { applyDamageToNpc } from './combat.js';

/** True when a point has no generated chunk, i.e. river/sea outside the city. */
function isWaterPoint(x, y) {
  if (!state.world || !state.world.worldToTile || !state.world.getChunk) return false;
  const tile = state.world.worldToTile(x, y);
  return !state.world.getChunk(tile.cx, tile.cy);
}

/**
 * Walk the throw line and stop at the last walkable point. Only buildings (and
 * the city edge/water) are solid for a lobbed bottle; units, cars and props are
 * flown over. Returns the impact point plus whether it landed in water.
 */
export function traceMolotovImpact(unit, tx, ty) {
  const dx = tx - unit.x;
  const dy = ty - unit.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= 0.001) {
    return { x: unit.x, y: unit.y, dist: 0, blocked: false, water: isWaterPoint(unit.x, unit.y) };
  }
  const clamped = Math.min(dist, MOLOTOV.throwRange);
  const ux = dx / dist;
  const uy = dy / dist;
  const step = 8;
  let lastX = unit.x;
  let lastY = unit.y;
  for (let d = 12; d <= clamped + 0.001; d += step) {
    const px = unit.x + ux * d;
    const py = unit.y + uy * d;
    if (!state.world.isWalkable(px, py)) {
      return {
        x: lastX,
        y: lastY,
        dist: Math.max(0, d - step),
        blocked: true,
        water: isWaterPoint(px, py),
      };
    }
    lastX = px;
    lastY = py;
  }
  const targetX = unit.x + ux * clamped;
  const targetY = unit.y + uy * clamped;
  if (!state.world.isWalkable(targetX, targetY)) {
    return { x: lastX, y: lastY, dist: clamped, blocked: true, water: isWaterPoint(targetX, targetY) };
  }
  return {
    x: targetX,
    y: targetY,
    dist: clamped,
    blocked: false,
    water: isWaterPoint(targetX, targetY),
  };
}

function rainActive() {
  return Boolean(state.weather && state.weather.raining);
}

/** Linear flight time from throw distance: 0.4 s up to 1.2 s at max range. */
export function molotovFlightTime(distance) {
  const clamped = Math.max(0, Math.min(MOLOTOV.throwRange, Number(distance) || 0));
  const ratio = MOLOTOV.throwRange > 0 ? clamped / MOLOTOV.throwRange : 0;
  return (
    MOLOTOV.minFlightTime +
    (MOLOTOV.maxFlightTime - MOLOTOV.minFlightTime) * ratio
  );
}

/** Prime time plus the distance-scaled flight time before the puddle ignites. */
export function molotovThrowDelay(distance) {
  return MOLOTOV.primeTime + molotovFlightTime(distance);
}

function fireLifeElapsed(fire) {
  const duration = Math.max(0, Number(fire?.duration) || 0);
  const remaining = Math.max(0, Number(fire?.remaining) || 0);
  return Math.max(0, duration - remaining);
}

/**
 * Extra flame-surface pulse over the constant base footprint: 50% → 100% over
 * the first 2 s, hold, then back down to 50% over the final 2 s. The damage
 * footprint itself does not scale.
 */
export function fireSurfaceScale(fire) {
  const duration = Math.max(0, Number(fire?.duration) || 0);
  const elapsed = fireLifeElapsed(fire);
  const expand = Math.max(0.01, MOLOTOV.expandTime);
  const shrink = Math.max(0.01, MOLOTOV.shrinkTime);
  const minScale = Math.max(0, Math.min(1, MOLOTOV.minScale));
  if (elapsed < expand) return minScale + (1 - minScale) * (elapsed / expand);
  if (elapsed <= Math.max(expand, duration - shrink)) return 1;
  const shrinkProgress = Math.min(1, (elapsed - (duration - shrink)) / shrink);
  return 1 - (1 - minScale) * shrinkProgress;
}

/** Constant damaging oval: `along` follows the throw line, `cross` is across it. */
export function fireBaseRadii(fire) {
  return {
    along: Math.max(0, Number(fire?.directionalRadius) || MOLOTOV.directionalRadius),
    cross: Math.max(0, Number(fire?.radius) || MOLOTOV.radius),
    angle: Number(fire?.angle) || 0,
  };
}

/** Extra visual surface inside the constant damaging footprint. */
export function fireSurfaceRadii(fire) {
  const base = fireBaseRadii(fire);
  const scale = fireSurfaceScale(fire);
  return {
    along: base.along * scale,
    cross: base.cross * scale,
    angle: base.angle,
  };
}

/** Point-in-rotated-ellipse test for the constant damaging footprint. */
export function fireContainsPoint(fire, x, y, padding = 0) {
  if (!fire || (fire.delay || 0) > 0) return false;
  const { along, cross, angle } = fireBaseRadii(fire);
  const rx = along + padding;
  const ry = cross + padding;
  if (rx <= 0 || ry <= 0) return false;
  const dx = x - fire.x;
  const dy = y - fire.y;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const localX = dx * cos + dy * sin;
  const localY = -dx * sin + dy * cos;
  return (localX / rx) ** 2 + (localY / ry) ** 2 <= 1;
}

function pushFire(fire) {
  if (state.fires.length >= MOLOTOV.maxActiveFires) {
    const dropped = state.fires.shift();
    if (dropped) {
      emit('molotov:extinguished', { x: dropped.x, y: dropped.y, reason: 'limit' });
    }
  }
  state.fires.push(fire);
}

/** True when the unit currently stands inside an active (landed) fire. */
export function getFireAtUnit(unit) {
  if (!unit) return null;
  for (let i = 0; i < state.fires.length; i++) {
    const fire = state.fires[i];
    if (fireContainsPoint(fire, unit.x, unit.y)) return fire;
  }
  return null;
}

export function isUnitInFire(unit) {
  return Boolean(getFireAtUnit(unit));
}

/**
 * Throw the active molotov at a world point. The bottle only travels as a
 * delayed fire (so damage starts when it lands); host simulation owns it.
 */
export function throwMolotov(unit, tx, ty) {
  if (!unit || !state.gameStarted) return false;
  if (unit.weapon !== 'molotov') return false;
  if (!unit.molotovOwned || (unit.bottles || 0) <= 0) return false;
  if ((unit.molotovCooldown || 0) > 0) return false;
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return false;

  const impact = traceMolotovImpact(unit, tx, ty);
  const throwDistance = Math.hypot(impact.x - unit.x, impact.y - unit.y);
  const flightTime = molotovFlightTime(throwDistance);
  const delay = MOLOTOV.primeTime + flightTime;
  const angle = Math.atan2(impact.y - unit.y, impact.x - unit.x);
  unit.bottles -= 1;
  unit.molotovCooldown = MOLOTOV.throwCooldown;
  unit.facing = angle;
  const isPlayer = unit === state.player;

  emit('molotov:thrown', {
    x1: unit.x,
    y1: unit.y,
    x2: impact.x,
    y2: impact.y,
    primeTime: MOLOTOV.primeTime,
    flightTime,
    angle,
    faction: unit.faction,
    isPlayer,
    water: impact.water,
  });

  if (impact.water) return true;

  const raining = rainActive();
  const duration = MOLOTOV.duration * (raining ? MOLOTOV.rainDurationMultiplier : 1);
  const fire = {
    id: state.nextFireId++,
    x: impact.x,
    y: impact.y,
    startX: unit.x,
    startY: unit.y,
    angle,
    radius: MOLOTOV.radius,
    directionalRadius: MOLOTOV.directionalRadius,
    duration,
    remaining: duration,
    delay,
    faction: unit.faction,
  };
  pushFire(fire);
  return true;
}

/** Apply one 0.5 s damage tick to every unit inside a fire or still burning. */
function applyFireDamageTick() {
  const units = [];
  forEachUnit((unit) => units.push(unit));
  const burnDuration = MOLOTOV.burnDuration * (rainActive() ? MOLOTOV.rainBurnMultiplier : 1);

  for (const unit of units) {
    const fire = getFireAtUnit(unit);
    if (fire) {
      unit.burnTimer = burnDuration;
      unit.burnFaction = fire.faction;
      applyDamageToNpc(
        unit,
        MOLOTOV.damagePerTick,
        '#fb923c',
        '🔥',
        null,
        fire.faction,
        false,
        { ignoreArmor: true, source: 'fire' }
      );
      continue;
    }
    if ((unit.burnTimer || 0) > 0) {
      applyDamageToNpc(
        unit,
        MOLOTOV.burnDamagePerTick,
        '#f97316',
        '🔥',
        null,
        unit.burnFaction || null,
        false,
        { ignoreArmor: true, source: 'fire' }
      );
    }
  }
}

/** Per-step fire tick: flight delays, lifetimes, burn decay and damage pulses. */
export function tickFires(dt) {
  for (let i = state.fires.length - 1; i >= 0; i--) {
    const fire = state.fires[i];
    if (fire.delay > 0) {
      fire.delay = Math.max(0, fire.delay - dt);
      if (fire.delay === 0) {
        emit('molotov:ignited', {
          x: fire.x,
          y: fire.y,
          radius: fire.radius,
          faction: fire.faction,
        });
      }
      continue;
    }
    fire.remaining -= dt;
    if (fire.remaining <= 0) {
      state.fires.splice(i, 1);
      emit('molotov:extinguished', { x: fire.x, y: fire.y, reason: 'expired' });
    }
  }

  forEachUnit((unit) => {
    if ((unit.burnTimer || 0) > 0) {
      unit.burnTimer = Math.max(0, unit.burnTimer - dt);
      if (unit.burnTimer === 0) unit.burnFaction = null;
    }
  });

  state.fireTickTimer -= dt;
  if (state.fireTickTimer <= 0) {
    // Keep the remainder so long frames do not lose pulses.
    state.fireTickTimer += MOLOTOV.tickInterval;
    if (state.fireTickTimer <= 0) state.fireTickTimer = MOLOTOV.tickInterval;
    applyFireDamageTick();
  }
}

/**
 * Nearest walkable point outside every fire currently covering the unit.
 * Used by AI (all ranks) to step out instead of cooking in place.
 */
export function findFireEscapePoint(unit) {
  if (!unit) return null;
  let rx = 0;
  let ry = 0;
  let maxRadius = 0;
  let count = 0;
  for (let i = 0; i < state.fires.length; i++) {
    const fire = state.fires[i];
    if (!fireContainsPoint(fire, unit.x, unit.y)) continue;
    count++;
    const radii = fireBaseRadii(fire);
    maxRadius = Math.max(maxRadius, radii.along, radii.cross);
    const dx = unit.x - fire.x;
    const dy = unit.y - fire.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.001) {
      rx += dx / len;
      ry += dy / len;
    }
  }
  if (count === 0) return null;
  if (Math.hypot(rx, ry) < 0.001) {
    rx = Math.cos(unit.facing || 0);
    ry = Math.sin(unit.facing || 0);
  }
  const len = Math.hypot(rx, ry) || 1;
  const body = unit.bodyRadius ?? 12;
  const distance = maxRadius + body + 28;
  const x = unit.x + (rx / len) * distance;
  const y = unit.y + (ry / len) * distance;
  if (state.world && state.world.findNearestWalkablePoint) {
    return state.world.findNearestWalkablePoint(x, y, body) || { x, y };
  }
  return { x, y };
}
