import * as THREE from 'three';

// Work on the film clone only. Restore even unkeyed channels before the next tick.
export function createPropGrip(actor, side) {
  const upper = actor.getObjectByName('UpperArm'+side);
  const fore = actor.getObjectByName('ForeArm'+side);
  const hand = actor.getObjectByName('Hand'+side);
  const spine = actor.getObjectByName('Spine');
  if (!upper?.isBone || !fore?.isBone || !hand?.isBone || fore.parent!==upper || hand.parent!==fore) return null;
  const shoulder = upper.parent;
  const protract = shoulder?.isBone && shoulder.name === 'Shoulder'+side;
  const shoulderBase = new THREE.Quaternion(), shoulderPivot = new THREE.Vector3();
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), target = a.clone();
  const direction = a.clone(), bend = a.clone(), elbow = a.clone();
  const previousPole = a.clone();
  const from = a.clone(), to = a.clone(), pivot = a.clone();
  const upperBase = new THREE.Quaternion(), foreBase = upperBase.clone();
  const handBase = upperBase.clone();
  // Both village rigs have a single hand bone without finger joints.
  // Local direction to the centre of the palm in their bind pose.
  const palm = new THREE.Vector3(side === 'L' ? -.019 : .019,.096,-.022);
  const palmLength = palm.length();
  palm.normalize();
  const scale = new THREE.Vector3();
  const spineBase = upperBase.clone(), forwardAxis = new THREE.Vector3(0,0,1);
  let leaning = false;
  const delta = upperBase.clone(), world = delta.clone(), parent = delta.clone();
  let applied = false;
  function point(joint, child, goal, weight) {
    joint.getWorldPosition(pivot);
    child.getWorldPosition(from).sub(pivot).normalize();
    to.subVectors(goal,pivot).normalize();
    delta.setFromUnitVectors(from,to);
    joint.getWorldQuaternion(world);
    joint.parent.getWorldQuaternion(parent).invert();
    world.premultiply(delta).premultiply(parent);
    joint.quaternion.slerp(world,weight);
  }
  return {
    restore() {
      if (!applied) return;
      upper.quaternion.copy(upperBase);
      fore.quaternion.copy(foreBase);
      hand.quaternion.copy(handBase);
      if (protract) shoulder.quaternion.copy(shoulderBase);
      if (leaning) spine.quaternion.copy(spineBase);
      leaning = false;
      applied = false;
    },
    reach(prop, height, weight, lean = 0) {
      if (weight <= 0) {
        previousPole.set(0,0,0);
        return;
      }
      upperBase.copy(upper.quaternion);
      foreBase.copy(fore.quaternion);
      handBase.copy(hand.quaternion);
      if (protract) shoulderBase.copy(shoulder.quaternion);
      if (spine && lean > 0) {
        spineBase.copy(spine.quaternion);
        spine.parent.getWorldQuaternion(parent).invert();
        pivot.copy(forwardAxis).applyQuaternion(parent);
        spine.quaternion.premultiply(delta.setFromAxisAngle(pivot,lean));
        leaning = applied = true;
      }
      upper.getWorldPosition(a);
      fore.getWorldPosition(b);
      hand.getWorldPosition(c);
      prop.localToWorld(target.set(0,height,0));
      const arm = a.distanceTo(b), lower = b.distanceTo(c);
      let span = direction.subVectors(target,a).length();
      if (span < .001 || arm < .001 || lower < .001) return;
      applied = true;
      // The palm continues along the forearm. Solve to the contact point
      // instead of subtracting a fixed length along the shoulder-target ray.
      const distal = lower + palmLength * Math.abs(hand.getWorldScale(scale).y);
      const excess = span - arm - distal + .008;
      if (protract && excess>0) {
        // A small clavicle rotation takes up the last few centimetres of
        // reach without translating the actor or stretching the arm.
        shoulder.getWorldPosition(shoulderPivot);
        from.subVectors(a,shoulderPivot);
        const radius = from.length();
        to.subVectors(target,shoulderPivot);
        const angle = from.angleTo(to);
        if (radius>.001 && angle>.001) {
          const turn = Math.min(.39,excess/(radius*Math.max(.4,Math.sin(angle))));
          point(shoulder,upper,target,weight*Math.min(1,turn/angle));
          upper.getWorldPosition(a);
          span=direction.subVectors(target,a).length();
        }
      }
      direction.divideScalar(span);
      const d = THREE.MathUtils.clamp(span, Math.abs(arm-distal)+.001, arm+distal-.0005);
      const along = (arm*arm-distal*distal+d*d)/(2*d);
      // Keep elbows on their respective sides when the arm passes near extension.
      actor.getWorldQuaternion(world);
      bend.set(side === 'L' ? .65 : -.65,-1,-.6).applyQuaternion(world);
      bend.addScaledVector(direction,-bend.dot(direction));
      // Retain the elbow plane near a pole singularity, where the preferred
      // direction alone would flip by 180 degrees between two frames.
      if (bend.lengthSq()<.04) {
        previousPole.addScaledVector(direction,-previousPole.dot(direction));
        bend.addScaledVector(previousPole,.25);
        if (bend.lengthSq()<.00001) {
          if (Math.abs(direction.z)<.85) bend.set(0,0,-1).addScaledVector(direction,direction.z);
          else bend.set(0,-1,0).addScaledVector(direction,direction.y);
        }
      }
      previousPole.copy(bend.normalize());
      elbow.copy(a).addScaledVector(direction,along)
        .addScaledVector(bend, Math.sqrt(Math.max(0,arm*arm-along*along)));
      point(upper,fore,elbow,weight);
      point(fore,hand,target,weight);
      hand.getWorldPosition(pivot);
      hand.getWorldQuaternion(world);
      from.copy(palm).applyQuaternion(world);
      to.subVectors(target,pivot).normalize();
      delta.setFromUnitVectors(from,to);
      hand.parent.getWorldQuaternion(parent).invert();
      world.premultiply(delta).premultiply(parent);
      hand.quaternion.slerp(world,weight);
    }
  };
}
