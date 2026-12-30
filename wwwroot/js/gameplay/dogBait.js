export const BAIT_DURATION = 24;
const RANGE = 16.5;

// Only a dog with a clear path to this portion should abandon its watch.
export function lureDogs(dogs, registry, x, y, z, duration = BAIT_DURATION) {
  let count = 0;
  for (const dog of dogs) {
    if (dog.entry?.deleted || dog.holder?.userData?.editorDeleted) continue;
    if ((dog.x-x)**2 + (dog.z-z)**2 > RANGE**2) continue;
    if (!registry.hasLineOfSight(dog.x, dog.y + 0.48, dog.z, x, y + 0.12, z)) continue;
    dog.baitEatTimer = duration;
    dog.baitTargetX = x;
    dog.baitTargetZ = z;
    dog.lastBrainState = 'eating_bait';
    count++;
  }
  return count;
}

export function advanceBait(bait, dogs, dt) {
  if (dt <= 0) return bait.timer;
  bait.timer = Math.max(0, bait.timer - dt);
  for (const dog of dogs) {
    if (dog.baitEatTimer > 0) {
      dog.baitEatTimer = Math.max(0, dog.baitEatTimer - dt);
      if (!dog.baitEatTimer) dog.lastBrainState = 'calm';
    }
  }
  return bait.timer;
}
