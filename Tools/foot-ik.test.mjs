import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../wwwroot/lib/three/three.module.min.js', import.meta.url).href;
const hooks = registerHooks({ resolve(id, context, next) {
  return next(id === 'three' ? three : id, context);
} });
const THREE = await import(three);
const { createFootIK } = await import('../wwwroot/js/world/systems/footIK.js');
const { WorldRegistry } = await import('../wwwroot/js/gameplay/worldRegistry.js');
const { ensureNpcBrainAndGestureState, restoreNpcGestureBaseQuats, snapshotNpcGestureBaseQuats } =
  await import('../wwwroot/js/gameplay/npcBrainAndGestures.js');
hooks.deregister();

const base = 12;
function actor() {
  const holder = new THREE.Group(), rigWrapper = new THREE.Group();
  holder.position.y = base;
  holder.rotation.y = .6;
  holder.scale.setScalar(1.2);
  holder.add(rigWrapper);
  const bones = { hips: new THREE.Bone() };
  rigWrapper.add(bones.hips);
  bones.hips.position.y = .92;
  for (const side of ['L', 'R']) {
    const thigh = bones['thigh' + side] = new THREE.Bone();
    const shin = bones['shin' + side] = new THREE.Bone();
    const foot = bones['foot' + side] = new THREE.Bone();
    bones.hips.add(thigh);
    thigh.add(shin);
    shin.add(foot);
    thigh.position.x = side === 'L' ? -.14 : .14;
    shin.position.set(0, -.42, .04);
    foot.position.set(0, -.42, -.04);
  }
  return { holder, rigWrapper, bones, gestureQuatsCaptured: true,
    brain: { gaitBlend: 1, baseWrapperYCaptured: true } };
}

// Simulate the NPC mixer's restoration of the authored pose before each solve.
function reset(a) {
  a.rigWrapper.position.y = 0;
  for (const bone of Object.values(a.bones)) bone.quaternion.identity();
  a.hasGestureOffset = false;
}
const position = bone => bone.getWorldPosition(new THREE.Vector3());
const rotation = bone => bone.getWorldQuaternion(new THREE.Quaternion());
const near = (x, y, epsilon = 1e-5) => assert.ok(Math.abs(x - y) < epsilon, x + ' vs ' + y);

test('A late model keeps its own rest height, never moving the shadow', () => {
  const a = actor();
  const shadow = new THREE.Group();
  shadow.position.y = .013;
  const npc = { holder: new THREE.Group(), entityId: 'test', isWatchman: true };
  npc.holder.position.y = base;
  npc.holder.add(shadow);
  ensureNpcBrainAndGestureState(npc);
  snapshotNpcGestureBaseQuats(npc);
  assert.ok(!npc.rigWrapper && !npc.brain.baseWrapperYCaptured);
  a.rigWrapper.position.y = .005;
  a.rigWrapper.userData.rigBones = a.bones;
  npc.holder.add(a.rigWrapper);
  ensureNpcBrainAndGestureState(npc);
  snapshotNpcGestureBaseQuats(npc);
  assert.equal(npc.rigWrapper, a.rigWrapper);
  const ik = createFootIK({getSurfaceElevation: (x) => base + (x > 0 ? .10 : -.04)});
  for (let i = 0; i < 180; i++) {
    ik.consider(npc, 1);
    ik.apply(i/60, 1/60);
    assert.ok(npc.hasGestureOffset);
    restoreNpcGestureBaseQuats(npc);
    near(npc.rigWrapper.position.y, .005);
    near(shadow.position.y, .013);
    for (const bone of Object.values(a.bones)) near(bone.quaternion.w, 1);
    snapshotNpcGestureBaseQuats(npc);
  }
});

