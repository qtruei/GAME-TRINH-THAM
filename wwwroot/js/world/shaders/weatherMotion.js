// Sample once per lamp update, independently of the render frequency.
const motionPreference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => Boolean(motionPreference?.matches);
export const brickRain = { value: 0 };

function sample(cell) {
  let value = Math.imul(cell ^ (cell >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return (value ^ (value >>> 16)) / 2147483648;
}

function smoothNoise(t) {
  const cell = Math.floor(t);
  const f = t - cell;
  const a = sample(cell);
  return a + (sample(cell + 1) - a) * (f * f * (3 - 2 * f));
}

export function wickIntensity(seconds, motion = 1) {
  return 0.92 + motion * (0.058 * smoothNoise(seconds * 4.3) + 0.022 * smoothNoise(seconds * 13.7 + 183));
}