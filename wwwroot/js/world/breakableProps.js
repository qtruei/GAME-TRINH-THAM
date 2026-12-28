import * as THREE from 'three';
import { PLAYER_CONFIG } from '../config/villageConfig.js';

const FLOOR = .08;
const RADIUS = .154;
const HALF_HEIGHT = .19;

// Local coordinates of the two expendable jars, independent of the evidence registry.
const homes = [[-4.67, .81, 7.8], [3.30, FLOOR, 10.65]];

function pottery(compact) {
  // Hollow neck and rolled lip. The lower half stays unglazed.
  const profile = [[0,0],[.092,0],[.093,.024],[.135,.10],[.154,.21],
    [.151,.25],[.143,.27],[.135,.28],[.132,.29],[.072,.33],
    [.065,.36],[.077,.365],[.076,.38],[.052,.38],[.051,.35],[.059,.323],
    [.118,.28],[.134,.235],[.088,.05],[0,.04]];
  const geo = new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y-HALF_HEIGHT)),compact ? 14 : 24);
  const colors = [], tint = new THREE.Color();
  for (let i=0; i<geo.attributes.position.count; i++) {
    const band = i % profile.length;
    const hex = band >= 13 ? 0x3e251a : band < 3 ? 0xb57144 :
      band === 7 || band === 11 ? 0xd29a55 : band >= 5 ? 0x663318 : 0xa35633;
    tint.setHex(hex).multiplyScalar(.96 + .04*Math.cos(geo.attributes.position.getX(i)*92));
    colors.push(tint.r,tint.g,tint.b);
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return geo;
}

