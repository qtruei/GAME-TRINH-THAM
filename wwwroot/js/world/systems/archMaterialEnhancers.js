import * as THREE from 'three';
import { windUniforms, waterUniforms } from '../shaders/waterAndWindShaders.js';
import { TRANSLUCENT_FX_LAYER, fogUniforms } from '../shaders/volumetricFogShader.js';

let contactAoTex = null;
function getContactAoTexture() {
  if (contactAoTex || typeof document === 'undefined') return contactAoTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  g.addColorStop(0, 'rgba(6, 5, 4, 0.82)');
  g.addColorStop(0.54, 'rgba(10, 8, 6, 0.44)');
  g.addColorStop(1, 'rgba(12, 10, 8, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  contactAoTex = new THREE.CanvasTexture(c);
  return contactAoTex;
}

let _sharedDecalPlaneGeo = null;
function getSharedDecalPlaneGeo() {
  if (!_sharedDecalPlaneGeo) {
    _sharedDecalPlaneGeo = new THREE.PlaneGeometry(1, 1);
    _sharedDecalPlaneGeo.rotateX(-Math.PI * 0.5);
  }
  return _sharedDecalPlaneGeo;
}

const _contactAoMatPool = new Map();
export function addContactAoDecal(parentGrp, sizeX, sizeZ, localY = 0.015, opacity = 0.46) {
  const tex = getContactAoTexture();
  if (!tex) return;
  const opKey = Math.round(opacity * 100);
  let mat = _contactAoMatPool.get(opKey);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: opKey / 100,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    _contactAoMatPool.set(opKey, mat);
  }
  const decal = new THREE.Mesh(getSharedDecalPlaneGeo(), mat);
  decal.scale.set(sizeX, 1, sizeZ);
  decal.position.y = localY;
  decal.renderOrder = 1;
  decal.userData.skipGTAO = true;
  parentGrp.add(decal);
}
let dampSplashTex = null;
function getDampSplashTexture() {
  if (dampSplashTex || typeof document === 'undefined') return dampSplashTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 58);
  g.addColorStop(0, 'rgba(26, 21, 16, 0.44)');
  g.addColorStop(0.55, 'rgba(34, 28, 21, 0.24)');
  g.addColorStop(1, 'rgba(34, 28, 21, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  dampSplashTex = new THREE.CanvasTexture(c);
  return dampSplashTex;
}

const _dampSplashMatPool = new Map();
export function addDampSplashDecal(parentGrp, sizeX, sizeZ, localY = 0.018, opacity = 0.56) {
  const tex = getDampSplashTexture();
  if (!tex) return;
  const opKey = Math.round(opacity * 100);
  let mat = _dampSplashMatPool.get(opKey);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0x2a2119,
      roughness: 0.34,
      metalness: 0.02,
      transparent: true,
      opacity: opKey / 100,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    _dampSplashMatPool.set(opKey, mat);
  }
  const decal = new THREE.Mesh(getSharedDecalPlaneGeo(), mat);
  decal.scale.set(sizeX, 1, sizeZ);
  decal.position.y = localY;
  decal.renderOrder = 2;
  decal.userData.skipGTAO = true;
  parentGrp.add(decal);
}

let lampGlowTex = null;
function getLampGlowTexture() {
  if (lampGlowTex) return lampGlowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 224, 150, 0.92)');
  g.addColorStop(0.4, 'rgba(255, 145, 42, 0.38)');
  g.addColorStop(1, 'rgba(255, 105, 15, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  lampGlowTex = new THREE.CanvasTexture(c);
  return lampGlowTex;
}

let _sharedLampBaseGeo = null;
let _sharedLampGlassGeo = null;
let _sharedLampGlassMat = null;
let _sharedLampFlameGeo = null;
let _sharedLampFlameMat = null;
let _sharedLampHaloMat = null;

export function createVietnameseOilLamp(mats, registry, pos, intensity = 2.2, distance = 14, haloSize = 1.05) {
  const group = new THREE.Group();
  group.position.copy(pos);

  if (!_sharedLampBaseGeo) {
    _sharedLampBaseGeo = new THREE.CylinderGeometry(0.07, 0.1, 0.1, 8);
    _sharedLampGlassGeo = new THREE.CylinderGeometry(0.038, 0.06, 0.2, 8, 1, true);
    _sharedLampGlassMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b5,
      emissive: 0xff9a2e,
      emissiveIntensity: 1.35,
      transparent: true,
      opacity: 0.62,
      depthWrite: true,
      roughness: 0.18,
    });
    _sharedLampFlameGeo = new THREE.ConeGeometry(0.028, 0.085, 6);
    _sharedLampFlameMat = new THREE.MeshBasicMaterial({ color: 0xffe492 });
    _sharedLampHaloMat = new THREE.SpriteMaterial({
      map: getLampGlowTexture(),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      transparent: true,
      opacity: 0.78,
    });
    _sharedLampHaloMat.customProgramCacheKey = () => 'village_lamp_halo_mist_v1';
    _sharedLampHaloMat.onBeforeCompile = (shader) => {
      shader.uniforms.uHaloFogDensity = fogUniforms.uFogDensity;
      shader.uniforms.uHaloCamPos = fogUniforms.uFogCameraPos;
      shader.vertexShader =
        `varying float vHaloDepth;\n` +
        shader.vertexShader.replace(
          '#include <fog_vertex>',
          `#include <fog_vertex>\n  vHaloDepth = length(mvPosition.xyz);`
        );
      shader.fragmentShader =
        `uniform float uHaloFogDensity;\nuniform vec3 uHaloCamPos;\nvarying float vHaloDepth;\n` +
        shader.fragmentShader.replace(
          '#include <fog_fragment>',
          `float haloGroundMode = 1.0 - smoothstep(10.0, 20.0, uHaloCamPos.y);\n  float haloWall = haloGroundMode * smoothstep(17.5, 24.5, vHaloDepth);\n  float haloTrans = exp(-uHaloFogDensity * vHaloDepth * 0.92) * (1.0 - haloWall);\n  gl_FragColor.rgb *= clamp(haloTrans, 0.0, 1.0);`
        );
    };
  }

  const bodyParts = new THREE.Group();
  bodyParts.name = 'OilLampMeshLOD';
  group.add(bodyParts);
  group.userData.lampBodyGrp = bodyParts;

  const base = new THREE.Mesh(_sharedLampBaseGeo, mats.agedBronzeMat);
  base.position.y = 0.05;
  base.castShadow = false;
  bodyParts.add(base);

  const glass = new THREE.Mesh(_sharedLampGlassGeo, _sharedLampGlassMat);
  glass.position.y = 0.2;
  glass.castShadow = false;
  bodyParts.add(glass);

  const flame = new THREE.Mesh(_sharedLampFlameGeo, _sharedLampFlameMat);
  flame.position.y = 0.16;
  flame.castShadow = false;
  bodyParts.add(flame);

  const halo = new THREE.Sprite(_sharedLampHaloMat);
  halo.scale.set(haloSize, haloSize, 1);
  halo.position.y = 0.22;
  halo.layers.set(TRANSLUCENT_FX_LAYER);
  group.add(halo);

  // Virtual Light Anchor for AAA Light Pooling: keeps 100% of warm flame + halo glow everywhere
  // while only the 3 closest lamps to the player bind real GPU PointLights (zero shader bloat!).
  const anchor = new THREE.Object3D();
  anchor.position.y = 0.24;
  group.add(anchor);

  const boosted = intensity * 1.28;
  registry.addFlickerLight(anchor, boosted, flame, distance * 1.15);
  return group;
}

