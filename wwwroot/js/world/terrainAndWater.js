import * as THREE from 'three';
import {
  RIVER_SAMPLES,
  VILLAGE_ROADS,
  VILLAGE_PONDS,
  WATER_LEVEL_RIVER,
  WATER_LEVEL_POND,
  getRiverDistanceInfo,
  getTerrainElevation,
  getVillageMask,
} from '../config/villageConfig.js';
import { COMPACT_VALLEY_CONFIG } from '../config/villageArtConfig.js';
import { waterWake } from './shaders/waterAndWindShaders.js';

function buildTerrainRibbon(points, width, crownOffset, material, uvLen = 2.8, isDirt = false) {
  if (!points || points.length < 2) return new THREE.Mesh();

  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.25
  );

  const totalLength = curve.getLength();
  const segments = Math.max(28, Math.ceil(totalLength * 2.0));
  const halfW = width * 0.5;
  // 7-column organic cross-section: feathered outer verges (0, 6), muddy/mossy shoulders (1, 5), wheel/foot ruts (2, 4), crown (3)
  const colFracs = isDirt
    ? [-1.24, -0.90, -0.44, 0.0, 0.44, 0.90, 1.24]
    : [-1.10, -0.94, -0.48, 0.0, 0.48, 0.94, 1.10];
  const colU = [0.0, 0.13, 0.33, 0.50, 0.67, 0.87, 1.0];

  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const pt = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    const nx = -tan.z;
    const nz = tan.x;
    const len = Math.hypot(nx, nz) || 1;
    const px = nx / len;
    const pz = nz / len;
    const vCoord = (u * totalLength) / uvLen;

    for (let c = 0; c < 7; c++) {
      const f = colFracs[c];
      const wx = pt.x + px * halfW * f;
      const wz = pt.z + pz * halfW * f;
      const groundY = getTerrainElevation(wx, wz);
      let lift;
      if (isDirt) {
        lift =
          c === 3
            ? crownOffset + 0.024
            : c === 2 || c === 4
              ? crownOffset * 0.62 + 0.015
              : c === 1 || c === 5
                ? 0.018
                : 0.009;
      } else {
        lift =
          c === 3
            ? crownOffset + 0.028
            : c === 2 || c === 4
              ? crownOffset * 0.88 + 0.022
              : c === 1 || c === 5
                ? 0.018
                : 0.004;
      }
      positions.push(wx, groundY + lift, wz);
      normals.push(0, 1, 0);
      uvs.push(colU[c], vCoord);

      const dampDepression = Math.max(0, Math.min(1, (0.98 - groundY) / 0.34));
      const dampMul = 1.0 - dampDepression * 0.30;
      if (isDirt) {
        if (c === 3) {
          // Slightly drier compacted center ridge
          colors.push(0.96 * dampMul, 0.90 * dampMul, 0.80 * dampMul);
        } else if (c === 2 || c === 4) {
          // Darker damp compacted footpath / cart ruts
          colors.push(0.76 * dampMul, 0.71 * dampMul, 0.62 * dampMul);
        } else if (c === 1 || c === 5) {
          // Loamy damp shoulder
          colors.push(0.58 * dampMul, 0.64 * dampMul, 0.46 * dampMul);
        } else {
          // Turf-tinted outer feather skirt
          colors.push(0.38 * dampMul, 0.48 * dampMul, 0.28 * dampMul);
        }
      } else {
        const edgeShade = c === 0 || c === 6 ? 0.42 : c === 1 || c === 5 ? 0.76 : c === 3 ? 1.04 : 0.96;
        const mossG = c === 0 || c === 6 ? 0.50 : edgeShade;
        colors.push(edgeShade * dampMul, mossG * dampMul, edgeShade * 0.88 * dampMul);
      }
    }

    if (i < segments) {
      const b = i * 7;
      for (let c = 0; c < 6; c++) {
        indices.push(b + c, b + c + 1, b + c + 7, b + c + 1, b + c + 8, b + c + 7);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  if (isDirt) mesh.renderOrder = 1;
  return mesh;
}

function getClippedRiverSamples() {
  const mRim = COMPACT_VALLEY_CONFIG.mountainRim;
  return RIVER_SAMPLES.filter((s) => {
    const nx = (s.x - mRim.cx) / (mRim.rx + 3.5);
    const nz = (s.z - mRim.cz) / (mRim.rz + 3.5);
    return nx * nx + nz * nz <= 1.0;
  });
}

function clampPointToMountainFoot(x, z) {
  const mRim = COMPACT_VALLEY_CONFIG.mountainRim;
  const maxRx = mRim.rx + 1.8;
  const maxRz = mRim.rz + 1.8;
  const ex = (x - mRim.cx) / maxRx;
  const ez = (z - mRim.cz) / maxRz;
  const en = Math.hypot(ex, ez);
  if (en > 1.0) {
    return [mRim.cx + (ex / en) * maxRx, mRim.cz + (ez / en) * maxRz];
  }
  return [x, z];
}

function buildCurvedRiverMesh(material) {
  const rawSamples = getClippedRiverSamples();
  if (rawSamples.length < 2) return new THREE.Mesh();

  // Subdivide Sông Châu Giang centerline & halfWidth along a smooth Catmull-Rom spline (120 steps -> zero jagged bank corners!)
  const centerCurve = new THREE.CatmullRomCurve3(
    rawSamples.map((s) => new THREE.Vector3(s.x, s.halfWidth, s.z)),
    false,
    'catmullrom',
    0.35
  );
  const subCount = Math.max(96, rawSamples.length * 8);
  const activeRiverSamples = [];
  for (let i = 0; i <= subCount; i++) {
    const p = centerCurve.getPoint(i / subCount);
    activeRiverSamples.push({ x: p.x, halfWidth: p.y, z: p.z });
  }

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  let distAcc = 0;
  for (let i = 0; i < activeRiverSamples.length; i++) {
    const cur = activeRiverSamples[i];
    const prev = activeRiverSamples[Math.max(0, i - 1)];
    const next = activeRiverSamples[Math.min(activeRiverSamples.length - 1, i + 1)];

    if (i > 0) {
      distAcc += Math.hypot(cur.x - prev.x, cur.z - prev.z);
    }

    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    const px = -tz / len;
    const pz = tx / len;

    const w = cur.halfWidth + 1.35;
    const wy = WATER_LEVEL_RIVER;
    const [lx, lz] = clampPointToMountainFoot(cur.x - px * w, cur.z - pz * w);
    const [rx, rz] = clampPointToMountainFoot(cur.x + px * w, cur.z + pz * w);
    positions.push(lx, wy, lz);
    positions.push(rx, wy, rz);
    normals.push(0, 1, 0, 0, 1, 0);

    const v = distAcc / 16.0;
    uvs.push(0, v, 1, v);

    if (i < activeRiverSamples.length - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'Song_Chau_Giang_Water';
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the exact `Lang_Vu_Dai_Reality` 360m x 300m terrain skeleton + 1600m horizon rice-paddy skirt,
 * painted with 2K KTX2 Grass & Patchwork Golden/Green Rice Paddy shaders, C-shaped Sông Châu Giang,
 * 4 live-editable village ponds, and 8 brick/dirt road ribbons.
 */
const _protoUpdateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;

export async function buildTerrainAndWater(scene, mats, assetManager, registry) {
  // Fix root-dirty bug: identity `scene` never moves; keeping `scene.matrixAutoUpdate = false` stops
  // `force = true` from propagating down to all ~4,500 static nodes & sleeping skeletons every frame!
  scene.matrixAutoUpdate = false;
  scene.updateMatrix();

  const group = new THREE.Group();
  group.name = 'Dia_Hinh_Song_Chau_Giang_Khung_Moi';
  group.matrixAutoUpdate = false;
  group.updateMatrix();
  scene.add(group);

  // =========================================================================
  // 1. ELLIPTICAL CROPPED TERRAIN DISC (`Terrain_LangVuDai`) — ZERO SQUARE CORNERS OR OUTER SKIRT!
  // =========================================================================
  const { minX, maxX, minZ, maxZ } = COMPACT_VALLEY_CONFIG.terrainCrop;
  const mRim = COMPACT_VALLEY_CONFIG.mountainRim;
  const widthX = maxX - minX;
  const depthZ = maxZ - minZ;
  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const segX = Math.round(widthX / 1.52);
  const segZ = Math.round(depthZ / 1.50);

  const terrainGeo = new THREE.PlaneGeometry(widthX, depthZ, segX, segZ);
  terrainGeo.rotateX(-Math.PI * 0.5);
  terrainGeo.translate(centerX, 0, centerZ);

  const posAttr = terrainGeo.attributes.position;
  const origGridXZ = new Float32Array(posAttr.count * 2);
  const maskArray = new Float32Array(posAttr.count);
  const clipRx = mRim.rx + 2.5;
  const clipRz = mRim.rz + 2.5;

  function applyEllipticalTerrainSculpt() {
    for (let i = 0; i < posAttr.count; i++) {
      const gx = origGridXZ[i * 2];
      const gz = origGridXZ[i * 2 + 1];
      const ex = (gx - mRim.cx) / clipRx;
      const ez = (gz - mRim.cz) / clipRz;
      const eNorm = Math.hypot(ex, ez);
      if (eNorm > 1.0) {
        // Pull rectangular corner vertices strictly onto the elliptical mountain spine & tuck base down inside rock!
        const cx = mRim.cx + (ex / eNorm) * clipRx;
        const cz = mRim.cz + (ez / eNorm) * clipRz;
        posAttr.setXYZ(i, cx, -2.2, cz);
        maskArray[i] = 0.0;
      } else {
        const edgeSink = eNorm > 0.94 ? ((eNorm - 0.94) / 0.06) * 1.6 : 0.0;
        let gy = getTerrainElevation(gx, gz) - edgeSink;
        // Smooth continuous alluvial riverbank gradient (eliminates 1.5m grid sawtooth staircase along water edge!)
        const rInf = getRiverDistanceInfo(gx, gz);
        if (rInf.dist < rInf.halfWidth + 2.4) {
          const bankT = Math.max(0.0, Math.min(1.0, (rInf.dist - (rInf.halfWidth - 2.2)) / 4.6));
          const smoothBank = bankT * bankT * (3.0 - 2.0 * bankT);
          const bedY = -0.34;
          gy = Math.min(gy, bedY * (1.0 - smoothBank) + gy * smoothBank);
        }
        posAttr.setXYZ(i, gx, gy, gz);
        maskArray[i] = getVillageMask(gx, gz);
      }
    }
    posAttr.needsUpdate = true;
    terrainGeo.computeVertexNormals();
  }

  for (let i = 0; i < posAttr.count; i++) {
    origGridXZ[i * 2] = posAttr.getX(i);
    origGridXZ[i * 2 + 1] = posAttr.getZ(i);
  }
  applyEllipticalTerrainSculpt();
  terrainGeo.setAttribute('aVillageMask', new THREE.BufferAttribute(maskArray, 1));

  // Base procedural patchwork rice-paddy & village-soil shader ACTIVE FROM FRAME 1 (never white even before KTX2 streams!)
  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
  });
  const ktxUniforms = {
    uHasKtx: { value: 0.0 },
    uHasSoilNor: { value: 0.0 },
    uGrass1: { value: null },
    uGrass2: { value: null },
    uGrass3: { value: null },
    uGrass4: { value: null },
    uSoilNor: { value: null },
  };
  terrainMat.customProgramCacheKey = () => 'langvudai_paddy_terrain_v6_flooded_opt';
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uHasKtx = ktxUniforms.uHasKtx;
    shader.uniforms.uHasSoilNor = ktxUniforms.uHasSoilNor;
    shader.uniforms.uGrass1 = ktxUniforms.uGrass1;
    shader.uniforms.uGrass2 = ktxUniforms.uGrass2;
    shader.uniforms.uGrass3 = ktxUniforms.uGrass3;
    shader.uniforms.uGrass4 = ktxUniforms.uGrass4;
    shader.uniforms.uSoilNor = ktxUniforms.uSoilNor;

    shader.vertexShader =
      `attribute float aVillageMask;\nvarying float vVillageMask;\nvarying vec3 vTerrainWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vVillageMask = aVillageMask;
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

    shader.fragmentShader =
      `uniform float uHasKtx;\nuniform float uHasSoilNor;\nuniform sampler2D uGrass1;\nuniform sampler2D uGrass2;\nuniform sampler2D uGrass3;\nuniform sampler2D uGrass4;\nuniform sampler2D uSoilNor;\nvarying float vVillageMask;\nvarying vec3 vTerrainWorldPos;\n` +
      `float hash21(vec2 p) {\n  p = fract(p * vec2(123.34, 456.21));\n  p += dot(p, p + 45.32);\n  return fract(p.x * p.y);\n}\n` +
      `float vNoise2(vec2 p) {\n  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);\n  return mix(mix(hash21(i), hash21(i+vec2(1.0,0.0)), u.x), mix(hash21(i+vec2(0.0,1.0)), hash21(i+vec2(1.0,1.0)), u.x), u.y);\n}\n` +
      `float evalNightPuddle(vec2 wp, float vMask, float worldY) {\n  float pN = vNoise2(wp * 0.24) * 0.62 + vNoise2(wp * 0.78 + vec2(5.2, 1.7)) * 0.38;\n  float flatGround = smoothstep(0.32, 0.85, worldY) * (1.0 - smoothstep(1.38, 1.95, worldY));\n  return smoothstep(0.61, 0.76, pN) * smoothstep(0.28, 0.75, vMask) * flatGround;\n}\n` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          vec2 wp = vTerrainWorldPos.xz;
          float tv_terrainFw = max(length(dFdx(wp)), length(dFdy(wp)));
          float tv_fineKeep = 1.0 - smoothstep(0.08, 0.28, tv_terrainFw);
          vec2 baseUv = wp * 0.075;
          float villageMask = smoothstep(0.22, 0.78, vVillageMask);
          float procGrain = vNoise2(wp * 0.85) * 0.6 + mix(0.5, vNoise2(wp * 3.4), tv_fineKeep) * 0.4;
          vec3 ktxDetail = vec3(0.24 + procGrain * 0.16, 0.28 + procGrain * 0.18, 0.13 + procGrain * 0.09);
          if (uHasKtx > 0.5) {
            vec4 c1 = texture2D(uGrass1, baseUv * 1.2);
            vec4 c2 = texture2D(uGrass2, baseUv * 0.9 + vec2(0.37, 0.19));
            float macroA = 0.5 + 0.5 * sin(wp.x * 0.055 + cos(wp.y * 0.05) * 2.0);
            if (villageMask < 0.05) {
              ktxDetail = mix(c1.rgb, c2.rgb, macroA);
            } else {
              vec4 c3 = texture2D(uGrass3, baseUv * 0.7 + vec2(0.11, 0.63));
              vec4 c4 = texture2D(uGrass4, baseUv * 0.55 + vec2(0.71, 0.29));
              float macroB = 0.5 + 0.5 * cos(wp.y * 0.065 - sin(wp.x * 0.045) * 1.8);
              ktxDetail = mix(mix(c1.rgb, c2.rgb, macroA), mix(c3.rgb, c4.rgb, macroB), 0.48);
            }
          }

          // Rich Northern Delta Patchwork Rice Fields (computed ONCE per fragment and reused by normal & roughness stages!)
          const mat2 fieldRot = mat2(0.89605074, -0.44394811, 0.44394811, 0.89605074);
          vec2 fp = fieldRot * wp;
          fp.x += sin(fp.y * 0.022) * 4.5;
          fp.y += cos(fp.x * 0.019) * 3.8;

          vec2 cellScale = vec2(22.0, 17.0);
          vec2 cellId = floor(fp / cellScale);
          vec2 cellUv = fract(fp / cellScale);

          float hPlot = hash21(cellId);
          vec3 ripeGold = vec3(0.22, 0.17, 0.038);
          vec3 chartreuseRice = vec3(0.13, 0.19, 0.040);
          vec3 lushGreenRice = vec3(0.065, 0.15, 0.032);
          vec3 youngOlive = vec3(0.095, 0.17, 0.036);

          vec3 plotTint = hPlot < 0.40 ? ripeGold
                        : hPlot < 0.68 ? chartreuseRice
                        : hPlot < 0.88 ? lushGreenRice
                        : youngOlive;

          // Crisp raised earthen paddy bund lines (bờ thửa đắp đất nâu cỏ mọc) & glistening flooded paddy water bed!
          float edgeDist = min(min(cellUv.x, 1.0 - cellUv.x) * cellScale.x,
                               min(cellUv.y, 1.0 - cellUv.y) * cellScale.y);
          float bundLine = 1.0 - smoothstep(0.32, 0.86, edgeDist);
          float lowPaddyElev = 1.0 - smoothstep(0.55, 1.15, vTerrainWorldPos.y);
          float paddyFloodMask = (1.0 - villageMask) * (1.0 - bundLine) * lowPaddyElev;
          float tv_nFloodedPaddy = (1.0 - villageMask) * smoothstep(0.55, 1.15, edgeDist) * lowPaddyElev;
          vec3 bundColor = mix(vec3(0.14, 0.115, 0.068), vec3(0.10, 0.145, 0.062), smoothstep(0.35, 0.75, procGrain));

          float ktxLuma = clamp(dot(ktxDetail, vec3(0.33, 0.5, 0.17)), 0.08, 0.55);
          vec3 paddyMudWater = mix(plotTint * (0.64 + ktxLuma * 0.62 + procGrain * 0.18), vec3(0.055, 0.078, 0.052), paddyFloodMask * 0.62);
          vec3 paddyColor = mix(paddyMudWater, bundColor * (0.88 + procGrain * 0.32), bundLine * 0.92);

          // Lush mossy-grassy village ground + warm compacted village soil around Xóm Nghèo, Lò Gạch & Phố Chợ
          float xomSoil = 1.0 - smoothstep(8.0, 22.0, length(wp - vec2(-32.0, 24.0)));
          float kilnSoil = 1.0 - smoothstep(6.0, 17.0, length(wp - vec2(-61.5, -7.3)));
          float choSoil = 1.0 - smoothstep(7.0, 20.0, length(wp - vec2(18.0, 9.0)));
          vec3 lushVillageTurf = mix(vec3(0.14, 0.20, 0.075), ktxDetail * vec3(0.58, 0.68, 0.44), uHasKtx);
          vec3 packedVillageSoil = vec3(0.32, 0.25, 0.16) * (0.82 + procGrain * 0.36);
          vec3 villageGround = mix(
            lushVillageTurf,
            packedVillageSoil,
            clamp(xomSoil * 0.72 + kilnSoil * 0.75 + choSoil * 0.48, 0.0, 0.82)
          );

          vec3 finalTerrain = mix(paddyColor, villageGround, villageMask);

          // Alluvial mud darkening along Sông Châu Giang banks & night-rain puddles reflecting warm lantern fire!
          float tv_wetBank = 1.0 - smoothstep(0.05, 0.62, vTerrainWorldPos.y);
          float tv_puddleMask = evalNightPuddle(wp, villageMask, vTerrainWorldPos.y);
          finalTerrain = mix(finalTerrain, vec3(0.13, 0.11, 0.075), tv_wetBank * 0.68);
          finalTerrain *= mix(1.0, 0.54, tv_puddleMask);

          diffuseColor.rgb = finalTerrain;
          `
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
          #include <normal_fragment_maps>
          vec2 nWp = vTerrainWorldPos.xz;
          float waterFlat = clamp(max(tv_puddleMask * 0.90, tv_nFloodedPaddy * 0.88), 0.0, 0.94);
          vec3 soilPerturb = vec3(0.0, 1.0, 0.0);
          if (uHasSoilNor > 0.5) {
            vec3 sn1 = texture2D(uSoilNor, nWp * 0.48).xyz * 2.0 - 1.0;
            vec3 sn2 = texture2D(uSoilNor, nWp * 1.45 + vec2(0.31, 0.67)).xyz * 2.0 - 1.0;
            vec2 combinedXZ = (sn1.xy * 0.68 + sn2.xy * 0.44) * (0.45 + 0.75 * villageMask) * (1.0 - waterFlat);
            soilPerturb = normalize(vec3(combinedXZ.x, 1.0, combinedXZ.y));
          } else {
            float eps = 0.08;
            float hC = vNoise2(nWp * 4.2);
            float hX = vNoise2((nWp + vec2(eps, 0.0)) * 4.2);
            float hZ = vNoise2((nWp + vec2(0.0, eps)) * 4.2);
            vec2 gXZ = vec2(hC - hX, hC - hZ) * (1.6 * tv_fineKeep) * (1.0 - waterFlat);
            soilPerturb = normalize(vec3(gXZ.x, 1.0, gXZ.y));
          }
          if (tv_nFloodedPaddy > 0.05) {
            // Subtle wind micro-ripples on flooded paddy water, band-limited at grazing angles
            float paddyRippleAa = 1.0 - smoothstep(0.06, 0.24, tv_terrainFw);
            float rw1 = sin(nWp.x * 3.8 + nWp.y * 2.9) * 0.032 * paddyRippleAa;
            float rw2 = cos(nWp.x * 5.1 - nWp.y * 4.3) * 0.024 * paddyRippleAa;
            soilPerturb = normalize(mix(soilPerturb, normalize(vec3(rw1, 1.0, rw2)), tv_nFloodedPaddy * 0.85));
          }
          normal = normalize(mix(normal, normalize((viewMatrix * vec4(soilPerturb, 0.0)).xyz), 0.85));
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
          #include <roughnessmap_fragment>
          float baseRough = mix(0.88, 0.24, tv_wetBank * 0.76 * villageMask);
          baseRough = mix(baseRough, 0.165, tv_nFloodedPaddy * 0.88);
          roughnessFactor = mix(baseRough, 0.085, tv_puddleMask * 0.92);
          `
        );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = 'Terrain_LangVuDai';
  terrainMesh.receiveShadow = true;
  terrainMesh.matrixAutoUpdate = false;
  terrainMesh.updateMatrix();
  group.add(terrainMesh);

  function startTerrainKtxStream() {
    assetManager
      .loadKTX2('/textures/pbr/dirt_path_nor.ktx2', 1, 1, false, 0)
      .then((soilNorTex) => {
        ktxUniforms.uSoilNor.value = soilNorTex;
        ktxUniforms.uHasSoilNor.value = 1.0;
      })
      .catch(() => {});

    return Promise.all([
      assetManager.loadKTX2('/bg-grass/color-2k.ktx2', 1, 1, true, 0),
      assetManager.loadKTX2('/bg-grass/color-2k%202.ktx2', 1, 1, true, 0),
      assetManager.loadKTX2('/bg-grass/color-2k%203.ktx2', 1, 1, true, 0),
      assetManager.loadKTX2('/bg-grass/color-2k4.ktx2', 1, 1, true, 0),
    ])
      .then(([tex1, tex2, tex3, tex4]) => {
        ktxUniforms.uGrass1.value = tex1;
        ktxUniforms.uGrass2.value = tex2;
        ktxUniforms.uGrass3.value = tex3;
        ktxUniforms.uGrass4.value = tex4;
        ktxUniforms.uHasKtx.value = 1.0;
      })
      .catch((err) => {
        console.warn('[Terrain] Falling back to procedural paddy/turf shader:', err);
      });
  }

  // =========================================================================
  // 2. TERRACOTTA RED-BRICK STREETS & EARTHEN PATHS (`Lang_Vu_Dai_Reality` RIBBONS)
  // =========================================================================
  const roadSpecs = [
    { key: 'westMainBrickRoad', label: 'Đường Gạch Làng Chính Qua Cổng Làng Ra Bến Sông', width: 4.5, crown: 0.048, mat: mats.courtyardBrickMat, uvLen: 2.7, pad: 0.85, isBrick: true },
    { key: 'baKienTamQuanSpur', label: 'Lối Gạch Vào Trước Cổng Tam Quan Bá Kiến', width: 3.8, crown: 0.044, mat: mats.courtyardBrickMat, uvLen: 2.6, pad: 0.7, isBrick: true },
    { key: 'marketDinhBrickRoad', label: 'Đường Gạch Lớn Phố Chợ – Sân Đình – Lò Gạch Đồng Lúa', width: 5.4, crown: 0.048, mat: mats.courtyardBrickMat, uvLen: 2.8, pad: 0.9, isBrick: true },
    { key: 'northDinhFieldBrickRoad', label: 'Đường Gạch Phía Bắc Sân Đình Ra Miếu Cổ', width: 3.8, crown: 0.044, mat: mats.courtyardBrickMat, uvLen: 2.6, pad: 0.75, isBrick: true },
    { key: 'southIslandBrickLink', label: 'Ngõ Gạch Làng Nối Chợ Quê – Khuôn Viên Nho Học', width: 3.3, crown: 0.045, mat: mats.courtyardBrickMat, uvLen: 2.6, pad: 0.75, isBrick: true },
    { key: 'eastResidentialBrickLink', label: 'Đường Gạch Khu Nhà Dân Thường Ra Cổng Làng', width: 3.6, crown: 0.045, mat: mats.courtyardBrickMat, uvLen: 2.6, pad: 0.75, isBrick: true },
    { key: 'xomNgheoDirtPath', label: 'Ngõ Đất Xóm Nghèo Xuống Bến Tây', width: 3.0, crown: 0.026, mat: mats.dirtPathMat, uvLen: 3.2, pad: 0.65, isBrick: false },
    { key: 'loGachDirtPath', label: 'Đường Mòn Vườn Chuối Ra Lò Gạch Cũ', width: 2.8, crown: 0.026, mat: mats.dirtPathMat, uvLen: 3.2, pad: 0.65, isBrick: false },
    { key: 'benSongFootpath', label: 'Lối Mòn Xuống Cầu Bến Gỗ Đò Ngang', width: 2.35, crown: 0.026, mat: mats.dirtPathMat, uvLen: 3.0, pad: 0.55, isBrick: false },
    { key: 'benDaLonSpur', label: 'Lối Mòn Rẽ Xuống Bến Đá Lớn', width: 2.25, crown: 0.025, mat: mats.dirtPathMat, uvLen: 3.0, pad: 0.55, isBrick: false },
    { key: 'xomBacGateSpur', label: 'Ngõ Gạch Vào Cổng Gia Trang Họ Nguyễn Phía Bắc', width: 2.7, crown: 0.042, mat: mats.courtyardBrickMat, uvLen: 2.5, pad: 0.6, isBrick: true },
    { key: 'dongDinhPondAlley', label: 'Ngõ Gạch Xương Cá Vào Xóm Đông Đình', width: 2.8, crown: 0.042, mat: mats.courtyardBrickMat, uvLen: 2.5, pad: 0.65, isBrick: true },
    { key: 'namGiaTrangAlley', label: 'Ngõ Gạch Xương Cá Vào Gia Trang Xóm Nam', width: 2.7, crown: 0.042, mat: mats.courtyardBrickMat, uvLen: 2.5, pad: 0.6, isBrick: true },
    { key: 'dongAoCaAlley', label: 'Ngõ Gạch Xương Cá Vào Gia Trang Đông Ao Cá', width: 2.7, crown: 0.042, mat: mats.courtyardBrickMat, uvLen: 2.5, pad: 0.6, isBrick: true },
    { key: 'nhoHocGateSpur', label: 'Ngõ Gạch Rẽ Vào Cổng Nhà Nho Học', width: 2.55, crown: 0.042, mat: mats.courtyardBrickMat, uvLen: 2.5, pad: 0.55, isBrick: true },
    { key: 'loGachDongLuaSpur', label: 'Đường Gạch Bờ Thửa Ra Cầu Gỗ Lò Gạch Đồng Lúa', width: 2.8, crown: 0.042, mat: mats.courtyardBrickMat, uvLen: 2.5, pad: 0.6, isBrick: true },
  ];

  const roadMeshes = new Map();
  const roadHandlesGroup = new THREE.Group();
  roadHandlesGroup.name = 'Nut_Nan_Duong_Sa_Ban_3D';
  roadHandlesGroup.visible = false;
  roadHandlesGroup.matrixAutoUpdate = false;
  roadHandlesGroup.updateMatrix();
  roadHandlesGroup.updateMatrixWorld = function gatedRoadHandlesMatrixWorld(force) {
    if (!this.visible && !force) return;
    _protoUpdateMatrixWorld.call(this, force);
  };
  group.add(roadHandlesGroup);

  const brickNodeMat = new THREE.MeshStandardMaterial({
    color: 0xe39b42,
    emissive: 0x8a4b12,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  const dirtNodeMat = new THREE.MeshStandardMaterial({
    color: 0x9ec968,
    emissive: 0x3b5e18,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  const nodeGeo = new THREE.CylinderGeometry(0.75, 0.88, 0.65, 12);

  function rebuildRoad(roadKey) {
    const spec = roadSpecs.find((r) => r.key === roadKey);
    const pts = VILLAGE_ROADS[roadKey];
    if (!spec || !pts || pts.length < 2) return;

    const existing = roadMeshes.get(roadKey);
    const freshMesh = buildTerrainRibbon(pts, spec.width, spec.crown, spec.mat, spec.uvLen, !spec.isBrick);
    if (existing) {
      existing.geometry.dispose();
      existing.geometry = freshMesh.geometry;
    } else {
      freshMesh.name = `Road_${roadKey}`;
      freshMesh.matrixAutoUpdate = false;
      freshMesh.updateMatrix();
      group.add(freshMesh);
      roadMeshes.set(roadKey, freshMesh);
    }
    registry.replaceRoadCorridor(roadKey, pts, spec.width * 0.5 + spec.pad);
  }

  for (const spec of roadSpecs) {
    const pts = VILLAGE_ROADS[spec.key];
    if (!pts || pts.length < 2) continue;
    rebuildRoad(spec.key);

    pts.forEach((pt, idx) => {
      const handle = new THREE.Mesh(nodeGeo, spec.isBrick ? brickNodeMat : dirtNodeMat);
      const hy = getTerrainElevation(pt[0], pt[1]) + 0.38;
      handle.position.set(pt[0], hy, pt[1]);
      handle.matrixAutoUpdate = false;
      handle.updateMatrix();
      roadHandlesGroup.add(handle);

      const nodeId = `road:${spec.key}:${idx}`;
      registry.registerEditableEntity({
        id: nodeId,
        label: `${spec.label} · Nút #${idx + 1}`,
        category: 'DuongAo',
        object3D: handle,
        worldX: pt[0],
        worldY: hy,
        worldZ: pt[1],
        rotY: 0,
        scale: 1.0,
        autoGround: true,
        yOffset: 0.38,
        onTransform(entry) {
          pt[0] = Number(entry.x.toFixed(2));
          pt[1] = Number(entry.z.toFixed(2));
          rebuildRoad(spec.key);
        },
      });
    });
  }

  // =========================================================================
  // 3. SWEEPING C-SHAPED SÔNG CHÂU GIANG (`Song_Chau_Giang_Water` — Lightweight Canvas-Normal Wave Ribbon)
  // =========================================================================
  const riverWaterMesh = buildCurvedRiverMesh(mats.riverWaterMat);
  group.add(riverWaterMesh);

  const activeRiverForCol = getClippedRiverSamples();
  for (let i = 0; i < activeRiverForCol.length; i += 2) {
    const s = activeRiverForCol[i];
    registry.addFootprintBox(s.x, s.z, s.halfWidth * 2.1, s.halfWidth * 2.1, 'river');
  }

  // =========================================================================
  // 4. ALL 4 EMERALD LOTUS & GARDEN PONDS (`Village_Ponds_Water`, LIVE EDITABLE)
  // =========================================================================
  const pondNames = [
    'Ao Làng Lớn Hoa Súng (Đông Đình Vũ Đại)',
    'Ao Sen Phía Bắc Sau Đình',
    'Ao Nhỏ Vườn Nam (Đàn Trâu & Nhà Dân)',
    'Ao Vườn Phía Đông Cụm Nhà Ngói',
  ];

  function rebuildTerrainElevations() {
    applyEllipticalTerrainSculpt();
    for (const spec of roadSpecs) {
      rebuildRoad(spec.key);
    }
  }

  VILLAGE_PONDS.forEach((p, pIdx) => {
    const pondId = `pond:${pIdx}`;
    const baseRX = p.rx;
    const baseRZ = p.rz;
    const wy = p.waterY ?? WATER_LEVEL_POND;

    const pondHolder = new THREE.Group();
    pondHolder.position.set(p.cx, wy, p.cz);
    pondHolder.matrixAutoUpdate = false;
    pondHolder.updateMatrix();
    const pondMesh = new THREE.Mesh(new THREE.CircleGeometry(1.0, 36), mats.pondWaterMat);
    pondMesh.rotation.x = -Math.PI * 0.5;
    pondMesh.scale.set(baseRX * 1.02, baseRZ * 1.02, 1.0);
    pondMesh.matrixAutoUpdate = false;
    pondMesh.updateMatrix();
    pondHolder.add(pondMesh);
    group.add(pondHolder);

    registry.withOwner(pondId, () => {
      registry.addFootprintBox(p.cx, p.cz, p.rx * 2.25, p.rz * 2.25, 'pond');
    });

    registry.registerEditableEntity({
      id: pondId,
      label: pondNames[pIdx] || `Ao Làng #${pIdx + 1}`,
      category: 'DuongAo',
      object3D: pondHolder,
      worldX: p.cx,
      worldY: wy,
      worldZ: p.cz,
      rotY: 0,
      scale: 1.0,
      autoGround: false,
      yOffset: wy,
      onTransform(entry) {
        p.cx = entry.deleted ? -999 : entry.x;
        p.cz = entry.deleted ? -999 : entry.z;
        p.rx = baseRX * entry.scale;
        p.rz = baseRZ * entry.scale;
        pondHolder.visible = !entry.deleted;
        rebuildTerrainElevations();
      },
    });
  });

  function updateDistanceLOD(_camX, _camZ, _camY = 1.65, _camDirX = 0, _camDirZ = -1) {
    // Planar Reflector removed: dark horror-night river uses lightweight Canvas normal-map wave glints with zero duplicate scene pass.
  }

  return {
    group,
    terrainMesh,
    roadHandlesGroup,
    rebuildRoad,
    rebuildTerrainElevations,
    startTerrainKtxStream,
    updateDistanceLOD,
    update(elapsed, speed = 0, mode = 'dry', x, z, mobile = false) {
      waterWake.update(elapsed, speed, mode, x, z, mobile);
      if (mats.waterNormal) {
        mats.waterNormal.offset.x = (elapsed * 0.018) % 1;
        mats.waterNormal.offset.y = (elapsed * 0.009) % 1;
      }
      riverWaterMesh.position.y = WATER_LEVEL_RIVER + Math.sin(elapsed * 1.25) * 0.016;
    },
    dispose() { waterWake.reset(); },
  };
}
