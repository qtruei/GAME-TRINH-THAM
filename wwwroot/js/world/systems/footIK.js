import * as THREE from 'three';
import { getTerrainElevation } from '../../config/villageConfig.js';

// World-space two-link solve. Keep the original stride and ankle orientation
// except for a small pitch correction when a planted sole rests on a slope.
const hip = new THREE.Vector3(), knee = new THREE.Vector3(), ankle = new THREE.Vector3();
const axis = new THREE.Vector3(), bend = new THREE.Vector3(), goal = new THREE.Vector3();
const newKnee = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
const parentQ = new THREE.Quaternion(), thighQ = new THREE.Quaternion();
const shinQ = new THREE.Quaternion(), footQ = new THREE.Quaternion(), delta = new THREE.Quaternion();

const pitchAxis = new THREE.Vector3();
function solve(thigh, shin, foot, lift, pitch) {
  if (Math.abs(lift) < .001) {
    if (Math.abs(pitch) < .001) return false;
    parentQ.setFromRotationMatrix(fromMatrix.extractRotation(shin.matrixWorld)).invert();
    from.copy(pitchAxis).applyQuaternion(parentQ);
    foot.quaternion.premultiply(delta.setFromAxisAngle(from,pitch));
    return true;
  }
  hip.setFromMatrixPosition(thigh.matrixWorld);
  knee.setFromMatrixPosition(shin.matrixWorld);
  ankle.setFromMatrixPosition(foot.matrixWorld);
  const a = hip.distanceTo(knee), b = knee.distanceTo(ankle);
  if (!(a > .1 && b > .1 && hip.y > knee.y && knee.y > ankle.y)) return false;
  goal.copy(ankle).y += lift;
  axis.subVectors(goal, hip);
  const d = axis.length();
  if (!(d > Math.abs(a-b)+.001)) return false;
  axis.multiplyScalar(1/d);
  const reach = Math.min(a+b-.00001, d);
  goal.copy(hip).addScaledVector(axis, reach);
  const along = (a*a-b*b+reach*reach)/(2*reach);
  parentQ.setFromRotationMatrix(fromMatrix.extractRotation(thigh.parent.matrixWorld));
  // The rigs face local +Z. Near full extension a cross product of the
  // animated bones is unstable and can flip the knee through the leg.
  bend.set(0,0,1).applyQuaternion(parentQ);
  bend.addScaledVector(axis,-bend.dot(axis));
  if (bend.lengthSq() < .01) return false;
  newKnee.copy(hip).addScaledVector(axis,along)
    .addScaledVector(bend.normalize(),Math.sqrt(Math.max(0,a*a-along*along)));

  thighQ.multiplyQuaternions(parentQ, thigh.quaternion);
  shinQ.multiplyQuaternions(thighQ, shin.quaternion);
  footQ.multiplyQuaternions(shinQ, foot.quaternion);
  if (pitch) footQ.premultiply(delta.setFromAxisAngle(pitchAxis,pitch));
  delta.setFromUnitVectors(from.subVectors(knee,hip).normalize(),to.subVectors(newKnee,hip).normalize());
  thighQ.premultiply(delta);
  delta.setFromUnitVectors(from.subVectors(ankle,knee).normalize(),to.subVectors(goal,newKnee).normalize());
  shinQ.premultiply(delta);
  thigh.quaternion.multiplyQuaternions(parentQ.invert(),thighQ);
  shin.quaternion.multiplyQuaternions(thighQ.invert(),shinQ);
  foot.quaternion.multiplyQuaternions(shinQ.invert(),footQ);
  return true;
}
const fromMatrix = new THREE.Matrix4();

function rigOK(b) {
  return b?.hips && b.thighL?.parent === b.hips && b.thighR?.parent === b.hips &&
    b.shinL?.parent === b.thighL && b.shinR?.parent === b.thighR &&
    b.footL?.parent === b.shinL && b.footR?.parent === b.shinR;
}