export function createCurvedRoof(width, depth, height, material, overhang = 0.85, cornerLiftAmp = 0.45) {
  const geo = new THREE.BoxGeometry(
    width + overhang * 2,
    height,
    depth + overhang * 2,
    16,
    4,
    12
  );
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const halfW = (width + overhang * 2) * 0.5;
    const halfD = (depth + overhang * 2) * 0.5;
    const nx = x / halfW;
    const nz = z / halfD;
    const slopeY = (1 - Math.abs(nz)) * height;
    const cornerLift = Math.pow(Math.abs(nx), 2.3) * Math.pow(Math.abs(nz), 1.35) * cornerLiftAmp;
    pos.setY(i, y > 0 ? slopeY + cornerLift : slopeY - 0.16 + cornerLift * 0.7);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createGoldenHaystack(goldenStrawMat, bambooMat, scale = 1.0, customProto = null) {
  if (customProto) {
    const g = new THREE.Group();
    const c = customProto.clone(true);
    // Keep outer skirt diameter ~2.94m (matching original ~2.96m) so zero overlaps occur
    c.scale.setScalar(0.9);
    g.add(c);
    g.scale.setScalar(scale);
    return g;
  }
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.078, 3.95, 8), bambooMat);
  pole.position.y = 1.97;
  pole.castShadow = true;
  g.add(pole);

  // Multi-tiered organic stacked rice-straw layers with natural tuft displacement
  const tiers = [
    { rTop: 1.46, rBot: 1.24, h: 0.95, y: 0.48 },
    { rTop: 1.5, rBot: 1.44, h: 0.88, y: 1.28 },
    { rTop: 1.24, rBot: 1.48, h: 0.82, y: 1.98 },
    { rTop: 0.74, rBot: 1.22, h: 0.68, y: 2.58 },
    { rTop: 0.14, rBot: 0.72, h: 0.58, y: 3.08 },
  ];
  tiers.forEach((t, idx) => {
    const geo = new THREE.CylinderGeometry(t.rTop, t.rBot, t.h, 20, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const ripple = 1.0 + 0.042 * Math.sin(ang * 7.0 + idx * 1.9) + 0.028 * Math.cos(ang * 13.0 - vy * 4.0);
      const skirtFlare = vy < -t.h * 0.3 ? 1.02 : 1.0;
      pos.setX(i, vx * ripple * skirtFlare);
      pos.setZ(i, vz * ripple * skirtFlare);
    }
    geo.computeVertexNormals();
    geo.setAttribute('uv1', geo.attributes.uv);
    const layer = new THREE.Mesh(geo, goldenStrawMat);
    layer.position.y = t.y;
    layer.castShadow = true;
    layer.receiveShadow = true;
    g.add(layer);
  });

  g.scale.setScalar(scale);
  return g;
}

export function createSampanBoat(woodMat, bambooMat, scale = 1.0, plankMat = null, customProto = null) {
  // Both the authored hull and the procedural hull are long on X.
  // The deck, rowing and collision math use local +Z as forward.
  const frame = new THREE.Group();
  const boat = new THREE.Group();
  boat.rotation.y = -Math.PI / 2;
  frame.scale.setScalar(scale);
  frame.add(boat);
  if (customProto) {
    const c = customProto.clone(true);
    boat.add(c);
    return frame;
  }
  const hullMat = plankMat || woodMat;

  // Sculpted tapered wooden sampan hull with upturned bow/stern sheer line
  const hullGeo = new THREE.BoxGeometry(5.5, 0.48, 1.34, 18, 3, 6);
  const pos = hullGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // along length (-2.75 .. +2.75)
    const y = pos.getY(i); // (-0.24 .. +0.24)
    const z = pos.getZ(i); // (-0.67 .. +0.67)
    const nx = x / 2.75;
    const taper = Math.max(0.16, 1.0 - Math.pow(Math.abs(nx), 1.85) * 0.84);
    const sheerLift = Math.pow(Math.abs(nx), 2.2) * 0.34;
    const bilgePinch = y < 0 ? 0.68 : 1.0;
    // Hollow interior deck depression
    const isTopInner = y > 0.05 && Math.abs(z) < 0.48 && Math.abs(nx) < 0.78;
    const finalY = (isTopInner ? -0.11 : y) + sheerLift;
    pos.setY(i, finalY);
    pos.setZ(i, z * taper * bilgePinch);
  }
  hullGeo.computeVertexNormals();
  hullGeo.setAttribute('uv1', hullGeo.attributes.uv);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.14;
  hull.castShadow = true;
  hull.receiveShadow = true;
  boat.add(hull);

  // Cross-thwart seats & structural ribs (`văng ghế & cong thuyền`)
  for (const tx of [-1.45, -0.55, 0.55, 1.45]) {
    const wSeat = Math.abs(tx) > 1.0 ? 0.82 : 1.12;
    const thwart = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, wSeat), woodMat);
    thwart.position.set(tx, 0.28 + Math.pow(Math.abs(tx) / 2.75, 2.2) * 0.22, 0);
    thwart.castShadow = true;
    boat.add(thwart);
  }

  // Arched woven bamboo/thatch awning (`mui thuyền`) with bamboo hoop ribs
  const canopyGeo = new THREE.CylinderGeometry(0.62, 0.62, 2.15, 14, 1, true, 0, Math.PI);
  canopyGeo.rotateZ(Math.PI * 0.5);
  canopyGeo.scale(1.0, 0.82, 1.0);
  canopyGeo.setAttribute('uv1', canopyGeo.attributes.uv);
  const canopy = new THREE.Mesh(canopyGeo, bambooMat);
  canopy.position.set(0, 0.22, 0);
  canopy.castShadow = true;
  boat.add(canopy);

  for (const rx of [-1.02, 0.0, 1.02]) {
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.61, 0.018, 6, 14, Math.PI),
      woodMat
    );
    hoop.rotation.y = Math.PI * 0.5;
    hoop.scale.set(1.0, 0.82, 1.0);
    hoop.position.set(rx, 0.22, 0);
    boat.add(hoop);
  }

  // Wooden oar (`mái chèo gỗ`) resting along starboard gunwale
  const oarShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 2.45, 7), woodMat);
  oarShaft.rotation.z = Math.PI * 0.48;
  oarShaft.rotation.y = 0.08;
  oarShaft.position.set(-0.95, 0.36, 0.42);
  boat.add(oarShaft);
  const oarBlade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.02, 0.13), hullMat);
  oarBlade.position.set(-2.05, 0.32, 0.5);
  oarBlade.rotation.y = 0.08;
  boat.add(oarBlade);

  return frame;
}

export function scaleBoxUVsToMeters(boxGeo, tileMeters = 2.2) {
  const params = boxGeo?.parameters;
  const uv = boxGeo?.attributes?.uv;
  if (!params || !uv || uv.count < 24) return boxGeo;
  const w = params.width || 1;
  const h = params.height || 1;
  const d = params.depth || 1;
  const faceScales = [
    [d / tileMeters, h / tileMeters],
    [d / tileMeters, h / tileMeters],
    [w / tileMeters, d / tileMeters],
    [w / tileMeters, d / tileMeters],
    [w / tileMeters, h / tileMeters],
    [w / tileMeters, h / tileMeters],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = faceScales[f];
    for (let k = 0; k < 4; k++) {
      const idx = f * 4 + k;
      uv.setXY(idx, uv.getX(idx) * su, uv.getY(idx) * sv);
    }
  }
  uv.needsUpdate = true;
  boxGeo.setAttribute('uv1', uv.clone());
  return boxGeo;
}