for (const hz of [30, 60, 120, 180]) {
  test('Level, single stair and descent on a rotated rig at ' + hz + ' Hz', () => {
    for (const mobile of [false, true]) {
      const a = actor(), { footL, footR } = a.bones;
      const left = position(footL), right = position(footR), orientation = rotation(footR);
      const world = new WorldRegistry();
      world.addFloorSlab(-.5, 0, 1, 2, base);
      const step = world.addFloorSlab(.5, 0, 1, 2, base);
      const ik = createFootIK(world, mobile);
      let frame = 0;
      for (const elevation of [0, .17, -.08, 0]) {
        step.floorY = base + elevation;
        for (let i = 0; i < hz; i++) {
          reset(a);
          ik.consider(a, 4);
          ik.apply(frame++ / hz, 1 / hz);
          const p = position(footR);
          near(p.x, right.x);
          near(p.z, right.z);
          near(rotation(footR).angleTo(orientation), 0);
          near(position(footL).distanceTo(left), 0, .0011);
          assert.ok(p.y >= right.y - .081 && p.y <= right.y + .171);
          for (const bone of Object.values(a.bones)) near(bone.quaternion.length(), 1);
        }
        near(position(footR).y - right.y, elevation, .0011);
        assert.equal(a.hasGestureOffset, elevation !== 0);
      }
    }
  });
}

for (const mobile of [false, true]) {
  test('Nearest eligible rigs, range and probe budget on ' + (mobile ? 'mobile' : 'desktop'), () => {
    const limit = mobile ? 2 : 5, range = mobile ? 8 : 13;
    let probes = 0;
    const ik = createFootIK({ getSurfaceElevation() { probes++; return base + .15; } }, mobile);
    const idle = actor(), partial = actor(), guard = actor();
    idle.brain.gaitBlend = 0;
    delete partial.bones.footL;
    guard.isWatchman = true;
    guard.brain.gaitBlend = 0;
    ik.consider(idle, 0);
    ik.consider(partial, 0);
    ik.consider(actor(), range ** 2);
    ik.apply(0, 1 / 60);
    assert.equal(probes, 2);
    assert.ok(idle.hasGestureOffset);
    probes = 0;
    const actors = [guard, ...Array.from({ length: limit + 1 }, actor)];
    function queue() {
      for (let i = actors.length - 1; i >= 0; i--) {
        reset(actors[i]);
        ik.consider(actors[i], (i + 1) ** 2);
      }
    }
    queue();
    ik.apply(1, 1 / 60);
    assert.equal(probes, limit * 2);
    actors.forEach((a, i) => assert.equal(a.hasGestureOffset, i < limit));
    queue();
    ik.apply(1.01, .01);
    assert.equal(probes, limit * 2);
    ik.apply(2, .01);
    assert.equal(probes, limit * 2);
    queue();
    ik.apply(3, .01);
    assert.equal(probes, limit * 4);
  });
}

test('A nearby planted foot follows a gentle grade only on desktop', () => {
  for (const [mobile, distance, expected] of [[false, 2, .15], [true, 2, 0], [false, 7, 0]]) {
    const a = actor();
    a.brain.gaitBlend = 0;
    const forward = new THREE.Vector3(0,0,1).applyQuaternion(a.holder.quaternion);
    const ik = createFootIK({
      getSurfaceElevation: (x,z) => base + .15*(forward.x*x + forward.z*z),
    }, mobile);
    for (let i=0; i<90; i++) {
      reset(a);
      ik.consider(a, distance**2);
      ik.apply(i/60, 1/60);
    }
    const sole = new THREE.Vector3(0,0,1).applyQuaternion(rotation(a.bones.footL));
    near(sole.y, Math.sin(Math.atan(expected)), .001);
  }
});

test('A raised foot clearing a step does not get a second lift', () => {
  const a = actor();
  const ik = createFootIK({getSurfaceElevation: () => base + .10});
  for (let i=0; i<90; i++) {
    reset(a);
    a.bones.shinL.rotation.x = -.97;
    const raised = position(a.bones.footL);
    assert.ok(raised.y > base+.21);
    ik.consider(a,1);
    ik.apply(i/60,1/60);
    near(position(a.bones.footL).distanceTo(raised),0,.001);
  }
});