export function createFootIK(
  registry,
  mobile = Boolean(
    globalThis.matchMedia?.('(pointer: coarse)')?.matches ||
      globalThis.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches
  )
) {
  const limit = mobile ? 2 : 5, range = mobile ? 8 : 13;
  const mobileStationaryRangeSq = 9; // 3.0m: skip stationary far/mid market NPCs on mobile
  const selected = new Array(limit), distances = new Float32Array(limit);
  const states = new WeakMap();
  let count = 0;
  function consider(actor, distanceSq) {
    if (count === limit && distanceSq >= distances[limit-1]) return;
    if (distanceSq >= range*range || !actor.gestureQuatsCaptured || !rigOK(actor.bones)) return;
    if (!actor.brain || !actor.holder || actor.isStaticCorpse) return;
    if (mobile) {
      const stationary =
        (!actor.isWatchman && !(actor.brain.gaitBlend > .005)) ||
        (actor.isWatchman && actor.wantsMoving === false);
      if (stationary && distanceSq >= mobileStationaryRangeSq) return;
    }
    let i=count;
    while (i>0 && distances[i-1] > distanceSq) {
      if (i<limit) {
        selected[i]=selected[i-1];
        distances[i]=distances[i-1];
      }
      i--;
    }
    if (i<limit) {
      selected[i]=actor;
      distances[i]=distanceSq;
      count=Math.min(count+1,limit);
    }
  }

  function height(foot, base, s, key, sampleToe) {
    ankle.setFromMatrixPosition(foot.matrixWorld);
    const y=registry.getSurfaceElevation(ankle.x,ankle.z,getTerrainElevation(ankle.x,ankle.z),base+.32);
    const step=y-base;
    // Never pull the leg over a ledge or onto a table.
    if (!(Math.abs(step)<=.31)) {
      s[key]=0;
      return 0;
    }
    if (sampleToe) {
      const x=ankle.x-pitchAxis.z*.14, z=ankle.z+pitchAxis.x*.14;
      const rise=registry.getSurfaceElevation(x,z,getTerrainElevation(x,z),base+.32)-y;
      // A discrete stair should not roll the foot up its riser.
      s[key]=Math.abs(rise)<.055 && Math.abs(rise)>.00007 ? -Math.atan(rise/.14) : 0;
    }
    // Ignore floating-point noise on flat slabs below the solver's tolerance.
    return Math.abs(step)<.0005 ? 0 : THREE.MathUtils.clamp(step,-.10,.22);
  }

  function swingClearance(foot, base, swing) {
    // An ankle in mid-swing already clears some or all of the new support.
    // Guards use authored clips, so rely on the observed ankle height as well.
    ankle.setFromMatrixPosition(foot.matrixWorld);
    knee.setFromMatrixPosition(foot.parent.matrixWorld);
    const clearance=ankle.y-base-.255*ankle.distanceTo(knee);
    return Math.max(0,clearance)*Math.max(swing, THREE.MathUtils.smoothstep(clearance,.015,.075));
  }

  function apply(elapsed,dt) {
    if (!count) return;
    const blend=1-Math.exp(-25*Math.max(0,dt));
    for(let i=0;i<count;i++) {
      const actor=selected[i], b=actor.bones;
      selected[i]=null;
      let s=states.get(actor);
      if (!s) {
        s={left:0,right:0,l:0,r:0,last:-Infinity,pl:0,pr:0,tiltL:0,tiltR:0,lastToe:0,flatIdle:false,hx:NaN,hy:NaN,hz:NaN};
        states.set(actor,s);
      }
      const idle=!actor.isWatchman && !(actor.brain.gaitBlend>.005);
      if (mobile) {
        if (idle) {
          const hx=actor.holder.position.x, hy=actor.holder.position.y, hz=actor.holder.position.z;
          if (
            s.flatIdle &&
            elapsed>=s.last &&
            Math.abs(hx-s.hx)<.002 &&
            Math.abs(hy-s.hy)<.002 &&
            Math.abs(hz-s.hz)<.002
          ) {
            s.last=elapsed;
            continue;
          }
          s.flatIdle=false;
        } else if (s.flatIdle) {
          s.flatIdle=false;
        }
      }
      if (elapsed-s.last>.2 || elapsed<s.last) {
        s.left=s.right=0;
        s.tiltL=s.tiltR=s.pl=s.pr=0;
        s.lastToe=elapsed;
        s.last=-Infinity;
        s.flatIdle=false;
      }
      const probe=elapsed-s.last >= (idle ? .14 : mobile ? .05 : .03);
      if (!probe && !s.left && !s.right && !s.l && !s.r && !s.pl && !s.pr && !s.tiltL && !s.tiltR) continue;
      b.hips.updateWorldMatrix(true,false);
      // Only the two validated leg chains are read here. The renderer updates
      // toes, attachments and other descendants after the final pose is set.
      b.thighL.updateWorldMatrix(false,false);
      b.shinL.updateWorldMatrix(false,false);
      b.footL.updateWorldMatrix(false,false);
      b.thighR.updateWorldMatrix(false,false);
      b.shinR.updateWorldMatrix(false,false);
      b.footR.updateWorldMatrix(false,false);
      const base=actor.holder.matrixWorld.elements[13];
      const near=!mobile && i<2 && distances[i]<36;
      if (!near) s.pl=s.pr=0;
      const sampleToe=probe && near && elapsed-s.lastToe>=.065;
      if (sampleToe || s.pl || s.pr || s.tiltL || s.tiltR) {
        pitchAxis.setFromMatrixColumn(actor.holder.matrixWorld,0);
        pitchAxis.y=0;
        pitchAxis.normalize();
      }
      if (probe) {
        s.last=elapsed;
        if (sampleToe) s.lastToe=elapsed;
        s.l=height(b.footL,base,s,'pl',sampleToe);
        s.r=height(b.footR,base,s,'pr',sampleToe);
      }
      // Snap sub-millimetre residuals to zero so level ground can return to
      // the cheap periodic probe after a step instead of solving forever.
      if (!s.l && !s.r && !s.pl && !s.pr &&
          Math.abs(s.left)<.0005 && Math.abs(s.right)<.0005 &&
          Math.abs(s.tiltL)<.0005 && Math.abs(s.tiltR)<.0005) {
        s.left=s.right=s.tiltL=s.tiltR=0;
        if (mobile && idle) {
          s.flatIdle=true;
          s.hx=actor.holder.position.x;
          s.hy=actor.holder.position.y;
          s.hz=actor.holder.position.z;
        }
        continue;
      }
      const swing=actor.isWatchman ? 0 : Math.cos(actor.brain.stridePhase ?? 0)*(actor.brain.gaitBlend || 0);
      const clearL=swingClearance(b.footL,base,Math.max(0,swing));
      const clearR=swingClearance(b.footR,base,Math.max(0,-swing));
      const plantL=1-THREE.MathUtils.smoothstep(clearL,.005,.065);
      const plantR=1-THREE.MathUtils.smoothstep(clearR,.005,.065);
      s.left+=((s.l>0 ? Math.max(0,s.l-clearL) : s.l*plantL)-s.left)*blend;
      s.right+=((s.r>0 ? Math.max(0,s.r-clearR) : s.r*plantR)-s.right)*blend;
      s.tiltL+=(s.pl*plantL-s.tiltL)*blend;
      s.tiltR+=(s.pr*plantR-s.tiltR)*blend;
      const weight=THREE.MathUtils.clamp((range-Math.sqrt(distances[i]))/2,0,1);
      const lower=weight*Math.min(0,s.left,s.right);
      let sink=0;
      if (lower<-.001 && actor.rigWrapper && actor.brain?.baseWrapperYCaptured) {
        sink=lower;
        actor.rigWrapper.position.y+=sink/Math.max(.1,actor.holder.scale.y);
        actor.brain.hasWrapperDip=true;
      }
      // The normal pre-mixer restoration handles these offsets, too.
      const left=solve(b.thighL,b.shinL,b.footL,s.left*weight-sink,s.tiltL*weight);
      const right=solve(b.thighR,b.shinR,b.footR,s.right*weight-sink,s.tiltR*weight);
      if (left || right) actor.hasGestureOffset=true;
    }
    count=0;
  }
  return {consider,apply};
}