export function ensureGeneratedUVs(geometry, mode = 'boxTriplanar', tileMeters = 1.2) {
  if (!geometry || geometry.attributes?.uv) return geometry;
  const pos = geometry.attributes?.position;
  if (!pos || pos.count === 0) return geometry;

  if (!geometry.attributes.normal) {
    geometry.computeVertexNormals();
  }
  const nor = geometry.attributes.normal;
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  const cx = bb ? (bb.min.x + bb.max.x) * 0.5 : 0;
  const cz = bb ? (bb.min.z + bb.max.z) * 0.5 : 0;
  const minY = bb ? bb.min.y : 0;
  const spanY = bb ? Math.max(0.05, bb.max.y - bb.min.y) : 1.0;

  const uvArr = new Float32Array(pos.count * 2);
  const invTile = 1.0 / Math.max(0.08, tileMeters);

  if (mode === 'cylindrical') {
    // Compute 16-slice vertical spine so curved/leaning Areca palm trunks wrap 360 deg cleanly with zero seam jump!
    const BINS = 16;
    const sumX = new Float64Array(BINS);
    const sumZ = new Float64Array(BINS);
    const cnt = new Int32Array(BINS);
    for (let i = 0; i < pos.count; i++) {
      const bi = Math.max(0, Math.min(BINS - 1, Math.floor(((pos.getY(i) - minY) / spanY) * BINS)));
      sumX[bi] += pos.getX(i);
      sumZ[bi] += pos.getZ(i);
      cnt[bi]++;
    }
    for (let b = 0; b < BINS; b++) {
      if (cnt[b] > 0) {
        sumX[b] /= cnt[b];
        sumZ[b] /= cnt[b];
      } else {
        sumX[b] = b > 0 ? sumX[b - 1] : cx;
        sumZ[b] = b > 0 ? sumZ[b - 1] : cz;
      }
    }
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const bf = Math.max(0, Math.min(BINS - 1.001, ((y - minY) / spanY) * BINS));
      const b0 = Math.floor(bf);
      const b1 = Math.min(BINS - 1, b0 + 1);
      const t = bf - b0;
      const sx = sumX[b0] + (sumX[b1] - sumX[b0]) * t;
      const sz = sumZ[b0] + (sumZ[b1] - sumZ[b0]) * t;
      // Continuous seam-free S^1 wrap (`0 -> 2 -> 0` around circumference, zero triangle seam stretching!)
      const u = (Math.abs(Math.atan2(z - sz, x - sx)) / Math.PI) * 2.0;
      const v = (y - minY) * invTile;
      uvArr[i * 2] = u;
      uvArr[i * 2 + 1] = v;
    }
  } else if (mode === 'palmFrond') {
    for (let i = 0; i < pos.count; i++) {
      const dx = pos.getX(i) - cx;
      const dz = pos.getZ(i) - cz;
      const y = pos.getY(i);
      const radial = Math.hypot(dx, dz);
      const u = radial * 1.45 * invTile;
      const v = (Math.abs(Math.atan2(dz, dx)) / Math.PI) * 9.0 + y * 0.52;
      uvArr[i * 2] = u;
      uvArr[i * 2 + 1] = v;
    }
  } else {
    // Check if indexed triangles share smooth normals across axis boundaries; if so, use seam-free smoothWrap
    let useSmoothWrap = mode === 'smoothWrap';
    if (!useSmoothWrap && geometry.index && nor) {
      const idx = geometry.index;
      const domAxis = (vi) => {
        const ax = Math.abs(nor.getX(vi));
        const ay = Math.abs(nor.getY(vi));
        const az = Math.abs(nor.getZ(vi));
        return ax >= ay && ax >= az ? 0 : ay >= ax && ay >= az ? 1 : 2;
      };
      let mismatch = 0;
      const triCount = Math.floor(idx.count / 3);
      for (let t = 0; t < triCount; t++) {
        const a0 = domAxis(idx.getX(t * 3));
        const a1 = domAxis(idx.getX(t * 3 + 1));
        const a2 = domAxis(idx.getX(t * 3 + 2));
        if (a0 !== a1 || a1 !== a2) mismatch++;
      }
      if (triCount > 0 && mismatch / triCount > 0.08) {
        useSmoothWrap = true;
      }
    }

    if (useSmoothWrap) {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        uvArr[i * 2] = (x * 0.78 + z * 0.63) * invTile;
        uvArr[i * 2 + 1] = (y * 0.86 + (z * 0.78 - x * 0.63) * 0.48) * invTile;
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const ax = nor ? Math.abs(nor.getX(i)) : 0;
        const ay = nor ? Math.abs(nor.getY(i)) : 1;
        const az = nor ? Math.abs(nor.getZ(i)) : 0;
        if (ax >= ay && ax >= az) {
          uvArr[i * 2] = z * invTile;
          uvArr[i * 2 + 1] = y * invTile;
        } else if (ay >= ax && ay >= az) {
          uvArr[i * 2] = x * invTile;
          uvArr[i * 2 + 1] = z * invTile;
        } else {
          uvArr[i * 2] = x * invTile;
          uvArr[i * 2 + 1] = y * invTile;
        }
      }
    }
  }

  const uvAttr = new THREE.BufferAttribute(uvArr, 2);
  geometry.setAttribute('uv', uvAttr);
  geometry.setAttribute('uv1', uvAttr.clone());
  return geometry;
}

