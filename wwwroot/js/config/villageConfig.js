import * as THREE from 'three';
import { KHUNG_MAP_SKELETON } from './khungMapSkeletonData.js';
import { COMPACT_VALLEY_CONFIG } from './villageArtConfig.js';

export const WORLD_SCALE = 1.0;
export const wx = (x) => x;
export const wz = (z) => z;

export const WATER_LEVEL_RIVER = 0.12;
export const WATER_LEVEL_POND = 0.22;

export const PLAYER_CONFIG = {
  standEyeHeight: 1.68,
  crouchEyeHeight: 0.96,
  walkSpeed: 5.4,
  sprintSpeed: 9.2,
  crouchSpeed: 2.4,
  zoomSpeed: 2.8,
  baseFov: 65,
  zoomFov: 40,
  collisionRadius: 0.42,
  bounds: { ...COMPACT_VALLEY_CONFIG.playableBounds },
};

export function isInsideCompactBasin(x, z, margin = 0) {
  const { cx, cz, rx, rz } = COMPACT_VALLEY_CONFIG.scatterEllipse;
  const ex = Math.max(10, rx + margin);
  const ez = Math.max(10, rz + margin);
  const nx = (x - cx) / ex;
  const nz = (z - cz) / ez;
  return nx * nx + nz * nz <= 1.0;
}

function trimRoadNetworkToCompactBasin(roadsObj) {
  // Cohesive, 100% non-overlapping 1900-1920 village road network:
  // 1) Main road runs cleanly from Ngã Ba Đình – Bá Kiến [-18, -12] (5.8m outside Bá Kiến walls!) through Cổng Làng to Bến Đá Chính
  roadsObj.westMainBrickRoad = [
    [-18.0, -12.0],
    [-16.4, -5.8],
    [-14.81, 1.81],
    [-12.86, 9.78],
    [-9.83, 17.59],
    [-5.62, 25.19],
    [-0.83, 32.64],
    [4.0, 40.0],
    [8.47, 47.4],
    [12.98, 54.74],
    [14.76, 57.2],
    [15.7, 61.4],
    [16.0, 64.1],
  ];
  // Short ceremonial approach stopping cleanly outside Cổng Tam Quan Bá Kiến (-23.36, -16.37) — NEVER cuts into walls!
  roadsObj.baKienTamQuanSpur = [
    [-18.0, -12.0],
    [-21.2, -14.8],
  ];
  // 2) Market-Dinh brick road curves around Ao Đình & connects up to the wooden bridge foot of Lò Gạch Đồng Lúa
  roadsObj.marketDinhBrickRoad = [
    [-18.0, -12.0],
    [-13.53, -9.51],
    [-7.1, -5.93],
    [-0.17, -2.15],
    [6.24, 1.2],
    [12.75, 4.5],
    [19.44, 7.8],
    [26.31, 11.26],
    [33.36, 16.13],
    [40.59, 20.35],
    [48.0, 21.0],
    [55.09, 16.74],
    [63.0, 9.8],
    [70.66, -0.57],
    [74.2, -13.5],
    [72.2, -26.5],
    [69.4, -36.2],
  ];
  // Brick bund spur connecting marketDinhBrickRoad directly to the West foot of Lò Gạch Đồng Lúa's curved wooden bridge!
  roadsObj.loGachDongLuaSpur = [
    [72.2, -26.5],
    [75.0, -26.6],
  ];
  // 3) North Dinh road curves cleanly SOUTH of Gia Trang Họ Nguyễn gate to the stepping stones of Miếu Thổ Thần Cổ
  roadsObj.northDinhFieldBrickRoad = [
    [-18.0, -12.0],
    [-13.2, -16.8],
    [-8.2, -22.5],
    [-6.2, -31.8],
    [4.2, -35.8],
    [18.8, -46.2],
    [25.2, -50.2],
  ];
  // 4) East residential brick link joins cleanly back into the main village gate road outside Cổng Làng
  roadsObj.eastResidentialBrickLink = [
    [48.0, 21.0],
    [43.7, 27.07],
    [37.63, 35.7],
    [32.0, 44.0],
    [27.26, 51.63],
    [21.4, 58.2],
    [15.7, 61.4],
  ];
  // 5) Xóm Nghèo central lane & Lò Gạch Cũ path (stops cleanly on the dry bank at Bến Đá Xóm Nghèo — NEVER plunges underwater!)
  roadsObj.xomNgheoDirtPath = [
    [-12.86, 9.78],
    [-21.0, 18.4],
    [-30.2, 26.2],
    [-38.6, 32.2],
    [-40.5, 38.4],
  ];
  roadsObj.loGachDirtPath = [
    [-14.81, 1.81],
    [-24.5, 4.4],
    [-35.5, 4.2],
    [-47.5, 0.6],
    [-55.4, -3.6],
  ];
  // 6) Village footpaths connecting Cầu Bến Gỗ & Bến Đá Lớn cleanly on dry ground (zero underwater cliffs or X-scissor overlaps!)
  delete roadsObj.westBankFieldRoad;
  roadsObj.benSongFootpath = [
    [-0.83, 32.64],
    [-3.2, 42.5],
    [-4.3, 55.4],
  ];
  roadsObj.benDaLonSpur = [
    [-3.2, 42.5],
    [-12.8, 45.6],
    [-21.6, 47.8],
  ];
  // 7) Align compound spurs to stop ~1.0m OUTSIDE each gate's outer threshold (NEVER cutting under gates into brick courtyards!)
  roadsObj.xomBacGateSpur = [
    [-6.2, -31.8],
    [-10.62, -36.0],
  ];
  roadsObj.dongDinhPondAlley = [
    [70.66, -0.57],
    [64.8, -10.4],
    [57.71, -16.59],
  ];
  roadsObj.namGiaTrangAlley = [
    [37.63, 35.7],
    [38.71, 34.64],
  ];
  roadsObj.dongAoCaAlley = [
    [55.09, 16.74],
    [57.56, 19.34],
  ];
  roadsObj.nhoHocGateSpur = [
    [14.0, 26.0],
    [12.0, 24.59],
  ];
}

