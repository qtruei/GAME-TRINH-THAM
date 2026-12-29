import * as THREE from 'three';

// Bake once in model space. Keep the loader's shared prototype untouched.
export function weatherHall(hall) {
  hall.updateMatrixWorld(true);
  const point = new THREE.Vector3();
  const weatheredMatCache = new Map();
  hall.traverse(mesh => {
    if (!mesh.isMesh || !/CotLim|GoLim|TuongVoi|BeDa|NgoiMui/.test(mesh.material.name)) return;
    const roof = mesh.material.name.includes('NgoiMui');
    const wood = mesh.material.name.includes('Lim');
    const source = mesh.geometry;
    if (source.attributes.color) return;
    const pos = source.attributes.position;
    const rgb = new Uint8Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const { x, y, z } = point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const patch = 0.5 + 0.28 * Math.sin(3*x + 2*z) + 0.22 * Math.cos(7*z - 5*x + y);
      const damp = Math.max(0, 1 - y / (0.55 + patch * 0.7));
      const stain = roof ? patch * 0.55 : damp * (0.45 + patch * 0.55);
      const light = 1 - 0.23 * patch - (wood ? 0.32 : 0.14) * stain;
      rgb[i*3] = 255 * light * (1 - (wood ? 0 : 0.32) * stain);
      rgb[i*3+1] = 255 * light * (1 - 0.09 * stain);
      rgb[i*3+2] = 255 * light * (1 - 0.38 * stain);
    }
    mesh.geometry = source.clone();
    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3, true));
    let wMat = weatheredMatCache.get(mesh.material);
    if (!wMat) {
      wMat = mesh.material.clone();
      wMat.vertexColors = true;
      weatheredMatCache.set(mesh.material, wMat);
    }
    mesh.material = wMat;
  });
}

export function createYardDetails(compact) {
  let seed = 1941;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const vertices = [], colors = [];
  function triangle(a, b, c, color) {
    vertices.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }
  const ochres = [0xb06a31, 0xb89648, 0x80522c, 0x887039].map(v => new THREE.Color(v));
  const green = new THREE.Color(0x69743b);
  const shade = new THREE.Color(0x344324);
  // Leave the central route from the gate clear. Yard surface is at 0.08 m.
  for (const side of [-1, 1]) {
    for (const [cx, cz] of [[7.5,11.2], [4.2,11.2], [5.2,2.5]]) {
      for (let i = 0; i < (compact ? 10 : 24); i++) {
        const angle = random() * Math.PI * 2;
        const radius = 0.57 + random() ** 2 * 1.95;
        const x = side * cx + Math.cos(angle) * radius;
        const z = cz + Math.sin(angle) * radius;
        const turn = random() * Math.PI * 2;
        const len = 0.065 + random() * 0.085;
        const dx = Math.cos(turn) * len, dz = Math.sin(turn) * len;
        const base = [x-dx, 0.087, z-dz], tip = [x+dx, 0.096, z+dz];
        const ridge = [x, 0.102, z];
        const tint = ochres[Math.floor(random() * ochres.length)];
        for (const fold of [-0.38, 0.38]) {
          const edge = [x+dz*fold, 0.085, z-dx*fold];
          triangle(base, ridge, edge, tint);
          triangle(ridge, tip, edge, tint);
        }
      }
      for (const corner of [-1, 1]) {
        const x = side * cx + corner * 0.35, z = cz + 0.36;
        for (let i = 0; i < (compact ? 6 : 13); i++) {
          const dx = random() * 0.28 - 0.14, dz = random() * 0.28 - 0.14;
          const root = [x+dx*0.25, 0.08, z+dz*0.25];
          triangle(root, [root[0]+0.024, 0.08, root[2]-0.014],
            [x+dx, 0.15+random()*0.17, z+dz], i%2 ? green : shade);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({
    vertexColors: true, side: THREE.DoubleSide
  }));
  mesh.name = 'BaKien_LaKho_CoChanChau';
  return mesh;
}