export function enableBotanicalSssAndWind(mat, amp = 0.032, heightScale = 0.22) {
  if (!mat || mat.userData?.__botSssWindApplied) return mat;
  mat.userData = mat.userData || {};
  mat.userData.__botSssWindApplied = true;
  const progKey = `bot_sss_wind_${amp.toFixed(3)}_${heightScale.toFixed(2)}`;
  mat.customProgramCacheKey = () => progKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uSunDir = waterUniforms.uSunDir;
    shader.uniforms.uSunColor = waterUniforms.uSunColor;
    shader.uniforms.uGlintStrength = waterUniforms.uGlintStrength;
    shader.uniforms.uBotLanternPos = fogUniforms.uFogLanternWorld;
    shader.uniforms.uBotLanternOn = fogUniforms.uFogLantern;
    shader.uniforms.uBotLamp0 = fogUniforms.uFogLamp0;
    shader.uniforms.uBotLamp1 = fogUniforms.uFogLamp1;
    shader.uniforms.uBotLamp2 = fogUniforms.uFogLamp2;

    shader.vertexShader =
      `uniform float uWindTime;\nvarying vec3 vBotWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vec4 botWPos = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          botWPos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        float botSwayH = clamp(botWPos.y * ${heightScale.toFixed(3)}, 0.0, 2.6);
        float botGust = sin(uWindTime * 1.48 + botWPos.x * 0.34 + botWPos.z * 0.29)
                      + 0.42 * cos(uWindTime * 2.75 + botWPos.x * 0.72 - botWPos.z * 0.41);
        transformed.x += botGust * ${amp.toFixed(3)} * botSwayH;
        transformed.z += botGust * ${(amp * 0.58).toFixed(3)} * botSwayH;
        transformed.y -= abs(botGust) * ${(amp * 0.16).toFixed(4)} * botSwayH;
        vBotWorldPos = botWPos.xyz;
        `
      );

    shader.fragmentShader =
      `uniform vec3 uSunDir;\nuniform vec3 uSunColor;\nuniform float uGlintStrength;\nuniform vec3 uBotLanternPos;\nuniform float uBotLanternOn;\nuniform vec4 uBotLamp0;\nuniform vec4 uBotLamp1;\nuniform vec4 uBotLamp2;\nvarying vec3 vBotWorldPos;\n` +
      /* glsl */ `
      vec3 evalLampLeafSss(vec3 lampPos, float weight, vec3 wPos, vec3 viewRay, vec3 baseCol) {
        if (weight <= 0.01) return vec3(0.0);
        vec3 toL = lampPos - wPos;
        float d2 = dot(toL, toL);
        if (d2 > 324.0) return vec3(0.0);
        vec3 lDir = toL * inversesqrt(max(d2, 0.09));
        // Warm chlorophyll subsurface translucency + soft wrap illumination (eliminates dark plastic leaf silhouettes!)
        float backScatter = pow(max(dot(viewRay, lDir), 0.0), 2.2) * 0.65 + 0.35;
        float atten = weight / (1.0 + d2 * 0.085);
        return baseCol * vec3(1.32, 1.18, 0.52) * (backScatter * atten * 0.48);
      }
      ` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        vec3 botViewRay = normalize(vBotWorldPos - cameraPosition);
        float backMoon = pow(max(dot(botViewRay, normalize(uSunDir)), 0.0), 2.6);
        vec3 moonSss = diffuseColor.rgb * vec3(1.14, 1.32, 0.76) * uSunColor * (backMoon * 0.38 * clamp(uGlintStrength, 0.15, 1.25));
        vec3 warmLampSss = evalLampLeafSss(uBotLanternPos, uBotLanternOn * 1.15, vBotWorldPos, botViewRay, diffuseColor.rgb)
                         + evalLampLeafSss(uBotLamp0.xyz, uBotLamp0.w * 0.85, vBotWorldPos, botViewRay, diffuseColor.rgb)
                         + evalLampLeafSss(uBotLamp1.xyz, uBotLamp1.w * 0.85, vBotWorldPos, botViewRay, diffuseColor.rgb)
                         + evalLampLeafSss(uBotLamp2.xyz, uBotLamp2.w * 0.85, vBotWorldPos, botViewRay, diffuseColor.rgb);
        gl_FragColor.rgb += moonSss + warmLampSss;
        #include <dithering_fragment>
        `
      );
  };
  mat.needsUpdate = true;
  return mat;
}

export function createArchMaterialEnhancerSuite(mats) {
  const gateMossStoneMat = mats.bluestoneMat
    ? (() => {
        const m = mats.bluestoneMat.clone();
        m.color.setHex(0x363d2c);
        m.roughness = 0.92;
        return m;
      })()
    : new THREE.MeshStandardMaterial({ color: 0x363d2c, roughness: 0.92 });
  const gateForgedIronMat = new THREE.MeshStandardMaterial({
    color: 0x201b18,
    roughness: 0.56,
    metalness: 0.68,
  });
  const heroPlasterWallMats = new Set();
  const heroRoofTileMats = new Set();
  const heroTimberMats = new Set();

  function upgradeHeroHouseMaterials(modelRoot) {
    if (!modelRoot || modelRoot.userData.__heroPbrUpgraded) return;
    modelRoot.userData.__heroPbrUpgraded = true;
    modelRoot.traverse((c) => {
      if (!c.isMesh || !c.material) return;
      const arr = Array.isArray(c.material) ? c.material : [c.material];
      for (const m of arr) {
        if (!m || m.userData?.__heroMatPatched) continue;
        m.userData = m.userData || {};
        m.userData.__heroMatPatched = true;
        const mn = (m.name || '').toLowerCase();

        if (mn.includes('tuongvoi') || mn.includes('vuabonoc') || mn.includes('vachdat') || mn.includes('tuong')) {
          heroPlasterWallMats.add(m);
          if (mats.limePlasterWallMat?.normalMap) {
            m.normalMap = mats.limePlasterWallMat.normalMap;
            m.normalScale = new THREE.Vector2(1.38, 1.38);
          }
          m.roughness = 0.90;
          // Break up flat vertical baked streaks with 3D world-space plaster relief, chipped brick & damp green-moss plinth!
          m.customProgramCacheKey = () => 'hero_plaster_patina_v2';
          m.onBeforeCompile = (shader) => {
            shader.vertexShader =
              `varying vec3 vHeroWallWorld;\nvarying vec3 vHeroWallLocal;\n` +
              shader.vertexShader.replace(
                '#include <worldpos_vertex>',
                `#include <worldpos_vertex>\nvHeroWallWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvHeroWallLocal = transformed;\n`
              );
            shader.fragmentShader =
              `varying vec3 vHeroWallWorld;\nvarying vec3 vHeroWallLocal;\n` +
              `float hwHash(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 41.3); return fract(p.x * p.y); }\n` +
              `float hwNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f); return mix(mix(hwHash(i), hwHash(i+vec2(1.0,0.0)), u.x), mix(hwHash(i+vec2(0.0,1.0)), hwHash(i+vec2(1.0,1.0)), u.x), u.y); }\n` +
              `float hwAaBrick(float c, float m){ float fw = clamp(fwidth(c), 0.0005, 0.5); float f = fract(c); float e = smoothstep(m - fw, m + fw, f) * (1.0 - smoothstep(1.0 - fw, 1.0, f)); return mix(e, 1.0 - m, smoothstep(0.26, 0.5, fw)); }\n` +
              shader.fragmentShader.replace(
                '#include <map_fragment>',
                `#include <map_fragment>
                vec2 hWp = vHeroWallWorld.xz;
                float wCoord = hWp.x * 0.78 + hWp.y * 0.63;
                float hwFw = max(fwidth(wCoord), fwidth(vHeroWallLocal.y));
                float hwFineAa = 1.0 - smoothstep(0.055, 0.16, hwFw);
                float macroP = hwNoise(vec2(wCoord * 0.85, vHeroWallLocal.y * 0.95));
                float fineP = mix(0.5, hwNoise(vec2(wCoord * 4.6, vHeroWallLocal.y * 5.2)), hwFineAa);
                // Soften overly harsh baked vertical black stripes into authentic aged ivory-ash plaster
                vec3 softened = mix(diffuseColor.rgb, max(diffuseColor.rgb, vec3(0.24, 0.22, 0.19)), 0.56);
                softened *= (0.86 + 0.26 * macroP + 0.08 * fineP);

                // Subtle chipped plaster pockets exposing weathered red-brown clay bricks (fwidth anti-aliased mortar)
                float chipN = hwNoise(vec2(wCoord * 2.1 + 3.7, vHeroWallLocal.y * 2.8)) * 0.68 + fineP * 0.32;
                float chipZone = smoothstep(0.24, 0.45, vHeroWallLocal.y) * (1.0 - smoothstep(1.45, 2.05, vHeroWallLocal.y));
                float isChip = smoothstep(0.73, 0.78, chipN) * chipZone;
                float bRow = hwAaBrick(vHeroWallLocal.y * 13.5, 0.18);
                float bCol = hwAaBrick(wCoord * 5.2 + floor(vHeroWallLocal.y * 13.5) * 0.5, 0.11);
                vec3 oldBrick = mix(vec3(0.15, 0.13, 0.11), vec3(0.27, 0.10, 0.06), bRow * bCol);
                softened = mix(softened, oldBrick, isChip * 0.82);

                // Damp dark moss & rain-splash plinth rising organically from the porch/ground base
                float mossH = 0.36 + 0.26 * hwNoise(hWp * 1.15 + vec2(2.3, 5.1));
                float footMoss = (1.0 - smoothstep(0.05, mossH, max(0.0, vHeroWallLocal.y))) * (0.62 + 0.38 * fineP);
                vec3 mossCol = mix(vec3(0.065, 0.105, 0.048), vec3(0.12, 0.115, 0.082), macroP);
                diffuseColor.rgb = mix(softened, mossCol, clamp(footMoss * 0.88, 0.0, 0.88));
                `
              );
          };
          m.needsUpdate = true;
        } else if (mn.includes('ngoita') || mn.includes('maingoi') || mn.includes('ngoi')) {
          heroRoofTileMats.add(m);
          if (mats.roofTileMat?.normalMap) {
            m.normalMap = mats.roofTileMat.normalMap;
            m.normalScale = new THREE.Vector2(1.26, 1.26);
          }
          m.roughness = 0.54; // Night drizzle dampness catching subtle moonlight & lantern sheen
          m.needsUpdate = true;
        } else if (mn.includes('gomoc') || mn.includes('go') || mn.includes('cua')) {
          heroTimberMats.add(m);
          if (mats.ironwoodMat?.normalMap) {
            m.normalMap = mats.ironwoodMat.normalMap;
            m.normalScale = new THREE.Vector2(1.12, 1.12);
          }
          m.roughness = Math.min(m.roughness ?? 0.78, 0.76);
          m.needsUpdate = true;
        } else if (!m.map && (mn.includes('reu') || mn.includes('cay') || mn.includes('co') || mn.includes('la'))) {
          ensureGeneratedUVs(c.geometry, 'smoothWrap', 0.9);
          const frondSet = getArecaFrondPbrSet();
          if (frondSet) {
            m.map = frondSet.diffTex;
            m.normalMap = frondSet.norTex;
            m.normalScale = new THREE.Vector2(0.95, 0.95);
          }
          m.roughness = 0.86;
          m.metalness = 0.0;
          m.needsUpdate = true;
        }
      }
    });
  }

  function buildHeightToNormalTexture(hBuf, w, h, strength = 3.0, rx = 1, ry = 1) {
    const nc = document.createElement('canvas');
    nc.width = w;
    nc.height = h;
    const nCtx = nc.getContext('2d');
    const nImg = nCtx.createImageData(w, h);
    const sH = (sx, sy) => hBuf[(((sy % h) + h) % h) * w + (((sx % w) + w) % w)];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (sH(x + 1, y) - sH(x - 1, y)) * strength;
        const dy = (sH(x, y + 1) - sH(x, y - 1)) * strength;
        const inv = 1.0 / Math.hypot(-dx, -dy, 1.0);
        const idx = (y * w + x) * 4;
        nImg.data[idx] = Math.max(0, Math.min(255, ((-dx * inv * 0.5 + 0.5) * 255) | 0));
        nImg.data[idx + 1] = Math.max(0, Math.min(255, ((-dy * inv * 0.5 + 0.5) * 255) | 0));
        nImg.data[idx + 2] = Math.max(0, Math.min(255, ((inv * 0.5 + 0.5) * 255) | 0));
        nImg.data[idx + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);
    const norTex = new THREE.CanvasTexture(nc);
    norTex.wrapS = THREE.RepeatWrapping;
    norTex.wrapT = THREE.RepeatWrapping;
    norTex.repeat.set(rx, ry);
    return norTex;
  }

  function hash2DInt(ix, iy) {
    let n = ix * 374761393 + iy * 668265263;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  }

  function periodicNoise2D(x, y, px, py) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % px) + px) % px;
    const x1 = (x0 + 1) % px;
    const y0 = ((yi % py) + py) % py;
    const y1 = (y0 + 1) % py;
    const a = hash2DInt(x0, y0) + (hash2DInt(x1, y0) - hash2DInt(x0, y0)) * u;
    const b = hash2DInt(x0, y1) + (hash2DInt(x1, y1) - hash2DInt(x0, y1)) * u;
    return a + (b - a) * v;
  }

  let _arecaBarkSet = null;
  let _arecaFrondSet = null;
  let _bambooCulmSet = null;
  let _bambooWeaveSet = null;
  let _gourdLeafSet = null;
  let _gourdSkinSet = null;
  let _phuLangClaySet = null;
  let _arecaCollarGeo = null;
  let _arecaCollarMat = null;

  function getWeatheredArecaBarkSet() {
    if (_arecaBarkSet || typeof document === 'undefined') return _arecaBarkSet;
    const w = 128;
    const h = 512;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    const rc = document.createElement('canvas');
    rc.width = w;
    rc.height = h;
    const rCtx = rc.getContext('2d');
    const img = ctx.createImageData(w, h);
    const rImg = rCtx.createImageData(w, h);
    const hBuf = new Float32Array(w * h);

    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const fiber =
          periodicNoise2D(u * 38, v * 10, 38, 10) * 0.62 +
          periodicNoise2D(u * 76, v * 22, 76, 22) * 0.38;
        const warp = (periodicNoise2D(u * 6, v * 14, 6, 14) - 0.5) * 0.20;
        const ringPhase = (((v * 18.0 + warp) % 1.0) + 1.0) % 1.0;
        const scarCrease = Math.exp(-Math.pow((ringPhase - 0.5) * 7.2, 2.0));
        const lichen = Math.max(0, (periodicNoise2D(u * 8 + 3.1, v * 18 + 1.7, 8, 18) - 0.56) * 2.3);
        const agePatch = periodicNoise2D(u * 4 + 1.3, v * 7 + 4.2, 4, 7);

        const heightVal = 0.56 + fiber * 0.30 - scarCrease * 0.32 + Math.min(0.12, lichen * 0.14);
        hBuf[y * w + x] = heightVal;

        // Authentic weathered Vietnamese areca trunk: fibrous ash-grey / pale olive-taupe with dark leaf-scar creases
        let r = 104 + agePatch * 16 + fiber * 28 - scarCrease * 30;
        let g = 101 + agePatch * 15 + fiber * 26 - scarCrease * 26;
        let b = 88 + agePatch * 12 + fiber * 22 - scarCrease * 23;
        if (lichen > 0) {
          const m = Math.min(0.58, lichen);
          r = r * (1 - m) + 122 * m;
          g = g * (1 - m) + 135 * m;
          b = b * (1 - m) + 108 * m;
        }
        const roughByte = Math.max(205, Math.min(252, (224 + scarCrease * 22 - fiber * 14) | 0));
        const idx = (y * w + x) * 4;
        img.data[idx] = Math.max(0, Math.min(255, r | 0));
        img.data[idx + 1] = Math.max(0, Math.min(255, g | 0));
        img.data[idx + 2] = Math.max(0, Math.min(255, b | 0));
        img.data[idx + 3] = 255;
        rImg.data[idx] = roughByte;
        rImg.data[idx + 1] = roughByte;
        rImg.data[idx + 2] = roughByte;
        rImg.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    const diffTex = new THREE.CanvasTexture(c);
    diffTex.wrapS = THREE.RepeatWrapping;
    diffTex.wrapT = THREE.RepeatWrapping;
    diffTex.colorSpace = THREE.SRGBColorSpace;
    const roughTex = new THREE.CanvasTexture(rc);
    roughTex.wrapS = THREE.RepeatWrapping;
    roughTex.wrapT = THREE.RepeatWrapping;
    const norTex = buildHeightToNormalTexture(hBuf, w, h, 3.8, 1, 1);

    _arecaBarkSet = { diffTex, norTex, roughTex };
    return _arecaBarkSet;
  }

  function getArecaFrondPbrSet() {
    if (_arecaFrondSet || typeof document === 'undefined') return _arecaFrondSet;
    const w = 256;
    const h = 256;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const hBuf = new Float32Array(w * h);

    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        // Parallel palm pinnae ribs + micro vascular ridges + organic sun-aged leaf blotches
        const pinnaPhase = ((v * 24.0) % 1.0 + 1.0) % 1.0;
        const midrib = Math.exp(-Math.pow((pinnaPhase - 0.5) * 6.5, 2.0));
        const microVein = Math.sin(v * Math.PI * 144.0) * 0.5 + 0.5;
        const organic = periodicNoise2D(u * 10, v * 12, 10, 12);
        const tipDry = periodicNoise2D(u * 22 + 2.1, v * 22 + 4.7, 22, 22);

        hBuf[y * w + x] = 0.45 + midrib * 0.36 + microVein * 0.12 + organic * 0.07;

        let r = 68 + organic * 26 + midrib * 22 + (tipDry > 0.74 ? (tipDry - 0.74) * 95 : 0);
        let g = 98 + organic * 30 + midrib * 24 + microVein * 8;
        let b = 42 + organic * 16 + midrib * 10;
        const idx = (y * w + x) * 4;
        img.data[idx] = Math.max(0, Math.min(255, r | 0));
        img.data[idx + 1] = Math.max(0, Math.min(255, g | 0));
        img.data[idx + 2] = Math.max(0, Math.min(255, b | 0));
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const diffTex = new THREE.CanvasTexture(c);
    diffTex.wrapS = THREE.RepeatWrapping;
    diffTex.wrapT = THREE.RepeatWrapping;
    diffTex.colorSpace = THREE.SRGBColorSpace;
    const norTex = buildHeightToNormalTexture(hBuf, w, h, 2.8, 1, 1);
    _arecaFrondSet = { diffTex, norTex };
    return _arecaFrondSet;
  }

  function getBambooAndWeavePbrSets() {
    if (_bambooCulmSet && _bambooWeaveSet) {
      return { culmSet: _bambooCulmSet, weaveSet: _bambooWeaveSet };
    }
    if (typeof document === 'undefined') return null;
    const s = 256;

    // 1. Weathered split/round bamboo culm fibers + subtle darkened internode joints
    const c1 = document.createElement('canvas');
    c1.width = s;
    c1.height = s;
    const ctx1 = c1.getContext('2d');
    const img1 = ctx1.createImageData(s, s);
    const h1 = new Float32Array(s * s);
    for (let y = 0; y < s; y++) {
      const v = y / s;
      const nodeRing = Math.exp(-Math.pow((((v * 4.0) % 1.0) - 0.5) * 16.0, 2.0));
      for (let x = 0; x < s; x++) {
        const u = x / s;
        const culmStrip = Math.abs(Math.sin(u * Math.PI * 10.0));
        const fiber = periodicNoise2D(u * 64, v * 12, 64, 12);
        const patina = periodicNoise2D(u * 8 + 1.7, v * 8 + 3.3, 8, 8);
        h1[y * s + x] = 0.35 + culmStrip * 0.38 + fiber * 0.16 + nodeRing * 0.22;
        const r = 136 + patina * 28 + fiber * 20 - nodeRing * 38 - (1 - culmStrip) * 22;
        const g = 114 + patina * 24 + fiber * 18 - nodeRing * 34 - (1 - culmStrip) * 20;
        const b = 68 + patina * 16 + fiber * 12 - nodeRing * 24 - (1 - culmStrip) * 14;
        const idx = (y * s + x) * 4;
        img1.data[idx] = Math.max(0, Math.min(255, r | 0));
        img1.data[idx + 1] = Math.max(0, Math.min(255, g | 0));
        img1.data[idx + 2] = Math.max(0, Math.min(255, b | 0));
        img1.data[idx + 3] = 255;
      }
    }
    ctx1.putImageData(img1, 0, 0);
    const culmDiff = new THREE.CanvasTexture(c1);
    culmDiff.wrapS = THREE.RepeatWrapping;
    culmDiff.wrapT = THREE.RepeatWrapping;
    culmDiff.colorSpace = THREE.SRGBColorSpace;
    _bambooCulmSet = {
      diffTex: culmDiff,
      norTex: buildHeightToNormalTexture(h1, s, s, 3.2),
    };

    // 2. Herringbone woven split-bamboo (`đan nong đôi`) for winnowing trays (`nia`), baskets (`rổ`), mats (`chiếu`)
    const c2 = document.createElement('canvas');
    c2.width = s;
    c2.height = s;
    const ctx2 = c2.getContext('2d');
    const img2 = ctx2.createImageData(s, s);
    const h2 = new Float32Array(s * s);
    for (let y = 0; y < s; y++) {
      const v = y / s;
      for (let x = 0; x < s; x++) {
        const u = x / s;
        const gx = Math.floor(u * 24);
        const gy = Math.floor(v * 24);
        const fx = (u * 24) - gx;
        const fy = (v * 24) - gy;
        const over = ((gx + gy) % 2) === 0;
        const arch = over
          ? Math.sin(fx * Math.PI) * (0.75 + 0.25 * Math.sin(fy * Math.PI))
          : Math.sin(fy * Math.PI) * (0.75 + 0.25 * Math.sin(fx * Math.PI));
        const grain = periodicNoise2D(u * 48, v * 48, 48, 48);
        h2[y * s + x] = arch * 0.72 + grain * 0.18;
        const shade = 0.72 + arch * 0.32 + (over ? 0.05 : -0.04);
        const idx = (y * s + x) * 4;
        img2.data[idx] = Math.max(0, Math.min(255, ((156 + grain * 24) * shade) | 0));
        img2.data[idx + 1] = Math.max(0, Math.min(255, ((128 + grain * 22) * shade) | 0));
        img2.data[idx + 2] = Math.max(0, Math.min(255, ((76 + grain * 16) * shade) | 0));
        img2.data[idx + 3] = 255;
      }
    }
    ctx2.putImageData(img2, 0, 0);
    const weaveDiff = new THREE.CanvasTexture(c2);
    weaveDiff.wrapS = THREE.RepeatWrapping;
    weaveDiff.wrapT = THREE.RepeatWrapping;
    weaveDiff.colorSpace = THREE.SRGBColorSpace;
    _bambooWeaveSet = {
      diffTex: weaveDiff,
      norTex: buildHeightToNormalTexture(h2, s, s, 3.4),
    };

    return { culmSet: _bambooCulmSet, weaveSet: _bambooWeaveSet };
  }

  function getGourdAndTerracottaPbrSets() {
    if (_gourdLeafSet && _gourdSkinSet && _phuLangClaySet) {
      return {
        leafSet: _gourdLeafSet,
        skinSet: _gourdSkinSet,
        claySet: _phuLangClaySet,
      };
    }
    if (typeof document === 'undefined') return null;
    const s = 256;

    // 1. Reticulate gourd-leaf veins & matte fuzzy trichome surface
    const cl = document.createElement('canvas');
    cl.width = s;
    cl.height = s;
    const ctxL = cl.getContext('2d');
    const imgL = ctxL.createImageData(s, s);
    const hL = new Float32Array(s * s);
    for (let y = 0; y < s; y++) {
      const v = y / s;
      for (let x = 0; x < s; x++) {
        const u = x / s;
        const n1 = periodicNoise2D(u * 12, v * 12, 12, 12);
        const n2 = periodicNoise2D(u * 28 + 1.9, v * 28 + 3.1, 28, 28);
        const vein = Math.exp(-Math.abs(n1 - 0.5) * 26.0) * 0.7 + Math.exp(-Math.abs(n2 - 0.5) * 22.0) * 0.3;
        hL[y * s + x] = 0.42 + vein * 0.40 + n2 * 0.14;
        const idx = (y * s + x) * 4;
        imgL.data[idx] = Math.max(0, Math.min(255, (64 + n1 * 24 + vein * 28) | 0));
        imgL.data[idx + 1] = Math.max(0, Math.min(255, (98 + n1 * 28 + vein * 32) | 0));
        imgL.data[idx + 2] = Math.max(0, Math.min(255, (44 + n1 * 14 + vein * 14) | 0));
        imgL.data[idx + 3] = 255;
      }
    }
    ctxL.putImageData(imgL, 0, 0);
    const leafDiff = new THREE.CanvasTexture(cl);
    leafDiff.wrapS = THREE.RepeatWrapping;
    leafDiff.wrapT = THREE.RepeatWrapping;
    leafDiff.colorSpace = THREE.SRGBColorSpace;
    _gourdLeafSet = {
      diffTex: leafDiff,
      norTex: buildHeightToNormalTexture(hL, s, s, 2.6),
    };

    // 2. Natural mottled pale-celadon bottle gourd (`quả bầu nậm quê`) skin (zero glossy plastic!)
    const cg = document.createElement('canvas');
    cg.width = s;
    cg.height = s;
    const ctxG = cg.getContext('2d');
    const imgG = ctxG.createImageData(s, s);
    const hG = new Float32Array(s * s);
    for (let y = 0; y < s; y++) {
      const v = y / s;
      for (let x = 0; x < s; x++) {
        const u = x / s;
        const mottle = periodicNoise2D(u * 10, v * 14, 10, 14);
        const speckle = periodicNoise2D(u * 34 + 2.4, v * 34 + 1.1, 34, 34);
        const rib = Math.sin(u * Math.PI * 16.0) * 0.08;
        hG[y * s + x] = 0.5 + rib + mottle * 0.18 + speckle * 0.10;
        const idx = (y * s + x) * 4;
        imgG.data[idx] = Math.max(0, Math.min(255, (124 + mottle * 26 + (speckle > 0.68 ? 18 : 0)) | 0));
        imgG.data[idx + 1] = Math.max(0, Math.min(255, (148 + mottle * 28 + (speckle > 0.68 ? 16 : 0)) | 0));
        imgG.data[idx + 2] = Math.max(0, Math.min(255, (86 + mottle * 18 + (speckle > 0.68 ? 12 : 0)) | 0));
        imgG.data[idx + 3] = 255;
      }
    }
    ctxG.putImageData(imgG, 0, 0);
    const skinDiff = new THREE.CanvasTexture(cg);
    skinDiff.wrapS = THREE.RepeatWrapping;
    skinDiff.wrapT = THREE.RepeatWrapping;
    skinDiff.colorSpace = THREE.SRGBColorSpace;
    _gourdSkinSet = {
      diffTex: skinDiff,
      norTex: buildHeightToNormalTexture(hG, s, s, 1.9),
    };

    // 3. Phù Lãng unglazed stoneware terracotta (`chum sành cổ`) with subtle wheel-thrown rings & mineral grit
    const cc = document.createElement('canvas');
    cc.width = s;
    cc.height = s;
    const ctxC = cc.getContext('2d');
    const imgC = ctxC.createImageData(s, s);
    const hC = new Float32Array(s * s);
    for (let y = 0; y < s; y++) {
      const v = y / s;
      const throwRing = Math.sin(v * Math.PI * 28.0) * 0.14;
      for (let x = 0; x < s; x++) {
        const u = x / s;
        const grit = periodicNoise2D(u * 52, v * 52, 52, 52);
        const kilnBlush = periodicNoise2D(u * 6 + 3.2, v * 6 + 1.8, 6, 6);
        hC[y * s + x] = 0.48 + throwRing + grit * 0.24;
        const idx = (y * s + x) * 4;
        imgC.data[idx] = Math.max(0, Math.min(255, (104 + kilnBlush * 26 + grit * 16) | 0));
        imgC.data[idx + 1] = Math.max(0, Math.min(255, (58 + kilnBlush * 16 + grit * 12) | 0));
        imgC.data[idx + 2] = Math.max(0, Math.min(255, (38 + kilnBlush * 12 + grit * 8) | 0));
        imgC.data[idx + 3] = 255;
      }
    }
    ctxC.putImageData(imgC, 0, 0);
    const clayDiff = new THREE.CanvasTexture(cc);
    clayDiff.wrapS = THREE.RepeatWrapping;
    clayDiff.wrapT = THREE.RepeatWrapping;
    clayDiff.colorSpace = THREE.SRGBColorSpace;
    _phuLangClaySet = {
      diffTex: clayDiff,
      norTex: buildHeightToNormalTexture(hC, s, s, 2.8),
    };

    return {
      leafSet: _gourdLeafSet,
      skinSet: _gourdSkinSet,
      claySet: _phuLangClaySet,
    };
  }

  function upgradeArecaPalmMaterials(palmRoot) {
    const barkSet = getWeatheredArecaBarkSet();
    const frondSet = getArecaFrondPbrSet();
    if (!palmRoot || !barkSet || !frondSet) return;
    palmRoot.traverse((c) => {
      if (!c.isMesh || !c.material) return;
      const arr = Array.isArray(c.material) ? c.material : [c.material];
      for (const m of arr) {
        if (!m) continue;
        const mn = m.name || '';
        if (
          mn === 'ArecaBarkBase' ||
          mn === 'ArecaBarkSlender' ||
          mn === 'ArecaNodeRing' ||
          mn === 'ArecaTrunkMat'
        ) {
          ensureGeneratedUVs(c.geometry, 'cylindrical', 1.35);
          // Unify trunk & node rings onto one identical weathered bark tint (`0xb8b3a5`) so 2-tone paint band vanishes!
          m.color.setHex(0xb8b3a5);
          m.map = barkSet.diffTex;
          m.normalMap = barkSet.norTex;
          m.roughnessMap = barkSet.roughTex;
          m.normalScale = new THREE.Vector2(1.42, 1.42);
          m.roughness = 0.91;
          m.metalness = 0.0;
          m.needsUpdate = true;
        } else if (mn === 'ArecaCrownshaft' || mn === 'ArecaCrownShaftMat') {
          ensureGeneratedUVs(c.geometry, 'cylindrical', 0.95);
          m.color.setHex(0x88a462);
          m.map = frondSet.diffTex;
          m.normalMap = frondSet.norTex;
          m.normalScale = new THREE.Vector2(0.88, 0.88);
          m.roughness = 0.76;
          m.metalness = 0.0;
          enableBotanicalSssAndWind(m, 0.012, 0.18);
          m.needsUpdate = true;
        } else if (
          mn === 'ArecaFrondMature' ||
          mn === 'ArecaFrondYoung' ||
          mn === 'ArecaFrondMat' ||
          mn === 'BetelVineMat'
        ) {
          ensureGeneratedUVs(
            c.geometry,
            mn === 'BetelVineMat' ? 'cylindrical' : 'palmFrond',
            1.1
          );
          m.color.setHex(
            mn === 'ArecaFrondYoung'
              ? 0xa4bf72
              : mn === 'BetelVineMat'
                ? 0x7e9e56
                : 0x8ea964
          );
          m.map = frondSet.diffTex;
          m.normalMap = frondSet.norTex;
          m.normalScale = new THREE.Vector2(1.15, 1.15);
          m.roughness = 0.78;
          m.metalness = 0.0;
          m.side = THREE.DoubleSide;
          enableBotanicalSssAndWind(
            m,
            mn === 'BetelVineMat' ? 0.014 : 0.034,
            mn === 'BetelVineMat' ? 0.18 : 0.22
          );
          m.needsUpdate = true;
        } else if (mn === 'ArecaNutBunch' || mn === 'ArecaNutMat') {
          ensureGeneratedUVs(c.geometry, 'smoothWrap', 0.45);
          m.color.setHex(0x9aa854);
          m.map = frondSet.diffTex;
          m.normalMap = barkSet.norTex;
          m.normalScale = new THREE.Vector2(0.95, 0.95);
          m.roughness = 0.76;
          m.metalness = 0.0;
          enableBotanicalSssAndWind(m, 0.014, 0.18);
          m.needsUpdate = true;
        }
      }
    });
  }

  function upgradeCustomPropMaterials(modelRoot) {
    if (!modelRoot) return modelRoot;
    const bw = getBambooAndWeavePbrSets();
    const gt = getGourdAndTerracottaPbrSets();
    const barkSet = getWeatheredArecaBarkSet();
    if (!bw || !gt) return modelRoot;

    modelRoot.traverse((c) => {
      if (!c.isMesh || !c.material) return;
      const arr = Array.isArray(c.material) ? c.material : [c.material];
      for (const m of arr) {
        if (!m) continue;
        const mn = m.name || '';
        const low = mn.toLowerCase();

        // Keep intentional water surfaces reflective (`CisternWaterMat`, `RainwaterDark`)
        if (low.includes('water')) continue;

        if (mn === 'GourdLeafMat') {
          ensureGeneratedUVs(c.geometry, 'smoothWrap', 0.65);
          m.color.setHex(0x98b472);
          m.map = gt.leafSet.diffTex;
          m.normalMap = gt.leafSet.norTex;
          m.normalScale = new THREE.Vector2(1.15, 1.15);
          m.roughness = 0.80;
          m.metalness = 0.0;
          m.side = THREE.DoubleSide;
          enableBotanicalSssAndWind(m, 0.024, 0.24);
          m.needsUpdate = true;
        } else if (mn === 'BottleGourdMat') {
          ensureGeneratedUVs(c.geometry, 'cylindrical', 0.42);
          m.color.setHex(0xb8cca0);
          m.map = gt.skinSet.diffTex;
          m.normalMap = gt.skinSet.norTex;
          m.normalScale = new THREE.Vector2(0.95, 0.95);
          m.roughness = 0.76;
          m.metalness = 0.0;
          enableBotanicalSssAndWind(m, 0.016, 0.22);
          m.needsUpdate = true;
        } else if (mn === 'PhuLangTerracottaMatte') {
          ensureGeneratedUVs(c.geometry, 'cylindrical', 0.65);
          m.color.setHex(0xb88d74);
          m.map = gt.claySet.diffTex;
          m.normalMap = gt.claySet.norTex;
          m.normalScale = new THREE.Vector2(1.15, 1.15);
          m.roughness = 0.85;
          m.metalness = 0.0;
          m.needsUpdate = true;
        } else if (
          low.includes('woven') ||
          low.includes('weave') ||
          low.includes('nia') ||
          low.includes('straw') ||
          low.includes('broom')
        ) {
          ensureGeneratedUVs(c.geometry, 'smoothWrap', 0.55);
          if (!m.map) m.map = bw.weaveSet.diffTex;
          m.normalMap = bw.weaveSet.norTex;
          m.normalScale = new THREE.Vector2(1.2, 1.2);
          m.roughness = Math.max(m.roughness ?? 0.85, 0.88);
          m.metalness = 0.0;
          m.needsUpdate = true;
        } else if (low.includes('bamboo') || low.includes('rattan')) {
          ensureGeneratedUVs(c.geometry, 'smoothWrap', 0.65);
          if (!m.map) m.map = bw.culmSet.diffTex;
          m.normalMap = bw.culmSet.norTex;
          m.normalScale = new THREE.Vector2(1.18, 1.18);
          m.roughness = Math.max(m.roughness ?? 0.8, 0.84);
          m.metalness = 0.0;
          m.needsUpdate = true;
        } else if (low.includes('brick')) {
          ensureGeneratedUVs(c.geometry, 'boxTriplanar', 1.2);
          if (!m.map && mats.redBrickWallMat?.map) m.map = mats.redBrickWallMat.map;
          if (!m.normalMap && mats.redBrickWallMat?.normalMap) {
            m.normalMap = mats.redBrickWallMat.normalMap;
          }
          m.roughness = Math.max(m.roughness ?? 0.85, 0.88);
          m.metalness = 0.0;
          m.needsUpdate = true;
        } else if (low.includes('bark')) {
          ensureGeneratedUVs(c.geometry, 'smoothWrap', 0.55);
          if (!m.map && barkSet) m.map = barkSet.diffTex;
          if (!m.normalMap && barkSet) m.normalMap = barkSet.norTex;
          m.roughness = 0.90;
          m.metalness = 0.0;
          m.needsUpdate = true;
        } else if (low.includes('wood') || low.includes('coconut')) {
          ensureGeneratedUVs(c.geometry, 'smoothWrap', 0.75);
          if (!m.map) m.map = mats.woodPlanksMat?.map || bw.culmSet.diffTex;
          if (!m.normalMap) m.normalMap = mats.woodPlanksMat?.normalMap || bw.culmSet.norTex;
          m.roughness = Math.max(m.roughness ?? 0.8, 0.84);
          m.metalness = 0.0;
          m.needsUpdate = true;
        } else if (!c.geometry.attributes?.uv) {
          ensureGeneratedUVs(c.geometry, 'boxTriplanar', 1.2);
        }
      }
    });
    return modelRoot;
  }

  function createArecaRootCollarMesh(radius = 0.24) {
    if (!_arecaCollarGeo) {
      _arecaCollarGeo = new THREE.CylinderGeometry(0.14, 0.28, 0.095, 10);
      _arecaCollarMat = new THREE.MeshStandardMaterial({
        map: mats.mudWallMat?.map || null,
        normalMap: mats.mudWallMat?.normalMap || null,
        color: 0x3b3828,
        roughness: 0.88,
      });
    }
    const m = new THREE.Mesh(_arecaCollarGeo, _arecaCollarMat);
    const s = radius / 0.24;
    m.scale.set(s, 1.0, s);
    m.position.y = 0.045;
    m.receiveShadow = true;
    return m;
  }

  const gateAncientTileMat = mats.roofTileMat.clone();
  gateAncientTileMat.color.setHex(0x523121);
  gateAncientTileMat.roughness = 0.90;
  const prevRoofCb = mats.onRoofTileUpgraded;
  mats.onRoofTileUpgraded = (texSet) => {
    if (prevRoofCb) prevRoofCb(texSet);
    gateAncientTileMat.map = texSet.diff;
    gateAncientTileMat.normalMap = texSet.nor;
    gateAncientTileMat.roughnessMap = texSet.arm;
    gateAncientTileMat.aoMap = texSet.arm;
    gateAncientTileMat.color.setHex(0x523121);
    gateAncientTileMat.roughness = 0.93;
    gateAncientTileMat.needsUpdate = true;
    for (const hm of heroRoofTileMats) {
      hm.normalMap = texSet.nor;
      hm.normalScale = new THREE.Vector2(1.26, 1.26);
      hm.needsUpdate = true;
    }
  };

  const gateCoupletLimeMat = (mats.ancientGateLimeMat || mats.limePlasterWallMat || mats.plasterWallMat).clone();
  gateCoupletLimeMat.color.setHex(0x8c867b);
  if (mats.ancientGateLimeMat?.onBeforeCompile) {
    gateCoupletLimeMat.customProgramCacheKey = mats.ancientGateLimeMat.customProgramCacheKey;
    gateCoupletLimeMat.onBeforeCompile = mats.ancientGateLimeMat.onBeforeCompile;
  }
  const prevLimeCb = mats.onLimePlasterUpgraded;
  mats.onLimePlasterUpgraded = (texSet) => {
    if (prevLimeCb) prevLimeCb(texSet);
    gateCoupletLimeMat.map = texSet.diff;
    gateCoupletLimeMat.normalMap = texSet.nor;
    gateCoupletLimeMat.roughnessMap = texSet.arm;
    gateCoupletLimeMat.aoMap = texSet.arm;
    gateCoupletLimeMat.needsUpdate = true;
    for (const wm of heroPlasterWallMats) {
      wm.normalMap = texSet.nor;
      wm.normalScale = new THREE.Vector2(1.42, 1.42);
      wm.needsUpdate = true;
    }
  };
  const prevWoodCb = mats.onWoodPlanksUpgraded;
  mats.onWoodPlanksUpgraded = (texSet) => {
    if (prevWoodCb) prevWoodCb(texSet);
    for (const tm of heroTimberMats) {
      tm.normalMap = texSet.nor;
      tm.normalScale = new THREE.Vector2(1.16, 1.16);
      tm.needsUpdate = true;
    }
  };

  function applyAncientGateMaterials(modelRoot) {
    if (!modelRoot || modelRoot.userData.__ancientGatePbrApplied) return modelRoot;
    modelRoot.userData.__ancientGatePbrApplied = true;
    const limeMat = mats.ancientGateLimeMat || mats.limePlasterWallMat || mats.plasterWallMat;
    const woodSlatMat = mats.ancientGateWoodMat || mats.woodPlanksMat || mats.ironwoodMat;
    modelRoot.traverse((c) => {
      if (!c.isMesh || !c.material) return;
      if (c.geometry?.attributes?.color) {
        c.geometry.deleteAttribute('color');
      }
      ensureGeneratedUVs(c.geometry, 'boxTriplanar', 2.0);
      const mName = c.material.name || '';
      if (mName === 'LimePlasterIvory') {
        c.material = limeMat;
      } else if (mName === 'LimePlasterPaleGrey') {
        c.material = gateCoupletLimeMat;
      } else if (mName === 'DampMossFoot') {
        c.material = gateMossStoneMat;
      } else if (mName === 'ExposedRedBrick') {
        c.material = mats.redBrickWallMat;
      } else if (mName === 'TerracottaTileRed' || mName === 'TerracottaTilePale') {
        c.material = gateAncientTileMat;
      } else if (mName === 'DarkAgedWood') {
        c.material = mats.ironwoodMat;
      } else if (mName === 'WeatheredWoodSlat') {
        c.material = woodSlatMat;
      } else if (mName === 'ForgedIronHinge') {
        c.material = gateForgedIronMat;
      }
    });
    return modelRoot;
  }

  return {
    upgradeHeroHouseMaterials,
    upgradeArecaPalmMaterials,
    upgradeCustomPropMaterials,
    getBambooAndWeavePbrSets,
    createArecaRootCollarMesh,
    applyAncientGateMaterials,
  };
}

