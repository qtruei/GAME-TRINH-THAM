import * as THREE from 'three';
import { getTerrainElevation } from '../config/villageConfig.js';

// A single dynamic mesh. Vertex alpha lets older prints dry independently.
export function createWetFootprints(scene, registry, compact) {
  const count = compact ? 8 : 16;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ink = canvas.getContext('2d');
  ink.fillStyle = '#fff';
  ink.filter = 'blur(1.5px)';
  function print(x, y, w, h, tilt = 0) {
    ink.beginPath();
    ink.ellipse(x, y, w, h, tilt, 0, 2*Math.PI);
    ink.fill();
  }
  print(32, 43, 24, 21, .18);
  print(44, 69, 10, 29, .12);
  print(32, 100, 17, 22);
  for (let i=0; i<5; i++) print(13+i*10, 11+i*i*.75, 7-i, 9-i);
  const texture = new THREE.CanvasTexture(canvas);
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(count*12), 3);
  const colors = new THREE.BufferAttribute(new Float32Array(count*16), 4);
  const uv = [], indices = [];
  for (let i=0; i<count; i++) {
    const j = 4*i;
    // Drying only changes alpha. Keep the wet tint fixed across slot reuse.
    for (let k=0; k<4; k++) colors.setXYZW(j+k, .002,.003,.004, 0);
    uv.push(0,1, 1,1, 1,0, 0,0);
    indices.push(j,j+3,j+1, j+1,j+3,j+2);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('position', positions.setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', colors.setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.MeshBasicMaterial({
    map: texture, vertexColors:true, transparent:true, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
    side: THREE.DoubleSide, forceSinglePass:true
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'WetFootprints';
  mesh.renderOrder = 50;
  mesh.visible = mesh.frustumCulled = false;
  scene.add(mesh);
  const lives = new Float32Array(count);
  let lastX, lastZ, distance=0, moisture=0, index=0, side=1;
  function update(dt, player, playing) {
    const {x,z,footY} = player;
    const dx=x-lastX, dz=z-lastZ;
    lastX=x; lastZ=z;
    const travel = dx === 0 && dz === 0 ? 0 : Math.hypot(dx,dz);
    if (!playing || !(travel < 2)) {
      if (travel >= 2) {
        lives.fill(0);
        for (let j=0; j<count*4; j++) colors.setW(j, 0);
        moisture = distance = 0;
        mesh.visible = false;
      }
      return;
    }
    if (player.locomotionMode === 'wade' || player.locomotionMode === 'swim') {
      moisture = 1;
      distance = .38;
    } else if (moisture > 0) {
      moisture = Math.max(0, moisture - dt/24 - travel/26);
      if (player.onGround && !player.standingBoat && travel > .001) {
        distance += travel;
        if (distance >= .72) {
          distance %= .72;
          side *= -1;
          const fx=dx/travel, fz=dz/travel;
          const cx=x-side*fz*.095, cz=z+side*fx*.095;
          const surface = registry.getFootstepSurfaceType(cx,cz);
          if (surface === 'brick' || surface === 'wood') {
            const floor = registry.getSurfaceElevation(cx,cz,getTerrainElevation(cx,cz),footY+.05);
            if (Math.abs(floor-footY)<.04) {
              for (let k=0; k<4; k++) {
                const along=k<2 ? .135 : -.135;
                const across=k===0 || k===3 ? -.061 : .061;
                const j=index*4+k;
                positions.setXYZ(j,cx+fx*along-fz*across,floor+.022,cz+fz*along+fx*across);
                geometry.attributes.uv.setX(j,Number(across*side>0));
              }
              geometry.attributes.uv.needsUpdate = positions.needsUpdate = true;
              lives[index]=moisture*10;
              index=(index+1)%count;
              mesh.visible=true;
            }
          }
        }
      }
    }
    if (!mesh.visible) return;
    let alive=false;
    for (let i=0; i<count; i++) {
      if (lives[i]<=0) continue;
      lives[i]=Math.max(0,lives[i]-dt);
      if (lives[i]>0) alive=true;
      const alpha = lives[i]*.065;
      for (let k=0;k<4;k++) colors.setW(i*4+k, alpha);
    }
    colors.needsUpdate=true;
    mesh.visible=alive;
  }
  return { update, dispose() {
    mesh.removeFromParent();
    geometry.dispose(); material.dispose(); texture.dispose();
  }};
}