export function createBreakableProps(compound, compact, registry) {
  const group = new THREE.Group();
  const plinths = [];
  const probe = new THREE.Vector3();
  const inverse = new THREE.Matrix4();
  const collisionOptions = {skipSoftActors:true};
  group.name = 'BaKien_CourtyardCeramics';
  compound.add(group);
  const pieces = compact ? 7 : 12;
  const jars = new THREE.InstancedMesh(pottery(compact),
    new THREE.MeshStandardMaterial({vertexColors:true, roughness:.57}),homes.length);
  const shards = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshLambertMaterial(),pieces*homes.length);
  jars.name = 'BaKien_Jars';
  shards.name = 'BaKien_Sherds';
  group.add(jars,shards);
  const dummy = new THREE.Object3D();
  const local = new THREE.Vector3(), axis = new THREE.Vector3();
  const color = new THREE.Color();
  const states = homes.map(() => ({}));
  const fragments = Array.from({length:pieces*homes.length},() => ({}));
  for (const mesh of [jars,shards]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // The parent LOD handles visibility. Don't let the initial instance bounds
    // cull rolling pottery after it has moved away from the spawn position.
    mesh.frustumCulled = false;
  }
  for (let i=0;i<fragments.length;i++) {
    shards.setColorAt(i,color.setHex([0x874220,0xc27847,0x632d17,0xa75c35][i%4]));
  }
  let prevX, prevZ, activeFragments;
  function drawJar(j,i) {
    dummy.position.set(j.x,j.y,j.z);
    axis.set(j.dz,0,-j.dx);
    dummy.quaternion.setFromAxisAngle(axis,j.tilt);
    dummy.rotateY(j.spin);
    dummy.scale.setScalar(j.broken ? 0 : 1);
    dummy.updateMatrix();
    jars.setMatrixAt(i,dummy.matrix);
    jars.instanceMatrix.needsUpdate=true;
  }
  function reset() {
    prevX=prevZ=undefined;
    shards.count=0;
    activeFragments=0;
    shards.visible=false;
    states.forEach((j,i)=>{
      const [x,y,z]=homes[i];
      Object.assign(j,{x,y:y+HALF_HEIGHT,z,dx:1,dz:0,tilt:0,spin:0,vy:0,speed:0,
        idle:true,broken:false,raised:y>FLOOR,cooldown:0});
      drawJar(j,i);
    });
  }
  reset();

  function shatter(j) {
    j.broken=true;
    j.idle=true;
    shards.visible=true;
    activeFragments+=pieces;
    for(let k=0;k<pieces;k++){
      const f=fragments[shards.count++];
      const angle=k*2.39996, s=.55+1.5*((k*7+3)%11)/11;
      const sin=Math.sin(angle), cos=Math.cos(angle);
      f.x=j.x+.09*cos; f.y=j.y+.07*sin; f.z=j.z+.09*sin;
      f.vx=.20*j.dx*j.speed+s*cos; f.vz=.20*j.dz*j.speed+s*sin;
      f.vy=.26+.24*(k%5); f.yaw=angle;
      f.radius=.042+.011*(k%4); f.tumble=angle;
      f.sleep=false;
    }
  }

  function animatePieces(dt) {
    for(let i=0;i<shards.count;i++){
      const f=fragments[i];
      if(f.sleep) continue;
      f.x+=f.vx*dt;
      f.z+=f.vz*dt;
      f.vy-=9.81*dt;
      f.y+=f.vy*dt;
      f.tumble+=dt*13;
      if(f.y<=FLOOR+.012) {
        f.y=FLOOR+.012;
        f.vy=-f.vy*.23;
        f.vx*=.48; f.vz*=.48;
        if(f.vy<.20) { f.sleep=true; f.tumble=0; activeFragments--; }
      }
      dummy.position.set(f.x,f.y,f.z);
      dummy.rotation.set(f.tumble,f.yaw,0);
      dummy.scale.set(f.radius,.012,f.radius*.67);
      dummy.updateMatrix();
      shards.setMatrixAt(i,dummy.matrix);
      shards.instanceMatrix.needsUpdate=true;
    }
  }

  function blocked(j) {
    // The bases are decorative, so they're absent from the player collision grid.
    for (const p of plinths) {
      if (Math.abs(p.x-j.x)<.34+RADIUS && Math.abs(p.z-j.z)<.34+RADIUS) return true;
    }
    if (Math.abs(j.x)>15 || Math.abs(j.z)>14) return true;
    if (!registry) return false;
    const scale=Math.abs(compound.scale.x);
    probe.set(j.x,FLOOR,j.z).applyMatrix4(compound.matrixWorld);
    return registry.resolveCapsuleHorizontal(probe.x,probe.z,probe.y,.38*scale,RADIUS*scale,collisionOptions).hit;
  }

  function advance(j,h,onImpact) {
    const oldX=j.x, oldZ=j.z;
    j.x+=j.dx*j.speed*h;
    j.z+=j.dz*j.speed*h;
    if (j.raised) {
      // A glancing blow tips the jar over the narrow outer lip of the fish basin.
      j.tilt+=h*4.4;
      if (j.x>-4.46) {
        j.vy-=9.81*h;
        j.y+=j.vy*h;
      }
      if (j.y<=FLOOR+RADIUS) {
        j.y=FLOOR+RADIUS;
        shatter(j);
        onImpact?.(compound.localToWorld(new THREE.Vector3(j.x,FLOOR,j.z)),1,true);
      }
      return;
    }
    if (j.speed>0 && blocked(j)) {
      j.x=oldX; j.z=oldZ;
      j.speed=0;
    }
    j.tilt=Math.min(Math.PI*.5,j.tilt+h*(5+j.speed));
    const c=Math.cos(j.tilt), s=Math.sin(j.tilt);
    // Support the tipping jar on its actual foot ring, then on the belly.
    j.y=FLOOR+Math.max(HALF_HEIGHT*c+.092*s,.09*c+.135*s,RADIUS*s);
    if(j.tilt>=Math.PI*.5) {
      j.spin+=j.speed*h/RADIUS;
      j.speed*=Math.exp(-2.25*h);
      if(j.speed<.055) j.idle=true;
    }
    if(j.speed>3.6) {
      shatter(j);
      onImpact?.(compound.localToWorld(new THREE.Vector3(j.x,FLOOR,j.z)),.88,true);
    }
  }

  function update(dt,player,playing,onImpact) {
    if(!playing || !compound.visible || !group.visible || !(dt>0)) {
      prevX=prevZ=undefined;
      return;
    }
    if (!activeFragments && states[0].broken && states[1].broken) return;
    compound.updateWorldMatrix(true,false);
    inverse.copy(compound.matrixWorld).invert();
    local.set(player.x,player.footY,player.z).applyMatrix4(inverse);
    const mx=local.x-prevX, mz=local.z-prevZ;
    prevX=local.x; prevZ=local.z;
    const travel=Math.hypot(mx,mz);
    const moving=player.onGround && travel>.001 && travel<1.5 && travel/dt>.55;
    const reach=PLAYER_CONFIG.collisionRadius/Math.max(.1,Math.abs(compound.scale.x))+RADIUS;
    const steps=Math.ceil(Math.min(dt,.1)*90);
    const h=Math.min(dt,.1)/steps;
    for(let i=0;i<states.length;i++) {
      const j=states[i];
      if(j.broken) continue;
      j.cooldown=Math.max(0,j.cooldown-dt);
      if(moving && !j.cooldown && Math.abs(local.y-FLOOR)<.26 && (!j.raised || j.idle)){
        // Swept contact keeps a sprint at 30 Hz from skipping the jar.
        const dx=j.x-local.x, dz=j.z-local.z;
        const approach=(dx*mx+dz*mz)/travel;
        const lateral=Math.abs(dx*mz-dz*mx)/travel;
        if(approach>=-travel && lateral<reach && Math.hypot(Math.max(0,approach),lateral)<reach){
          const speed=travel/dt;
          j.dx=mx/travel; j.dz=mz/travel;
          if(j.raised) {
            j.dx=.90; j.dz=Math.sign(mz)*.436;
          }
          j.speed=j.raised ? 1.4 : Math.min(4.5,speed*.53);
          j.cooldown=.38;
          j.idle=false;
          if(j.speed<=3.6) onImpact?.(compound.localToWorld(new THREE.Vector3(j.x,j.y,j.z)),.27,false);
        }
      }
      if(j.idle) continue;
      for(let n=0;n<steps && !j.idle;n++) advance(j,h,onImpact);
      drawJar(j,i);
    }
    if(activeFragments) for(let n=0;n<steps;n++) animatePieces(h);
  }
  function dispose() {
    group.removeFromParent();
    for (const m of [jars,shards]) {
      m.geometry.dispose(); m.material.dispose(); m.dispose();
    }
  }
  return {group,plinths,update,reset,dispose};
}