export function createMetricUvNormalizer(mats) {
  // Shared metric-scaled BoxGeometry cache (eliminates dozens of duplicate cloned GPU vertex buffers!)
  const metricMatSet = new Set([
    mats.courtyardBrickMat,
    mats.redBrickWallMat,
    mats.bluestoneMat,
    mats.woodPlanksMat,
  ]);
  const scaledGeos = new WeakSet();
  const boxGeoCache = new Map();
  function normalizeArchitecturalUVs(targetRoot) {
    targetRoot.traverse((node) => {
      if (node.isMesh && metricMatSet.has(node.material) && node.geometry?.type === 'BoxGeometry') {
        if (!scaledGeos.has(node.geometry)) {
          const p = node.geometry.parameters || {};
          const tileM = node.material === mats.courtyardBrickMat ? 2.4 : 2.0;
          const key = `${p.width}|${p.height}|${p.depth}|${p.widthSegments || 1}|${p.heightSegments || 1}|${p.depthSegments || 1}|${tileM}`;
          let shared = boxGeoCache.get(key);
          if (!shared) {
            shared = node.geometry.clone();
            scaleBoxUVsToMeters(shared, tileM);
            scaledGeos.add(shared);
            boxGeoCache.set(key, shared);
          }
          node.geometry = shared;
        }
      }
    });
  }

  return { normalizeArchitecturalUVs, boxGeoCache };
}
