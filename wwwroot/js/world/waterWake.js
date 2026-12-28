import * as THREE from 'three';

// Each packed vec4 carries the world-space centre, radius and remaining strength.
// Newest first, so reducing the mobile budget retains the most recent wavefronts.
export function createWaterWake() {
  const waves = Array.from({length: 6}, () => new THREE.Vector4(0, 0, 0, 0));
  const times = new Float64Array(waves.length);
  const energy = new Float32Array(waves.length);
  const count = { value: 0 };
  let previous = 'dry';
  let last = -Infinity;
  let side = 1;
  let lastX=0, lastZ=0;
  const lifetime = 1.55;

  function reset() {
    count.value = 0;
    previous = 'dry';
    last = -Infinity;
  }

  function update(time, speed, mode, x, z, mobile) {
    const boat = mode === 'boat';
    const swim = mode === 'swim';
    const wet = (boat || swim || mode === 'wade') && Number.isFinite(x) && Number.isFinite(z);
    if (time < last) reset();
    const budget = mobile ? 3 : waves.length;
    count.value = Math.min(count.value, budget);
    while (count.value && time - times[count.value - 1] >= lifetime) count.value--;
    const entering = wet && mode !== previous;
    const cadence = Math.max(mobile ? .49 : .26, (boat ? 1.2 : swim ? 1.35 : .92) / Math.max(.3, speed));
    if (wet && (entering || (speed > .25 && time - last >= cadence))) {
      const dx = x - lastX, dz = z - lastZ;
      lastX=x; lastZ=z;
      const distance = Math.hypot(dx, dz);
      const inverse = !entering && distance > .1 && distance < 5 ? 1/distance : 0;
      const offset = side * (boat ? .55 : swim ? .27 : .1) * inverse;
      // Hands enter ahead of the swimmer. Use the actual travel vector, not the
      // preceding ring centre, so alternating strokes don't drift sideways.
      const reach = (swim ? .74 : boat ? 1.35 : .24) * inverse;
      side *= -1;
      count.value = Math.min(count.value + 1, budget);
      for (let i = count.value - 1; i > 0; i--) {
        times[i] = times[i-1];
        energy[i] = energy[i-1];
        waves[i].copy(waves[i-1]);
      }
      last = times[0] = time;
      energy[0] = (boat ? 1.1 : swim ? .92 : .74) * (entering ? 1 : Math.min(1, .55 + speed * .13));
      waves[0].set(x + dx*reach - dz*offset, z + dz*reach + dx*offset, 0, 0);
    }
    previous = wet ? mode : 'dry';
    for (let i = 0; i < count.value; i++) {
      const age = time - times[i];
      const decay = 1 - age / lifetime;
      waves[i].z = .09 + age * (1.12 + energy[i] * .4);
      waves[i].w = energy[i] * decay * decay;
    }
  }
  return { waves: {value: waves}, count, update, reset };
}