export const WEATHER_PRESETS = [];
export const RIVER_CONTROL_POINTS = [];
export const RIVER_SAMPLES = KHUNG_MAP_SKELETON.riverSamples.map((s, idx, arr) => ({
  x: s.x,
  z: s.z,
  y: s.y,
  t: idx / Math.max(1, arr.length - 1),
  halfWidth: s.halfWidth,
}));

export const VILLAGE_ROADS = {};
for (const [rk, pts] of Object.entries(KHUNG_MAP_SKELETON.roads)) {
  VILLAGE_ROADS[rk] = pts.map((p) => [p[0], p[1]]);
}
trimRoadNetworkToCompactBasin(VILLAGE_ROADS);

export const VILLAGE_PONDS = KHUNG_MAP_SKELETON.ponds.map((p, idx) => ({
  id: `pond-${idx}`,
  cx: p.cx,
  cz: p.cz,
  rx: p.rx,
  rz: p.rz,
  waterY: p.waterY ?? WATER_LEVEL_POND,
  origCx: p.cx,
  origCz: p.cz,
  origRx: p.rx,
  origRz: p.rz,
}));

export const ZONES = [];

// ---------------------------------------------------------------------------
// Decode Exact `231 x 196` Heightfield & Peninsula Mask from `Lang_Vu_Dai_Reality.blend1`
// ---------------------------------------------------------------------------
function decodeBase64Bytes(b64) {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

const tMeta = KHUNG_MAP_SKELETON.terrain;
const heightBytes = decodeBase64Bytes(tMeta.heightsB64);
const heightView = new DataView(heightBytes.buffer, heightBytes.byteOffset, heightBytes.byteLength);
const terrainHeights = new Float32Array(tMeta.nx * tMeta.nz);
for (let i = 0; i < terrainHeights.length; i++) {
  terrainHeights[i] = heightView.getInt16(i * 2, true) * 0.001;
}
const terrainVillageMask = decodeBase64Bytes(tMeta.maskB64);

export const TERRAIN_GRID_META = {
  nx: tMeta.nx,
  nz: tMeta.nz,
  minX: tMeta.minX,
  maxX: tMeta.maxX,
  minZ: tMeta.minZ,
  maxZ: tMeta.maxZ,
  heights: terrainHeights,
  villageMask: terrainVillageMask,
};

function sampleBaseGridHeight(x, z) {
  const { nx, nz, minX, maxX, minZ, maxZ } = TERRAIN_GRID_META;
  const fx = Math.max(0, Math.min(nx - 1.0001, ((x - minX) / (maxX - minX)) * (nx - 1)));
  const fz = Math.max(0, Math.min(nz - 1.0001, ((z - minZ) / (maxZ - minZ)) * (nz - 1)));
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;

  const i00 = iz * nx + ix;
  const h00 = terrainHeights[i00];
  const h10 = terrainHeights[i00 + 1];
  const h01 = terrainHeights[i00 + nx];
  const h11 = terrainHeights[i00 + nx + 1];

  const h0 = h00 + (h10 - h00) * tx;
  const h1 = h01 + (h11 - h01) * tx;
  return h0 + (h1 - h0) * tz;
}

export function getVillageMask(x, z) {
  const { nx, nz, minX, maxX, minZ, maxZ } = TERRAIN_GRID_META;
  if (x < minX || x > maxX || z < minZ || z > maxZ) return 0.0;
  const fx = Math.max(0, Math.min(nx - 1.0001, ((x - minX) / (maxX - minX)) * (nx - 1)));
  const fz = Math.max(0, Math.min(nz - 1.0001, ((z - minZ) / (maxZ - minZ)) * (nz - 1)));
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;

  const i00 = iz * nx + ix;
  const m00 = terrainVillageMask[i00] / 255;
  const m10 = terrainVillageMask[i00 + 1] / 255;
  const m01 = terrainVillageMask[i00 + nx] / 255;
  const m11 = terrainVillageMask[i00 + nx + 1] / 255;

  const m0 = m00 + (m10 - m00) * tx;
  const m1 = m01 + (m11 - m01) * tx;
  return m0 + (m1 - m0) * tz;
}

/**
 * Hydrates client spatial structures from the authoritative C# ASP.NET Core MVC WorldApiController manifest,
 * while preserving the exact 1:1 `Lang_Vu_Dai_Reality` river ribbon, ponds, and road skeleton.
 */
export function hydrateFromMvcManifest(manifest) {
  if (manifest.playerConfig) {
    Object.assign(PLAYER_CONFIG, manifest.playerConfig);
    const pb = COMPACT_VALLEY_CONFIG.playableBounds;
    PLAYER_CONFIG.bounds = {
      minX: Math.max(pb.minX, PLAYER_CONFIG.bounds?.minX ?? pb.minX),
      maxX: Math.min(pb.maxX, PLAYER_CONFIG.bounds?.maxX ?? pb.maxX),
      minZ: Math.max(pb.minZ, PLAYER_CONFIG.bounds?.minZ ?? pb.minZ),
      maxZ: Math.min(pb.maxZ, PLAYER_CONFIG.bounds?.maxZ ?? pb.maxZ),
    };
  }

  WEATHER_PRESETS.length = 0;
  for (const wp of manifest.weatherPresets || []) {
    WEATHER_PRESETS.push(wp);
  }

  RIVER_CONTROL_POINTS.length = 0;
  for (const pt of manifest.riverControlPoints || []) {
    RIVER_CONTROL_POINTS.push(pt);
  }

  if (manifest.roads && Object.keys(manifest.roads).length > 0) {
    for (const k of Object.keys(VILLAGE_ROADS)) delete VILLAGE_ROADS[k];
    for (const [key, pts] of Object.entries(manifest.roads)) {
      VILLAGE_ROADS[key] = pts.map((p) => [p[0], p[1]]);
    }
    trimRoadNetworkToCompactBasin(VILLAGE_ROADS);
  }

  if (Array.isArray(manifest.ponds) && manifest.ponds.length > 0) {
    VILLAGE_PONDS.length = 0;
    manifest.ponds.forEach((p, idx) => {
      const skelPond = KHUNG_MAP_SKELETON.ponds[idx];
      VILLAGE_PONDS.push({
        id: p.id || `pond-${idx}`,
        cx: p.cx,
        cz: p.cz,
        rx: p.rx,
        rz: p.rz,
        waterY: skelPond?.waterY ?? WATER_LEVEL_POND,
        origCx: skelPond ? skelPond.cx : p.cx,
        origCz: skelPond ? skelPond.cz : p.cz,
        origRx: skelPond ? skelPond.rx : p.rx,
        origRz: skelPond ? skelPond.rz : p.rz,
      });
    });
  }

  ZONES.length = 0;
  for (const z of manifest.zones || []) {
    ZONES.push({
      id: z.id,
      code: z.code,
      name: z.name,
      desc: z.desc,
      center: new THREE.Vector3(z.center.x, z.center.y, z.center.z),
      spawn: new THREE.Vector3(z.spawn.x, z.spawn.y, z.spawn.z),
      lookAt: new THREE.Vector3(z.lookAt.x, z.lookAt.y, z.lookAt.z),
      radius: z.radius,
    });
  }
}

export function getSampanSpawn(idx) {
  const spec = KHUNG_MAP_SKELETON.boats[idx];
  if (idx === 4) return { x: -48.2, z: 46.5 };
  if (idx === 8) return { x: -9.8, z: 66.8 };
  // The northern river bends west. Clamping (12, -102) to z=-72 strands this boat on land.
  if (idx === 13) return { x: -24, z: -72 };
  return {
    x: Math.max(-92, Math.min(88, spec.x)),
    z: Math.max(-72, Math.min(75.5, spec.z)),
  };
}

export function getRiverDistanceInfo(x, z) {
  let minDistSq = Infinity;
  let nearest = RIVER_SAMPLES[0] || { x: 0, z: 75, t: 0, halfWidth: 15.5 };
  for (let i = 0; i < RIVER_SAMPLES.length; i++) {
    const s = RIVER_SAMPLES[i];
    const dx = x - s.x;
    const dz = z - s.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDistSq) {
      minDistSq = dSq;
      nearest = s;
    }
  }
  return { dist: Math.sqrt(minDistSq), halfWidth: nearest.halfWidth, sample: nearest };
}

