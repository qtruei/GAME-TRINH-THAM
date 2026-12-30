/**
 * Bounded 3D Distance Attenuation & Air-Absorption Helper for Làng Vũ Đại 3D.
 *
 * Guarantees:
 * - Zero audio bleed outside fixed `maxDistance` (`dist >= maxDistance` => `inRange: false`, `gain: 0`)
 * - Smooth natural decay `G(d) = (1 - u)^power` inside `(refDistance, maxDistance)`
 * - Progressive high-frequency air-absorption lowpass as distance approaches `maxDistance`
 */

export const AUDIO_RANGE_PRESETS = Object.freeze({
  doorInteract: Object.freeze({ refDistance: 1.2, maxDistance: 9.0, power: 1.9, minLowpassHz: 1500 }),
  pig: Object.freeze({ refDistance: 1.5, maxDistance: 9.0, power: 1.9, minLowpassHz: 1450 }),
  npcVoice: Object.freeze({ refDistance: 1.8, maxDistance: 11.0, power: 1.85, minLowpassHz: 1600 }),
  npcVoiceAlert: Object.freeze({ refDistance: 3.0, maxDistance: 22.0, power: 1.65, minLowpassHz: 1500 }),
  watchmanFootstep: Object.freeze({ refDistance: 1.5, maxDistance: 12.0, power: 2.0, minLowpassHz: 1350 }),
  zoneDrip: Object.freeze({ refDistance: 1.8, maxDistance: 10.0, power: 1.9, minLowpassHz: 1500 }),
  zoneClock: Object.freeze({ refDistance: 1.8, maxDistance: 12.0, power: 1.85, minLowpassHz: 1450 }),
  zoneMarket: Object.freeze({ refDistance: 2.5, maxDistance: 15.0, power: 1.8, minLowpassHz: 1450 }),
  buffalo: Object.freeze({ refDistance: 2.5, maxDistance: 15.0, power: 1.75, minLowpassHz: 1350 }),
  dogCalm: Object.freeze({ refDistance: 2.5, maxDistance: 16.0, power: 1.75, minLowpassHz: 1400 }),
  dogAggressive: Object.freeze({ refDistance: 3.0, maxDistance: 22.0, power: 1.65, minLowpassHz: 1450 }),
  natureLocal: Object.freeze({ refDistance: 2.5, maxDistance: 17.0, power: 1.7, minLowpassHz: 1400 }),
  watchmanMo: Object.freeze({ refDistance: 4.0, maxDistance: 28.0, power: 1.55, minLowpassHz: 1350 }),
  distantLandmark: Object.freeze({ refDistance: 5.0, maxDistance: 32.0, power: 1.5, minLowpassHz: 1250 }),
});

/**
 * Compute bounded distance attenuation & air-absorption lowpass frequency.
 * Pass a reusable `out` object in hot per-frame loops for zero GC allocations.
 *
 * @param {number} dx
 * @param {number} dy
 * @param {number} dz
 * @param {{ refDistance?: number, maxDistance?: number, power?: number, minLowpassHz?: number }} [options]
 * @param {{ dist: number, inRange: boolean, gain: number, airLowpassHz: number, normDist: number } | null} [out]
 * @returns {{ dist: number, inRange: boolean, gain: number, airLowpassHz: number, normDist: number }}
 */
export function computeDistanceAttenuation(dx, dy, dz, options = null, out = null) {
  const opts = options || {};
  const refDistance = Number.isFinite(opts.refDistance) ? Math.max(0.2, opts.refDistance) : 2.0;
  const maxDistance = Number.isFinite(opts.maxDistance)
    ? Math.max(refDistance + 0.5, opts.maxDistance)
    : 16.0;
  const power = Number.isFinite(opts.power) ? Math.max(1.0, opts.power) : 1.75;
  const minLowpassHz = Number.isFinite(opts.minLowpassHz) ? Math.max(400, opts.minLowpassHz) : 1400;
  const res = out || { dist: 0, inRange: true, gain: 1.0, airLowpassHz: 20000, normDist: 0 };

  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(dz)) {
    res.dist = 0;
    res.inRange = true;
    res.gain = 1.0;
    res.airLowpassHz = 20000;
    res.normDist = 0;
    return res;
  }

  const dist = Math.hypot(dx, dy, dz);
  if (dist >= maxDistance) {
    res.dist = dist;
    res.inRange = false;
    res.gain = 0.0;
    res.airLowpassHz = minLowpassHz;
    res.normDist = 1.0;
    return res;
  }
  if (dist <= refDistance) {
    res.dist = dist;
    res.inRange = true;
    res.gain = 1.0;
    res.airLowpassHz = 20000;
    res.normDist = 0.0;
    return res;
  }

  const u = (dist - refDistance) / (maxDistance - refDistance);
  const gain = Math.pow(1.0 - u, power);
  // Exponential frequency rolloff from 20kHz down to minLowpassHz as u goes 0 -> 1
  const airLowpassHz = Math.round(20000 * Math.pow(minLowpassHz / 20000, Math.pow(u, 1.15)));
  const audible = gain > 0.0005;
  res.dist = dist;
  res.inRange = audible;
  res.gain = audible ? gain : 0.0;
  res.airLowpassHz = airLowpassHz;
  res.normDist = u;
  return res;
}

/**
 * Convenience wrapper for two `{ x, y, z }` positions.
 * Pass a reusable `out` object in hot per-frame loops for zero GC allocations.
 */
export function computeWorldDistanceAttenuation(listenerPos, sourcePos, options = null, out = null) {
  if (
    !listenerPos ||
    !sourcePos ||
    !Number.isFinite(listenerPos.x) ||
    !Number.isFinite(listenerPos.z) ||
    !Number.isFinite(sourcePos.x) ||
    !Number.isFinite(sourcePos.z)
  ) {
    const res = out || { dist: 0, inRange: true, gain: 1.0, airLowpassHz: 20000, normDist: 0 };
    res.dist = 0;
    res.inRange = true;
    res.gain = 1.0;
    res.airLowpassHz = 20000;
    res.normDist = 0;
    return res;
  }
  const dy =
    Number.isFinite(listenerPos.y) && Number.isFinite(sourcePos.y)
      ? sourcePos.y - listenerPos.y
      : 0;
  return computeDistanceAttenuation(
    sourcePos.x - listenerPos.x,
    dy,
    sourcePos.z - listenerPos.z,
    options,
    out
  );
}