export function isInsideVillagePeninsula(x, z) {
  if (x < -90 || x > 95 || z < -68 || z > 82) return false;
  const rInfo = getRiverDistanceInfo(x, z);
  if (rInfo.dist < rInfo.halfWidth + 2.2) return false;
  return getVillageMask(x, z) >= 0.45;
}

export function getTerrainElevation(x, z) {
  let y = sampleBaseGridHeight(x, z);

  // Support live pond dragging/deleting in Sa Bàn 3D:
  // Fast zero-sqrt AABB delta guard skips pond-move math in <2ns when ponds remain at default poses
  // (eliminating ~300,000 redundant Math.hypot calls during boot & 60-80/frame during gameplay!)
  for (let i = 0; i < VILLAGE_PONDS.length; i++) {
    const p = VILLAGE_PONDS[i];
    const dCx = p.cx - (p.origCx ?? p.cx);
    const dCz = p.cz - (p.origCz ?? p.cz);
    const moved =
      dCx * dCx + dCz * dCz > 0.25 ||
      Math.abs(p.rx - (p.origRx ?? p.rx)) > 0.3 ||
      Math.abs(p.rz - (p.origRz ?? p.rz)) > 0.3;

    if (!moved) continue;

    if (p.origRx && p.origRz) {
      const onx = (x - p.origCx) / p.origRx;
      const onz = (z - p.origCz) / p.origRz;
      const oldNormSq = onx * onx + onz * onz;
      if (oldNormSq < 1.3924 && y < 0.96) {
        const oldNorm = Math.sqrt(oldNormSq);
        const fillT = Math.max(0, 1.18 - oldNorm) / 1.18;
        y = y + (1.02 - y) * Math.min(1, fillT * 1.4);
      }
    }

    if (p.cx > -500) {
      const nx = (x - p.cx) / p.rx;
      const nz = (z - p.cz) / p.rz;
      const normSq = nx * nx + nz * nz;
      if (normSq < 1.2544) {
        const norm = Math.sqrt(normSq);
        const f = Math.max(0, 1.12 - norm) / 1.12;
        const carved = 0.98 - f * f * 1.35;
        if (carved < y) y = carved;
      }
    }
  }

  return y;
}
