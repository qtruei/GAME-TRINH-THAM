import { observations } from '../gameplay/discovery.js';
import { drawWallSketch } from '../ui/forensicSketchPlates.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weatherHall, createYardDetails } from './baKienDetails.js';
import { createBreakableProps } from './breakableProps.js';
import {
  ZONES,
  RIVER_SAMPLES,
  getSampanSpawn,
  VILLAGE_PONDS,
  WATER_LEVEL_RIVER,
  WATER_LEVEL_POND,
  getTerrainElevation,
} from '../config/villageConfig.js';
import { KHUNG_MAP_SKELETON } from '../config/khungMapSkeletonData.js';
import {
  PERF_LOD_CONFIG,
  VILLAGE_ENTRANCE_CONFIG,
  NHO_HOC_COMPOUND_CONFIG,
} from '../config/villageArtConfig.js';
import {
  createCalligraphyPlaqueMaterial,
  bindVolumetricFogToScene,
} from './proceduralMaterials.js';

const DEG2RAD = Math.PI / 180;

// The previous scanned shrub included a vertical panel and disconnected sprays.
// All branches here share a trunk anchored in the pot's soil.
function createCourtyardBonsai() {
  const tree = new THREE.Group();
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.30, 0.06, 18),
    new THREE.MeshStandardMaterial({ color: 0x402b1d, roughness: 1 }));
  tree.add(soil);
  const branches = [
    [[0,0,0],[-0.07,0.32,0]],
    [[-0.07,0.32,0],[0.08,0.58,-0.02]],
    [[0.08,0.58,-0.02],[0.02,0.82,0]],
    [[-0.07,0.32,0],[-0.34,0.46,0.05]],
    [[0.08,0.58,-0.02],[0.32,0.62,0.12]],
    [[0.08,0.58,-0.02],[-0.12,0.62,-0.28]],
  ];
  const bark = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7,1,1,7),
    new THREE.MeshStandardMaterial({color:0x563924}), branches.length);
  const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),
    new THREE.MeshStandardMaterial({flatShading:true,roughness:0.93}), 12);
  const part = new THREE.Object3D();
  const up = new THREE.Vector3(0,1,0);
  branches.forEach(([a,b],i) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const radius = i < 2 ? 0.07 - 0.02*i : 0.027;
    part.position.lerpVectors(start,end,0.5);
    part.scale.set(radius,delta.length()+0.02,radius);
    part.quaternion.setFromUnitVectors(up,delta.normalize());
    part.updateMatrix();
    bark.setMatrixAt(i,part.matrix);
    if (i < 2) return;
    for (let j=0;j<3;j++) {
      const index = (i-2)*3+j;
      part.position.set(end.x+(j-1)*0.11,end.y+(j===1?0.06:0),end.z+(j===1?0.05:-0.04));
      part.rotation.set(0.12*j,i+j,0.16*(j-1));
      part.scale.set(0.19,0.105,0.17);
      part.updateMatrix();
      leaves.setMatrixAt(index,part.matrix);
      leaves.setColorAt(index,new THREE.Color([0x425525,0x637537,0x374921][j]));
    }
  });
  tree.add(bark,leaves);
  return tree;
}

function localToWorld(originX, originZ, rotY, lx, lz, scale = 1.0) {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  return {
    x: originX + (lx * cos + lz * sin) * scale,
    z: originZ + (-lx * sin + lz * cos) * scale,
  };
}

function addLocalWallCollider(
  registry,
  originX,
  originZ,
  rotY,
  lx,
  lz,
  sx,
  sz,
  scale = 1.0,
  localRotY = 0
) {
  const w = localToWorld(originX, originZ, rotY, lx, lz, scale);
  registry.addOrientedBoxCollider(w.x, w.z, sx * scale, sz * scale, rotY + localRotY);
}

function addLocalFloorSlab(
  registry,
  originX,
  originZ,
  rotY,
  lx,
  lz,
  sx,
  sz,
  floorY,
  scale = 1.0,
  localRotY = 0
) {
  const w = localToWorld(originX, originZ, rotY, lx, lz, scale);
  registry.addOrientedFloorSlab(w.x, w.z, sx * scale, sz * scale, floorY, rotY + localRotY);
}

function addLocalFootprint(registry, originX, originZ, rotY, lx, lz, sx, sz, tag, scale = 1.0) {
  const w = localToWorld(originX, originZ, rotY, lx, lz, scale);
  registry.addFootprintBox(
    w.x,
    w.z,
    sx * scale,
    sz * scale,
    tag,
    registry.currentOwnerId,
    rotY
  );
}

function getNearestRiverTangentYaw(x, z) {
  let bestIdx = 0;
  let bestD = Infinity;
  for (let i = 0; i < RIVER_SAMPLES.length; i++) {
    const d = Math.hypot(x - RIVER_SAMPLES[i].x, z - RIVER_SAMPLES[i].z);
    if (d < bestD) {
      bestD = d;
      bestIdx = i;
    }
  }
  const prev = RIVER_SAMPLES[Math.max(0, bestIdx - 1)];
  const next = RIVER_SAMPLES[Math.min(RIVER_SAMPLES.length - 1, bestIdx + 1)];
  const tx = next.x - prev.x;
  const tz = next.z - prev.z;
  // Normal pointing outward from village (0, 0) into river
  let nx = -tz;
  let nz = tx;
  const cur = RIVER_SAMPLES[bestIdx];
  if (nx * cur.x + nz * cur.z < 0) {
    nx = -nx;
    nz = -nz;
  }
  return {
    flowYaw: Math.atan2(-tz, tx),
    outwardYaw: Math.atan2(nx, nz),
  };
}

import {
  addContactAoDecal,
  addDampSplashDecal,
  createVietnameseOilLamp,
  createCurvedRoof,
  createGoldenHaystack,
  createSampanBoat,
  scaleBoxUVsToMeters,
  createArchMaterialEnhancerSuite,
  createMetricUvNormalizer,
} from './systems/archMaterialEnhancers.js';
import { createArchitecturePrefabSpawner } from './systems/archPrefabSpawner.js';
import { createEvidencePaper, addLandingTracks } from './systems/evidenceSurfaces.js';

function roomMaterials(mats) {
  const forensicIronNailMat = new THREE.MeshStandardMaterial({
    color: 0x3b3532,
    roughness: 0.48,
    metalness: 0.76,
  });
  const forensicBloodClotMat = new THREE.MeshStandardMaterial({
    color: 0x320506,
    roughness: 0.16,
    metalness: 0.06,
  });
  const forensicSilkMarigoldMat = new THREE.MeshStandardMaterial({
    color: 0xb83a24,
    roughness: 0.42,
    side: THREE.DoubleSide,
  });
  const forensicPorcelainMat = new THREE.MeshStandardMaterial({
    color: 0xe6ecee,
    roughness: 0.22,
    metalness: 0.04,
  });
  const forensicPorcelainBlueMat = new THREE.MeshStandardMaterial({
    color: 0x2b4c7e,
    roughness: 0.24,
    metalness: 0.05,
  });
  const goldenStrawMat = new THREE.MeshStandardMaterial({
    map: mats.thatchMat.map,
    normalMap: mats.thatchMat.normalMap,
    color: 0xe6be4c,
    roughness: 0.9,
  });
  const dryBambooMat = new THREE.MeshStandardMaterial({ color: 0x8f7642, roughness: 0.78 });
  const forensicClayPotMat = new THREE.MeshStandardMaterial({
    color: 0x6b3e26,
    roughness: 0.82,
  });
  const greenBambooMat = new THREE.MeshStandardMaterial({ color: 0x3b5926, roughness: 0.64 });
  return { forensicIronNailMat, forensicBloodClotMat, forensicSilkMarigoldMat, forensicPorcelainMat, forensicPorcelainBlueMat, goldenStrawMat, dryBambooMat, forensicClayPotMat, greenBambooMat };
}

export function furnishRoom(hut, mats, { forensicIronNailMat, forensicBloodClotMat, forensicSilkMarigoldMat, forensicPorcelainMat, forensicPorcelainBlueMat, goldenStrawMat, dryBambooMat, forensicClayPotMat, greenBambooMat } = roomMaterials(mats)) {
  const phanGrp = new THREE.Group();
  phanGrp.name = 'Phan_Go_Lim_3_Tam_Nha_Ngang';
  phanGrp.position.set(0.18, 0.20, -0.78);
  for (let pIdx = -1; pIdx <= 1; pIdx++) {
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.052, 0.31),
      mats.ironwoodMat
    );
    plank.position.set(0, 0.34, pIdx * 0.318);
    plank.castShadow = true;
    plank.receiveShadow = true;
    phanGrp.add(plank);
  }
  for (const barX of [-0.62, 0.62]) {
    const crossBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.065, 0.92),
      mats.ironwoodMat
    );
    crossBar.position.set(barX, 0.285, 0);
    phanGrp.add(crossBar);
    for (const legZ of [-0.38, 0.38]) {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.046, 0.036, 0.28, 10),
        mats.ironwoodMat
      );
      leg.position.set(barX, 0.14, legZ);
      leg.castShadow = true;
      phanGrp.add(leg);
    }
  }
  // Đinh đỉa sắt rèn đầu vuông nhô khỏi góc phản + sợi tơ mảnh bết máu khô đen để lộ đầu sợi tưa hoa hiên
  const nailAnchorGrp = new THREE.Group();
  nailAnchorGrp.name = 'Dinh_Sat_Chi_To_Mau_Phan_Go';
  nailAnchorGrp.position.set(-0.75, 0.365, 0.45);
  const nailShaft = new THREE.Mesh(
    new THREE.BoxGeometry(0.009, 0.062, 0.009),
    forensicIronNailMat
  );
  nailShaft.rotation.set(0.42, 0.15, -0.35);
  nailAnchorGrp.add(nailShaft);
  const nailHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.008, 0.024),
    forensicIronNailMat
  );
  nailHead.position.set(-0.01, 0.021, 0.012);
  nailHead.rotation.set(0.42, 0.15, -0.35);
  nailAnchorGrp.add(nailHead);

  const silkThreadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.01, 0.018, 0.012),
    new THREE.Vector3(0.018, -0.018, 0.042),
    new THREE.Vector3(0.006, -0.072, 0.060),
    new THREE.Vector3(0.036, -0.128, 0.052),
  ]);
  const bloodCakedThread = new THREE.Mesh(
    new THREE.TubeGeometry(silkThreadCurve, 14, 0.0036, 7, false),
    forensicBloodClotMat
  );
  nailAnchorGrp.add(bloodCakedThread);
  const frayedTipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.032, -0.118, 0.054),
    new THREE.Vector3(0.046, -0.146, 0.048),
    new THREE.Vector3(0.062, -0.162, 0.042),
  ]);
  const frayedSilkTip = new THREE.Mesh(
    new THREE.TubeGeometry(frayedTipCurve, 8, 0.0024, 6, false),
    forensicSilkMarigoldMat
  );
  nailAnchorGrp.add(frayedSilkTip);
  const silkBloodDrop = new THREE.Mesh(
    new THREE.SphereGeometry(0.0085, 7, 6),
    forensicBloodClotMat
  );
  silkBloodDrop.position.set(0.012, -0.052, 0.056);
  nailAnchorGrp.add(silkBloodDrop);
  phanGrp.add(nailAnchorGrp);

  // Khay gỗ nhỏ trên phản + bát sứ thanh hoa thuốc bắc đổ nghiêng + thìa sứ & vũng nước thuốc đen
  const teaTray = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.018, 0.22),
    mats.ironwoodMat
  );
  teaTray.position.set(0.32, 0.375, 0.18);
  phanGrp.add(teaTray);
  const bowlPts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.032, 0.0),
    new THREE.Vector2(0.036, 0.012),
    new THREE.Vector2(0.064, 0.048),
    new THREE.Vector2(0.072, 0.068),
  ];
  const medBowl = new THREE.Mesh(
    new THREE.LatheGeometry(bowlPts, 14),
    forensicPorcelainMat
  );
  medBowl.position.set(0.30, 0.42, 0.17);
  medBowl.rotation.set(0.25, 0.4, 1.36);
  phanGrp.add(medBowl);
  const blueRimRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.069, 0.003, 6, 14),
    forensicPorcelainBlueMat
  );
  blueRimRing.position.set(0.365, 0.432, 0.17);
  blueRimRing.rotation.set(0.25, 0.4, 1.36 - Math.PI * 0.5);
  phanGrp.add(blueRimRing);
  const ceramicSpoon = new THREE.Mesh(
    new THREE.BoxGeometry(0.095, 0.006, 0.022),
    forensicPorcelainMat
  );
  ceramicSpoon.position.set(0.22, 0.388, 0.22);
  ceramicSpoon.rotation.y = 0.52;
  phanGrp.add(ceramicSpoon);
  const herbSpill = new THREE.Mesh(
    new THREE.CircleGeometry(0.088, 12),
    forensicBloodClotMat
  );
  herbSpill.rotation.x = -Math.PI * 0.5;
  herbSpill.position.set(0.41, 0.385, 0.18);
  phanGrp.add(herbSpill);
  hut.add(phanGrp);

  // Vòng rơm bện + vò rượu sành nghiêng đổ + chén sành & 3 quả Cà Độc Dược gai (`Datura metel`) cạnh chỗ Chí Phèo tỉnh dậy (`clue-vet-mau-ao-chi` [M2])
  const daturaSiteGrp = new THREE.Group();
  daturaSiteGrp.name = 'Vo_Ruou_Me_Ca_Doc_Duoc_Nha_Ngang';
  daturaSiteGrp.position.set(0.58, 0.205, 0.42);
  const strawRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.024, 7, 14),
    goldenStrawMat || dryBambooMat
  );
  strawRing.rotation.x = Math.PI * 0.5;
  strawRing.position.set(0, 0.022, 0);
  daturaSiteGrp.add(strawRing);
  const wineSpillMat = new THREE.MeshStandardMaterial({
    color: 0x3b2818,
    transparent: true,
    opacity: 0.28,
    roughness: 0.05,
    metalness: 0.06,
    depthWrite: false,
  });
  const wineSpillDecal = new THREE.Mesh(
    new THREE.CircleGeometry(0.19, 18),
    wineSpillMat
  );
  wineSpillDecal.rotation.x = -Math.PI * 0.5;
  wineSpillDecal.scale.set(1.32, 0.84, 1.0);
  wineSpillDecal.position.set(0.18, 0.008, 0.09);
  daturaSiteGrp.add(wineSpillDecal);
  const ceramicWineCup = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.022, 0.0),
        new THREE.Vector2(0.042, 0.038),
      ],
      12
    ),
    forensicClayPotMat
  );
  ceramicWineCup.position.set(0.24, 0.032, 0.14);
  ceramicWineCup.rotation.set(1.22, 0.35, 0.48);
  daturaSiteGrp.add(ceramicWineCup);
  // 3 quả Cà độc dược gai (spiny Datura seed capsules) + hạt nâu rơi vãi
  for (const [pxD, pzD, scD] of [
    [0.15, 0.21, 1.0],
    [0.29, 0.04, 0.86],
    [0.09, -0.14, 0.92],
  ]) {
    const podGrp = new THREE.Group();
    podGrp.position.set(pxD, 0.024 * scD, pzD);
    const podCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.024 * scD, 0),
      greenBambooMat
    );
    podGrp.add(podCore);
    for (let spk = 0; spk < 6; spk++) {
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.004, 0.018 * scD, 4),
        dryBambooMat
      );
      const aS = spk * 1.047;
      spike.position.set(Math.cos(aS) * 0.022 * scD, 0.01 * ((spk % 2) * 2 - 1), Math.sin(aS) * 0.022 * scD);
      spike.rotation.z = -Math.cos(aS) * 1.1;
      spike.rotation.x = Math.sin(aS) * 1.1;
      podGrp.add(spike);
    }
    daturaSiteGrp.add(podGrp);
  }
  hut.add(daturaSiteGrp);

}

export { createVietnameseOilLamp };

/**
 * Builds the entire Làng Vũ Đại Architectural Map on top of the exact 1:1 `Lang_Vu_Dai_Reality`
 * Blender structural skeleton (`khung map/Lang_Vu_Dai_Reality.blend1` & `khung map/image.png`),
 * populated with Reality-Grade 360° custom GLB landmarks & houses.
 */
export async function buildVietnameseArchitecture(
  scene,
  mats,
  registry,
  assetManager = null,
  onProgress = null
) {
  const root = new THREE.Group();
  root.name = 'Kien_Truc_Lang_Vu_Dai_Khung_Moi_Reality';
  root.matrixAutoUpdate = false;
  root.updateMatrix();
  scene.add(root);

  const _protoUpdateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;
  function installVisibilityGatedMatrixWorld(obj) {
    if (!obj || obj.userData?._visMatrixGated) return;
    obj.userData._visMatrixGated = true;
    obj.updateMatrixWorld = function updateMatrixWorldVisGated(force) {
      if (!this.visible && !force) return;
      _protoUpdateMatrixWorld.call(this, force);
    };
  }
  const dynamicArchNodes = new WeakSet();
  let freezeStaticArchTree = () => {};

  for (const z of ZONES) {
    registry.addZone({
      id: z.id,
      name: `${z.code} — ${z.name}`,
      desc: z.desc,
      minX: z.center.x - z.radius,
      maxX: z.center.x + z.radius,
      minZ: z.center.z - z.radius,
      maxZ: z.center.z + z.radius,
      priority: 5,
    });
  }
  const baKienZoneDef = ZONES.find((z) => z.id === 'ba-kien');
  if (baKienZoneDef) {
    registry.addZone({
      id: baKienZoneDef.id,
      name: `${baKienZoneDef.code} — ${baKienZoneDef.name}`,
      desc: baKienZoneDef.desc,
      minX: -56.6,
      maxX: -24.2,
      minZ: -38.8,
      maxZ: -10.2,
      priority: 10,
    });
  }


  const paddyDryingMat = new THREE.MeshStandardMaterial({
    color: 0xe8c34e,
    roughness: 0.88,
  });


  const marketThatchMat = new THREE.MeshStandardMaterial({
    map: mats.thatchMat.map,
    normalMap: mats.thatchMat.normalMap,
    color: 0xc2ab76,
    roughness: 0.95,
  });
  mats.onThatchUpgraded = ({ diff, nor, arm }) => {
    for (const m of [goldenStrawMat, marketThatchMat]) {
      m.map = diff;
      m.normalMap = nor;
      m.roughnessMap = arm;
      m.aoMap = arm;
      m.needsUpdate = true;
    }
  };
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
  const evidenceMat = new THREE.MeshStandardMaterial({
    color: 0xf0be48,
    emissive: 0xd98a1e,
    emissiveIntensity: 0.85,
    roughness: 0.35,
  });

  // Shared pre-compiled procedural materials for 28 forensic props (+0 textures, +0 runtime shader compiles!)
  const forensicLacquerRedMat = new THREE.MeshStandardMaterial({
    color: 0x841612,
    roughness: 0.36,
    metalness: 0.12,
  });
  const forensicBrassMat = new THREE.MeshStandardMaterial({
    color: 0xc89d3c,
    roughness: 0.34,
    metalness: 0.78,
  });
  const forensicParchmentMat = new THREE.MeshStandardMaterial({
    color: 0xe5d6b2,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const evidencePaper = createEvidencePaper(forensicParchmentMat);
  const forensicDarkBookMat = new THREE.MeshStandardMaterial({
    color: 0x1b1817,
    roughness: 0.56,
  });


  const forensicAshMat = new THREE.MeshStandardMaterial({
    color: 0x3e3b38,
    roughness: 0.94,
  });
  const forensicBeeswaxMat = new THREE.MeshStandardMaterial({
    color: 0xd6a63e,
    roughness: 0.52,
  });
  const forensicDarkClothMat = new THREE.MeshStandardMaterial({
    color: 0x242328,
    roughness: 0.88,
  });


  const forensicRiceGrainMat = new THREE.MeshStandardMaterial({
    color: 0xf1ead8,
    roughness: 0.92,
  });
  const forensicSilverCoinMat = new THREE.MeshStandardMaterial({
    color: 0xdadfe6,
    roughness: 0.24,
    metalness: 0.88,
  });
  const { forensicIronNailMat, forensicBloodClotMat, forensicSilkMarigoldMat, forensicPorcelainMat, forensicPorcelainBlueMat, goldenStrawMat, dryBambooMat, forensicClayPotMat, greenBambooMat } = roomMaterials(mats);

  const forensicGlassLampMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: 0xd98a2b,
    emissiveIntensity: 0.45,
    roughness: 0.18,
    transparent: true,
    opacity: 0.62,
  });

  // Delicate diegetic forensic glint (replaces giant plastic donut rings!): tiny brass ember diamond + soft radial aura
  let clueHaloTex = null;
  if (typeof document !== 'undefined') {
    const hc = document.createElement('canvas');
    hc.width = 64;
    hc.height = 64;
    const hctx = hc.getContext('2d');
    const hg = hctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    hg.addColorStop(0.0, 'rgba(255, 226, 150, 0.85)');
    hg.addColorStop(0.38, 'rgba(242, 178, 72, 0.36)');
    hg.addColorStop(0.75, 'rgba(214, 132, 32, 0.10)');
    hg.addColorStop(1.0, 'rgba(180, 100, 18, 0.0)');
    hctx.fillStyle = hg;
    hctx.fillRect(0, 0, 64, 64);
    clueHaloTex = new THREE.CanvasTexture(hc);
    clueHaloTex.colorSpace = THREE.SRGBColorSpace;
  }
  const clueMoteGeo = new THREE.OctahedronGeometry(0.018, 0);
  const clueHaloGeo = new THREE.CircleGeometry(0.16, 20);
  const clueMoteMat = new THREE.MeshStandardMaterial({
    color: 0xf6cf78,
    emissive: 0xd98a20,
    emissiveIntensity: 0.78,
    roughness: 0.26,
    metalness: 0.62,
  });
  const clueHaloMat = new THREE.MeshBasicMaterial({
    map: clueHaloTex || null,
    color: 0xf4c164,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const clueRings = [];
  const dynamicCrimeWallNodes = [];
  let syncKilnCrimeWall = () => {};
  let getKilnCrimeWallPose = () => ({
    wallCenter: { x: -62.4, y: 1.45, z: -8.9 },
    playerPose: { x: -60.9, y: 0.15, z: -6.2, yaw: 2.6, pitch: -0.04 },
  });
  function placeClue(pos, data) {
    const glintGrp = new THREE.Group();
    glintGrp.position.copy(pos);
    const mote = new THREE.Mesh(clueMoteGeo, clueMoteMat);
    mote.scale.set(0.82, 1.38, 0.82);
    mote.position.y = 0.045;
    glintGrp.add(mote);
    const halo = new THREE.Mesh(clueHaloGeo, clueHaloMat);
    halo.rotation.x = -Math.PI * 0.5;
    halo.position.y = -0.015;
    halo.renderOrder = 2;
    glintGrp.add(halo);
    glintGrp.userData.moteMesh = mote;
    root.add(glintGrp);
    clueRings.push(glintGrp);
    const { radius = 4.2, ...rest } = data;
    registry.addClue({ ...rest, pos: pos.clone(), radius, visualMesh: glintGrp });
  }

  let houseAutoIdx = 0;
  let houseDoorSeedIdx = 0;

  let mudHouseScene = null;
  let mainBrickHouseScene = null;
  let sideWingHouseScene = null;
  const heroLandmarkScenes = {};
  const scannedProtos = {};
  const customBlenderProtos = {};
  const pendingHeroCallbacks = [];
  const pendingProtoCallbacks = [];
  const marketWaresGroups = [];
  let breakables;
  const shadowLodGroups = [];
  const _archLodBox = new THREE.Box3();
  const _archMeshBox = new THREE.Box3();
  const _archLodSize = new THREE.Vector3();
  const isCoarseMobileArch = Boolean(assetManager?.isCoarseMobile);
  let shadowCastingEnabled = true;
  let distantHallGroup = null;
  let distantHallLodEntry = null;
  let deferredPromise = null;
  let startDeferredStreamFn = null;
  let streamDistantHall = null;

  function whenHeroReady(key, cb) {
    if (heroLandmarkScenes[key]) cb(heroLandmarkScenes[key]);
    else pendingHeroCallbacks.push([key, cb]);
  }

  function whenProtoReady(key, cb) {
    if (scannedProtos[key]) cb(scannedProtos[key]);
    else pendingProtoCallbacks.push([key, cb]);
  }

  function registerDetailPropLod(grp, parentOrPos, groundMaxDist = 26.0, aerialMaxDist = 50.0) {
    if (parentOrPos && parentOrPos.isObject3D) {
      marketWaresGroups.push({
        grp,
        parent: parentOrPos,
        groundMaxDistSq: groundMaxDist * groundMaxDist,
        aerialMaxDistSq: aerialMaxDist * aerialMaxDist,
      });
    } else if (parentOrPos) {
      marketWaresGroups.push({
        grp,
        parent: null,
        x: parentOrPos.x,
        z: parentOrPos.z,
        groundMaxDistSq: groundMaxDist * groundMaxDist,
        aerialMaxDistSq: aerialMaxDist * aerialMaxDist,
      });
    }
  }

  function registerShadowLodGroup(
    grp,
    x,
    z,
    maxShadowDist = PERF_LOD_CONFIG.shadowCastMaxDist,
    maxVisDist = PERF_LOD_CONFIG.archFogCullDist,
    entry = null,
    aerialMaxDist = null
  ) {
    installVisibilityGatedMatrixWorld(grp);
    const effGroundVis = Math.min(maxVisDist, 44.0);
    const isMicro = maxVisDist <= 28.0;
    const initRadius = isMicro ? 1.5 : 9.5;
    const initNearSafe = 3.0 + initRadius;
    const entryRec = {
      grp,
      x,
      z,
      maxShadowDist,
      maxShadowDistSq: maxShadowDist * maxShadowDist,
      maxVisDist: effGroundVis,
      maxVisDistSq: effGroundVis * effGroundVis,
      isMicroProp: isMicro,
      isSubHorizon: null,
      horizRadius: initRadius,
      horizon25mVisSq: effGroundVis * effGroundVis,
      frustumNearSq: initNearSafe * initNearSafe,
      frustumRadius: initRadius + 2.6,
      hasExplicitAerial: aerialMaxDist !== null,
      aerialMaxDistSq:
        aerialMaxDist === null
          ? null
          : aerialMaxDist === Infinity
            ? Infinity
            : aerialMaxDist * aerialMaxDist,
      extentChildren: -1,
      lastShadow: true,
      entry,
      meshes: null,
      trackedChildren: -1,
    };
    shadowLodGroups.push(entryRec);
    return entryRec;
  }

  function ensureShadowGroupBounds(s) {
    if (s.isSubHorizon !== null && s.extentChildren === s.grp.children.length) {
      return;
    }
    s.extentChildren = s.grp.children.length;
    _archLodBox.makeEmpty();
    s.grp.updateMatrixWorld(true);
    s.grp.traverse((n) => {
      if (!n.isMesh || !n.geometry) return;
      if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
      const gb = n.geometry.boundingBox;
      // Ignore ultra-flat ground contact AO decal planes so they don't inflate 3D structure extent
      if (gb && gb.max.y - gb.min.y < 0.04 && n.material?.transparent) return;
      // World matrices are already current. Avoid recursively re-visiting child
      // meshes for each ancestor. Instancing needs the full aggregate box.
      if (n.isInstancedMesh || n.isSkinnedMesh || n.isBatchedMesh) {
        _archLodBox.expandByObject(n);
      } else if (gb) {
        _archLodBox.union(_archMeshBox.copy(gb).applyMatrix4(n.matrixWorld));
      }
    });
    if (!_archLodBox.isEmpty()) {
      _archLodBox.getSize(_archLodSize);
      const maxExtent = Math.max(_archLodSize.x, _archLodSize.y, _archLodSize.z);
      if (!s.hasExplicitAerial) {
        s.aerialMaxDistSq =
          maxExtent < 1.6
            ? 2500.0
            : maxExtent < 3.4
              ? 8100.0
              : maxExtent < 4.2
                ? 16900.0
                : Infinity;
      }
      const baseY = Number.isFinite(s.grp.position?.y) ? s.grp.position.y : _archLodBox.min.y;
      const topHeight = Math.max(_archLodSize.y, _archLodBox.max.y - baseY);
      const rad = Math.min(14.0, Math.max(0.8, 0.5 * Math.hypot(_archLodSize.x, _archLodSize.z)));
      s.horizRadius = rad;
      const ex0 = s.entry ? s.entry.x : s.x;
      const ez0 = s.entry ? s.entry.z : s.z;
      const cx3 = (_archLodBox.min.x + _archLodBox.max.x) * 0.5;
      const cy3 = (_archLodBox.min.y + _archLodBox.max.y) * 0.5;
      const cz3 = (_archLodBox.min.z + _archLodBox.max.z) * 0.5;
      s.centerOffX = cx3 - ex0;
      s.centerY = cy3;
      s.centerOffZ = cz3 - ez0;
      s.boundRadius = Math.max(rad, 0.5 * Math.hypot(_archLodSize.x, _archLodSize.y, _archLodSize.z));
      // Never 25m-cull tall roofs/landmarks/kilns/gates/palms (topHeight > 3.6m) that silhouette against night sky!
      s.isSubHorizon =
        !(s.hasExplicitAerial && s.aerialMaxDistSq === Infinity) && topHeight <= 3.6;
      const h25Dist = Math.min(s.maxVisDist, 25.0 + rad);
      s.horizon25mVisSq = h25Dist * h25Dist;
    } else {
      if (!s.hasExplicitAerial) {
        s.aerialMaxDistSq = s.isMicroProp ? 2500.0 : Infinity;
      }
      s.horizRadius = s.isMicroProp ? 1.5 : 9.5;
      s.isSubHorizon = Boolean(s.isMicroProp) && !(s.hasExplicitAerial && s.aerialMaxDistSq === Infinity);
      const h25Dist = Math.min(s.maxVisDist, 25.0 + s.horizRadius);
      s.horizon25mVisSq = h25Dist * h25Dist;
    }
    // Reuse the same margins across camera turns until the group bounds change.
    const radius = s.boundRadius ?? s.horizRadius;
    const nearSafe = 3.0 + radius;
    s.frustumNearSq = nearSafe * nearSafe;
    s.frustumRadius = radius + 2.6;
  }

  function getShadowGroupAerialLimitSq(s) {
    ensureShadowGroupBounds(s);
    return s.aerialMaxDistSq;
  }

  function syncShadowGroupCast(s, shd) {
    if (!s.meshes || s.trackedChildren !== s.grp.children.length) {
      s.trackedChildren = s.grp.children.length;
      const list = [];
      s.grp.traverse((n) => {
        if (n.isMesh) list.push(n);
      });
      s.meshes = list;
    }
    for (let k = 0; k < s.meshes.length; k++) {
      s.meshes[k].castShadow = shd;
    }
  }

  const {
    upgradeHeroHouseMaterials,
    upgradeArecaPalmMaterials,
    upgradeCustomPropMaterials,
    getBambooAndWeavePbrSets,
    createArecaRootCollarMesh,
    applyAncientGateMaterials,
  } = createArchMaterialEnhancerSuite(mats);

  const bambooWeavePbr = getBambooAndWeavePbrSets();
  if (bambooWeavePbr) {
    dryBambooMat.map = bambooWeavePbr.culmSet.diffTex;
    dryBambooMat.normalMap = bambooWeavePbr.culmSet.norTex;
    dryBambooMat.roughness = 0.84;
    dryBambooMat.needsUpdate = true;
    greenBambooMat.map = bambooWeavePbr.culmSet.diffTex;
    greenBambooMat.normalMap = bambooWeavePbr.culmSet.norTex;
    greenBambooMat.color.setHex(0x557538);
    greenBambooMat.roughness = 0.80;
    greenBambooMat.needsUpdate = true;
    paddyDryingMat.map = bambooWeavePbr.weaveSet.diffTex;
    paddyDryingMat.normalMap = bambooWeavePbr.weaveSet.norTex;
    paddyDryingMat.roughness = 0.90;
    paddyDryingMat.needsUpdate = true;
  }

  if (assetManager) {
    // GLTFLoader uses half the box diagonal as its radius. A sloping roof or
    // rounded vessel often leaves the corners empty. Tighten once per shared
    // static geometry, keeping the original center and a small rounding margin.
    const checkedBounds = new WeakSet();
    function tightenStaticSphere(mesh) {
      if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh ||
          mesh.isBatchedMesh || mesh.material?.displacementMap || mesh.material?.isShaderMaterial ||
          Array.isArray(mesh.material)) return;
      const g = mesh.geometry;
      const p = g.attributes.position;
      const sphere = g.boundingSphere;
      if (!sphere || !p || p.count < 256 || g.morphAttributes.position ||
          p.isGLBufferAttribute || checkedBounds.has(g)) return;
      checkedBounds.add(g);
      const c = sphere.center;
      const threshold = (sphere.radius * .99) ** 2;
      let maxSq = 0;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) - c.x, y = p.getY(i) - c.y, z = p.getZ(i) - c.z;
        maxSq = Math.max(maxSq, x*x + y*y + z*z);
        if (maxSq >= threshold) return;
      }
      const radius = Math.sqrt(maxSq) * 1.0001 + .0001;
      if (radius < sphere.radius) sphere.radius = radius;
    }

    // Stage 1: All residential house types (including mud houses for Xóm Nghèo!) & village gate loaded immediately!
    const immediateHeroSpecs = [
      ['mainBrickHouse', '/models/nha_ngoi_gach_chinh_3gian.glb?v=hollow2'],
      ['sideWingHouse', '/models/nha_ngang_bep_gach_co.glb?v=hollow2'],
      ['mudHouse', '/models/nha_vach_dat_mai_ngoi.glb?v=hollow2'],
      ['congLang', '/models/cong_lang_cay_da_co.glb'],
    ];
    // Stage 2: Heavy distant landmarks ordered by proximity to ZONES[0] Cổng Làng (15.0, 58.0)
    const deferredHeroSpecs = [
      ['dinhLang', '/models/dinh_lang_vu_dai_co.glb'],
      ['loGachDongLua', '/models/lo_gach_dong_lua_cau_go.glb?v=hollow2'],
      ['nhaBaKien', '/models/nha_ba_kien_dai_hoang.glb?v=hollow2'],
      ['loGachCu', '/models/lo_gach_cu_dai_hoang.glb?v=hollow2'],
    ];
    const customArchSpecs = [
      ['tamQuan', '/models/custom/tam_quan_ba_kien_co.glb'],
      ['diemCanh', '/models/custom/diem_canh_tuan_dinh_co.glb'],
      ['congNgo', '/models/custom/cong_ngo_nha_co_bac_bo.glb'],
      ['congNgoKhung', '/models/custom/cong_ngo_khung_bac_bo.glb'],
      ['canhCongGo', '/models/custom/canh_cong_go_bac_bo.glb'],
      ['hangRaoTre', '/models/custom/hang_rao_tre_vuon.glb'],
      ['chumNuocGaoDua', '/models/custom/cum_chum_nuoc_gao_dua.glb'],
      ['niaRoChoiRom', '/models/custom/cum_nia_ro_choi_rom.glb'],
      ['boCuiBep', '/models/custom/bo_cui_ke_gach_bep.glb'],
      ['chongTre', '/models/custom/chong_tre_hien_nha.glb'],
      ['truBieu', '/models/custom/tru_bieu_nghi_mon_dinh.glb'],
      ['bonCayDa', '/models/custom/bon_cay_da_bat_giac_co.glb'],
      ['benDa', '/models/custom/ben_da_xanh_song_que.glb'],
      ['doNan', '/models/custom/thuyen_do_nan_bac_bo.glb'],
      ['cayRom', '/models/custom/cay_rom_vang_up_non.glb'],
      ['leuCho', '/models/custom/leu_cho_que_cot_tre.glb'],
      ['cauAo', '/models/custom/cau_ao_tre_bac_bo.glb'],
      ['chieuThoc', '/models/custom/chieu_coi_phoi_thoc.glb'],
      ['cayCau', '/models/custom/cay_cau_vuon_trau.glb'],
      ['cayCauA', '/models/custom/cay_cau_don_a.glb'],
      ['cayCauB', '/models/custom/cay_cau_don_b.glb'],
      ['cayCauC', '/models/custom/cay_cau_don_c.glb'],
      ['binhPhongDa', '/models/custom/binh_phong_cuon_thu_co.glb'],
      ['beNuocMua', '/models/custom/be_nuoc_mua_gach_co.glb'],
      ['gianBauTre', '/models/custom/gian_bau_tre_que.glb'],
      ['canhCuaVachDat', '/models/custom/canh_cua_nha_vach_dat.glb'],
      ['canhCuaBucBan', '/models/custom/canh_cua_buc_ban.glb'],
      ['canhCuaNhaNgang', '/models/custom/canh_cua_nha_ngang.glb'],
    ];
    // Ordered by proximity to ZONES[0] Cổng Làng tea-stall & porches -> Phố Chợ -> distant compounds
    const protoSpecs = [
      ['porchJar', 'web_chum_sanh_hien.glb', 0.62],
      ['teaSet', 'web_bo_am_tra_su.glb', 0.18],
      ['woodBench', 'web_ghe_dai_quan_nuoc.glb', 0.44],
      ['stool', 'web_ghe_dau_cho_que.glb', 0.36],
      ['foldingStool', 'web_ghe_xep_go_moc.glb', 0.38],
      ['carvedPlate', 'web_khay_go_cham.glb', 0.06],
      ['bananas', 'web_nai_chuoi_chin.glb', 0.16],
      ['lime', 'web_qua_chanh_tuoi.glb', 0.09],
      ['wineJug', 'web_nam_ruou_sanh.glb', 0.28],
      ['marketTray', 'web_met_may_cho.glb', 0.14],
      ['marketBasket', 'web_thung_may_dan.glb', 0.28],
      ['deepBasket', 'web_thung_may_sau.glb', 0.34],
      ['woodBowl', 'web_bat_go_moc.glb', 0.13],
      ['soyJar', 'web_vo_tuong_ban.glb', 0.4],
      ['sweetPotato', 'web_khoai_lang_que.glb', 0.11],
      ['gingerRoot', 'web_gung_tuoi_cho.glb', 0.12],
      ['asianPears', 'web_qua_le_que.glb', 0.13],
      ['lychee', 'web_chum_vai_thieu.glb', 0.12],
      ['onion', 'web_cu_hanh_kho.glb', 0.11],
      ['spinningWheel', 'web_xa_quay_soi_go.glb', 0.88],
      ['bonsaiPot', 'web_chau_bonsai_dat.glb', 0.52],
      ['palaceLantern', 'web_den_cung_dinh_go.glb', 0.68],
      ['consoleDesk', 'web_an_thu_ba_kien.glb', 0.82],
      ['brassCandles', 'web_chan_den_dong.glb', 0.42],
      ['brassVase', 'web_binh_dong_tho.glb', 0.36],
      ['celadonVase', 'web_binh_gom_men_ngoc.glb', 0.38],
    ];

    const stage1Total = immediateHeroSpecs.length + customArchSpecs.length;
    let stage1Done = 0;
    const tickArch = () => {
      stage1Done++;
      if (onProgress) onProgress(stage1Done, stage1Total);
    };

    await Promise.allSettled([
      ...immediateHeroSpecs.map(async ([key, url]) => {
        try {
          const gltf = await assetManager.loadCustomModel(url);
          if (gltf?.scene) {
            upgradeHeroHouseMaterials(gltf.scene);
            gltf.scene.traverse(tightenStaticSphere);
            heroLandmarkScenes[key] = gltf.scene;
          }
        } catch (err) {
          console.warn(`[VietnameseArchitecture] Landmark GLB fallback (${url}):`, err);
        } finally {
          tickArch();
        }
      }),
      ...customArchSpecs.map(async ([key, url]) => {
        try {
          const gltf = await assetManager.loadCustomModel(url);
          if (gltf?.scene) {
            if (key === 'congNgo' || key === 'congNgoKhung' || key === 'canhCongGo') {
              applyAncientGateMaterials(gltf.scene);
            } else if (key.startsWith('cayCau')) {
              upgradeArecaPalmMaterials(gltf.scene);
            } else if (key.startsWith('canhCua')) {
              upgradeHeroHouseMaterials(gltf.scene);
            } else {
              upgradeCustomPropMaterials(gltf.scene);
            }
            gltf.scene.traverse((c) => {
              if (c.isMesh) {
                tightenStaticSphere(c);
                c.castShadow = true;
                c.receiveShadow = true;
              }
            });
            customBlenderProtos[key] = gltf.scene;
          }
        } catch (err) {
          console.warn(`[VietnameseArchitecture] Custom GLB fallback (${url}):`, err);
        } finally {
          tickArch();
        }
      }),
    ]);

    mudHouseScene = heroLandmarkScenes.mudHouse || null;
    mainBrickHouseScene = heroLandmarkScenes.mainBrickHouse || null;
    sideWingHouseScene = heroLandmarkScenes.sideWingHouse || null;

    // Deferred Stage 2 launcher (invoked right AFTER `isWorldReady = true` so zero HTTP/CPU contention delays TTI!)
    startDeferredStreamFn = (deferHall) => {
      if (deferredPromise) return deferredPromise;
      deferredPromise = (async () => {
        async function loadHero([key, url], late = false) {
          try {
            const gltf = await assetManager.loadCustomModel(url);
            if (gltf?.scene) {
              upgradeHeroHouseMaterials(gltf.scene);
              gltf.scene.traverse(tightenStaticSphere);
              heroLandmarkScenes[key] = gltf.scene;
              if (key === 'mudHouse') mudHouseScene = gltf.scene;
              for (const [k, cb] of pendingHeroCallbacks) {
                if (k === key) cb(gltf.scene);
              }
              // Late-streamed distant hall on mobile: bind fog, freeze ONLY the hall subtree
              // (avoiding two full-map root.updateMatrixWorld(true) traversals mid-gameplay),
              // and precompute its LOD bounds off the hot camera-turn path.
              if (late && key === 'dinhLang' && distantHallGroup) {
                bindVolumetricFogToScene(distantHallGroup);
                freezeStaticArchTree(distantHallGroup);
                if (distantHallLodEntry) {
                  ensureShadowGroupBounds(distantHallLodEntry);
                  if (!shadowCastingEnabled) {
                    distantHallLodEntry.lastShadow = false;
                    syncShadowGroupCast(distantHallLodEntry, false);
                  }
                }
              } else if (late || !assetManager.isCoarseMobile) {
                // Blocking buildings share the final traversal after prop placement.
                freezeStaticArchTree(root);
              }
            }
          } catch (err) {
            console.warn(`[VietnameseArchitecture] Deferred landmark warning (${url}):`, err);
          }
        }
        // The hall is 81 m from the opening. Its physical walls are registered
        // synchronously. Keep walkable meshes and the two nearby buildings blocking.
        const buildingsReady = Promise.all(deferredHeroSpecs.map(spec => {
          if (deferHall && spec[0] === 'dinhLang') {
            let distantHallPromise = null;
            streamDistantHall = () => (distantHallPromise ||= loadHero(spec, true));
            return;
          }
          return loadHero(spec);
        }));

        if (assetManager.isCoarseMobile) {
          // Decode into the shared cache behind priority-1 actors. Attach only
          // after the buildings have registered their anchors.
          void Promise.allSettled(protoSpecs.map(([, file]) =>
            assetManager.loadGLTF(file, { priority: 2 })));
        }
        await buildingsReady;
        await Promise.allSettled(
          protoSpecs.map(async ([key, file, h]) => {
            try {
              const proto = await assetManager.createGroundedClone(file, { targetHeight: h });
              if (key === 'porchJar' && proto) {
                proto.traverse((node) => {
                  if (node.isMesh && node.material) {
                    const matsArr = Array.isArray(node.material) ? node.material : [node.material];
                    matsArr.forEach((m) => {
                      m.color?.setHex(0x6e4a31);
                      m.roughness = Math.max(m.roughness ?? 0.5, 0.80);
                      m.metalness = 0.0;
                      m.needsUpdate = true;
                    });
                  }
                });
              }
              proto?.traverse(tightenStaticSphere);
              scannedProtos[key] = proto;
              for (const [k, cb] of pendingProtoCallbacks) {
                if (k === key) cb(proto);
              }
            } catch (err) {
              console.warn(`[VietnameseArchitecture] Scanned prop fallback (${file}):`, err);
            }
          })
        );
        freezeStaticArchTree(root);
      })();
      return deferredPromise;
    };
  }

  function createPaddyDryingMatMesh(targetW, targetD, fallbackMat = paddyDryingMat) {
    if (customBlenderProtos.chieuThoc) {
      const m = customBlenderProtos.chieuThoc.clone(true);
      m.scale.set(targetW / 4.62, 1.0, targetD / 3.43);
      return m;
    }
    const fallback = new THREE.Mesh(new THREE.BoxGeometry(targetW, 0.06, targetD), fallbackMat);
    fallback.receiveShadow = true;
    return fallback;
  }

  // Helper tạo sân gạch bám sườn địa hình trước hiên nhà mặt đường (xóa bỏ gờ hộp 0.5m nhô cứng & nối mượt vào lề đường gạch!)
  function spawnForecourtBrickPad(padId, padLabel, hx, hz, hRotRad, padW = 7.4, padD = 5.1) {
    const fc = localToWorld(hx, hz, hRotRad, 0, 2.0 + padD * 0.5, 1.0);
    const fy = getTerrainElevation(fc.x, fc.z);
    const fGrp = new THREE.Group();
    fGrp.position.set(fc.x, fy, fc.z);
    fGrp.rotation.y = hRotRad;

    const segX = 6;
    const segZ = 5;
    const padGeo = new THREE.BoxGeometry(padW, 0.22, padD, segX, 1, segZ);
    scaleBoxUVsToMeters(padGeo, 2.4);
    const pAttr = padGeo.attributes.position;
    const cosR = Math.cos(hRotRad);
    const sinR = Math.sin(hRotRad);
    for (let vi = 0; vi < pAttr.count; vi++) {
      const lx = pAttr.getX(vi);
      const ly = pAttr.getY(vi);
      const lz = pAttr.getZ(vi);
      const wx = fc.x + lx * cosR + lz * sinR;
      const wz = fc.z - lx * sinR + lz * cosR;
      const localTerrY = getTerrainElevation(wx, wz) - fy;
      pAttr.setY(vi, ly > 0 ? localTerrY + 0.042 : localTerrY - 0.18);
    }
    padGeo.computeVertexNormals();

    const fSlab = new THREE.Mesh(padGeo, mats.courtyardBrickMat);
    fSlab.receiveShadow = true;
    fGrp.add(fSlab);
    root.add(fGrp);
    registry.withOwner(padId, () => {
      addLocalFootprint(registry, fc.x, fc.z, hRotRad, 0, 0, padW + 0.4, padD + 0.4, 'courtyard');
      addLocalFloorSlab(registry, fc.x, fc.z, hRotRad, 0, 0, padW, padD, fy + 0.045);
    });
    registry.registerEditableEntity({
      id: padId,
      label: padLabel,
      category: 'CanhQuan',
      object3D: fGrp,
      worldX: fc.x,
      worldY: fy,
      worldZ: fc.z,
      rotY: hRotRad,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
      prefabType: 'san-gach-do',
    });
  }

  function addMarketStallStructure(
    stallGrp,
    sxScale = 1.0,
    syScale = 1.0,
    szScale = 1.0,
    bambooMat = dryBambooMat
  ) {
    addContactAoDecal(stallGrp, 3.4 * sxScale, 1.9 * szScale, 0.015, 0.56);
    if (customBlenderProtos.leuCho) {
      const c = customBlenderProtos.leuCho.clone(true);
      c.scale.set(sxScale, syScale, szScale);
      stallGrp.add(c);
      return;
    }
    for (const [px, pz] of [
      [-2.05 * sxScale, -1.1 * szScale],
      [2.05 * sxScale, -1.1 * szScale],
      [-2.05 * sxScale, 1.1 * szScale],
      [2.05 * sxScale, 1.1 * szScale],
    ]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.075, 2.65 * syScale, 6),
        bambooMat
      );
      post.position.set(px, 1.32 * syScale, pz);
      stallGrp.add(post);
    }
    const sRoof = createRealisticThatchStallRoof(4.5 * sxScale, 2.7 * szScale, bambooMat);
    sRoof.position.set(0, 2.68 * syScale, 0);
    stallGrp.add(sRoof);
    const bench = new THREE.Mesh(
      scaleBoxUVsToMeters(new THREE.BoxGeometry(2.8 * sxScale, 0.54, 1.1 * szScale), 1.4),
      mats.woodPlanksMat || dryBambooMat
    );
    bench.position.set(0, 0.27, 0.1);
    bench.castShadow = true;
    stallGrp.add(bench);
  }

  function createRealisticThatchStallRoof(width = 4.5, depth = 2.7, bambooMat = dryBambooMat) {
    const roofGrp = new THREE.Group();
    // Khung đòn tay & rui mè tre đỡ dưới mái tranh
    for (const zPurlin of [-depth * 0.38, 0, depth * 0.38]) {
      const purlin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.042, width * 0.98, 7),
        bambooMat
      );
      purlin.rotation.z = Math.PI * 0.5;
      purlin.position.set(0, -0.06 + (0 - zPurlin) * 0.16, zPurlin);
      roofGrp.add(purlin);
    }
    for (let r = -3; r <= 3; r++) {
      const rafter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.028, depth * 1.04, 6),
        bambooMat
      );
      rafter.rotation.x = Math.PI * 0.5 + 0.16;
      rafter.position.set(r * (width / 7.2), -0.02, 0);
      roofGrp.add(rafter);
    }
    // Tấm mái tranh dày 2 lớp có độ võng tự nhiên & viền rơm rủ
    const thatchGeo = new THREE.BoxGeometry(width, 0.22, depth, 14, 2, 10);
    const tPos = thatchGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const tx = tPos.getX(i);
      const ty = tPos.getY(i);
      const tz = tPos.getZ(i);
      const slope = -tz * 0.16;
      const crown = (1.0 - Math.pow(tz / (depth * 0.5), 2)) * 0.12;
      const fringe = Math.sin(tx * 9.0 + tz * 5.0) * 0.018;
      tPos.setY(i, ty + slope + (ty > 0 ? crown : 0) + fringe);
    }
    thatchGeo.computeVertexNormals();
    scaleBoxUVsToMeters(thatchGeo, 1.6);
    const thatchMesh = new THREE.Mesh(thatchGeo, marketThatchMat);
    thatchMesh.castShadow = true;
    thatchMesh.receiveShadow = true;
    roofGrp.add(thatchMesh);
    return roofGrp;
  }

  /**
   * Places a Reality-Grade 360° Walkable House with true 2D Oriented Bounding Box (`OBB`) walls & floor slab.
   */
  function buildHollowHouse({
    id = null,
    label = null,
    x,
    z,
    rotY = 0,
    w = 7.0,
    isTiled = false,
    isSideWing = false,
    scale = 1.08,
    hasLitHearth = false,
    hasStudyDesk = false,
    baseElevOverride = null,
    isSpawned = false,
    forceDoorOpen = false,
  }) {
    const entityId = id || `arch:house-${++houseAutoIdx}`;
    const gy = baseElevOverride !== null ? baseElevOverride : getTerrainElevation(x, z);
    const hut = new THREE.Group();
    hut.position.set(x, gy, z);
    hut.rotation.y = rotY;
    hut.scale.setScalar(scale);
    root.add(hut);

    const useMudModel = !isTiled;
    const useSideWingModel = isTiled && (isSideWing || w <= 5.65);
    const defaultLabel = useMudModel
      ? `Nhà Vách Đất Mái Ngói #${houseAutoIdx}`
      : useSideWingModel
        ? `Nhà Ngang Bếp Gạch Cổ #${houseAutoIdx}`
        : `Nhà Ngói Gạch Chính 3 Gian #${houseAutoIdx}`;
    const prefabKey = useMudModel
      ? 'nha-vach-dat'
      : useSideWingModel
        ? 'nha-ngang-bep'
        : 'nha-gach-3gian';

    let houseDoorRecord = null;
    let houseDoorCollider = null;
    let doorLocalX = 0.0;
    let doorLocalY = 0.24;
    let doorLocalZ = 1.61;
    // In horror night, ~68% (21/31) of village homes start with doors shut/slightly ajar so players creak them open with [E]!
    const startDoorOpen = forceDoorOpen || ++houseDoorSeedIdx % 3 === 0;
    const houseDisplayName = label || defaultLabel;

    registry.withOwner(entityId, () => {
      if (useMudModel) {
        hut.name = 'Nha_Vach_Dat_Mai_Ngoi_Blender3D';
        if (mudHouseScene) hut.add(mudHouseScene.clone(true));
        else {
          whenHeroReady('mudHouse', (proto) => {
            hut.add(proto.clone(true));
          });
        }
        addLocalFootprint(registry, x, z, rotY, 0, 0, 6.4, 4.9, 'house', scale);
        addLocalFloorSlab(registry, x, z, rotY, 0, 0, 5.9, 4.3, gy + 0.14 * scale, scale);

        addLocalWallCollider(registry, x, z, rotY, 0.0, -2.02, 6.08, 0.30, scale);
        addLocalWallCollider(registry, x, z, rotY, -2.92, -0.05, 0.30, 4.20, scale);
        addLocalWallCollider(registry, x, z, rotY, 2.89, 0.09, 0.30, 4.55, scale);
        addLocalWallCollider(registry, x, z, rotY, -2.10, 1.92, 1.84, 0.30, scale);
        addLocalWallCollider(registry, x, z, rotY, 1.78, 2.25, 2.48, 0.36, scale);
        addLocalWallCollider(registry, x, z, rotY, -1.92, -0.75, 1.65, 1.05, scale);
        addLocalWallCollider(registry, x, z, rotY, 1.95, -1.15, 0.90, 0.78, scale);

        doorLocalX = -0.38;
        doorLocalY = 0.22;
        doorLocalZ = 1.90;
        const doorProto = customBlenderProtos.canhCuaVachDat;
        const leftPivot = new THREE.Group();
        leftPivot.name = `${entityId}_MudDoorPivot`;
        leftPivot.position.set(-0.89, doorLocalY, doorLocalZ);
        if (doorProto) {
          leftPivot.add(doorProto.clone(true));
        } else {
          const fb = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.84, 0.045), mats.woodPlanksMat);
          fb.position.set(0.51, 0.92, 0);
          leftPivot.add(fb);
        }
        hut.add(leftPivot);

        const dwPos = localToWorld(x, z, rotY, doorLocalX, doorLocalZ, scale);
        houseDoorCollider = registry.addOrientedBoxCollider(
          dwPos.x,
          dwPos.z,
          1.06 * scale,
          0.30 * scale,
          rotY,
          !startDoorOpen
        );
        houseDoorRecord = registry.addDoor({
          id: `door:${entityId}`,
          pivot: leftPivot,
          worldPos: new THREE.Vector3(dwPos.x, gy + 1.15 * scale, dwPos.z),
          colliderBox: houseDoorCollider,
          closedRotY: 0.04,
          openRotY: 1.46,
          initiallyOpen: startDoorOpen,
          labelOpen: `Đẩy cửa gỗ vào ${houseDisplayName}`,
          labelClose: `Khép cửa gỗ ${houseDisplayName}`,
        });

        if (hasLitHearth) {
          const embers = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), emberMat);
          embers.position.set(1.95, 0.40, -1.15);
          hut.add(embers);
          hut.add(
            createVietnameseOilLamp(mats, registry, new THREE.Vector3(1.95, 0.44, -1.15), 1.9, 10)
          );
        }
      } else if (useSideWingModel) {
        hut.name = 'Nha_Ngang_Bep_Gach_Co_Blender3D';
        if (sideWingHouseScene) hut.add(sideWingHouseScene.clone(true));
        addLocalFootprint(registry, x, z, rotY, 0, 0, 5.7, 4.3, 'house', scale);
        addLocalFloorSlab(registry, x, z, rotY, 0, 0, 5.2, 3.7, gy + 0.20 * scale, scale);

        addLocalWallCollider(registry, x, z, rotY, 0.0, -1.74, 5.25, 0.30, scale);
        addLocalWallCollider(registry, x, z, rotY, -2.62, 0.0, 0.30, 3.72, scale);
        addLocalWallCollider(registry, x, z, rotY, 2.62, 0.0, 0.30, 3.72, scale);
        addLocalWallCollider(registry, x, z, rotY, -1.74, 1.72, 1.76, 0.30, scale);
        addLocalWallCollider(registry, x, z, rotY, 1.48, 1.72, 2.28, 0.30, scale);
        addLocalWallCollider(registry, x, z, rotY, -1.78, -0.85, 1.10, 0.85, scale);
        addLocalWallCollider(registry, x, z, rotY, 1.55, -0.65, 1.50, 1.10, scale);

        doorLocalX = -0.26;
        doorLocalY = 0.20;
        doorLocalZ = 1.70;
        const doorProto = customBlenderProtos.canhCuaNhaNgang;
        const leftPivot = new THREE.Group();
        leftPivot.name = `${entityId}_WingDoorPivot`;
        leftPivot.position.set(-0.81, doorLocalY, doorLocalZ);
        if (doorProto) {
          leftPivot.add(doorProto.clone(true));
        } else {
          const fb = new THREE.Mesh(new THREE.BoxGeometry(1.10, 1.86, 0.04), mats.woodPlanksMat);
          fb.position.set(0.55, 0.93, 0);
          leftPivot.add(fb);
        }
        hut.add(leftPivot);

        const dwPos = localToWorld(x, z, rotY, doorLocalX, doorLocalZ, scale);
        houseDoorCollider = registry.addOrientedBoxCollider(
          dwPos.x,
          dwPos.z,
          1.14 * scale,
          0.30 * scale,
          rotY,
          !startDoorOpen
        );
        houseDoorRecord = registry.addDoor({
          id: `door:${entityId}`,
          pivot: leftPivot,
          worldPos: new THREE.Vector3(dwPos.x, gy + 1.15 * scale, dwPos.z),
          colliderBox: houseDoorCollider,
          closedRotY: 0.04,
          openRotY: 1.46,
          initiallyOpen: startDoorOpen,
          labelOpen: `Mở cửa ván gỗ ${houseDisplayName}`,
          labelClose: `Đóng cửa ván gỗ ${houseDisplayName}`,
        });

        if (hasLitHearth) {
          const embers = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), emberMat);
          embers.position.set(-1.78, 0.62, -0.85);
          hut.add(embers);
          hut.add(
            createVietnameseOilLamp(mats, registry, new THREE.Vector3(-1.78, 0.66, -0.85), 2.0, 11)
          );
        }
      } else {
        hut.name = 'Nha_Ngoi_Gach_Chinh_3Gian_Blender3D';
        if (mainBrickHouseScene) hut.add(mainBrickHouseScene.clone(true));
        addLocalFootprint(registry, x, z, rotY, 0, 0, 7.1, 4.9, 'house', scale);
        addLocalFloorSlab(registry, x, z, rotY, 0, 0, 6.6, 4.3, gy + 0.24 * scale, scale);

        addLocalWallCollider(registry, x, z, rotY, 0.0, -2.05, 6.65, 0.30, scale);
        addLocalWallCollider(registry, x, z, rotY, -3.32, 0.0, 0.30, 4.40, scale);
        addLocalWallCollider(registry, x, z, rotY, 3.32, 0.0, 0.30, 4.40, scale);
        addLocalWallCollider(registry, x, z, rotY, -2.02, 1.62, 2.60, 0.30, scale);
        addLocalWallCollider(registry, x, z, rotY, 2.02, 1.62, 2.60, 0.30, scale);
        addLocalWallCollider(registry, x, z, rotY, -2.08, -0.55, 1.80, 1.25, scale);
        addLocalWallCollider(registry, x, z, rotY, 2.10, -0.75, 1.35, 0.72, scale);

        doorLocalX = 0.0;
        doorLocalY = 0.24;
        doorLocalZ = 1.61;
        const bbProto = customBlenderProtos.canhCuaBucBan;
        const leftPivot = new THREE.Group();
        leftPivot.name = `${entityId}_BucBanLeftPivot`;
        leftPivot.position.set(-0.68, doorLocalY, doorLocalZ);
        const rightPivot = new THREE.Group();
        rightPivot.name = `${entityId}_BucBanRightPivot`;
        rightPivot.position.set(0.68, doorLocalY, doorLocalZ);
        if (bbProto) {
          leftPivot.add(bbProto.clone(true));
          const rLeaf = bbProto.clone(true);
          rLeaf.scale.x = -1;
          rightPivot.add(rLeaf);
        } else {
          const lFb = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.98, 0.045), mats.woodPlanksMat);
          lFb.position.set(0.34, 0.99, 0);
          leftPivot.add(lFb);
          const rFb = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.98, 0.045), mats.woodPlanksMat);
          rFb.position.set(-0.34, 0.99, 0);
          rightPivot.add(rFb);
        }
        hut.add(leftPivot, rightPivot);

        const dwPos = localToWorld(x, z, rotY, doorLocalX, doorLocalZ, scale);
        houseDoorCollider = registry.addOrientedBoxCollider(
          dwPos.x,
          dwPos.z,
          1.40 * scale,
          0.30 * scale,
          rotY,
          !startDoorOpen
        );
        houseDoorRecord = registry.addDoor({
          id: `door:${entityId}`,
          pivot: leftPivot,
          pivot2: rightPivot,
          worldPos: new THREE.Vector3(dwPos.x, gy + 1.22 * scale, dwPos.z),
          colliderBox: houseDoorCollider,
          closedRotY: 0.04,
          openRotY: 1.48,
          closedRotY2: -0.04,
          openRotY2: -1.48,
          initiallyOpen: startDoorOpen,
          labelOpen: `Mở cửa bức bàn ${houseDisplayName}`,
          labelClose: `Khép cửa bức bàn ${houseDisplayName}`,
        });

        if (hasStudyDesk || hasLitHearth) {
          hut.add(
            createVietnameseOilLamp(mats, registry, new THREE.Vector3(2.10, 1.02, -0.75), 2.2, 12)
          );
        }
      }

      // Soft grounded contact AO decal under every house foundation
      addContactAoDecal(
        hut,
        useMudModel ? 7.6 : useSideWingModel ? 6.8 : 8.4,
        useMudModel ? 6.0 : useSideWingModel ? 5.2 : 6.0,
        0.015,
        0.48
      );

      // Chum gốm sành Phù Lãng quét 3D thật hứng nước mưa đặt nổi chuẩn trên mặt thềm hiên (tách khỏi tường & đạo cụ sân)
      const jarLocalX = useMudModel ? -2.48 : useSideWingModel ? -2.22 : -3.08;
      const jarLocalY = useMudModel ? 0.14 : useSideWingModel ? 0.20 : 0.24;
      const jarLocalZ = useMudModel ? 2.16 : useSideWingModel ? 2.02 : 2.04;
      whenProtoReady('porchJar', (pJar) => {
        const realJar = pJar.clone(true);
        realJar.position.set(jarLocalX, jarLocalY, jarLocalZ);
        realJar.rotation.y = (x + z) * 0.7;
        hut.add(realJar);
        marketWaresGroups.push({ grp: realJar, parent: hut });
      });
    });

    const entry = registry.registerEditableEntity({
      id: entityId,
      label: label || defaultLabel,
      category: 'KienTruc',
      object3D: hut,
      worldX: x,
      worldY: gy,
      worldZ: z,
      rotY,
      scale,
      autoGround: true,
      yOffset: gy - getTerrainElevation(x, z),
      prefabType: prefabKey,
      isSpawned,
      onTransform(ent) {
        if (houseDoorRecord) {
          const nw = localToWorld(ent.x, ent.z, ent.rotY, doorLocalX, doorLocalZ, ent.scale);
          houseDoorRecord.pos.set(nw.x, ent.y + 1.18 * ent.scale, nw.z);
          if (houseDoorCollider) {
            houseDoorCollider.baseEnabled = !houseDoorRecord.isOpen;
            houseDoorCollider.enabled = !ent.deleted && !houseDoorRecord.isOpen;
          }
        }
      },
    });
    registerShadowLodGroup(
      hut,
      x,
      z,
      PERF_LOD_CONFIG.shadowCastMaxDist,
      PERF_LOD_CONFIG.archFogCullDist,
      entry,
      Infinity
    );

    return { hut, gy, entry };
  }

  function spawnBrickPillarGate(id, label, gx, gz, gRot, sc = 1.0, { initiallyOpen = true } = {}) {
    const gy = getTerrainElevation(gx, gz);
    const grp = new THREE.Group();
    grp.position.set(gx, gy, gz);
    grp.rotation.y = gRot;
    grp.scale.setScalar(sc);

    let leftPivot = null;
    let rightPivot = null;

    if (customBlenderProtos.congNgoKhung && customBlenderProtos.canhCongGo) {
      grp.add(customBlenderProtos.congNgoKhung.clone(true));

      // Real independently hinged double wooden slatted leaves swinging INWARD into the courtyard (`-Z` local)!
      leftPivot = new THREE.Group();
      leftPivot.name = `${id}_LeftLeafPivot`;
      leftPivot.position.set(-1.22, 0.06, -0.18);
      leftPivot.add(customBlenderProtos.canhCongGo.clone(true));
      grp.add(leftPivot);

      rightPivot = new THREE.Group();
      rightPivot.name = `${id}_RightLeafPivot`;
      rightPivot.position.set(1.22, 0.06, -0.18);
      const rLeaf = customBlenderProtos.canhCongGo.clone(true);
      rLeaf.scale.x = -1;
      rightPivot.add(rLeaf);
      grp.add(rightPivot);
    } else if (customBlenderProtos.congNgo) {
      grp.add(customBlenderProtos.congNgo.clone(true));
    } else {
      for (const sx of [-1.65, 1.65]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.56, 3.25, 0.56), mats.redBrickWallMat);
        col.position.set(sx, 1.62, 0);
        col.castShadow = true;
        grp.add(col);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.24, 0.74), mats.bluestoneMat);
        cap.position.set(sx, 3.36, 0);
        grp.add(cap);
        const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), mats.bluestoneMat);
        lotus.position.set(sx, 3.66, 0);
        grp.add(lotus);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.62, 0.36), mats.redBrickWallMat);
        wing.position.set(sx + Math.sign(sx) * 0.92, 0.81, 0);
        wing.castShadow = true;
        grp.add(wing);
      }
    }
    addContactAoDecal(grp, 6.8, 2.2, 0.015, 0.44);
    root.add(grp);
    let registeredDoor = null;
    let gateDoorCollider = null;
    registry.withOwner(id, () => {
      addLocalFootprint(registry, gx, gz, gRot, 0, 0, 6.6, 1.2, 'gate', sc);
      addLocalWallCollider(registry, gx, gz, gRot, -2.22, 0, 1.8, 0.52, sc);
      addLocalWallCollider(registry, gx, gz, gRot, 2.22, 0, 1.8, 0.52, sc);

      if (leftPivot && rightPivot) {
        const wCenter = localToWorld(gx, gz, gRot, 0, -0.14, sc);
        gateDoorCollider = registry.addOrientedBoxCollider(
          wCenter.x,
          wCenter.z,
          2.44 * sc,
          0.34 * sc,
          gRot,
          !initiallyOpen
        );
        registeredDoor = registry.addDoor({
          id: `door:${id}`,
          pivot: leftPivot,
          pivot2: rightPivot,
          worldPos: new THREE.Vector3(gx, gy + 1.25, gz),
          colliderBox: gateDoorCollider,
          closedRotY: 0.05,
          openRotY: 1.32,
          closedRotY2: -0.05,
          openRotY2: -1.32,
          initiallyOpen,
          labelOpen: `Mở ${label} (Cánh gỗ chấn song)`,
          labelClose: `Khép ${label}`,
        });
      }
    });
    const gateEntry = registry.registerEditableEntity({
      id,
      label,
      category: 'KienTruc',
      object3D: grp,
      worldX: gx,
      worldY: gy,
      worldZ: gz,
      rotY: gRot,
      scale: sc,
      autoGround: true,
      yOffset: 0.0,
      prefabType: leftPivot && rightPivot ? 'cong-go-2-canh' : 'cong-tru-gach',
      onTransform(ent) {
        if (registeredDoor) {
          registeredDoor.pos.set(ent.x, ent.deleted ? -999 : ent.y + 1.25 * ent.scale, ent.z);
          if (gateDoorCollider && !ent.deleted) {
            gateDoorCollider.enabled = !registeredDoor.isOpen;
          }
        }
      },
    });
    registerShadowLodGroup(
      grp,
      gx,
      gz,
      PERF_LOD_CONFIG.shadowCastMaxDist,
      PERF_LOD_CONFIG.mediumArchMaxDist || 58.0,
      gateEntry,
      130.0
    );
    return gateEntry;
  }

  function spawnBambooFenceRun(id, label, points) {
    if (!points || points.length < 2 || !customBlenderProtos.hangRaoTre) return null;
    const mid = points[Math.floor(points.length / 2)];
    const midY = getTerrainElevation(mid[0], mid[1]);
    const grp = new THREE.Group();
    grp.name = `BambooFence_${id}`;
    grp.position.set(mid[0], midY, mid[1]);
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, z0] = points[i];
      const [x1, z1] = points[i + 1];
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      const count = Math.max(1, Math.round(segLen / 2.95));
      const yaw = -Math.atan2(z1 - z0, x1 - x0);
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const px = x0 + (x1 - x0) * t;
        const pz = z0 + (z1 - z0) * t;
        const py = getTerrainElevation(px, pz) - 0.03;
        const panel = customBlenderProtos.hangRaoTre.clone(true);
        panel.position.set(px - mid[0], py - midY, pz - mid[1]);
        panel.rotation.y = yaw;
        panel.scale.set((segLen / count) / 3.0, 1.0, 1.0);
        grp.add(panel);
      }
    }
    root.add(grp);
    registry.withOwner(id, () => {
      for (let i = 0; i < points.length - 1; i++) {
        const [x0, z0] = points[i];
        const [x1, z1] = points[i + 1];
        const mx = (x0 + x1) * 0.5;
        const mz = (z0 + z1) * 0.5;
        const len = Math.hypot(x1 - x0, z1 - z0);
        const rot = -Math.atan2(z1 - z0, x1 - x0);
        registry.addOrientedBoxCollider(mx, mz, len, 0.24, rot);
      }
    });
    const fenceEntry = registry.registerEditableEntity({
      id,
      label,
      category: 'CanhQuan',
      object3D: grp,
      worldX: mid[0],
      worldY: midY,
      worldZ: mid[1],
      rotY: 0,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
      prefabType: 'rao-tre-don',
    });
    registerShadowLodGroup(grp, mid[0], mid[1], 14.0, 52.0, fenceEntry, 130.0);
    return fenceEntry;
  }

  function spawnLivedInProp(id, label, protoKey, x, z, rotY = 0, sc = 1.0, { dampSplash = false, aoSize = 1.1 } = {}) {
    const proto = customBlenderProtos[protoKey];
    if (!proto) return null;
    const gy = registry.getSurfaceElevation(x, z, getTerrainElevation(x, z));
    const grp = new THREE.Group();
    grp.position.set(x, gy, z);
    grp.rotation.y = rotY;
    grp.scale.setScalar(sc);
    grp.add(proto.clone(true));
    if (dampSplash) {
      addDampSplashDecal(grp, aoSize * 1.15, aoSize * 1.15, 0.016, 0.58);
    } else {
      addContactAoDecal(grp, aoSize, aoSize, 0.014, 0.36);
    }
    root.add(grp);
    const propPrefabMap = {
      chumNuocGaoDua: 'chum-nuoc-gao-dua',
      niaRoChoiRom: 'nia-ro-choi-rom',
      boCuiBep: 'bo-cui-bep',
      chongTre: 'chong-tre-hien',
    };
    registry.withOwner(id, () => {
      if (protoKey === 'chongTre') {
        registry.addOrientedBoxCollider(x, z, 1.44 * sc, 0.64 * sc, rotY);
      } else if (protoKey === 'chumNuocGaoDua') {
        registry.addCircleCollider(x, z, 0.42 * sc);
      } else if (protoKey === 'boCuiBep') {
        registry.addOrientedBoxCollider(x, z, 0.92 * sc, 0.54 * sc, rotY);
      }
    });
    const propEntry = registry.registerEditableEntity({
      id,
      label,
      category: 'CanhQuan',
      object3D: grp,
      worldX: x,
      worldY: gy,
      worldZ: z,
      rotY,
      scale: sc,
      autoGround: true,
      yOffset: gy - getTerrainElevation(x, z),
      prefabType: propPrefabMap[protoKey] || null,
    });
    registerShadowLodGroup(grp, x, z, 12.0, PERF_LOD_CONFIG.smallPropMaxDist || 42.0, propEntry, 50.0);
    return propEntry;
  }

  function spawnScrollScreen(id, label, sx, sz, sRot, sc = 1.0) {
    const sy = getTerrainElevation(sx, sz);
    const grp = new THREE.Group();
    grp.position.set(sx, sy, sz);
    grp.rotation.y = sRot;
    grp.scale.setScalar(sc);
    if (customBlenderProtos.binhPhongDa) {
      grp.add(customBlenderProtos.binhPhongDa.clone(true));
    } else {
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.1, 0.42), mats.redBrickWallMat);
      m.position.y = 1.05;
      m.castShadow = true;
      grp.add(m);
    }
    addContactAoDecal(grp, 3.8, 1.4, 0.016, 0.42);
    root.add(grp);
    registry.withOwner(id, () => {
      addLocalFootprint(registry, sx, sz, sRot, 0, 0, 3.4, 1.0, 'screen', sc);
      addLocalWallCollider(registry, sx, sz, sRot, 0, 0, 3.1, 0.62, sc);
    });
    const scrEntry = registry.registerEditableEntity({
      id,
      label,
      category: 'KienTruc',
      object3D: grp,
      worldX: sx,
      worldY: sy,
      worldZ: sz,
      rotY: sRot,
      scale: sc,
      autoGround: true,
      yOffset: 0.0,
      prefabType: 'binh-phong-da',
    });
    registerShadowLodGroup(grp, sx, sz, 16.0, 54.0, scrEntry, 130.0);
    return scrEntry;
  }

  function spawnRainwaterCistern(id, label, cx, cz, cRot = 0, sc = 1.0) {
    const cy = getTerrainElevation(cx, cz);
    const grp = new THREE.Group();
    grp.position.set(cx, cy, cz);
    grp.rotation.y = cRot;
    grp.scale.setScalar(sc);
    if (customBlenderProtos.beNuocMua) {
      grp.add(customBlenderProtos.beNuocMua.clone(true));
    } else {
      const tank = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.08, 1.15), mats.redBrickWallMat);
      tank.position.y = 0.54;
      tank.castShadow = true;
      grp.add(tank);
    }
    addContactAoDecal(grp, 2.3, 1.8, 0.016, 0.42);
    root.add(grp);
    registry.withOwner(id, () => {
      addLocalFootprint(registry, cx, cz, cRot, 0, 0, 2.0, 1.5, 'cistern', sc);
      addLocalWallCollider(registry, cx, cz, cRot, 0, 0, 1.72, 1.24, sc);
    });
    const cisEntry = registry.registerEditableEntity({
      id,
      label,
      category: 'CanhQuan',
      object3D: grp,
      worldX: cx,
      worldY: cy,
      worldZ: cz,
      rotY: cRot,
      scale: sc,
      autoGround: true,
      yOffset: 0.0,
      prefabType: 'be-nuoc-mua',
    });
    registerShadowLodGroup(grp, cx, cz, 15.0, 52.0, cisEntry, 90.0);
    return cisEntry;
  }

  function spawnGourdTrellis(id, label, tx, tz, tRot = 0, sc = 1.0) {
    const ty = getTerrainElevation(tx, tz);
    const grp = new THREE.Group();
    grp.position.set(tx, ty, tz);
    grp.rotation.y = tRot;
    grp.scale.setScalar(sc);
    if (customBlenderProtos.gianBauTre) {
      grp.add(customBlenderProtos.gianBauTre.clone(true));
    } else {
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 2.1), greenBambooMat);
      top.position.y = 2.1;
      grp.add(top);
    }
    addContactAoDecal(grp, 3.6, 2.6, 0.014, 0.32);
    root.add(grp);
    registry.withOwner(id, () => {
      addLocalFootprint(registry, tx, tz, tRot, 0, 0, 3.4, 2.4, 'trellis', sc);
    });
    const trelEntry = registry.registerEditableEntity({
      id,
      label,
      category: 'CayCoi',
      object3D: grp,
      worldX: tx,
      worldY: ty,
      worldZ: tz,
      rotY: tRot,
      scale: sc,
      autoGround: true,
      yOffset: 0.0,
      prefabType: 'gian-bau-tre',
    });
    registerShadowLodGroup(grp, tx, tz, 14.0, 52.0, trelEntry, 130.0);
    return trelEntry;
  }

  /**
   * Builds a terrain-following weathered ivory-lime brick wall ribbon with sealed corners,
   * buried footing (`-0.16m`), vertical height vertex-color encoding (for moss foot & drip streaks),
   * and a continuous sloped terracotta coping ridge.
   */
  function buildTerrainFollowingWallRibbon(
    id,
    label,
    points,
    {
      height = 1.26,
      thickness = 0.32,
      wallMat = mats.limePlasterWallMat || mats.plasterWallMat,
      copingMat = mats.roofTileMat,
      registerCollider = true,
    } = {}
  ) {
    if (!points || points.length < 2) return null;
    // Subdivide each straight run every ~1.25m so wall bottom hugs terrain slope seamlessly
    const sampled = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, z0] = points[i];
      const [x1, z1] = points[i + 1];
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(1, Math.ceil(segLen / 1.25));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        sampled.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
      }
    }
    sampled.push(points[points.length - 1]);

    // Compute mitered perpendicular offset at every vertex so corners close with zero gaps!
    const halfT = thickness * 0.5;
    const leftPts = [];
    const rightPts = [];
    const dists = [];
    let accDist = 0;

    for (let i = 0; i < sampled.length; i++) {
      const [cx, cz] = sampled[i];
      if (i > 0) {
        accDist += Math.hypot(cx - sampled[i - 1][0], cz - sampled[i - 1][1]);
      }
      dists.push(accDist);

      let nx = 0;
      let nz = 0;
      if (i > 0) {
        const dx = cx - sampled[i - 1][0];
        const dz = cz - sampled[i - 1][1];
        const l = Math.hypot(dx, dz) || 1;
        nx += -dz / l;
        nz += dx / l;
      }
      if (i < sampled.length - 1) {
        const dx = sampled[i + 1][0] - cx;
        const dz = sampled[i + 1][1] - cz;
        const l = Math.hypot(dx, dz) || 1;
        nx += -dz / l;
        nz += dx / l;
      }
      const nLen = Math.hypot(nx, nz) || 1;
      nx /= nLen;
      nz /= nLen;
      // Clamp miter expansion on sharp corners
      let miterScale = 1.0;
      if (i > 0 && i < sampled.length - 1) {
        const dx = sampled[i + 1][0] - cx;
        const dz = sampled[i + 1][1] - cz;
        const l = Math.hypot(dx, dz) || 1;
        const n2x = -dz / l;
        const n2z = dx / l;
        const dot = Math.max(0.45, nx * n2x + nz * n2z);
        miterScale = Math.min(1.55, 1.0 / dot);
      }

      const gy = getTerrainElevation(cx, cz);
      leftPts.push({ x: cx + nx * halfT * miterScale, z: cz + nz * halfT * miterScale, y: gy });
      rightPts.push({ x: cx - nx * halfT * miterScale, z: cz - nz * halfT * miterScale, y: gy });
    }

    const positions = [];
    const uvs = [];
    const colors = [];
    const indices = [];

    const pushQuad = (a, b, c, d, ua, va, ub, vb, ca, cb, cc, cd) => {
      const base = positions.length / 3;
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      uvs.push(ua, va, ub, va, ub, vb, ua, vb);
      colors.push(ca, ca, ca, cb, cb, cb, cc, cc, cc, cd, cd, cd);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    const footEmbed = -0.16;
    for (let i = 0; i < sampled.length - 1; i++) {
      const l0 = leftPts[i];
      const l1 = leftPts[i + 1];
      const r0 = rightPts[i];
      const r1 = rightPts[i + 1];
      const u0 = dists[i] / 2.2;
      const u1 = dists[i + 1] / 2.2;
      const vTop = height / 2.2;

      // Left face
      pushQuad(
        [l0.x, l0.y + footEmbed, l0.z],
        [l1.x, l1.y + footEmbed, l1.z],
        [l1.x, l1.y + height, l1.z],
        [l0.x, l0.y + height, l0.z],
        u0, 0, u1, vTop, 0.0, 0.0, 1.0, 1.0
      );
      // Right face
      pushQuad(
        [r1.x, r1.y + footEmbed, r1.z],
        [r0.x, r0.y + footEmbed, r0.z],
        [r0.x, r0.y + height, r0.z],
        [r1.x, r1.y + height, r1.z],
        u1, 0, u0, vTop, 0.0, 0.0, 1.0, 1.0
      );
      // Top cap under coping
      pushQuad(
        [l0.x, l0.y + height, l0.z],
        [l1.x, l1.y + height, l1.z],
        [r1.x, r1.y + height, r1.z],
        [r0.x, r0.y + height, r0.z],
        u0, 0, u1, 0.25, 0.95, 0.95, 0.95, 0.95
      );
    }
    // End caps so wall ends never look hollow
    const fL = leftPts[0];
    const fR = rightPts[0];
    pushQuad(
      [fR.x, fR.y + footEmbed, fR.z],
      [fL.x, fL.y + footEmbed, fL.z],
      [fL.x, fL.y + height, fL.z],
      [fR.x, fR.y + height, fR.z],
      0, 0, 0.2, height / 2.2, 0.0, 0.0, 1.0, 1.0
    );
    const eL = leftPts[sampled.length - 1];
    const eR = rightPts[sampled.length - 1];
    pushQuad(
      [eL.x, eL.y + footEmbed, eL.z],
      [eR.x, eR.y + footEmbed, eR.z],
      [eR.x, eR.y + height, eR.z],
      [eL.x, eL.y + height, eL.z],
      0, 0, 0.2, height / 2.2, 0.0, 0.0, 1.0, 1.0
    );

    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    wallGeo.setAttribute('uv1', new THREE.Float32BufferAttribute(uvs, 2));
    wallGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    wallGeo.setIndex(indices);
    wallGeo.computeVertexNormals();

    const grp = new THREE.Group();
    grp.name = `WallRibbon_${id}`;
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    grp.add(wallMesh);

    // Sloped terracotta tile coping ridge overhanging 0.06m on both sides (classic Bắc Bộ wall top!)
    const cPos = [];
    const cUv = [];
    const cIdx = [];
    const overhang = 1.38;
    const ridgeH = 0.095;
    for (let i = 0; i < sampled.length - 1; i++) {
      const [x0, z0] = sampled[i];
      const [x1, z1] = sampled[i + 1];
      const l0 = leftPts[i];
      const l1 = leftPts[i + 1];
      const r0 = rightPts[i];
      const r1 = rightPts[i + 1];
      const cl0x = x0 + (l0.x - x0) * overhang;
      const cl0z = z0 + (l0.z - z0) * overhang;
      const cl1x = x1 + (l1.x - x1) * overhang;
      const cl1z = z1 + (l1.z - z1) * overhang;
      const cr0x = x0 + (r0.x - x0) * overhang;
      const cr0z = z0 + (r0.z - z0) * overhang;
      const cr1x = x1 + (r1.x - x1) * overhang;
      const cr1z = z1 + (r1.z - z1) * overhang;
      const y0 = l0.y + height;
      const y1 = l1.y + height;
      const u0 = dists[i] / 1.4;
      const u1 = dists[i + 1] / 1.4;

      const b = cPos.length / 3;
      // Left sloped coping
      cPos.push(
        cl0x, y0 - 0.02, cl0z,
        cl1x, y1 - 0.02, cl1z,
        x1, y1 + ridgeH, z1,
        x0, y0 + ridgeH, z0
      );
      cUv.push(u0, 0, u1, 0, u1, 0.4, u0, 0.4);
      cIdx.push(b, b + 1, b + 2, b, b + 2, b + 3);

      // Right sloped coping
      const b2 = cPos.length / 3;
      cPos.push(
        x0, y0 + ridgeH, z0,
        x1, y1 + ridgeH, z1,
        cr1x, y1 - 0.02, cr1z,
        cr0x, y0 - 0.02, cr0z
      );
      cUv.push(u0, 0.4, u1, 0.4, u1, 0.8, u0, 0.8);
      cIdx.push(b2, b2 + 1, b2 + 2, b2, b2 + 2, b2 + 3);
    }
    const copGeo = new THREE.BufferGeometry();
    copGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
    copGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUv, 2));
    copGeo.setAttribute('uv1', new THREE.Float32BufferAttribute(cUv, 2));
    copGeo.setIndex(cIdx);
    copGeo.computeVertexNormals();
    const midPt = sampled[Math.floor(sampled.length / 2)];
    const midY = getTerrainElevation(midPt[0], midPt[1]);
    wallGeo.translate(-midPt[0], -midY, -midPt[1]);
    copGeo.translate(-midPt[0], -midY, -midPt[1]);
    grp.position.set(midPt[0], midY, midPt[1]);

    const copMesh = new THREE.Mesh(copGeo, copingMat);
    copMesh.castShadow = true;
    copMesh.receiveShadow = true;
    grp.add(copMesh);

    root.add(grp);

    // Add accurate per-segment colliders along original polyline corners
    if (registerCollider) {
      registry.withOwner(id, () => {
        for (let i = 0; i < points.length - 1; i++) {
          const [x0, z0] = points[i];
          const [x1, z1] = points[i + 1];
          const mx = (x0 + x1) * 0.5;
          const mz = (z0 + z1) * 0.5;
          const len = Math.hypot(x1 - x0, z1 - z0);
          const rot = -Math.atan2(z1 - z0, x1 - x0);
          registry.addOrientedBoxCollider(mx, mz, len, thickness + 0.08, rot);
        }
      });
    }

    const wallEntry = registry.registerEditableEntity({
      id,
      label,
      category: 'CanhQuan',
      object3D: grp,
      worldX: midPt[0],
      worldY: midY,
      worldZ: midPt[1],
      rotY: 0,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
      prefabType: height < 1.32 ? 'tuong-voi-thap' : 'tuong-voi-bac-bo',
    });
    registerShadowLodGroup(
      grp,
      midPt[0],
      midPt[1],
      16.0,
      44.0,
      wallEntry,
      height < 1.6 ? 130.0 : Infinity
    );
    return wallEntry;
  }

  function spawnSingleArecaPalm(id, label, ax, az, aRot = 0, sc = 1.0, variantIdx = 0) {
    const ay = getTerrainElevation(ax, az);
    const grp = new THREE.Group();
    grp.position.set(ax, ay - 0.03, az);
    grp.rotation.y = aRot;
    grp.scale.setScalar(sc);
    const variantKeys = ['cayCauA', 'cayCauB', 'cayCauC'];
    const variantPrefabs = ['cay-cau-don-a', 'cay-cau-don-b', 'cay-cau-don-c'];
    const vIdx = ((variantIdx % 3) + 3) % 3;
    const proto = customBlenderProtos[variantKeys[vIdx]] || customBlenderProtos.cayCau;
    if (proto) {
      grp.add(proto.clone(true));
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, 6.4, 8), greenBambooMat);
      trunk.position.y = 3.2;
      grp.add(trunk);
    }
    grp.add(createArecaRootCollarMesh(0.24));
    addContactAoDecal(grp, 1.45, 1.45, 0.035, 0.52);
    root.add(grp);
    registry.withOwner(id, () => {
      registry.addCircleCollider(ax, az, 0.19 * sc);
    });
    const arecaEntry = registry.registerEditableEntity({
      id,
      label,
      category: 'CayCoi',
      object3D: grp,
      worldX: ax,
      worldY: ay - 0.03,
      worldZ: az,
      rotY: aRot,
      scale: sc,
      autoGround: true,
      yOffset: -0.03,
      prefabType: variantPrefabs[vIdx],
    });
    registerShadowLodGroup(grp, ax, az, 18.0, 66.0, arecaEntry, Infinity);
    return arecaEntry;
  }

  function spawnArecaPalmCluster(id, label, ax, az, aRot = 0, sc = 1.0) {
    const ay = getTerrainElevation(ax, az);
    const grp = new THREE.Group();
    grp.position.set(ax, ay, az);
    grp.rotation.y = aRot;
    grp.scale.setScalar(sc);
    if (customBlenderProtos.cayCau) {
      grp.add(customBlenderProtos.cayCau.clone(true));
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 6.2, 8), greenBambooMat);
      trunk.position.y = 3.1;
      grp.add(trunk);
    }
    grp.add(createArecaRootCollarMesh(0.32));
    addContactAoDecal(grp, 1.95, 1.95, 0.016, 0.52);
    root.add(grp);
    registry.withOwner(id, () => {
      registry.addCircleCollider(ax, az, 0.28 * sc);
    });
    const clusterEntry = registry.registerEditableEntity({
      id,
      label,
      category: 'CayCoi',
      object3D: grp,
      worldX: ax,
      worldY: ay,
      worldZ: az,
      rotY: aRot,
      scale: sc,
      autoGround: true,
      yOffset: 0.0,
      prefabType: 'cay-cau-trau',
    });
    registerShadowLodGroup(grp, ax, az, 18.0, 66.0, clusterEntry, Infinity);
    return clusterEntry;
  }

  function populateMarketStallWares(stallGrp, variantIdx = 0) {
    const mode = ((variantIdx % 6) + 6) % 6;
    const waresGrp = new THREE.Group();
    waresGrp.name = 'MarketWaresLOD';
    stallGrp.add(waresGrp);
    marketWaresGroups.push({ grp: waresGrp, parent: stallGrp });

    const addProto = (protoKey, px, py, pz, ry = 0, sc = 1.0) => {
      whenProtoReady(protoKey, (p) => {
        const c = p.clone(true);
        c.position.set(px, py, pz);
        c.rotation.y = ry;
        if (sc !== 1.0) c.scale.multiplyScalar(sc);
        waresGrp.add(c);
      });
    };

    // Ghế đẩu gỗ quét 3D thật đặt sau phản hàng
    addProto(mode % 2 === 0 ? 'stool' : 'foldingStool', -0.68, 0.0, -0.62, 0.35, 1.0);
    // Thúng mây tre đan để chân phản
    addProto(mode % 2 === 0 ? 'marketBasket' : 'deepBasket', 1.15, 0.0, 0.42, 0.8, 1.02);

    if (mode === 0) {
      // Hàng nông sản củ quả quê: mẹt mây đan + khoai lang, gừng tươi, hành khô & nải chuối chín
      addProto('marketTray', -0.86, 0.54, 0.12, 0.2, 1.05);
      addProto('sweetPotato', -0.86, 0.59, 0.12, 0.4, 1.45);
      addProto('marketTray', 0.0, 0.54, 0.14, 1.3, 1.05);
      addProto('onion', -0.1, 0.59, 0.14, 0.9, 1.25);
      addProto('gingerRoot', 0.12, 0.58, 0.14, 0.4, 1.1);
      addProto('marketTray', 0.86, 0.54, 0.1, 2.4, 1.05);
      addProto('bananas', 0.86, 0.58, 0.1, 0.5, 1.25);
    } else if (mode === 1) {
      // Hàng lương thực thúng mây đan sâu lòng & bát gỗ đong gạo
      addProto('deepBasket', -0.85, 0.54, 0.1, 0.3, 1.12);
      addProto('marketBasket', 0.0, 0.54, 0.12, 1.6, 1.3);
      addProto('deepBasket', 0.85, 0.54, 0.1, 2.5, 1.08);
      addProto('woodBowl', -0.38, 0.54, 0.28, 0.7, 0.95);
    } else if (mode === 2) {
      // Quán nước chè xanh & bộ ấm chén sứ cổ + nải chuối chín + băng ghế gỗ khách ngồi
      addProto('teaSet', -0.38, 0.54, 0.12, 0.25, 1.05);
      addProto('carvedPlate', 0.32, 0.54, 0.1, 0.2, 1.2);
      addProto('bananas', 0.32, 0.58, 0.1, 0.8, 1.15);
      addProto('lime', 0.72, 0.55, 0.16, 1.1, 1.1);
      addProto('woodBench', 0.0, 0.0, 0.96, 0.0, 0.85);
    } else if (mode === 3) {
      // Hàng tương Bần, rượu nếp quê & bình gốm sành quét 3D thật
      addProto('soyJar', -0.88, 0.54, 0.1, 0.2, 0.95);
      addProto('soyJar', -0.32, 0.54, 0.12, 1.4, 1.12);
      addProto('wineJug', 0.28, 0.54, 0.1, 0.8, 1.15);
      addProto('celadonVase', 0.84, 0.54, 0.12, 2.1, 0.85);
    } else if (mode === 4) {
      // Hàng đồ đan mây tre & ấm chén gốm thủ công
      addProto('marketTray', -0.78, 0.54, 0.12, 0.5, 1.15);
      addProto('deepBasket', -0.12, 0.54, 0.12, 1.7, 1.15);
      addProto('teaSet', 0.58, 0.54, 0.12, -0.4, 0.98);
      addProto('woodBowl', 0.98, 0.54, 0.16, 2.1, 1.0);
    } else {
      // Hàng trái cây mùa hạ Bắc Bộ: vải thiều chín đỏ, chuối chín, lê quê & chanh tươi
      addProto('marketTray', -0.84, 0.54, 0.12, 0.6, 1.1);
      addProto('bananas', -0.84, 0.58, 0.12, 1.1, 1.3);
      addProto('carvedPlate', 0.0, 0.54, 0.14, 0.2, 1.35);
      addProto('lychee', -0.06, 0.58, 0.14, 1.7, 1.4);
      addProto('lime', 0.18, 0.57, 0.18, 0.4, 1.15);
      addProto('marketTray', 0.84, 0.54, 0.1, 2.2, 1.1);
      addProto('asianPears', 0.84, 0.59, 0.1, 0.4, 1.35);
    }
  }

  function spawnHaystack(id, label, hx, hz, sc = 1.05, clueSpec = null) {
    const hy = getTerrainElevation(hx, hz);
    const hs = createGoldenHaystack(goldenStrawMat, dryBambooMat, sc, customBlenderProtos.cayRom);
    addContactAoDecal(hs, 3.4, 3.4, 0.015, 0.44);
    hs.position.set(hx, hy, hz);
    root.add(hs);
    registry.withOwner(id, () => {
      registry.addCircleCollider(hx, hz, 1.55 * sc);
      registry.addFootprintBox(hx, hz, 3.8 * sc, 3.8 * sc, 'haystack');
      if (clueSpec) {
        placeClue(new THREE.Vector3(hx + 1.6, hy + 0.85, hz + 1.2), clueSpec);
      }
    });
    const hsEntry = registry.registerEditableEntity({
      id,
      label,
      category: 'CanhQuan',
      object3D: hs,
      worldX: hx,
      worldY: hy,
      worldZ: hz,
      rotY: 0,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
      prefabType: 'dong-rom',
    });
    registerShadowLodGroup(hs, hx, hz, 18.0, 44.0, hsEntry, 90.0);
    return hsEntry;
  }

  // =========================================================================
  // 1. KHU I — CỔNG LÀNG CÂY ĐA CỔ, 4 BẾN SÔNG CHÂU GIANG & 14 ĐÒ NAN DẬP DỀNH
  // =========================================================================
  const riverBoats = [];
  {
    // Cổng Làng Gạch Cổ & Cây Đa Trăm Tuổi (`cong_lang_cay_da_co.glb`) đặt đúng tim trục `westMainBrickRoad`!
    const gx = 14.76;
    const gz = 57.2;
    const gRot = 0.627; // Căn chuẩn vuông góc trục `westMainBrickRoad` (`[12.98, 54.74] -> [18.07, 61.77]`)
    const gScale = 1.22;
    const gy = getTerrainElevation(gx, gz);
    const gate = new THREE.Group();
    gate.name = 'Cong_Lang_Cay_Da_Co_Blender3D';
    gate.position.set(gx, gy + 0.02, gz);
    gate.rotation.y = gRot;
    gate.scale.setScalar(gScale);
    root.add(gate);

    if (heroLandmarkScenes.congLang) {
      const gateModel = heroLandmarkScenes.congLang.clone(true);
      // Remove anachronistic modern chrome/orange-tire bicycle sub-meshes for strict 1900-1920 historical consistency
      gateModel.traverse((node) => {
        if (node.name && /ChanBun|CromSang|KhungXe|LopXe|YenDa/i.test(node.name)) {
          node.visible = false;
        }
      });
      gate.add(gateModel);
    }

    registry.withOwner('arch:cong-lang', () => {
      addLocalFootprint(registry, gx, gz, gRot, -0.5, 0, 9.2, 4.8, 'cong-lang', gScale);
      addLocalWallCollider(registry, gx, gz, gRot, -2.75, 0.35, 2.05, 2.40, gScale);
      addLocalWallCollider(registry, gx, gz, gRot, 2.58, 0.0, 1.65, 1.90, gScale);
    });
    gate.add(createVietnameseOilLamp(mats, registry, new THREE.Vector3(0, 3.22, 0), 2.4, 15));
    registry.registerEditableEntity({
      id: 'arch:cong-lang',
      label: 'Cổng Làng Cổ & Cây Đa 300 Năm (Khu I)',
      category: 'KienTruc',
      object3D: gate,
      worldX: gx,
      worldY: gy + 0.02,
      worldZ: gz,
      rotY: gRot,
      scale: gScale,
      autoGround: true,
      yOffset: 0.02,
      prefabType: 'cong-lang',
    });

    // Hai đoạn tường gạch trát vôi trắng ngà nối khít hai bên trụ Cổng Làng (đọc từ VILLAGE_ENTRANCE_CONFIG)
    buildTerrainFollowingWallRibbon(
      VILLAGE_ENTRANCE_CONFIG.leftLimeWall.id,
      VILLAGE_ENTRANCE_CONFIG.leftLimeWall.label,
      VILLAGE_ENTRANCE_CONFIG.leftLimeWall.points,
      {
        height: VILLAGE_ENTRANCE_CONFIG.leftLimeWall.height,
        thickness: VILLAGE_ENTRANCE_CONFIG.leftLimeWall.thickness,
      }
    );
    buildTerrainFollowingWallRibbon(
      VILLAGE_ENTRANCE_CONFIG.rightLimeWall.id,
      VILLAGE_ENTRANCE_CONFIG.rightLimeWall.label,
      VILLAGE_ENTRANCE_CONFIG.rightLimeWall.points,
      {
        height: VILLAGE_ENTRANCE_CONFIG.rightLimeWall.height,
        thickness: VILLAGE_ENTRANCE_CONFIG.rightLimeWall.thickness,
      }
    );
    // Hàng rào tre mộc dọc bờ vườn đường vào làng (đối lập chất liệu với tường vôi Cổng Làng!)
    spawnBambooFenceRun(
      VILLAGE_ENTRANCE_CONFIG.roadsideBambooFence.id,
      VILLAGE_ENTRANCE_CONFIG.roadsideBambooFence.label,
      VILLAGE_ENTRANCE_CONFIG.roadsideBambooFence.points
    );

    // Quán Nước Chè Xanh Đầu Làng Ngay Sau Cổng Làng (lùi thoáng khỏi tán rễ Cây Đa Cổng Làng để 0 chồng lấn!)
    {
      const qx = 24.4;
      const qz = 49.0;
      const qRot = -2.35;
      const qy = getTerrainElevation(qx, qz);
      const gateTeaStall = new THREE.Group();
      gateTeaStall.position.set(qx, qy, qz);
      gateTeaStall.rotation.y = qRot;
      addMarketStallStructure(gateTeaStall, 0.94, 0.96, 0.94, dryBambooMat);
      populateMarketStallWares(gateTeaStall, 2);
      gateTeaStall.add(
        createVietnameseOilLamp(mats, registry, new THREE.Vector3(-0.52, 0.55, 0.12), 2.1, 13)
      );
      addContactAoDecal(gateTeaStall, 4.8, 3.1, 0.014, 0.4);
      root.add(gateTeaStall);
      registry.withOwner('arch:quan-nuoc-dau-lang', () => {
        const bw = localToWorld(qx, qz, qRot, 0, 0.1, 1.0);
        registry.addBoxCollider3D({
          cx: bw.x,
          cz: bw.z,
          minY: qy - 0.1,
          maxY: qy + 0.54,
          sizeX: 2.7,
          sizeZ: 1.15,
          rotY: qRot,
          walkableTop: true,
        });
        addLocalFootprint(registry, qx, qz, qRot, 0, 0, 4.5, 2.8, 'market-stall');
      });
      const gateTeaEntry = registry.registerEditableEntity({
        id: 'arch:quan-nuoc-dau-lang',
        label: 'Quán Nước Chè Xanh Đầu Làng (Sau Cổng Đa)',
        category: 'CanhQuan',
        object3D: gateTeaStall,
        worldX: qx,
        worldY: qy,
        worldZ: qz,
        rotY: qRot,
        scale: 1.0,
        autoGround: true,
        yOffset: 0.0,
        prefabType: 'leu-cho',
      });
      registerShadowLodGroup(gateTeaStall, qx, qz, 0, 58.0, gateTeaEntry, 90.0);
    }

    // 3 Bến Đá Xanh Rêu Phong Neo Vững Vàng Ngay Mép Bờ Khô Bán Đảo (Bậc Đá Trên Cùng Khớp Khít Đầu Đường, Bậc Dưới Hạ Dần Xuống Mặt Sông!)
    const stoneDockSpecs = [
      { id: 'arch:ben-da-xom-ngheo', label: 'Bến Đá Dưới Xóm Nghèo', x: -40.8, z: 39.0, w: 4.4 },
      { id: 'arch:ben-da-trung-tam', label: 'Bến Đá Lớn Sông Châu Giang', x: -22.0, z: 48.5, w: 6.2 },
      { id: 'arch:ben-da-cong-lang', label: 'Bến Đá Chính Đầu Đường Gạch', x: 16.1, z: 64.5, w: 5.4, hasClue: true },
    ];
    for (const dSpec of stoneDockSpecs) {
      const { outwardYaw } = getNearestRiverTangentYaw(dSpec.x, dSpec.z);
      const dock = new THREE.Group();
      const bankY = Math.max(WATER_LEVEL_RIVER + 0.28, getTerrainElevation(dSpec.x, dSpec.z));
      const baseTopY = Math.min(WATER_LEVEL_RIVER + 0.56, bankY + 0.08);
      dock.position.set(dSpec.x, baseTopY, dSpec.z);
      dock.rotation.y = outwardYaw;
      if (customBlenderProtos.benDa) {
        const dockClone = customBlenderProtos.benDa.clone(true);
        dockClone.scale.set(dSpec.w / 4.76, 1.0, 1.18);
        dockClone.position.y = -0.18;
        dock.add(dockClone);
      } else {
        for (let s = 0; s < 7; s++) {
          const step = new THREE.Mesh(
            new THREE.BoxGeometry(dSpec.w, 0.24, 0.92),
            mats.bluestoneMat
          );
          step.position.set(0, -s * 0.11, s * 0.78);
          step.receiveShadow = true;
          step.castShadow = true;
          dock.add(step);
        }
      }
      root.add(dock);

      registry.withOwner(dSpec.id, () => {
        addLocalFootprint(registry, dSpec.x, dSpec.z, outwardYaw, 0, 2.0, dSpec.w + 1.8, 5.8, 'dock');
        addLocalFloorSlab(registry, dSpec.x, dSpec.z, outwardYaw, 0, 0.75, dSpec.w, 1.9, baseTopY + 0.12);
        addLocalFloorSlab(registry, dSpec.x, dSpec.z, outwardYaw, 0, 2.15, dSpec.w, 1.5, WATER_LEVEL_RIVER + 0.34);
        addLocalFloorSlab(registry, dSpec.x, dSpec.z, outwardYaw, 0, 3.45, dSpec.w, 1.5, WATER_LEVEL_RIVER + 0.18);
        if (dSpec.hasClue) {
          const cluePt = localToWorld(dSpec.x, dSpec.z, outwardYaw, -0.45, 0.95, 1.0);
          for (const gougeX of [-0.67, -0.22]) {
            const gouge = new THREE.Mesh(
              new THREE.BoxGeometry(0.045, 0.016, 0.72),
              forensicLacquerRedMat
            );
            gouge.position.set(gougeX, 0.13, 0.95);
            dock.add(gouge);
          }
        }
      });
      registry.registerEditableEntity({
        id: dSpec.id,
        label: dSpec.label,
        category: 'CanhQuan',
        object3D: dock,
        worldX: dSpec.x,
        worldY: baseTopY,
        worldZ: dSpec.z,
        rotY: outwardYaw,
        scale: 1.0,
        autoGround: false,
        yOffset: baseTopY,
      });
    }

    // Bến 4: Cầu Bến Gỗ Đò Ngang Dài Vươn Từ Mép Bờ Khô `[-4.4, 55.8]` Ra Mặt Nước Sông Châu Giang!
    {
      const px = -4.4;
      const pz = 55.8;
      const { outwardYaw } = getNearestRiverTangentYaw(px, pz);
      const pierY = Math.max(WATER_LEVEL_RIVER + 0.36, getTerrainElevation(px, pz) + 0.04);
      const woodPier = new THREE.Group();
      woodPier.position.set(px, pierY, pz);
      woodPier.rotation.y = outwardYaw;
      // Dầm dọc gỗ lim + 22 thanh ván gỗ ngang độc lập phủ PBR 2K `weathered_brown_planks`
      for (const beamX of [-0.72, 0.72]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 7.5), mats.ironwoodMat);
        stringer.position.set(beamX, -0.08, 3.4);
        woodPier.add(stringer);
      }
      for (let pIdx = 0; pIdx < 22; pIdx++) {
        const plank = new THREE.Mesh(
          scaleBoxUVsToMeters(new THREE.BoxGeometry(1.92, 0.065, 0.31), 1.4),
          mats.woodPlanksMat || dryBambooMat
        );
        plank.position.set(
          ((pIdx % 3) - 1) * 0.012,
          0.02,
          -0.12 + pIdx * 0.345
        );
        plank.rotation.y = ((pIdx % 2) - 0.5) * 0.014;
        plank.castShadow = true;
        plank.receiveShadow = true;
        woodPier.add(plank);
      }
      for (const postZ of [0.4, 2.8, 5.2, 7.0]) {
        for (const postX of [-0.82, 0.82]) {
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.075, 0.085, 2.05, 8),
            mats.ironwoodMat
          );
          post.position.set(postX, -0.58, postZ);
          post.castShadow = true;
          woodPier.add(post);
        }
      }
      root.add(woodPier);

      registry.withOwner('arch:cau-ben-go', () => {
        addLocalFootprint(registry, px, pz, outwardYaw, 0, 3.4, 2.5, 7.8, 'dock');
        addLocalFloorSlab(
          registry,
          px,
          pz,
          outwardYaw,
          0,
          3.4,
          1.95,
          7.7,
          pierY + 0.06
        );
      });
      registry.registerEditableEntity({
        id: 'arch:cau-ben-go',
        label: 'Cầu Bến Gỗ Đò Ngang Sông Châu Giang',
        category: 'CanhQuan',
        object3D: woodPier,
        worldX: px,
        worldY: pierY,
        worldZ: pz,
        rotY: outwardYaw,
        scale: 1.0,
        autoGround: false,
        yOffset: pierY,
      });
    }

    // 14 Đò Nan Neo Dọc Lòng Sông Châu Giang (Cách Mép Bến Đá Mới Thông Thoáng & Nằm Gọn Trong Biên Thung Lũng)!
    KHUNG_MAP_SKELETON.boats.forEach((_, idx) => {
      const boatId = `arch:do-nan-${idx}`;
      const { x: bx, z: bz } = getSampanSpawn(idx);
      const { flowYaw } = getNearestRiverTangentYaw(bx, bz);
      const boatY = WATER_LEVEL_RIVER + 0.05;
      const b = createSampanBoat(
        mats.ironwoodMat,
        marketThatchMat,
        0.96 + (idx % 3) * 0.06,
        mats.woodPlanksMat,
        customBlenderProtos.doNan
      );
      b.position.set(bx, boatY, bz);
      b.rotation.y = flowYaw + ((idx % 2 === 0 ? 1 : -1) * 0.12);
      root.add(b);

      const entry = registry.registerEditableEntity({
        id: boatId,
        label: `Đò Nan Sông Châu Giang #${idx + 1}`,
        category: 'CanhQuan',
        object3D: b,
        worldX: bx,
        worldY: boatY,
        worldZ: bz,
        rotY: b.rotation.y,
        scale: 1.0,
        autoGround: false,
        yOffset: boatY,
        prefabType: 'do-nan',
      });
      riverBoats.push({ mesh: b, baseY: boatY, phase: idx * 0.85, entry });
      registry.registerBoat({ id: boatId, mesh: b, entry, phase: idx * 0.85 });

      if (idx === 8) {
        // Thuyền Tam Bản #2 giấu bãi sậy (`(-9.8, 66.8)`) + Bãi bồi sậy nông nối bờ để lội bộ/tiếp cận khô ráo
        const scrapeMark = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.05, 0.48),
          forensicLacquerRedMat
        );
        scrapeMark.position.set(0.54, 0.34, 0.12);
        b.add(scrapeMark);

        const brassBtn = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.032, 0.014, 10),
          forensicBrassMat
        );
        brassBtn.position.set(0.18, 0.16, 0.62);
        b.add(brassBtn);

        const reedBankGrp = new THREE.Group();
        reedBankGrp.position.set(bx + 0.6, WATER_LEVEL_RIVER + 0.04, bz - 1.6);
        for (let ri = 0; ri < 7; ri++) {
          const stalk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.018, 0.026, 1.35 + (ri % 3) * 0.22, 5),
            greenBambooMat
          );
          stalk.position.set((ri - 3) * 0.34, 0.62, ((ri % 2) - 0.5) * 0.48);
          stalk.rotation.z = ((ri % 3) - 1) * 0.11;
          reedBankGrp.add(stalk);
        }
        root.add(reedBankGrp);

        registry.withOwner(boatId, () => {
          registry.addFloorSlab(bx + 0.4, bz - 2.0, 3.8, 5.2, WATER_LEVEL_RIVER + 0.12);
        });
      }
    });
  }

  // =========================================================================
  // 2. KHU II — DINH CƠ BÁ KIẾN & SÂN KHO PHÍA BẮC (`02_Nha_Ba_Kien` TRONG BLENDER)
  // Tọa độ chuẩn: Sân `(-36.5, -22.5)` xoay `+65°`, Cổng Tam Quan `(-23.72, -16.54)`
  // =========================================================================
  {
    const cx = -36.5;
    const cz = -22.5;
    const cRot = 65.0 * DEG2RAD;
    const baseElev = getTerrainElevation(cx, cz);

    const compound = new THREE.Group();
    compound.name = 'Khuon_Vien_Dinh_Co_Ba_Kien_Khung_Moi';
    compound.position.set(cx, baseElev, cz);
    compound.rotation.y = cRot;
    root.add(compound);

    const yardW = 31.0;
    const yardD = 29.0;

    registry.withOwner('arch:khuon-vien-ba-kien', () => {
      addLocalFootprint(registry, cx, cz, cRot, 0, 0, yardW + 3.0, yardD + 3.0, 'ba-kien');
      addLocalFloorSlab(registry, cx, cz, cRot, 0, 0, yardW, yardD, baseElev + 0.07);

      const yard = new THREE.Mesh(
        new THREE.BoxGeometry(yardW, 0.12, yardD),
        mats.courtyardBrickMat
      );
      yard.position.set(0, 0.02, 0);
      yard.receiveShadow = true;
      compound.add(yard);
      const compact = window.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches;
      const litter = createYardDetails(compact);
      breakables = createBreakableProps(compound, compact, registry);
      registerDetailPropLod(breakables.group, compound, compact ? 21 : 32, compact ? 24 : 38);
      compound.add(litter);
      registerDetailPropLod(litter, compound, compact ? 19 : 29, compact ? 23 : 38);

      // Tường hậu (`-Z` local) & 2 tường bên (`-X`, `+X` local)
      const backW = new THREE.Mesh(
        new THREE.BoxGeometry(yardW, 2.55, 0.44),
        mats.redBrickWallMat
      );
      backW.position.set(0, 1.28, -yardD * 0.5);
      backW.castShadow = true;
      compound.add(backW);
      addLocalWallCollider(registry, cx, cz, cRot, 0, -yardD * 0.5, yardW, 0.55);

      for (const sxSign of [-1, 1]) {
        const sideW = new THREE.Mesh(
          new THREE.BoxGeometry(0.44, 2.55, yardD),
          mats.redBrickWallMat
        );
        sideW.position.set(sxSign * yardW * 0.5, 1.28, 0);
        sideW.castShadow = true;
        compound.add(sideW);
        addLocalWallCollider(registry, cx, cz, cRot, sxSign * yardW * 0.5, 0, 0.55, yardD);
      }

      // Tường tiền phía Đông Nam (`+Z` local) chừa Cổng Tam Quan rộng 8.2m ở giữa
      const segW = (yardW - 8.4) * 0.5;
      for (const fxSign of [-1, 1]) {
        const fw = new THREE.Mesh(
          new THREE.BoxGeometry(segW, 2.55, 0.44),
          mats.redBrickWallMat
        );
        const lx = fxSign * (4.2 + segW * 0.5);
        fw.position.set(lx, 1.28, yardD * 0.5);
        fw.castShadow = true;
        compound.add(fw);
        addLocalWallCollider(registry, cx, cz, cRot, lx, yardD * 0.5, segW, 0.55);
      }

      // Cổng Tam Quan uy nghi đúng vị trí `(-23.72, -16.54)` (`local Z = +14.5`)
      const tamQuan = new THREE.Group();
      tamQuan.position.set(0, 0, yardD * 0.5);
      for (const gx of [-3.9, -1.95, 1.95, 3.9]) {
        addLocalWallCollider(registry, cx, cz, cRot, gx, yardD * 0.5, 0.92, 0.92);
      }
      if (customBlenderProtos.tamQuan) {
        tamQuan.add(customBlenderProtos.tamQuan.clone(true));
      } else {
        for (const gx of [-3.9, -1.95, 1.95, 3.9]) {
          const pH = Math.abs(gx) < 2.4 ? 5.15 : 3.9;
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.84, pH, 0.86), mats.redBrickWallMat);
          p.position.set(gx, pH * 0.5, 0);
          p.castShadow = true;
          tamQuan.add(p);
        }
        const tqMainRoof = createCurvedRoof(4.8, 2.2, 1.2, mats.roofTileMat, 0.6, 0.48);
        tqMainRoof.position.set(0, 5.05, 0);
        tamQuan.add(tqMainRoof);
        for (const sideX of [-2.95, 2.95]) {
          const sr = createCurvedRoof(2.05, 1.75, 0.78, mats.roofTileMat, 0.38, 0.3);
          sr.position.set(sideX, 3.88, 0);
          tamQuan.add(sr);
        }
      }
      const tqPlaque = new THREE.Mesh(
        new THREE.PlaneGeometry(2.8, 0.76),
        createCalligraphyPlaqueMaterial({
          lines: ['高 門 大 族'],
          subline: 'DINH CƠ BÁ KIẾN',
        })
      );
      tqPlaque.position.set(0, 4.32, 0.5);
      tamQuan.add(tqPlaque);
      tamQuan.add(
        createVietnameseOilLamp(mats, registry, new THREE.Vector3(-1.55, 3.35, 0.48), 2.6, 15)
      );
      compound.add(tamQuan);

      // Bể cá non bộ đá xanh & 6 chậu cây cảnh bonsai trong sân đúng vị trí `BK_Courtyard_Walls` & `BK_Bonsai`
      const basin = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 0.78, 2.6),
        mats.bluestoneMat
      );
      basin.position.set(-6.5, 0.42, 7.8);
      basin.castShadow = true;
      compound.add(basin);
      const basinWater = new THREE.Mesh(
        new THREE.PlaneGeometry(3.3, 2.1),
        mats.pondWaterMat
      );
      basinWater.rotation.x = -Math.PI * 0.5;
      basinWater.position.set(-6.5, 0.79, 7.8);
      compound.add(basinWater);
      addLocalWallCollider(registry, cx, cz, cRot, -6.5, 7.8, 3.9, 2.7);

      const crown = createCourtyardBonsai();
      for (const [bx, bz, idxB] of [
        [-7.5, 11.2, 0],
        [-4.2, 11.2, 1],
        [4.2, 11.2, 2],
        [7.5, 11.2, 3],
        [-5.2, 2.5, 4],
        [5.2, 2.5, 5],
      ]) {
        const pedestal = new THREE.Mesh(
          scaleBoxUVsToMeters(new THREE.BoxGeometry(0.68, 0.44, 0.68), 1.2),
          mats.bluestoneMat
        );
        pedestal.position.set(bx, 0.25, bz);
        pedestal.castShadow = true;
        compound.add(pedestal);
        breakables.plinths.push(pedestal.position);
        const center = localToWorld(cx, cz, cRot, bx, bz);
        registry.addCircleCollider(center.x, center.z, 0.4);
        whenProtoReady('bonsaiPot', (pPot) => {
          const potClone = pPot.clone(true);
          potClone.position.set(bx, 0.47, bz);
          potClone.scale.multiplyScalar(1.35);
          compound.add(potClone);
          const tree = crown.clone();
          tree.position.set(bx, 1.08, bz);
          tree.rotation.y = idxB * 1.15;
          compound.add(tree);
          registerDetailPropLod(potClone, compound, 28.0, 50.0);
          registerDetailPropLod(tree, compound, 28.0, 50.0);
        });
      }
    });
    registry.registerEditableEntity({
      id: 'arch:khuon-vien-ba-kien',
      label: 'Sân Gạch, Tường Bao & Cổng Tam Quan Bá Kiến (Khu II)',
      category: 'KienTruc',
      object3D: compound,
      worldX: cx,
      worldY: baseElev,
      worldZ: cz,
      rotY: cRot,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
    });

    // Gian Chính Nhà Bá Kiến Reality-Grade (`nha_ba_kien_dai_hoang.glb`) tại `(-44.84, -26.39)`, `rotY = +65°`!
    const hallWX = -44.84;
    const hallWZ = -26.39;
    const hallRot = 65.0 * DEG2RAD;
    const hallScale = 1.42;
    const mainHall = new THREE.Group();
    mainHall.name = 'Nha_Ba_Kien_Dai_Hoang_Blender3D';
    mainHall.position.set(hallWX, baseElev + 0.08, hallWZ);
    mainHall.rotation.y = hallRot;
    mainHall.scale.setScalar(hallScale);
    root.add(mainHall);

    whenHeroReady('nhaBaKien', (proto) => {
      const hall = proto.clone(true);
      weatherHall(hall);
      mainHall.add(hall);
    });
    registerShadowLodGroup(mainHall, hallWX, hallWZ, 64, 80, null, Infinity);
    addContactAoDecal(mainHall, 10.6, 7.2, 0.015, 0.5);

    whenProtoReady('palaceLantern', (pLantern) => {
      for (const lx of [-1.85, 1.85]) {
        const pl = pLantern.clone(true);
        pl.position.set(lx, 2.48, 2.35);
        mainHall.add(pl);
        registerDetailPropLod(pl, mainHall, 28.0, 50.0);
      }
    });
    whenProtoReady('consoleDesk', (pDesk) => {
      const bkDesk = pDesk.clone(true);
      bkDesk.position.set(-2.15, 0.38, 1.15);
      mainHall.add(bkDesk);
      registerDetailPropLod(bkDesk, mainHall, 26.0, 50.0);
    });
    whenProtoReady('brassCandles', (pCandles) => {
      const cd = pCandles.clone(true);
      cd.position.set(-2.52, 1.19, 1.12);
      mainHall.add(cd);
      registerDetailPropLod(cd, mainHall, 26.0, 50.0);
    });
    whenProtoReady('brassVase', (pVase) => {
      const bv = pVase.clone(true);
      bv.position.set(-1.78, 1.19, 1.12);
      mainHall.add(bv);
      registerDetailPropLod(bv, mainHall, 26.0, 50.0);
    });
    mainHall.add(
      createVietnameseOilLamp(mats, registry, new THREE.Vector3(-2.15, 0.38 + 0.78, 1.15), 2.8, 15)
    );

    registry.withOwner('arch:nha-ba-kien', () => {
      addLocalFootprint(registry, hallWX, hallWZ, hallRot, 0, 0, 10.8, 7.4, 'nha-ba-kien', hallScale);
      addLocalFloorSlab(
        registry,
        hallWX,
        hallWZ,
        hallRot,
        -0.95,
        3.04,
        7.2,
        0.85,
        baseElev + 0.08 + 0.22 * hallScale,
        hallScale
      );
      addLocalFloorSlab(
        registry,
        hallWX,
        hallWZ,
        hallRot,
        0,
        0,
        9.55,
        5.85,
        baseElev + 0.08 + 0.38 * hallScale,
        hallScale
      );
      addLocalWallCollider(registry, hallWX, hallWZ, hallRot, 0, -2.58, 9.1, 0.42, hallScale);
      addLocalWallCollider(registry, hallWX, hallWZ, hallRot, -4.56, 0, 0.42, 5.8, hallScale);
      addLocalWallCollider(registry, hallWX, hallWZ, hallRot, 4.56, 0, 0.42, 5.8, hallScale);
      addLocalWallCollider(registry, hallWX, hallWZ, hallRot, -2.72, 2.22, 3.3, 0.32, hallScale);
      addLocalWallCollider(registry, hallWX, hallWZ, hallRot, 2.72, 2.22, 3.3, 0.32, hallScale);
      addLocalWallCollider(registry, hallWX, hallWZ, hallRot, -2.15, 1.15, 1.7, 0.9, hallScale);

      // The folded leaves extend inwards from x = ±0.95. Protect the
      // hinge edges, leaving the middle of the doorway clear.
      for (const side of [-1, 1]) {
        addLocalWallCollider(registry, hallWX, hallWZ, hallRot,
          side * 0.94, 1.76, 0.25, 1.08, hallScale);
      }
      // The altar sits directly in the path of a sprint through the doorway.
      addLocalWallCollider(registry, hallWX, hallWZ, hallRot, 0, -1.75, 2.24, 0.94, hallScale);
      // A low offering stand gives the first-person lantern room in front
      // of the altar. Match the collision footprint to the visible wood.
      const stand = new THREE.Group();
      stand.position.set(0, 0.38, -0.94);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 0.66), mats.woodPlanksMat);
      top.position.y = 0.61;
      stand.add(top);
      const legGeo = new THREE.BoxGeometry(0.09, 0.58, 0.09);
      for (const x of [-0.77, 0.77]) {
        for (const z of [-0.25, 0.25]) {
          const leg = new THREE.Mesh(legGeo, mats.ironwoodMat);
          leg.position.set(x, 0.29, z);
          stand.add(leg);
        }
      }
      stand.add(createVietnameseOilLamp(mats, registry, new THREE.Vector3(-0.53, 0.65, -0.1), 1.75, 7, 0.28));
      mainHall.add(stand);
      // Raised wooden trim makes the altar front legible at close range.
      const trim = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.woodPlanksMat, 7);
      const transform = new THREE.Matrix4();
      let rail = 0;
      for (const y of [1.05, 1.56]) {
        trim.setMatrixAt(rail++, transform.makeScale(2.18, 0.05, 0.05).setPosition(0,y,-1.29));
      }
      for (const x of [-1.06, -0.53, 0, 0.53, 1.06]) {
        trim.setMatrixAt(rail++, transform.makeScale(0.04, 0.47, 0.045).setPosition(x,1.305,-1.29));
      }
      mainHall.add(trim);
      addLocalWallCollider(registry, hallWX, hallWZ, hallRot, 0, -0.94, 1.72, 0.66, hallScale);

      // Interactive Double `Cửa Bức Bàn Gỗ Lim` on Dinh Bá Kiến's Grand Center Bay (`X in [-0.95 .. +0.95]`)!
      const bkLeftPivot = new THREE.Group();
      bkLeftPivot.name = 'NhaBaKien_CenterDoor_Left';
      bkLeftPivot.position.set(-0.95, 0.49, 2.22);
      const bkRightPivot = new THREE.Group();
      bkRightPivot.name = 'NhaBaKien_CenterDoor_Right';
      bkRightPivot.position.set(0.95, 0.49, 2.22);
      if (customBlenderProtos.canhCuaBucBan) {
        const lLeaf = customBlenderProtos.canhCuaBucBan.clone(true);
        lLeaf.scale.set(0.95 / 0.68, 1.94 / 1.98, 1.05);
        bkLeftPivot.add(lLeaf);
        const rLeaf = customBlenderProtos.canhCuaBucBan.clone(true);
        rLeaf.scale.set(-0.95 / 0.68, 1.94 / 1.98, 1.05);
        bkRightPivot.add(rLeaf);
      }
      mainHall.add(bkLeftPivot, bkRightPivot);
      const bkDoorW = localToWorld(hallWX, hallWZ, hallRot, 0.0, 2.22, hallScale);
      const bkDoorCol = registry.addOrientedBoxCollider(
        bkDoorW.x,
        bkDoorW.z,
        1.92 * hallScale,
        0.34 * hallScale,
        hallRot,
        true
      );
      registry.addDoor({
        id: 'door:arch:nha-ba-kien',
        pivot: bkLeftPivot,
        pivot2: bkRightPivot,
        worldPos: new THREE.Vector3(bkDoorW.x, baseElev + 0.08 + 1.42 * hallScale, bkDoorW.z),
        colliderBox: bkDoorCol,
        passableFraction: 0.82,
        closedRotY: 0.05,
        openRotY: 1.48,
        closedRotY2: -0.05,
        openRotY2: -1.48,
        initiallyOpen: false,
        labelOpen: 'Đẩy cửa bức bàn gỗ lim Gian Chính Nhà Bá Kiến',
        labelClose: 'Khép cửa bức bàn Gian Chính Nhà Bá Kiến',
      });

      const clueW = localToWorld(hallWX, hallWZ, hallRot, -2.15, 1.15, hallScale);
      const medCup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.038, 0.068, 10),
        forensicParchmentMat
      );
      medCup.position.set(-2.05, 1.18, 1.24);
      mainHall.add(medCup);

      // Sập gụ gỗ lim chạm & đinh đồng mắc sợi tơ lụa màu hoa hiên (`clue-chi-to-hoa-hien`)
      const sapGu = new THREE.Mesh(
        new THREE.BoxGeometry(1.55, 0.34, 1.05),
        mats.ironwoodMat
      );
      sapGu.position.set(0.85, 0.55, -0.25);
      sapGu.castShadow = true;
      sapGu.receiveShadow = true;
      mainHall.add(sapGu);
      const brassTack = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 8, 6),
        forensicBrassMat
      );
      brassTack.position.set(0.54, 0.44, -0.29);
      mainHall.add(brassTack);
      const silkThreadMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.005, 0.005, 0.14, 5),
        forensicSilkMarigoldMat
      );
      silkThreadMesh.position.set(0.55, 0.42, -0.26);
      silkThreadMesh.rotation.z = 0.65;
      mainHall.add(silkThreadMesh);

      // Bàn đèn thuốc phiện khảm trai phòng Cụ Bá (`clue-khay-thuoc-phien` [M10])
      const opiumCouch = new THREE.Mesh(
        new THREE.BoxGeometry(1.38, 0.38, 0.94),
        mats.ironwoodMat
      );
      opiumCouch.position.set(1.82, 0.57, -0.48);
      opiumCouch.castShadow = true;
      mainHall.add(opiumCouch);

      const opiumSetGrp = new THREE.Group();
      opiumSetGrp.name = 'Bo_Khay_Den_Thuoc_Phien_Kham_Trai';
      opiumSetGrp.position.set(1.78, 0.765, -0.46);
      const opiumTrayBase = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.024, 0.31),
        forensicDarkBookMat
      );
      opiumSetGrp.add(opiumTrayBase);
      // Viền khay gỗ trắc & 4 hoa thị khảm trai xà cừ ở 4 góc
      for (const [rx, rz, rw, rd] of [
        [0, 0.148, 0.46, 0.014],
        [0, -0.148, 0.46, 0.014],
        [-0.223, 0, 0.014, 0.29],
        [0.223, 0, 0.014, 0.29],
      ]) {
        const rim = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.036, rd), mats.ironwoodMat);
        rim.position.set(rx, 0.012, rz);
        opiumSetGrp.add(rim);
      }
      for (const [ix, iz] of [
        [-0.18, -0.11],
        [0.18, -0.11],
        [-0.18, 0.11],
        [0.18, 0.11],
      ]) {
        const pearlInlay = new THREE.Mesh(
          new THREE.CircleGeometry(0.016, 4),
          forensicPorcelainMat
        );
        pearlInlay.rotation.x = -Math.PI * 0.5;
        pearlInlay.position.set(ix, 0.013, iz);
        opiumSetGrp.add(pearlInlay);
      }
      // Dọc tẩu trúc dài bịt đầu ngà + khâu đồng + bầu tẩu gốm Chu Đậu
      const opiumPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.014, 0.52, 10),
        dryBambooMat
      );
      opiumPipe.rotation.z = Math.PI * 0.485;
      opiumPipe.rotation.y = 0.12;
      opiumPipe.position.set(0.02, 0.036, 0.08);
      opiumSetGrp.add(opiumPipe);
      const ivoryTip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.013, 0.013, 0.045, 10),
        forensicPorcelainMat
      );
      ivoryTip.rotation.z = Math.PI * 0.485;
      ivoryTip.rotation.y = 0.12;
      ivoryTip.position.set(-0.23, 0.048, 0.05);
      opiumSetGrp.add(ivoryTip);
      const pipeDamperBowl = new THREE.Mesh(
        new THREE.SphereGeometry(0.026, 10, 8),
        forensicClayPotMat
      );
      pipeDamperBowl.scale.set(1.0, 0.72, 1.0);
      pipeDamperBowl.position.set(0.14, 0.052, 0.095);
      opiumSetGrp.add(pipeDamperBowl);
      // Đèn lạc đế đồng + chụp thủy tinh pha lê + cóng sái thuốc đặc + cây tiêm thép
      const lampFoot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.044, 0.036, 12),
        forensicBrassMat
      );
      lampFoot.position.set(-0.04, 0.03, -0.03);
      opiumSetGrp.add(lampFoot);
      const glassChimney = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.034, 0.072, 12, 1, true),
        forensicGlassLampMat
      );
      glassChimney.position.set(-0.04, 0.08, -0.03);
      opiumSetGrp.add(glassChimney);
      const pasteJar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.026, 0.038, 10),
        forensicPorcelainBlueMat
      );
      pasteJar.position.set(0.11, 0.031, -0.04);
      opiumSetGrp.add(pasteJar);
      const pasteLid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.02, 0.01, 10),
        forensicBrassMat
      );
      pasteLid.position.set(0.11, 0.054, -0.04);
      opiumSetGrp.add(pasteLid);
      const roastingNeedle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0022, 0.0022, 0.24, 6),
        forensicIronNailMat
      );
      roastingNeedle.rotation.z = Math.PI * 0.5;
      roastingNeedle.rotation.y = -0.28;
      roastingNeedle.position.set(0.03, 0.018, -0.08);
      opiumSetGrp.add(roastingNeedle);
      mainHall.add(opiumSetGrp);

      placeClue(new THREE.Vector3(-44.36, baseElev + 0.08 + 0.84 * hallScale, -28.96), {
        id: 'clue-khay-thuoc-phien',
        radius: 3.6,
        prompt: 'Khám xét khay đèn thuốc phiện & bầu sái thuốc phòng Cụ Bá [M10]',
        title: '[M10] Khay Đèn Thuốc Phiện Phòng Cụ Bá — Sái Thuốc Trộn Nhựa Anh Túc Đậm Đặc',
        body: 'Cóng sành và bầu dọc tẩu trên khay đèn thuốc phiện trong phòng Cụ Bá Kiến bị ai đó trộn nhựa anh túc sống đậm đặc gấp ba liều thường khiến người hút thiếp mê man suốt từ Canh Ba qua Canh Tư.',
      });
      placeClue(new THREE.Vector3(-24.6, baseElev + 1.15, -17.2), {
        id: 'confrontation-ba-kien',
        localOnly: true,
        interactionKind: 'confront_ba_kien',
        showdownTrigger: true,
        radius: 4.4,
        prompt: 'Bước qua Cổng Tam Quan — Đối chất sinh tử 4 hiệp với Bá Kiến giữa sân gạch',
        title: 'Cổng Tam Quan Dinh Cơ Bá Kiến — Pháp Trường Đối Chất Đêm Canh Tư',
        body: 'Khi đã xâu chuỗi đủ 4 Cổng Suy Luận trên Tường Lò Gạch và nắm giữ Sổ Nợ Gốc, hãy gõ cổng bước vào sân gạch Dinh Cơ Bá Kiến để vạch trần hung thủ thật trước mặt dân làng!',
      });
    });
    registry.registerEditableEntity({
      id: 'arch:nha-ba-kien',
      label: 'Gian Chính Nhà Bá Kiến — Đại Hoàng 1910 (Khu II)',
      category: 'KienTruc',
      object3D: mainHall,
      worldX: hallWX,
      worldY: baseElev + 0.08,
      worldZ: hallWZ,
      rotY: hallRot,
      scale: hallScale,
      autoGround: true,
      yOffset: 0.08,
      prefabType: 'nha-ba-kien',
    });

    // Tả Vu (Buồng Bà Ba), Hữu Vu & Nhà Bếp Sau Dinh Cơ Bá Kiến (khớp 1:1 `BK_TaVu`, `BK_HuuVu`, `BK_RearLeft_Annex`)
    const taVuRes = buildHollowHouse({
      id: 'arch:nha-ngang-ba-kien-0',
      label: 'Tả Vu Dinh Cơ Bá Kiến (Buồng Bà Ba)',
      x: -31.8,
      z: -32.4,
      rotY: -25.0 * DEG2RAD,
      w: 6.8,
      scale: 1.18,
      isTiled: true,
      baseElevOverride: baseElev + 0.06,
    });
    if (taVuRes?.hut) {
      // Đôi guốc mộc sơn đen cỡ nhỏ quai nhung đóng đinh đồng kẹt bẹ lá chuối mục & bùn đỏ dưới hiên buồng Bà Ba (`clue-guoc-moc-ba-ba` [M12])
      const blackLacquerClogMat = new THREE.MeshStandardMaterial({
        color: 0x171412,
        roughness: 0.24,
        metalness: 0.08,
      });
      const redClayMudMat = new THREE.MeshStandardMaterial({
        color: 0x5c3322,
        roughness: 0.92,
        metalness: 0.02,
      });
      const rottingBananaMat = new THREE.MeshStandardMaterial({
        color: 0x4b5626,
        roughness: 0.68,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
      const clogsGrp = new THREE.Group();
      clogsGrp.name = 'Guoc_Moc_Eo_Thon_Ba_Ba';
      clogsGrp.position.set(0.64, 0.25, 2.12);
      for (const [idxC, cxOff, yawClog, tiltRoll] of [
        [0, -0.092, 0.14, 0.0],
        [1, 0.095, -0.36, 1.32],
      ]) {
        const singleClog = new THREE.Group();
        singleClog.position.set(cxOff, idxC === 1 ? 0.046 : 0.0, idxC === 1 ? 0.015 : 0.0);
        singleClog.rotation.set(idxC === 1 ? 0.12 : 0.0, yawClog, tiltRoll);
        // Đế trước, eo thon vòm giữa & gót cao thanh mảnh chuẩn guốc mộc sơn đen 1941
        const toeBlock = new THREE.Mesh(
          new THREE.BoxGeometry(0.078, 0.036, 0.105),
          blackLacquerClogMat
        );
        toeBlock.position.set(0, 0.018, 0.055);
        singleClog.add(toeBlock);
        const waistBridge = new THREE.Mesh(
          new THREE.BoxGeometry(0.056, 0.018, 0.072),
          blackLacquerClogMat
        );
        waistBridge.position.set(0, 0.032, -0.004);
        singleClog.add(waistBridge);
        const heelBlock = new THREE.Mesh(
          new THREE.BoxGeometry(0.068, 0.048, 0.068),
          blackLacquerClogMat
        );
        heelBlock.position.set(0, 0.024, -0.068);
        singleClog.add(heelBlock);
        // Quai nhung đen uốn vòm + 6 mũ đinh đồng nhỏ hai bên thành guốc
        const velvetStrap = new THREE.Mesh(
          new THREE.TorusGeometry(0.042, 0.011, 8, 16, Math.PI),
          forensicDarkClothMat
        );
        velvetStrap.position.set(0, 0.036, 0.046);
        singleClog.add(velvetStrap);
        for (const sgnT of [-1, 1]) {
          for (const zT of [0.032, 0.046, 0.060]) {
            const tack = new THREE.Mesh(
              new THREE.SphereGeometry(0.0046, 6, 4),
              forensicBrassMat
            );
            tack.position.set(sgnT * 0.040, 0.028, zT);
            singleClog.add(tack);
          }
        }
        if (idxC === 1) {
          // Bùn đất sét đỏ bám dưới đế & kẽ quai + mẩu bẹ lá chuối tiêu mục rách tự nhiên kẹt sát chân đinh đồng
          const mudSmear = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.028, 1),
            redClayMudMat
          );
          mudSmear.scale.set(1.2, 0.35, 1.8);
          mudSmear.position.set(0.012, 0.006, 0.042);
          singleClog.add(mudSmear);
          const bananaShred = new THREE.Mesh(
            new THREE.PlaneGeometry(0.046, 0.115),
            rottingBananaMat
          );
          bananaShred.rotation.set(0.18, 0.45, 0.25);
          bananaShred.position.set(0.042, 0.018, 0.052);
          singleClog.add(bananaShred);
          const bananaCurl = new THREE.Mesh(
            new THREE.PlaneGeometry(0.032, 0.068),
            rottingBananaMat
          );
          bananaCurl.rotation.set(-0.35, 0.12, -0.42);
          bananaCurl.position.set(0.034, 0.004, 0.012);
          singleClog.add(bananaCurl);
        }
        clogsGrp.add(singleClog);
      }
      // Vết bùn đất sét ướt rỉ ra trên gạch hiên dưới chiếc guốc nghiêng
      const verandaMudPuddle = new THREE.Mesh(
        new THREE.CircleGeometry(0.095, 14),
        redClayMudMat
      );
      verandaMudPuddle.rotation.x = -Math.PI * 0.5;
      verandaMudPuddle.scale.set(1.25, 0.85, 1.0);
      verandaMudPuddle.position.set(0.10, 0.004, 0.045);
      clogsGrp.add(verandaMudPuddle);
      taVuRes.hut.add(clogsGrp);

      // Rương gỗ lim bọc góc đồng mở hé tà áo lụa hoa hiên rách & Hũ gạo sành da lươn lộ Cuốn Sổ Nợ Gốc (`clue-ao-lua-so-no-buong` [M13])
      const chestGrp = new THREE.Group();
      chestGrp.name = 'Ruong_Tu_Trang_Va_Hu_Gao_So_No_Ba_Ba';
      chestGrp.position.set(-1.02, 0.25, -0.52);
      chestGrp.rotation.y = 0.22;
      const chestBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.36, 0.46),
        mats.ironwoodMat
      );
      chestBox.position.y = 0.18;
      chestBox.castShadow = true;
      chestGrp.add(chestBox);
      // Nắp rương kênh hé 14° vì tà áo dài lụa Hà Đông màu hoa hiên rách gấu vấy máu kẹt tràn qua mép rương
      const chestLid = new THREE.Mesh(
        new THREE.BoxGeometry(0.78, 0.075, 0.48),
        mats.ironwoodMat
      );
      chestLid.position.set(0, 0.395, -0.02);
      chestLid.rotation.x = -0.18;
      chestLid.castShadow = true;
      chestGrp.add(chestLid);
      // Bản khóa đồng chạm tròn & ke góc đồng cổ
      const lockPlate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.058, 0.012, 14),
        forensicBrassMat
      );
      lockPlate.rotation.x = Math.PI * 0.5;
      lockPlate.position.set(0, 0.29, 0.234);
      chestGrp.add(lockPlate);
      const lockHasp = new THREE.Mesh(
        new THREE.BoxGeometry(0.028, 0.088, 0.018),
        forensicBrassMat
      );
      lockHasp.position.set(0, 0.32, 0.242);
      chestGrp.add(lockHasp);
      for (const sxB of [-0.37, 0.37]) {
        const bracket = new THREE.Mesh(
          new THREE.BoxGeometry(0.036, 0.34, 0.036),
          forensicBrassMat
        );
        bracket.position.set(sxB, 0.18, 0.22);
        chestGrp.add(bracket);
      }
      // Vạt áo dài lụa Hà Đông màu hoa hiên rách nham nhở buông rủ qua mép rương + vệt máu sẫm ở gấu rách
      const silkDrapeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.14, 0.37, 0.08),
        new THREE.Vector3(0.22, 0.38, 0.23),
        new THREE.Vector3(0.25, 0.26, 0.255),
        new THREE.Vector3(0.27, 0.15, 0.245),
      ]);
      const silkDrapeFold = new THREE.Mesh(
        new THREE.TubeGeometry(silkDrapeCurve, 10, 0.042, 6, false),
        forensicSilkMarigoldMat
      );
      silkDrapeFold.scale.set(1.45, 0.42, 1.0);
      chestGrp.add(silkDrapeFold);
      const tornBloodHem = new THREE.Mesh(
        new THREE.PlaneGeometry(0.11, 0.085),
        forensicBloodClotMat
      );
      tornBloodHem.position.set(0.26, 0.19, 0.262);
      tornBloodHem.rotation.set(0.12, 0.08, -0.25);
      chestGrp.add(tornBloodHem);

      // Hũ gạo sành da lươn phình bụng (`LatheGeometry`) đầy gạo trắng, nắp gỗ dựa nghiêng, Cuốn Sổ Nợ Gốc khâu chỉ trắng thò hẳn lên trên lớp gạo!
      const jarPts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.135, 0.0),
        new THREE.Vector2(0.195, 0.12),
        new THREE.Vector2(0.215, 0.24),
        new THREE.Vector2(0.175, 0.34),
        new THREE.Vector2(0.138, 0.39),
        new THREE.Vector2(0.156, 0.415),
        new THREE.Vector2(0.132, 0.42),
      ];
      const riceJarBody = new THREE.Mesh(
        new THREE.LatheGeometry(jarPts, 16),
        forensicClayPotMat
      );
      riceJarBody.position.set(0.60, 0.0, -0.04);
      riceJarBody.castShadow = true;
      chestGrp.add(riceJarBody);
      const riceMound = new THREE.Mesh(
        new THREE.SphereGeometry(0.134, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        forensicRiceGrainMat
      );
      riceMound.scale.set(1.0, 0.42, 1.0);
      riceMound.position.set(0.60, 0.382, -0.04);
      chestGrp.add(riceMound);
      const woodenJarLid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.165, 0.022, 14),
        mats.ironwoodMat
      );
      woodenJarLid.position.set(0.79, 0.16, 0.02);
      woodenJarLid.rotation.z = 1.24;
      chestGrp.add(woodenJarLid);
      // Cuốn Sổ Nợ Gốc bìa sơn đen khâu gáy chỉ trắng + nhãn giấy đỏ chữ Hán nhô chéo khỏi mặt gạo
      const ledgerGrp = new THREE.Group();
      ledgerGrp.position.set(0.59, 0.435, -0.03);
      ledgerGrp.rotation.set(0.32, 0.38, -0.24);
      const ledgerBook = new THREE.Mesh(
        new THREE.BoxGeometry(0.17, 0.034, 0.23),
        forensicDarkBookMat
      );
      ledgerBook.castShadow = true;
      ledgerGrp.add(ledgerBook);
      const ledgerTitleSlip = new THREE.Mesh(
        new THREE.PlaneGeometry(0.042, 0.14),
        forensicLacquerRedMat
      );
      ledgerTitleSlip.rotation.x = -Math.PI * 0.5;
      ledgerTitleSlip.position.set(0.035, 0.018, 0.01);
      ledgerGrp.add(ledgerTitleSlip);
      for (let stIdx = -2; stIdx <= 2; stIdx++) {
        const stitch = new THREE.Mesh(
          new THREE.BoxGeometry(0.014, 0.036, 0.005),
          forensicRiceGrainMat
        );
        stitch.position.set(-0.078, 0, stIdx * 0.042);
        ledgerGrp.add(stitch);
      }
      chestGrp.add(ledgerGrp);
      taVuRes.hut.add(chestGrp);
    }
    registry.withOwner('arch:nha-ngang-ba-kien-0', () => {
      placeClue(new THREE.Vector3(-32.23, baseElev + 0.42, -29.67), {
        id: 'clue-guoc-moc-ba-ba',
        radius: 3.5,
        prompt: 'Soi kẽ quai đôi guốc mộc xếp dưới hiên Tả Vu buồng Bà Ba [M12 · Vi mô]',
        title: '[M12] Đôi Guốc Mộc Dưới Hiên Buồng Bà Ba — Quai Ướt Sương & Kẹt Xơ Tàu Chuối Vườn Sau',
        body: 'Đôi guốc mộc gỗ xoan cỡ 35 dưới hiên Tả Vu đã được lau khô mặt trên, nhưng kẽ đinh đóng quai nhung vẫn bết đất thịt đen đặc trưng của Vườn Chuối Khu IV kèm một mẩu xơ bẹ chuối tươi giập nát.',
      });
      placeClue(new THREE.Vector3(-32.81, baseElev + 0.72, -33.45), {
        id: 'clue-ao-lua-so-no-buong',
        radius: 3.6,
        prompt: 'Mở rương khóa đồng & hũ gạo sành trong buồng Bà Ba thu giữ Áo Lụa + Sổ Nợ Gốc [M13]',
        title: '[M13] Rương Khóa Đồng & Hũ Gạo Buồng Bà Ba — Áo Lụa Hoa Hiên Rách Gấu & Cuốn Sổ Nợ Gốc',
        body: 'Mở rương khóa đồng chạm bướm và bới hũ gạo sành cạnh rương trong Tả Vu lộ ra chiếc áo dài lụa Hà Đông màu hoa hiên rách gấu vấy máu khớp sợi tơ ở Nhà Ngang, kẹp cùng Cuốn Sổ Nợ Gốc ghi giấy bán khống Bà Ba lên dinh Thông phán!',
      });
    });

    buildHollowHouse({
      id: 'arch:nha-ngang-ba-kien-1',
      label: 'Hữu Vu Dinh Cơ Bá Kiến',
      x: -39.4,
      z: -11.6,
      rotY: 155.0 * DEG2RAD,
      w: 6.8,
      scale: 1.18,
      isTiled: true,
      hasLitHearth: true,
      baseElevOverride: baseElev + 0.06,
    });
    const nhaNgangRes = buildHollowHouse({
      id: 'arch:nha-phu-ba-kien',
      label: 'Nhà Ngang Cuối Vườn Chuối Sau Dinh Bá Kiến (Hiện Trường Án Mạng)',
      x: -52.4,
      z: -13.6,
      rotY: 155.0 * DEG2RAD,
      w: 5.4,
      scale: 1.04,
      isTiled: true,
      isSideWing: true,
      hasLitHearth: true,
      forceDoorOpen: true,
    });
    {
      // HIỆN TRƯỜNG TRỌNG ÁN CÁCH A — BÊN TRONG NHÀ NGANG CUỐI VƯỜN CHUỐI (`(-52.4, -13.6)`)
      const nhaNgangFloorY = (nhaNgangRes?.gy ?? getTerrainElevation(-52.4, -13.6)) + 0.21;
      if (nhaNgangRes?.hut) {
        // Phản gỗ lim 3 tấm ván dày đóng mộng + 4 chân tiện + đinh đỉa sắt rèn vướng sợi tơ lụa hoa hiên uốn cong (`clue-chi-to-hoa-hien` [M9])
        furnishRoom(nhaNgangRes.hut, mats, { forensicIronNailMat, forensicBloodClotMat, forensicSilkMarigoldMat, forensicPorcelainMat, forensicPorcelainBlueMat, goldenStrawMat, dryBambooMat, forensicClayPotMat, greenBambooMat });
        whenProtoReady('wineJug', (pJug) => {
          const daturaJug = pJug.clone(true);
          daturaJug.position.set(0.58, 0.25, 0.42);
          daturaJug.rotation.set(0.22, 0.74, 1.34);
          nhaNgangRes.hut.add(daturaJug);
        });

        // Vệt gót giày và bụi tro bị cày xước kéo dài từ mép phản gỗ ra chỗ xác Lý Cường (`clue-tu-the-co-cung` [M6])
        for (const dragOff of [-0.11, 0.11]) {
          for (let seg = 0; seg < 4; seg++) {
            const dragPatch = new THREE.Mesh(
              new THREE.CircleGeometry(0.048 - seg * 0.005, 8),
              forensicAshMat
            );
            dragPatch.rotation.x = -Math.PI * 0.5;
            dragPatch.scale.set(0.75, 2.6, 1.0);
            dragPatch.position.set(
              0.44 + dragOff + seg * 0.055,
              0.205,
              -0.24 + seg * 0.21
            );
            dragPatch.rotation.z = -0.26;
            nhaNgangRes.hut.add(dragPatch);
          }
        }
      }

      // Chuồng chó săn Vườn Chuối với xích sắt 5 mắt, khúc xương ống gặm dở & máng sành rửa sạch (`clue-dan-cho-ba-kien` [M7] tại `(-47.20, -16.80)`)
      const kennelX = -47.2;
      const kennelZ = -16.8;
      const kennelY = getTerrainElevation(kennelX, kennelZ);
      const kennelGrp = new THREE.Group();
      kennelGrp.name = 'Chuong_Cho_Vuon_Chuoi_Ba_Kien';
      kennelGrp.position.set(kennelX, kennelY, kennelZ);
      kennelGrp.rotation.y = 140.0 * DEG2RAD;
      const kennelBody = new THREE.Mesh(
        new THREE.BoxGeometry(1.14, 0.82, 1.28),
        mats.woodPlanksMat || dryBambooMat
      );
      kennelBody.position.y = 0.41;
      kennelBody.castShadow = true;
      kennelGrp.add(kennelBody);
      const kennelDoorHole = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.56, 0.06),
        forensicDarkBookMat
      );
      kennelDoorHole.position.set(0, 0.29, 0.625);
      kennelGrp.add(kennelDoorHole);
      const kennelRoof = createCurvedRoof(1.38, 1.50, 0.48, marketThatchMat, 0.18, 0.12);
      kennelRoof.position.y = 0.92;
      kennelGrp.add(kennelRoof);
      const dogBowl = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.001, 0.0),
            new THREE.Vector2(0.11, 0.0),
            new THREE.Vector2(0.155, 0.075),
            new THREE.Vector2(0.135, 0.08),
            new THREE.Vector2(0.095, 0.016),
          ],
          14
        ),
        forensicClayPotMat
      );
      dogBowl.position.set(0.26, 0.005, 0.88);
      kennelGrp.add(dogBowl);
      // Cọc buộc chó + dây xích sắt 6 mắt + khúc xương ống trắng
      const tetherStake = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.042, 0.46, 8),
        mats.ironwoodMat
      );
      tetherStake.position.set(-0.42, 0.22, 0.76);
      kennelGrp.add(tetherStake);
      for (let ci = 0; ci < 6; ci++) {
        const link = new THREE.Mesh(
          new THREE.TorusGeometry(0.026, 0.006, 6, 10),
          forensicIronNailMat
        );
        link.position.set(-0.38 + ci * 0.055, 0.12 - Math.min(0.09, ci * 0.018), 0.78 + ci * 0.035);
        link.rotation.x = ci % 2 === 0 ? Math.PI * 0.5 : 0.2;
        kennelGrp.add(link);
      }
      const boneShaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.18, 8),
        forensicRiceGrainMat
      );
      boneShaft.rotation.z = Math.PI * 0.5;
      boneShaft.rotation.y = 0.42;
      boneShaft.position.set(-0.08, 0.02, 0.94);
      kennelGrp.add(boneShaft);
      for (const bEnd of [-0.085, 0.085]) {
        const knuckle = new THREE.Mesh(
          new THREE.SphereGeometry(0.022, 7, 6),
          forensicRiceGrainMat
        );
        knuckle.position.set(-0.08 + Math.cos(0.42) * bEnd, 0.022, 0.94 - Math.sin(0.42) * bEnd);
        kennelGrp.add(knuckle);
      }
      root.add(kennelGrp);
      // Include the eaves, but keep the feeding bowl and clue approach accessible.
      const kennelCollider = registry.addBoxCollider3D({
        cx: kennelX, cz: kennelZ, rotY: kennelGrp.rotation.y,
        sizeX: 1.38 + 2 * 0.18, sizeZ: 1.50 + 2 * 0.18,
        minY: kennelY, maxY: kennelY + 1.4, walkableTop: false,
      });

      // Đống tro bếp củi cháy dở, bó rễ/lá Lá Ngón & Chìa Khóa Đồng cổ chạm cánh bướm có răng khóa (`clue-ba-la-ngon-bep` [M8] tại `(-54.30, -11.50)`)
      const ashX = -54.3;
      const ashZ = -11.5;
      const ashY = getTerrainElevation(ashX, ashZ);
      const ashGrp = new THREE.Group();
      ashGrp.name = 'Tro_Bep_La_Ngon_Chia_Khoa_Dong_Ba_Kien';
      ashGrp.position.set(ashX, ashY, ashZ);
      const ashMound = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        forensicAshMat
      );
      ashMound.scale.set(1.12, 0.27, 0.96);
      ashMound.position.y = 0.0;
      ashGrp.add(ashMound);
      for (const [cxA, czA, rxA, ryA] of [
        [-0.24, 0.16, 0.24, 0.09],
        [0.26, 0.08, 0.21, 0.08],
        [-0.08, -0.22, 0.28, 0.10],
        [0.14, -0.18, 0.18, 0.07],
      ]) {
        const ashLump = new THREE.Mesh(
          new THREE.DodecahedronGeometry(rxA * 0.55, 1),
          forensicAshMat
        );
        ashLump.scale.set(1.2, ryA / (rxA * 0.55), 0.95);
        ashLump.position.set(cxA, ryA * 0.45, czA);
        ashGrp.add(ashLump);
      }
      for (let fp = 0; fp < 4; fp++) {
        const stake = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.036, 1.05, 6),
          dryBambooMat
        );
        stake.position.set(-0.55 + fp * 0.36, 0.50, -0.48);
        ashGrp.add(stake);
      }
      // 3 thanh củi cháy sém nhô khỏi đống tro ướt
      for (const [cxF, czF, ryF, rzF] of [
        [-0.18, -0.06, 0.35, 0.24],
        [-0.05, 0.14, -0.82, 0.18],
        [0.22, -0.12, 1.15, -0.22],
      ]) {
        const charredStick = new THREE.Mesh(
          new THREE.CylinderGeometry(0.024, 0.030, 0.38, 7),
          forensicDarkBookMat
        );
        charredStick.position.set(cxF, 0.172, czF);
        charredStick.rotation.set(0.15, ryF, Math.PI * 0.44 + rzF);
        ashGrp.add(charredStick);
      }
      // Bó rễ vàng sẫm & lá nhọn Lá Ngón (Gelsemium elegans) vùi nửa dưới tro
      const herbRootBundle = new THREE.Group();
      herbRootBundle.position.set(-0.08, 0.185, 0.04);
      for (let ri = 0; ri < 5; ri++) {
        const rootTwisted = new THREE.Mesh(
          new THREE.CylinderGeometry(0.007, 0.011, 0.20, 6),
          forensicBeeswaxMat
        );
        rootTwisted.rotation.set(1.38 + (ri % 2) * 0.18, ri * 0.32, 0.25);
        rootTwisted.position.set((ri - 2) * 0.018, 0.01, (ri % 2) * 0.015);
        herbRootBundle.add(rootTwisted);
      }
      for (let li = 0; li < 4; li++) {
        const pointedLeaf = new THREE.Mesh(
          new THREE.ConeGeometry(0.022, 0.085, 4),
          greenBambooMat
        );
        pointedLeaf.scale.set(1.0, 1.0, 0.22);
        pointedLeaf.rotation.set(1.42, li * 0.75, 0.3);
        pointedLeaf.position.set(0.04 + li * 0.022, 0.018, -0.02 + (li % 2) * 0.03);
        herbRootBundle.add(pointedLeaf);
      }
      ashGrp.add(herbRootBundle);

      // Chìa khóa đồng cổ chạm đôi cánh bướm + trục tròn + răng khóa chữ E
      const antiqueKeyGrp = new THREE.Group();
      antiqueKeyGrp.position.set(0.16, 0.194, 0.11);
      antiqueKeyGrp.rotation.set(-0.18, 0.42, 0.14);
      for (const wingSgn of [-1, 1]) {
        const wingLoop = new THREE.Mesh(
          new THREE.TorusGeometry(0.024, 0.0055, 6, 12),
          forensicBrassMat
        );
        wingLoop.rotation.x = Math.PI * 0.5;
        wingLoop.scale.set(1.15, 0.82, 1.0);
        wingLoop.position.set(wingSgn * 0.022, 0, -0.055);
        antiqueKeyGrp.add(wingLoop);
      }
      const keyCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, 0.014, 10),
        forensicBrassMat
      );
      keyCollar.rotation.x = Math.PI * 0.5;
      keyCollar.position.set(0, 0, -0.026);
      antiqueKeyGrp.add(keyCollar);
      const keyShaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.006, 0.11, 8),
        forensicBrassMat
      );
      keyShaft.rotation.x = Math.PI * 0.5;
      keyShaft.position.set(0, 0, 0.03);
      antiqueKeyGrp.add(keyShaft);
      for (let tBit = 0; tBit < 3; tBit++) {
        const tooth = new THREE.Mesh(
          new THREE.BoxGeometry(0.022, 0.005, 0.007),
          forensicBrassMat
        );
        tooth.position.set(0.013, 0, 0.056 + tBit * 0.012);
        antiqueKeyGrp.add(tooth);
      }
      ashGrp.add(antiqueKeyGrp);
      root.add(ashGrp);

      // Vết lún đế giày da đóng đinh sắt hằn sâu trên bùn ướt & cỏ rạp ngoài tường Vườn Chuối (`clue-dau-chan-doi-tao` [Bẫy Nghi Phạm] tại `(-49.80, -21.50)`)
      const bootX = -49.8;
      const bootZ = -21.5;
      const bootY = registry.getSurfaceElevation(bootX, bootZ, getTerrainElevation(bootX, bootZ));
      const bootTrackGrp = new THREE.Group();
      bootTrackGrp.name = 'Dau_Giay_Dinh_Doi_Tao_Ngoai_Tuong';
      bootTrackGrp.position.set(bootX, bootY + 0.012, bootZ);
      const wetMudBed = new THREE.Mesh(
        new THREE.CircleGeometry(0.92, 16),
        forensicAshMat
      );
      wetMudBed.rotation.x = -Math.PI * 0.5;
      wetMudBed.scale.set(1.45, 0.68, 1.0);
      wetMudBed.position.y = 0.006;
      bootTrackGrp.add(wetMudBed);
      for (let bi = 0; bi < 5; bi++) {
        const stepPrint = new THREE.Group();
        stepPrint.position.set((bi - 2) * 0.34, 0.011, (bi % 2 === 0 ? -1 : 1) * 0.15);
        stepPrint.rotation.y = 0.42 + (bi % 2) * 0.22;
        const foreSole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.056, 0.052, 0.012, 10),
          forensicDarkBookMat
        );
        foreSole.scale.set(1.0, 1.0, 1.65);
        foreSole.position.set(0, 0, 0.055);
        stepPrint.add(foreSole);
        const heelSole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.044, 0.042, 0.014, 10),
          forensicDarkBookMat
        );
        heelSole.scale.set(1.0, 1.0, 1.15);
        heelSole.position.set(0, 0, -0.088);
        stepPrint.add(heelSole);
        for (const [nx, nz] of [
          [-0.032, 0.10],
          [0.032, 0.10],
          [-0.036, 0.03],
          [0.036, 0.03],
          [-0.024, -0.09],
          [0.024, -0.09],
        ]) {
          const hobnail = new THREE.Mesh(
            new THREE.CylinderGeometry(0.005, 0.005, 0.016, 5),
            forensicIronNailMat
          );
          hobnail.position.set(nx, 0.002, nz);
          stepPrint.add(hobnail);
        }
        bootTrackGrp.add(stepPrint);
      }
      // Tàn thuốc lá vấn tay rơi ẩm trên bùn cạnh dấu giày đinh Đội Tảo
      const cigStub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0075, 0.0085, 0.075, 8),
        forensicRiceGrainMat
      );
      cigStub.rotation.z = Math.PI * 0.5;
      cigStub.rotation.y = 0.62;
      cigStub.position.set(-0.18, 0.014, 0.28);
      bootTrackGrp.add(cigStub);
      const cigAshTip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0075, 0.0075, 0.016, 8),
        forensicDarkBookMat
      );
      cigAshTip.rotation.z = Math.PI * 0.5;
      cigAshTip.rotation.y = 0.62;
      cigAshTip.position.set(-0.148, 0.014, 0.302);
      bootTrackGrp.add(cigAshTip);
      for (let gi = 0; gi < 9; gi++) {
        const bentBlade = new THREE.Mesh(
          new THREE.ConeGeometry(0.018, 0.28, 4),
          greenBambooMat
        );
        const ga = gi * 0.72;
        bentBlade.position.set(Math.cos(ga) * 0.74, 0.09, Math.sin(ga) * 0.38);
        bentBlade.rotation.set(0.75 * Math.sin(ga), ga, -0.65 * Math.cos(ga));
        bootTrackGrp.add(bentBlade);
      }
      root.add(bootTrackGrp);

      // Hành lang 6 Bụi Chuối Rậm Ẩn Nấp nối Nhà Ngang (-52.4, -13.6) -> Vườn Chuối -> Lò Gạch Cũ (-61.56, -7.30)
      if (!Array.isArray(registry.bananaHideZones)) registry.bananaHideZones = [];
      const khuIvBananaClusters = [
        [-49.8, -15.4, 2.85],
        [-51.4, -17.6, 2.85],
        [-54.8, -14.8, 2.95],
        [-56.8, -11.4, 2.95],
        [-58.4, -9.4, 2.85],
        [-46.2, -14.2, 2.75],
      ];
      for (let bci = 0; bci < khuIvBananaClusters.length; bci++) {
        const [bxp, bzp, brad] = khuIvBananaClusters[bci];
        const byp = getTerrainElevation(bxp, bzp);
        registry.bananaHideZones.push({ x: bxp, z: bzp, r: brad });
        const clump = new THREE.Group();
        clump.name = `Bui_Chuoi_An_Nap_KhuIV_${bci}`;
        clump.position.set(bxp, byp, bzp);
        for (let st = 0; st < 3; st++) {
          const ang = bci * 0.9 + st * 2.09;
          const offR = 0.38 + (st % 2) * 0.18;
          const sx = Math.cos(ang) * offR;
          const sz = Math.sin(ang) * offR;
          const hStem = 1.65 + (st % 2) * 0.35;
          const stem = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.12, hStem, 7),
            greenBambooMat
          );
          stem.position.set(sx, hStem * 0.5, sz);
          clump.add(stem);
          for (let lf = 0; lf < 4; lf++) {
            const lYaw = ang + lf * (Math.PI * 0.5) + 0.3;
            const leaf = new THREE.Mesh(
              new THREE.PlaneGeometry(0.46, 1.35),
              greenBambooMat
            );
            leaf.position.set(
              sx + Math.cos(lYaw) * 0.56,
              hStem - 0.12,
              sz + Math.sin(lYaw) * 0.56
            );
            leaf.rotation.order = 'YXZ';
            leaf.rotation.y = Math.atan2(Math.cos(lYaw), Math.sin(lYaw));
            leaf.rotation.x = 1.08;
            clump.add(leaf);
          }
        }
        root.add(clump);
        registerShadowLodGroup(clump, bxp, bzp, 16.0, 56.0, null, 95.0);
      }

      registry.withOwner('arch:nha-phu-ba-kien', () => {
        addLocalWallCollider(registry, kennelX, kennelZ, 140.0 * DEG2RAD, 0, 0, 1.18, 1.32);
        placeClue(new THREE.Vector3(-52.15, nhaNgangFloorY + 0.34, -13.45), {
          id: 'clue-vet-dao-nguc',
          radius: 3.2,
          prompt: 'Khám nghiệm con dao bầu cắm ngực Lý Cường & mép vết đâm không bắn tia [M1]',
          title: '[M1] Con Dao Bầu Cắm Ngực Lý Cường — Vết Đâm Sau Khi Tim Đã Ngừng Đập',
          body: 'Lưỡi dao bầu chọc thịt cắm lút cán giữa ngực Lý Cường nhưng quanh miệng vết rách chỉ rỉ một vũng máu đen đặc quánh, tuyệt nhiên không có giọt máu động mạch nào phun bắn lên vách gỗ hay xà nhà Nhà Ngang!',
        });
        placeClue(new THREE.Vector3(-52.85, nhaNgangFloorY + 0.24, -14.05), {
          id: 'clue-vet-mau-ao-chi',
          radius: 3.2,
          prompt: 'Soi vết máu quệt trên vạt áo Chí Phèo & vò rượu cặn Cà độc dược [M2]',
          title: '[M2] Vết Máu Quệt Ngang Trên Áo Chí Phèo & Cặn Rượu Cà Độc Dược',
          body: 'Máu trên vạt áo rách và lòng bàn tay Chí Phèo là vệt quệt bôi ngang từ ngoài vào khi Chí đã ngất lịm vì rượu pha hạt Cà độc dược — kẻ thủ ác đã nhét cán dao vào tay Chí để dựng hiện trường giả!',
        });
        placeClue(new THREE.Vector3(-51.82, nhaNgangFloorY + 0.32, -13.12), {
          id: 'clue-sac-mat-tu-thi',
          radius: 3.1,
          prompt: 'Vạch mí mắt & soi sắc môi tím đen của tử thi Lý Cường [M3 · Vi mô]',
          title: '[M3] Môi Tím Đen, Đồng Tử Giãn Cực Đại & Mùi Hạnh Nhân Đắng Rễ Lá Ngón',
          body: 'Vành môi và mười đầu móng tay Lý Cường tím sẫm màu gan gà, đồng tử giãn to đờ đẫn, khóe miệng còn phảng phất mùi nhựa đắng ngắt của rễ Lá Ngón sắc đặc làm liệt hô hấp êm ru trước khi nhát dao chạm vào ngực.',
        });
        placeClue(new THREE.Vector3(-51.55, nhaNgangFloorY + 0.22, -13.88), {
          id: 'clue-de-giay-kho',
          radius: 3.1,
          prompt: 'Soi viền đế giày vải trắng khô cong của Lý Cường [M4 · Vi mô]',
          title: '[M4] Đế Giày Vải Lý Cường Khô Cong Không Dính Bùn Vườn Chuối, Bám Phấn Sáp & Hương Trầm',
          body: 'Ngoài thềm Nhà Ngang đất vườn chuối ướt đẫm sương đêm, thế nhưng đế giày vải trắng của Lý Cường lại khô cong sạch bùn, kẽ chỉ găm bụi hương trầm và mạt phấn sáp buồng khuê phòng nội gia!',
        });
        placeClue(new THREE.Vector3(-52.42, nhaNgangFloorY + 0.32, -13.02), {
          id: 'clue-vet-hoen-tu-thi',
          radius: 3.1,
          prompt: 'Kiểm tra mảng hoen tử thi đóng cứng dọc sống lưng Lý Cường [M5 · Vi mô]',
          title: '[M5] Vết Hoen Tử Thi Đóng Cứng Phẳng Lì Ở Lưng Dù Xác Đang Nằm Úp Sấp',
          body: 'Xác Lý Cường đang nằm úp sấp trên nền gạch Nhà Ngang, nhưng toàn bộ mảng hoen tử thi tím bầm lại tụ đặc dọc hai bả vai và sống lưng — bằng chứng thép rằng nạn nhân đã tắt thở trong tư thế nằm ngửa hơn một canh giờ rồi mới bị lật úp!',
        });
        placeClue(new THREE.Vector3(-53.05, nhaNgangFloorY + 0.28, -13.52), {
          id: 'clue-tu-the-co-cung',
          radius: 3.2,
          prompt: 'Soi hai vệt gót giày kéo lê trên bụi sàn & khớp tay co cứng [M6]',
          title: '[M6] Khớp Vai Co Cứng Lệch Tư Thế & Hai Vệt Kéo Lê Từ Cửa Sau Nhà Ngang',
          body: 'Hai cánh tay Lý Cường co cứng ở tư thế buông thõng như lúc được hai người xốc nách khiêng qua ngưỡng cửa gỗ Nhà Ngang, để lại hai đường quệt gót giày song song dài gần hai thước trên lớp bụi tro.',
        });
        placeClue(new THREE.Vector3(-51.92, nhaNgangFloorY + 0.38, -12.74), {
          id: 'clue-chi-to-hoa-hien',
          radius: 3.2,
          prompt: 'Gỡ sợi chỉ lụa bết máu đen mắc ở đinh sắt góc phản gỗ Nhà Ngang [M9 · Vi mô]',
          title: '[M9] Sợi Chỉ Tơ Bết Máu Đen Mắc Đinh Sắt Góc Phản Gỗ Nhà Ngang',
          body: 'Mắc chặt vào mũ đinh sắt rỉ ở góc phản gỗ Nhà Ngang là một sợi tơ dệt mịn bết đặc máu khô đen do hung thủ vội vã quệt gấu áo lúc đặt xác — hãy dùng một ngụm rượu trắng rửa lớp máu để lộ sắc lụa thật!',
        });
        placeClue(new THREE.Vector3(kennelX, kennelY + 0.45, kennelZ), {
          id: 'clue-dan-cho-ba-kien',
          targetCollider: kennelCollider,
          radius: 3.8,
          prompt: 'Khám chuồng chó săn Vườn Chuối & chiếc máng sành vừa cọ sạch [M7]',
          title: '[M7] Đàn Chó Dữ Nhà Bá Kiến Im Phăng Phắc Đêm Án Mạng & Máng Ăn Rửa Sạch',
          body: 'Đàn chó săn hung hãn bậc nhất làng Vũ Đại đêm qua không sủa một tiếng nào khi có người ra vào Nhà Ngang; chiếc máng sành trước chuồng vừa bị ai cọ rửa sạch bóng cặn cơm trộn nước luộc thịt quen hơi chủ trong nhà!',
        });
        placeClue(new THREE.Vector3(ashX, ashY + 0.36, ashZ), {
          id: 'clue-ba-la-ngon-bep',
          radius: 3.9,
          prompt: 'Bới đống tro ướt sau rào bếp Dinh Bá Kiến thu giữ bã Lá Ngón & Chìa Khóa Đồng [M8]',
          title: '[M8] Tro Bếp Sau Rào Tre Dinh Bá Kiến — Bã Rễ Lá Ngón & Chìa Khóa Đồng Chạm Bướm',
          body: 'Dưới lớp tro củi còn ẩm đổ sát rào tre sau bếp phụ Dinh Bá Kiến vùi nhúm bã rễ Lá Ngón sắc lẫn vỏ hạt Cà độc dược, cùng chiếc Chìa Khóa Đồng chạm cánh bướm của rương tư trang khuê phòng đánh rơi!',
        });
        placeClue(new THREE.Vector3(bootX, bootY + 0.32, bootZ), {
          id: 'clue-dau-chan-doi-tao',
          radius: 3.8,
          prompt: 'Soi hàng dấu giày đinh giẫm nát cỏ ướt ngoài tường gạch Vườn Chuối [Bẫy Nghi Phạm]',
          title: '[Bẫy Nghi Phạm] Dấu Giày Đinh Đội Tảo Quần Thảo Ngoài Tường Gạch Vườn Chuối',
          body: 'Cỏ ướt sát mặt ngoài bức tường gạch cao quá đầu người của Vườn Chuối in dày đặc dấu giày da đóng đinh sắt cỡ lớn đi đi lại lại rồi quay ra ngõ Bắc — kẻ này chỉ rình rập bên ngoài chứ chưa hề vượt tường vào Nhà Ngang!',
        });
      });
    }

    // Bình Phong Cuốn Thư Chắn Trực Xung Sau Cổng Tam Quan + Hàng Cau Trước Sân & Bể Nước Mưa Dinh Thự!
    {
      const bpW = localToWorld(cx, cz, cRot, 0, 9.8, 1.0);
      spawnScrollScreen(
        'arch:binh-phong-dinh-thu',
        'Bình Phong Cuốn Thư Tiền Đường Dinh Thự',
        bpW.x,
        bpW.z,
        cRot,
        1.05
      );
      for (const [idxA, lx, varIdx, scP] of [
        [0, -7.2, 0, 1.0],
        [1, 7.2, 2, 1.04],
      ]) {
        const cauW = localToWorld(cx, cz, cRot, lx, 8.2, 1.0);
        spawnSingleArecaPalm(
          `arch:cau-dinh-thu-${idxA}`,
          `Hàng Cau Trước Sân Dinh Thự #${idxA + 1}`,
          cauW.x,
          cauW.z,
          cRot + idxA * 1.15,
          scP,
          varIdx
        );
      }
      spawnRainwaterCistern(
        'arch:be-nuoc-dinh-thu',
        'Bể Nước Mưa Gạch Cổ Sau Hữu Vu',
        -44.8,
        -11.2,
        cRot,
        0.96
      );
    }

    // GIA TRANG HỌ NGUYỄN PHÍA BẮC — Quy hoạch chữ U hướng Đông Nam chuẩn mực ("Nội ấm ngoại yên — Trước cau sau chuối")!
    const northCx = -6.8;
    const northCz = -44.2;
    const northRot = -25.0 * DEG2RAD;
    const northYardY = getTerrainElevation(northCx, northCz);
    const northYardGrp = new THREE.Group();
    northYardGrp.position.set(northCx, northYardY, northCz);
    northYardGrp.rotation.y = northRot;
    const northYard = new THREE.Mesh(
      new THREE.BoxGeometry(21.5, 0.56, 15.5),
      mats.courtyardBrickMat
    );
    northYard.position.y = -0.21;
    northYard.receiveShadow = true;
    northYardGrp.add(northYard);
    const northRiceMat = createPaddyDryingMatMesh(6.8, 4.8, paddyDryingMat);
    northRiceMat.position.set(0.6, 0.072, 0.4);
    northYardGrp.add(northRiceMat);
    registerDetailPropLod(northRiceMat, northYardGrp, 40.0, 90.0);
    root.add(northYardGrp);
    registry.withOwner('arch:san-gach-xom-bac', () => {
      addLocalFootprint(registry, northCx, northCz, northRot, 0, 0, 22.5, 16.5, 'courtyard');
      addLocalFloorSlab(registry, northCx, northCz, northRot, 0, 0, 21.5, 15.5, northYardY + 0.06);
    });
    registry.registerEditableEntity({
      id: 'arch:san-gach-xom-bac',
      label: 'Sân Gạch Phơi Thóc Gia Trang Họ Nguyễn (Khu X)',
      category: 'KienTruc',
      object3D: northYardGrp,
      worldX: northCx,
      worldY: northYardY,
      worldZ: northCz,
      rotY: northRot,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
      prefabType: 'san-gach-do',
    });

    // Nhà Chính 3 Gian chính Bắc nhìn về Đông Nam + Tả Vu (Tây) & Nhà Ngang Bếp (Đông) khép chữ U chuẩn thước thợ!
    buildHollowHouse({
      id: 'arch:xom-bac-1',
      label: 'Nhà Chính 3 Gian Gia Trang Họ Nguyễn (Khu X)',
      x: -3.33,
      z: -51.63,
      rotY: -25.0 * DEG2RAD,
      w: 6.8,
      scale: 1.18,
      isTiled: true,
      hasStudyDesk: true,
    });
    buildHollowHouse({
      id: 'arch:xom-bac-0',
      label: 'Tả Vu Gia Trang Họ Nguyễn (Khu X)',
      x: -15.88,
      z: -48.87,
      rotY: 65.0 * DEG2RAD,
      w: 5.4,
      scale: 1.08,
      isTiled: true,
      isSideWing: true,
    });
    const { gy: nbBepY } = buildHollowHouse({
      id: 'arch:xom-bac-2',
      label: 'Nhà Ngang Bếp Gia Trang Họ Nguyễn (Khu X)',
      x: 2.61,
      z: -40.25,
      rotY: -115.0 * DEG2RAD,
      w: 5.4,
      scale: 1.08,
      isTiled: true,
      isSideWing: true,
      hasLitHearth: true,
    });
    registry.addSmokeSource(new THREE.Vector3(2.61, nbBepY + 3.8, -40.25), 1.2, 'arch:xom-bac-2');
    buildHollowHouse({
      id: 'arch:xom-bac-3',
      label: 'Nhà Vách Đất Kho Thóc Đông Gia Trang Bắc (Khu X)',
      x: 11.4,
      z: -47.8,
      rotY: -25.0 * DEG2RAD,
      w: 6.0,
      scale: 1.06,
      isTiled: false,
    });

    // Cổng Ngõ Gạch đặt đúng trục chính sân mở ra nhánh đường gạch Bắc + Bình Phong + Hàng Cau + 2 Cánh Tường Vôi Khép Kín!
    spawnBrickPillarGate(
      'arch:cong-xom-bac',
      'Cổng Ngõ Mái Ngói Gia Trang Họ Nguyễn',
      -10.18,
      -36.95,
      -25.0 * DEG2RAD,
      0.96
    );
    spawnScrollScreen(
      'arch:binh-phong-xom-bac',
      'Bình Phong Cuốn Thư Gia Trang Họ Nguyễn',
      -8.55,
      -40.45,
      -25.0 * DEG2RAD,
      0.88
    );
    spawnSingleArecaPalm(
      'arch:cau-xom-bac-0',
      'Hàng Cau Trước Sân Gia Trang Bắc #1',
      -10.8,
      -43.2,
      0.4,
      0.92,
      1
    );
    spawnSingleArecaPalm(
      'arch:cau-xom-bac-1',
      'Hàng Cau Trước Sân Gia Trang Bắc #2',
      -3.8,
      -40.2,
      1.7,
      0.92,
      2
    );
    spawnRainwaterCistern(
      'arch:be-nuoc-xom-bac',
      'Bể Nước Mưa Gạch Cổ Bên Bếp Gia Trang Bắc',
      5.2,
      -45.2,
      -25.0 * DEG2RAD,
      0.92
    );
    spawnHaystack('arch:dong-rom-bac-0', 'Cây Rơm Vàng Vườn Bắc #1', -18.8, -36.4, 1.02);
    spawnHaystack('arch:dong-rom-bac-2', 'Cây Rơm Vàng Vườn Bắc #2', 8.8, -53.2, 1.06);
    // Hai cánh tường vôi thấp bám địa hình nối khít hai trụ Cổng Ngõ Gia Trang Họ Nguyễn khép vào Tả Vu & Nhà Bếp
    buildTerrainFollowingWallRibbon(
      'arch:tuong-xom-bac-0',
      'Tường Vôi Thấp Cánh Tây Cổng Gia Trang Họ Nguyễn',
      [
        [-12.81, -38.18],
        [-17.20, -40.23],
        [-16.05, -45.58],
      ],
      { height: 1.24, thickness: 0.32 }
    );
    buildTerrainFollowingWallRibbon(
      'arch:tuong-xom-bac-1',
      'Tường Vôi Thấp Cánh Đông Cổng Gia Trang Họ Nguyễn',
      [
        [-7.55, -35.72],
        [-1.84, -33.06],
        [0.22, -37.98],
      ],
      { height: 1.24, thickness: 0.32 }
    );
  }

  // =========================================================================
  // 3. KHU III — LÒ GẠCH CŨ ĐẠI HOÀNG & 6 NẾP NHÀ XÓM NGHÈO (`03_Lo_Gach_Xom_Ngheo`)
  // =========================================================================
  {
    // Lò Gạch Cũ Đại Hoàng (`lo_gach_cu_dai_hoang.glb` đúng tâm `Lo_Gach_Cu_Ruin`: `[-61.56, -7.30]`)
    const kx = -61.56;
    const kz = -7.3;
    const kRot = 0.52;
    const kScale = 1.18;
    const ky = getTerrainElevation(kx, kz);
    const kiln = new THREE.Group();
    kiln.name = 'Lo_Gach_Cu_Dai_Hoang_Blender3D';
    kiln.position.set(kx, ky - 0.04, kz);
    kiln.rotation.y = kRot;
    kiln.scale.setScalar(kScale);
    root.add(kiln);

    whenHeroReady('loGachCu', (proto) => {
      kiln.add(proto.clone(true));
    });
    registerShadowLodGroup(kiln, kx, kz, 62, 80, null, Infinity);

    // Warm smoldering charcoal glow + Thị Nở's steaming Cháo Hành clay pot + dry golden straw bed + 3D Curved Brick Crime Wall inside Safe House Lò Gạch Cũ!
    const kilnEmbers = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), emberMat);
    kilnEmbers.position.set(0.55, 0.12, -0.35);
    kiln.add(kilnEmbers);
    kiln.add(createVietnameseOilLamp(mats, registry, new THREE.Vector3(0.55, 0.18, -0.35), 2.45, 11));

    const kilnStrawBedGrp = new THREE.Group();
    kilnStrawBedGrp.name = 'O_Rom_Nghi_Dem_Lo_Gach';
    kilnStrawBedGrp.position.set(-1.32, 0.058, -0.78);
    kilnStrawBedGrp.rotation.y = 0.36;
    const kilnTatteredMat = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, 0.045, 0.98),
      goldenStrawMat || paddyDryingMat
    );
    kilnTatteredMat.receiveShadow = true;
    kilnStrawBedGrp.add(kilnTatteredMat);
    const strawPillow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.12, 0.68, 8),
      goldenStrawMat || paddyDryingMat
    );
    strawPillow.rotation.x = Math.PI * 0.5;
    strawPillow.position.set(-0.56, 0.09, 0);
    kilnStrawBedGrp.add(strawPillow);
    kiln.add(kilnStrawBedGrp);

    // Nồi đất & Bát Cháo Hành nóng hổi Thị Nở ủ cạnh bếp than Lò Gạch Cũ (`kiln-chao-hanh-pot`)
    const chaoPotGrp = new THREE.Group();
    chaoPotGrp.name = 'Noi_Chao_Hanh_Thi_No_Lo_Gach';
    chaoPotGrp.position.set(0.76, 0.06, -0.52);
    const clayPotBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      forensicClayPotMat
    );
    clayPotBody.scale.set(1.0, 0.78, 1.0);
    clayPotBody.position.y = 0.12;
    clayPotBody.castShadow = true;
    chaoPotGrp.add(clayPotBody);
    const clayPotRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.02, 6, 12),
      forensicClayPotMat
    );
    clayPotRim.rotation.x = Math.PI * 0.5;
    clayPotRim.position.y = 0.22;
    chaoPotGrp.add(clayPotRim);
    const chaoSurface = new THREE.Mesh(
      new THREE.CircleGeometry(0.10, 10),
      forensicParchmentMat
    );
    chaoSurface.rotation.x = -Math.PI * 0.5;
    chaoSurface.position.set(0.28, 0.09, 0.14);
    chaoPotGrp.add(chaoSurface);
    whenProtoReady('woodBowl', (pBowl) => {
      const chaoBowl = pBowl.clone(true);
      chaoBowl.position.set(0.28, 0.01, 0.14);
      chaoBowl.scale.multiplyScalar(1.28);
      chaoPotGrp.add(chaoBowl);
    });
    kiln.add(chaoPotGrp);

    whenProtoReady('wineJug', (pJug) => {
      const safeJug = pJug.clone(true);
      safeJug.position.set(-0.94, 0.08, -0.34);
      safeJug.rotation.set(0.05, 0.6, 0.08);
      kiln.add(safeJug);
    });

    // =========================================================================
    // BỨC TƯỜNG GẠCH PHÁ ÁN 3D (`3D Brick Crime Wall`) ÔM CONG VÁCH TRONG LÒ GẠCH CŨ
    // Vách gạch nung ám khói 3D thực thụ + 2 đĩa đèn dầu sành + 15 bản vẽ than giấy dó rách mép (2048x1536) + dây đay đỏ võng tự nhiên (`TubeGeometry`)!
    // =========================================================================
    const wallDoorTheta = 1.12;
    const wallCenterTheta = wallDoorTheta + Math.PI;
    const wallRadiusLocal = 3.38;

    // 1. Xây dựng Vách Gạch Nung Cổ Ám Khói Ôm Cong Phía Sau 15 Tờ Ký Họa (`rInner = 3.415m`, `height = 2.38m`, giật cấp gạch vỡ tự nhiên)
    let kilnBrickWallTex = null;
    if (typeof document !== 'undefined') {
      const bwCanvas = document.createElement('canvas');
      bwCanvas.width = 1024;
      bwCanvas.height = 512;
      const bctx = bwCanvas.getContext('2d');
      // Vữa vôi tro xám sẫm lùi sâu
      bctx.fillStyle = '#2d2520';
      bctx.fillRect(0, 0, 1024, 512);

      const courses = 18;
      const bricksPerCourse = 14;
      const cH = 512 / courses;
      const bW = 1024 / bricksPerCourse;
      const brickPalette = ['#6e2b1d', '#7d3423', '#5a2217', '#853b27', '#4b1d15', '#732f20'];
      let seed = 1941;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      for (let r = 0; r < courses; r++) {
        const y = r * cH;
        const stagger = (r % 2) * (bW * 0.5);
        for (let c = -1; c <= bricksPerCourse; c++) {
          const x = c * bW + stagger;
          const baseCol = brickPalette[Math.floor(rand() * brickPalette.length)];
          const padX = 3.5 + rand() * 1.5;
          const padY = 3.0 + rand() * 1.2;
          const w = bW - padX * 2;
          const h = cH - padY * 2;
          bctx.fillStyle = baseCol;
          bctx.fillRect(x + padX, y + padY, w, h);
          // Cạnh trên bắt sáng đèn dầu ấm & cạnh dưới đổ bóng mạch vữa
          bctx.fillStyle = 'rgba(235, 165, 110, 0.16)';
          bctx.fillRect(x + padX, y + padY, w, 2.5);
          bctx.fillStyle = 'rgba(14, 8, 6, 0.45)';
          bctx.fillRect(x + padX, y + padY + h - 3, w, 3);
          // Vệt xém lửa lò nung thủ công Đại Hoàng
          if (rand() < 0.34) {
            bctx.fillStyle = 'rgba(20, 12, 10, 0.36)';
            bctx.beginPath();
            bctx.ellipse(
              x + padX + w * (0.3 + rand() * 0.4),
              y + padY + h * 0.5,
              w * 0.32,
              h * 0.36,
              rand() * 0.5,
              0,
              Math.PI * 2
            );
            bctx.fill();
          }
        }
      }
      // Ám khói muội than đen ở chân lò và vòm trên + quầng ấm đèn dầu ở giữa tường
      const sootGrad = bctx.createLinearGradient(0, 0, 0, 512);
      sootGrad.addColorStop(0.0, 'rgba(12, 8, 7, 0.62)');
      sootGrad.addColorStop(0.24, 'rgba(24, 15, 12, 0.16)');
      sootGrad.addColorStop(0.68, 'rgba(28, 16, 12, 0.12)');
      sootGrad.addColorStop(1.0, 'rgba(10, 7, 6, 0.72)');
      bctx.fillStyle = sootGrad;
      bctx.fillRect(0, 0, 1024, 512);

      // Vết nứt vữa cổ & vạch phấn than đếm giờ 72h trên mặt gạch
      bctx.strokeStyle = 'rgba(18, 12, 10, 0.68)';
      bctx.lineWidth = 3;
      for (const [sx, sy, mx, my, ex, ey] of [
        [190, 40, 224, 180, 206, 330],
        [760, 70, 735, 220, 772, 390],
      ]) {
        bctx.beginPath();
        bctx.moveTo(sx, sy);
        bctx.quadraticCurveTo(mx, my, ex, ey);
        bctx.stroke();
      }
      kilnBrickWallTex = new THREE.CanvasTexture(bwCanvas);
      kilnBrickWallTex.colorSpace = THREE.SRGBColorSpace;
      kilnBrickWallTex.wrapS = THREE.RepeatWrapping;
      kilnBrickWallTex.wrapT = THREE.ClampToEdgeWrapping;
    }

    const kilnBackingBrickMat = new THREE.MeshStandardMaterial({
      map: kilnBrickWallTex || mats.redBrickWallMat.map || null,
      bumpMap: kilnBrickWallTex || null,
      bumpScale: 0.032,
      color: kilnBrickWallTex ? 0xffffff : 0x6e2d1f,
      roughness: 0.90,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    // Dựng khối tường gạch cong thực thụ (`dTheta in [-0.94 .. +0.94]`, mặt trong `r = 3.418m`, dày `0.26m`, đỉnh vỡ giật bậc tự nhiên)
    {
      const segs = 28;
      const halfArc = 0.94;
      const rIn = wallRadiusLocal + 0.038;
      const rOut = rIn + 0.26;
      const positions = [];
      const uvs = [];
      const indices = [];

      const topHeightAt = (u01) => {
        const arch = Math.sin(u01 * Math.PI);
        const jag =
          Math.sin(u01 * 29.0) * 0.055 +
          Math.cos(u01 * 13.0) * 0.045;
        return 1.82 + arch * 0.56 + jag;
      };

      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const th = wallCenterTheta - halfArc + u * (halfArc * 2);
        const c = Math.cos(th);
        const sn = Math.sin(th);
        const hTop = topHeightAt(u);
        const uTex = u * 2.4;
        // 4 vertices per slice: 0=inBot, 1=inTop, 2=outTop, 3=outBot
        positions.push(
          c * rIn, -0.02, sn * rIn,
          c * rIn, hTop, sn * rIn,
          c * rOut, hTop - 0.05, sn * rOut,
          c * rOut, -0.02, sn * rOut
        );
        uvs.push(
          uTex, 0.0,
          uTex, hTop / 2.38,
          uTex + 0.06, hTop / 2.38,
          uTex + 0.06, 0.0
        );
      }
      for (let s = 0; s < segs; s++) {
        const a = s * 4;
        const b = (s + 1) * 4;
        // Concave inner brick face (facing center of kiln)
        indices.push(a + 0, b + 0, b + 1, a + 0, b + 1, a + 1);
        // Stepped brick crown top face
        indices.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
        // Outer brick shell face
        indices.push(a + 3, a + 2, b + 2, a + 3, b + 2, b + 3);
      }
      // End caps
      indices.push(0, 1, 2, 0, 2, 3);
      const last = segs * 4;
      indices.push(last + 0, last + 3, last + 2, last + 0, last + 2, last + 1);

      const curvedWallGeo = new THREE.BufferGeometry();
      curvedWallGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      curvedWallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      curvedWallGeo.setIndex(indices);
      curvedWallGeo.computeVertexNormals();

      const curvedBrickWallMesh = new THREE.Mesh(curvedWallGeo, kilnBackingBrickMat);
      curvedBrickWallMesh.name = 'Vach_Gach_Cong_Pha_An_Lo_Gach_3D';
      curvedBrickWallMesh.receiveShadow = true;
      curvedBrickWallMesh.castShadow = true;
      kiln.add(curvedBrickWallMesh);
    }

    const CRIME_WALL_CARDS_SPEC = [
      { id: 'clue-vet-dao-nguc', code: 'M1', caption: 'Dao bầu không bắn tia', col: 0, row: 0, dTheta: -0.70, yLocal: 1.62 },
      { id: 'clue-sac-mat-tu-thi', code: 'M3', caption: 'Môi & móng tay tím đen', col: 2, row: 0, dTheta: -0.43, yLocal: 1.68 },
      { id: 'clue-vet-hoen-tu-thi', code: 'M5', caption: 'Hoen tử thi đóng ở lưng', col: 4, row: 0, dTheta: -0.16, yLocal: 1.64 },
      { id: 'clue-chi-to-hoa-hien', code: 'M9', caption: 'Tơ hoa hiên mắc đinh sắt', col: 3, row: 1, dTheta: 0.14, yLocal: 1.66 },
      { id: 'clue-guoc-moc-ba-ba', code: 'M12', caption: 'Guốc mộc kẹt lá chuối', col: 0, row: 2, dTheta: 0.42, yLocal: 1.64 },
      { id: 'clue-ao-lua-so-no-buong', code: 'M13', caption: 'Hũ gạo giấu Sổ Nợ Gốc', col: 1, row: 2, dTheta: 0.69, yLocal: 1.58 },

      { id: 'clue-de-giay-kho', code: 'M4', caption: 'Đế giày vải khô sạch bùn', col: 3, row: 0, dTheta: -0.62, yLocal: 1.15 },
      { id: 'clue-dan-cho-ba-kien', code: 'M7', caption: 'Chó dữ im tiếng đêm án', col: 1, row: 1, dTheta: -0.33, yLocal: 1.13 },
      { id: 'clue-ba-la-ngon-bep', code: 'M8', caption: 'Bã Lá Ngón & Chìa đồng', col: 2, row: 1, dTheta: -0.04, yLocal: 1.17 },
      { id: 'clue-khay-thuoc-phien', code: 'M10', caption: 'Tẩu thuốc phiện pha đặc', col: 4, row: 1, dTheta: 0.25, yLocal: 1.15 },
      { id: 'clue-don-thuoc-lang-ky', code: 'ĐC1', caption: 'Thang thuốc gốc Lang Ký', col: 2, row: 2, dTheta: 0.55, yLocal: 1.13 },

      { id: 'clue-vet-mau-ao-chi', code: 'M2', caption: 'Máu quệt áo & Cà độc dược', col: 1, row: 0, dTheta: -0.48, yLocal: 0.70 },
      { id: 'clue-tu-the-co-cung', code: 'M6', caption: 'Tay co cứng & vệt kéo lê', col: 0, row: 1, dTheta: -0.16, yLocal: 0.68 },
      { id: 'clue-dong-bac-tu-lang', code: 'BẪY1', caption: 'Bầu rượu & 2 hào Tự Lãng', col: 3, row: 2, dTheta: 0.18, yLocal: 0.70 },
      { id: 'clue-dau-chan-doi-tao', code: 'BẪY2', caption: 'Vết giày đinh ngoài tường', col: 4, row: 2, dTheta: 0.52, yLocal: 0.68 },

      { id: 'clue-goi-ba-lao-hac', code: 'BẪY3', caption: 'Gói bả chó nhà Lão Hạc', col: 0, row: 3, dTheta: -0.66, yLocal: 0.30 },
      { id: 'clue-sach-duoc-ong-giao', code: 'BẪY4', caption: 'Sách độc thảo Ông Giáo', col: 1, row: 3, dTheta: -0.24, yLocal: 0.28 },
      { id: 'clue-vet-keo-ben-do', code: 'BẪY5', caption: 'Mái chèo nhựa sú Bến Đò', col: 2, row: 3, dTheta: 0.24, yLocal: 0.28 },
      { id: 'clue-vo-dao-hau-cung', code: 'BẪY6', caption: 'Giá trống mất dao Đình', col: 3, row: 3, dTheta: 0.66, yLocal: 0.30 },
    ];

    // 2. Bức họa Atlas 2048x2048 (`409x512` mỗi tờ giấy dó rách mép, vẽ than củi, mực nho & vết máu Đông Dương 1938 — 0 mặt cười, 0 người que!)
    let crimeWallAtlasTex = null;
    if (typeof document !== 'undefined') {
      const cwCanvas = document.createElement('canvas');
      cwCanvas.width = 2048;
      cwCanvas.height = 2048;
      const ctx = cwCanvas.getContext('2d');
      ctx.clearRect(0, 0, cwCanvas.width, cwCanvas.height);
      const cols = 5;
      const rows = 4;
      const cellW = cwCanvas.width / cols;
      const cellH = cwCanvas.height / rows;

      const drawForensicSpecimen1938 = (g, code, cxp, cyp) => {
        g.save();
        g.translate(cxp, cyp);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        const charcoal = '#1d1814';
        const sepia = '#4a3525';
        const blood = '#6e1612';
        const vermilion = '#a8341c';
        const leafGreen = '#3e5428';

        // Soft charcoal smudge backdrop behind every specimen
        const sm = g.createRadialGradient(0, 0, 12, 0, 0, 128);
        sm.addColorStop(0, 'rgba(42, 31, 22, 0.16)');
        sm.addColorStop(1, 'rgba(42, 31, 22, 0.0)');
        g.fillStyle = sm;
        g.beginPath();
        g.arc(0, 0, 128, 0, Math.PI * 2);
        g.fill();

        g.strokeStyle = charcoal;
        g.fillStyle = charcoal;
        g.lineWidth = 4.2;

        if (code === 'M1') {
          // Curved Vietnamese Dao Bầu plunged into chest collar + dark non-spatter venous pool
          g.strokeStyle = sepia;
          g.lineWidth = 3.0;
          g.beginPath();
          g.moveTo(-110, 48);
          g.quadraticCurveTo(0, 22, 110, 52);
          g.moveTo(-48, 36);
          g.lineTo(-4, 78);
          g.lineTo(44, 36);
          g.stroke();
          // Dark venous pool
          g.fillStyle = blood;
          g.beginPath();
          g.ellipse(4, 48, 46, 18, 0.1, 0, Math.PI * 2);
          g.fill();
          // Curved belly Dao Bầu blade + brass bolster + turned wooden handle
          g.fillStyle = '#3c3a38';
          g.strokeStyle = charcoal;
          g.lineWidth = 4.2;
          g.beginPath();
          g.moveTo(-12, 46);
          g.lineTo(-44, -26);
          g.lineTo(-14, -38);
          g.quadraticCurveTo(26, -2, 8, 46);
          g.closePath();
          g.fill();
          g.stroke();
          // Turned wooden handle
          g.fillStyle = '#5a3319';
          g.beginPath();
          g.moveTo(-46, -28);
          g.quadraticCurveTo(-76, -68, -82, -96);
          g.quadraticCurveTo(-66, -112, -52, -98);
          g.quadraticCurveTo(-30, -72, -16, -38);
          g.closePath();
          g.fill();
          g.stroke();
        } else if (code === 'M2') {
          // Peasant tunic lapel with horizontal blood hand-smear + overturned cup & spiny Datura pod
          g.fillStyle = '#8b7358';
          g.beginPath();
          g.moveTo(-98, -78);
          g.lineTo(-14, -78);
          g.lineTo(4, 58);
          g.lineTo(-106, 52);
          g.closePath();
          g.fill();
          g.stroke();
          g.strokeStyle = blood;
          g.lineWidth = 12;
          g.beginPath();
          g.moveTo(-88, -18);
          g.quadraticCurveTo(-48, -6, -10, -14);
          g.moveTo(-82, 8);
          g.quadraticCurveTo(-44, 18, -16, 12);
          g.stroke();
          // Overturned cup + prickly Datura pod
          g.strokeStyle = charcoal;
          g.lineWidth = 4;
          g.beginPath();
          g.ellipse(56, 18, 28, 20, 0.45, 0, Math.PI * 2);
          g.stroke();
          g.fillStyle = leafGreen;
          g.beginPath();
          g.arc(68, -42, 22, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          for (let a = 0; a < 10; a++) {
            const ang = (a / 10) * Math.PI * 2;
            g.beginPath();
            g.moveTo(68 + Math.cos(ang) * 22, -42 + Math.sin(ang) * 22);
            g.lineTo(68 + Math.cos(ang) * 34, -42 + Math.sin(ang) * 34);
            g.stroke();
          }
        } else if (code === 'M3') {
          // Anatomical 5-fingered human hand with purple-black cyanotic nail beds + side-profile cyanotic lips (ZERO smiley face!)
          g.fillStyle = '#c8b698';
          g.strokeStyle = charcoal;
          g.lineWidth = 3.8;
          // Palm + 5 anatomical fingers
          g.beginPath();
          g.moveTo(-48, 86);
          g.lineTo(-56, 22);
          // Thumb
          g.quadraticCurveTo(-92, 4, -86, -24);
          g.quadraticCurveTo(-72, -30, -56, -4);
          // Index
          g.lineTo(-52, -78);
          g.quadraticCurveTo(-40, -90, -30, -76);
          g.lineTo(-28, -16);
          // Middle
          g.lineTo(-22, -96);
          g.quadraticCurveTo(-10, -108, 0, -94);
          g.lineTo(0, -18);
          // Ring
          g.lineTo(8, -84);
          g.quadraticCurveTo(20, -94, 28, -80);
          g.lineTo(24, -12);
          // Little finger
          g.lineTo(36, -58);
          g.quadraticCurveTo(48, -66, 52, -52);
          g.lineTo(42, 26);
          g.lineTo(28, 86);
          g.closePath();
          g.fill();
          g.stroke();
          // Dark cyanotic purple-black fingernails!
          g.fillStyle = '#2d1436';
          for (const [nx, ny] of [
            [-80, -20],
            [-41, -78],
            [-11, -96],
            [18, -83],
            [44, -56],
          ]) {
            g.beginPath();
            g.ellipse(nx, ny, 6.5, 8.5, 0, 0, Math.PI * 2);
            g.fill();
          }
          // Callout side-profile nose/chin & cyanotic dark-purple lips on right
          g.strokeStyle = sepia;
          g.lineWidth = 3.2;
          g.beginPath();
          g.moveTo(76, -82);
          g.lineTo(98, -48);
          g.lineTo(82, -38);
          g.moveTo(82, 4);
          g.quadraticCurveTo(92, 32, 68, 46);
          g.stroke();
          g.fillStyle = '#321438';
          g.beginPath();
          g.ellipse(86, -22, 14, 6, -0.1, 0, Math.PI * 2);
          g.ellipse(85, -10, 13, 6.5, 0.1, 0, Math.PI * 2);
          g.fill();
        } else if (code === 'M4') {
          // Detailed dry white-stitched cloth shoe sole in profile & bottom view
          g.fillStyle = '#e5dcc4';
          g.beginPath();
          g.ellipse(-28, 0, 34, 92, -0.08, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.setLineDash([7, 6]);
          g.lineWidth = 2.6;
          g.beginPath();
          g.ellipse(-28, 0, 24, 80, -0.08, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
          // Side profile shoe
          g.fillStyle = '#322d29';
          g.beginPath();
          g.moveTo(32, 68);
          g.lineTo(106, 68);
          g.quadraticCurveTo(108, 36, 82, 28);
          g.lineTo(44, -18);
          g.lineTo(28, -14);
          g.lineTo(28, 56);
          g.closePath();
          g.fill();
          g.stroke();
          g.fillStyle = '#ece3cc';
          g.fillRect(28, 58, 78, 12);
          g.strokeRect(28, 58, 78, 12);
        } else if (code === 'M5') {
          // Human dorsal torso & shoulder blades with dark purple Livor Mortis pooling
          g.fillStyle = '#cbb899';
          g.beginPath();
          g.moveTo(-64, -84);
          g.quadraticCurveTo(0, -98, 64, -84);
          g.quadraticCurveTo(88, -32, 68, 82);
          g.lineTo(-68, 82);
          g.quadraticCurveTo(-88, -32, -64, -84);
          g.closePath();
          g.fill();
          g.stroke();
          // Spine & scapulae
          g.strokeStyle = sepia;
          g.lineWidth = 2.8;
          g.beginPath();
          g.moveTo(0, -84);
          g.lineTo(0, 78);
          g.moveTo(-48, -56);
          g.quadraticCurveTo(-22, -24, -44, 6);
          g.moveTo(48, -56);
          g.quadraticCurveTo(22, -24, 44, 6);
          g.stroke();
          // Fixed dark purple Livor Mortis patches on back
          g.fillStyle = 'rgba(64, 20, 58, 0.58)';
          g.beginPath();
          g.ellipse(-32, -16, 26, 48, 0.1, 0, Math.PI * 2);
          g.ellipse(32, -16, 26, 48, -0.1, 0, Math.PI * 2);
          g.ellipse(0, 44, 44, 24, 0, 0, Math.PI * 2);
          g.fill();
        } else if (code === 'M6') {
          // Rigor-mortis stiff bent arm suspended off floor + parallel heel drag tracks
          g.strokeStyle = sepia;
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(-110, 62);
          g.lineTo(110, 62);
          g.stroke();
          // Parallel drag tracks
          g.strokeStyle = 'rgba(54, 42, 32, 0.65)';
          g.lineWidth = 9;
          g.beginPath();
          g.moveTo(-102, -64);
          g.lineTo(-18, 48);
          g.moveTo(-68, -74);
          g.lineTo(18, 42);
          g.stroke();
          // Stiff bent forearm hovering above floor line
          g.fillStyle = '#c8b494';
          g.strokeStyle = charcoal;
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(12, -68);
          g.lineTo(54, -8);
          g.lineTo(102, 16);
          g.lineTo(94, 32);
          g.lineTo(36, 8);
          g.lineTo(-6, -54);
          g.closePath();
          g.fill();
          g.stroke();
        } else if (code === 'M7') {
          // Vietnamese Spitz guard dog profile (erect ears, tapered snout) + clean clay bowl
          g.fillStyle = '#4a3a2a';
          g.beginPath();
          g.moveTo(-88, 56);
          g.lineTo(-74, -22);
          g.lineTo(-68, -74); // Left ear
          g.lineTo(-46, -44);
          g.lineTo(-30, -78); // Right ear
          g.lineTo(-16, -42);
          g.lineTo(36, -28); // Snout
          g.lineTo(34, -8);
          g.lineTo(-4, -2);
          g.lineTo(-12, 56);
          g.closePath();
          g.fill();
          g.stroke();
          // Scrubbed clay bowl
          g.fillStyle = '#8c5233';
          g.beginPath();
          g.moveTo(28, 34);
          g.lineTo(106, 34);
          g.lineTo(92, 66);
          g.lineTo(42, 66);
          g.closePath();
          g.fill();
          g.stroke();
        } else if (code === 'M8') {
          // Pointed Lá Ngón leaves/roots + detailed butterfly-bow notched antique brass key
          g.fillStyle = leafGreen;
          for (const [lx, ly, rot] of [
            [-68, -32, -0.5],
            [-36, -56, 0.2],
            [-78, 16, -1.1],
          ]) {
            g.save();
            g.translate(lx, ly);
            g.rotate(rot);
            g.beginPath();
            g.moveTo(0, -34);
            g.quadraticCurveTo(18, 0, 0, 34);
            g.quadraticCurveTo(-18, 0, 0, -34);
            g.fill();
            g.stroke();
            g.restore();
          }
          // Antique butterfly brass key
          g.strokeStyle = charcoal;
          g.fillStyle = '#c49638';
          g.lineWidth = 4;
          g.beginPath();
          g.ellipse(-18, 12, 22, 16, -0.4, 0, Math.PI * 2);
          g.ellipse(-4, 34, 22, 16, 0.4, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.beginPath();
          g.moveTo(8, 22);
          g.lineTo(98, 22);
          g.lineTo(98, 52);
          g.moveTo(82, 22);
          g.lineTo(82, 46);
          g.moveTo(66, 22);
          g.lineTo(66, 52);
          g.stroke();
        } else if (code === 'M9') {
          // Forged square-headed iron nail in wood grain + wavy marigold-vermilion silk thread
          g.fillStyle = '#3b3430';
          g.beginPath();
          g.moveTo(-64, -74);
          g.lineTo(-24, -74);
          g.lineTo(-34, -56);
          g.lineTo(-38, 62);
          g.lineTo(-44, 80);
          g.lineTo(-50, 62);
          g.lineTo(-54, -56);
          g.closePath();
          g.fill();
          g.stroke();
          // Wavy marigold-vermilion silk strand + dark blood droplets
          g.strokeStyle = vermilion;
          g.lineWidth = 6.5;
          g.beginPath();
          g.moveTo(-44, -36);
          g.bezierCurveTo(12, -78, -6, 28, 54, -8);
          g.bezierCurveTo(96, -30, 64, 58, 98, 72);
          g.stroke();
          g.fillStyle = blood;
          g.beginPath();
          g.arc(-18, -32, 9, 0, Math.PI * 2);
          g.arc(32, -10, 7, 0, Math.PI * 2);
          g.fill();
        } else if (code === 'M10') {
          // Opium tray, long bamboo pipe with damper bowl, and glass-chimney oil lamp
          g.fillStyle = '#362a22';
          g.fillRect(-104, 42, 208, 18);
          g.strokeRect(-104, 42, 208, 18);
          // Long bamboo pipe
          g.strokeStyle = '#6e4e2a';
          g.lineWidth = 9;
          g.beginPath();
          g.moveTo(-98, -28);
          g.lineTo(96, 22);
          g.stroke();
          g.strokeStyle = charcoal;
          g.lineWidth = 3.5;
          g.beginPath();
          g.arc(46, 6, 16, 0, Math.PI * 2);
          g.fillStyle = '#7c3622';
          g.fill();
          g.stroke();
          // Glass lamp
          g.fillStyle = '#d8a444';
          g.beginPath();
          g.moveTo(-36, 42);
          g.lineTo(-8, 42);
          g.lineTo(-14, -18);
          g.lineTo(-30, -18);
          g.closePath();
          g.fill();
          g.stroke();
        } else if (code === 'M12') {
          // Pair of waisted Vietnamese wooden clogs (guốc mộc eo thon) + green banana leaf shred
          for (const [ox, rot] of [
            [-42, -0.12],
            [38, 0.14],
          ]) {
            g.save();
            g.translate(ox, 4);
            g.rotate(rot);
            g.fillStyle = '#6d4428';
            g.beginPath();
            g.moveTo(-22, -74);
            g.quadraticCurveTo(0, -86, 22, -74);
            g.quadraticCurveTo(26, -36, 14, -4);
            g.quadraticCurveTo(10, 20, 20, 56);
            g.quadraticCurveTo(0, 76, -20, 56);
            g.quadraticCurveTo(-10, 20, -14, -4);
            g.quadraticCurveTo(-26, -36, -22, -74);
            g.closePath();
            g.fill();
            g.stroke();
            // Velvet strap
            g.fillStyle = '#1f1d20';
            g.fillRect(-23, -46, 46, 18);
            g.restore();
          }
          // Torn banana leaf wedged under right strap
          g.fillStyle = leafGreen;
          g.beginPath();
          g.moveTo(52, -36);
          g.lineTo(98, -58);
          g.lineTo(86, -12);
          g.closePath();
          g.fill();
          g.stroke();
        } else if (code === 'M13') {
          // Bulged stoneware rice jar with stitched Black Debt Ledger protruding + torn marigold silk hem
          g.fillStyle = '#734228';
          g.beginPath();
          g.moveTo(-74, -22);
          g.lineTo(-12, -22);
          g.quadraticCurveTo(14, 24, -8, 76);
          g.lineTo(-78, 76);
          g.quadraticCurveTo(-100, 24, -74, -22);
          g.closePath();
          g.fill();
          g.stroke();
          // Stitched black ledger sticking out of white rice
          g.fillStyle = '#f0e8d4';
          g.beginPath();
          g.ellipse(-43, -22, 30, 10, 0, 0, Math.PI * 2);
          g.fill();
          g.save();
          g.translate(-34, -52);
          g.rotate(0.28);
          g.fillStyle = '#201c1a';
          g.fillRect(-26, -36, 54, 68);
          g.strokeRect(-26, -36, 54, 68);
          g.fillStyle = vermilion;
          g.fillRect(4, -24, 14, 42);
          g.restore();
          // Torn marigold silk robe hem on right
          g.fillStyle = vermilion;
          g.beginPath();
          g.moveTo(28, -56);
          g.lineTo(92, -48);
          g.lineTo(84, 58);
          g.lineTo(66, 42);
          g.lineTo(52, 66);
          g.lineTo(34, 46);
          g.closePath();
          g.fill();
          g.stroke();
        } else if (code === 'ĐC1') {
          // Folded apothecary giấy bản herb packet tied crosswise + brass balance scale
          g.fillStyle = '#e3d2ab';
          g.beginPath();
          g.moveTo(-42, -56);
          g.lineTo(16, -2);
          g.lineTo(-42, 54);
          g.lineTo(-100, -2);
          g.closePath();
          g.fill();
          g.stroke();
          g.strokeStyle = vermilion;
          g.lineWidth = 3.2;
          g.beginPath();
          g.moveTo(-72, -30);
          g.lineTo(-12, 28);
          g.moveTo(-12, -30);
          g.lineTo(-72, 28);
          g.stroke();
          // Miniature brass scale (cân tiểu ly)
          g.strokeStyle = charcoal;
          g.lineWidth = 3.5;
          g.beginPath();
          g.moveTo(20, -48);
          g.lineTo(104, -36);
          g.moveTo(86, -38);
          g.lineTo(68, 22);
          g.moveTo(86, -38);
          g.lineTo(104, 22);
          g.stroke();
          g.fillStyle = '#c49638';
          g.beginPath();
          g.arc(86, 24, 20, 0, Math.PI);
          g.fill();
          g.stroke();
        } else if (code === 'BẪY1') {
          // Double-bulb calabash wine gourd (bầu rượu hồ lô) + 2 embossed silver Indochina coins
          g.fillStyle = '#b4833e';
          g.beginPath();
          g.arc(-44, -42, 24, 0, Math.PI * 2);
          g.arc(-44, 18, 38, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.fillStyle = leafGreen;
          g.fillRect(-52, -78, 16, 16);
          g.strokeRect(-52, -78, 16, 16);
          // Two embossed silver coins
          for (const [cxC, cyC] of [
            [42, 4],
            [74, 36],
          ]) {
            g.fillStyle = '#dce0e4';
            g.beginPath();
            g.arc(cxC, cyC, 26, 0, Math.PI * 2);
            g.fill();
            g.stroke();
            g.lineWidth = 2;
            g.beginPath();
            g.arc(cxC, cyC, 19, 0, Math.PI * 2);
            g.stroke();
            g.lineWidth = 4;
          }
        } else {
          // BẪY2: Deep hobnailed leather boot-sole tread imprints + bent grass outside brick wall
          for (const [bx, by, rot] of [
            [-40, -6, 0.14],
            [36, 12, -0.12],
          ]) {
            g.save();
            g.translate(bx, by);
            g.rotate(rot);
            g.fillStyle = 'rgba(42, 33, 26, 0.78)';
            g.beginPath();
            g.ellipse(0, -34, 24, 42, 0, 0, Math.PI * 2);
            g.fill();
            g.stroke();
            g.beginPath();
            g.ellipse(0, 44, 20, 24, 0, 0, Math.PI * 2);
            g.fill();
            g.stroke();
            g.fillStyle = '#141110';
            for (const [hx, hy] of [
              [-12, -54],
              [12, -54],
              [-14, -24],
              [14, -24],
              [-10, 44],
              [10, 44],
            ]) {
              g.beginPath();
              g.arc(hx, hy, 3.6, 0, Math.PI * 2);
              g.fill();
            }
            g.restore();
          }
        }
        g.restore();
      };

      for (let i = 0; i < CRIME_WALL_CARDS_SPEC.length; i++) {
        const sp = CRIME_WALL_CARDS_SPEC[i];
        const x0 = sp.col * cellW;
        const y0 = sp.row * cellH;
        const pad = 16;

        // Deckle-edged torn handmade giấy dó silhouette (`alphaTest` clips torn edges cleanly in 3D!)
        ctx.save();
        ctx.beginPath();
        const ptsTop = 10;
        for (let k = 0; k <= ptsTop; k++) {
          const px = x0 + pad + ((cellW - pad * 2) * k) / ptsTop;
          const jag = Math.sin(i * 3.1 + k * 2.3) * 5.5;
          if (k === 0) ctx.moveTo(px, y0 + pad + jag);
          else ctx.lineTo(px, y0 + pad + jag);
        }
        for (let k = 1; k <= ptsTop; k++) {
          const py = y0 + pad + ((cellH - pad * 2) * k) / ptsTop;
          const jag = Math.cos(i * 2.7 + k * 1.9) * 5.5;
          ctx.lineTo(x0 + cellW - pad + jag, py);
        }
        for (let k = ptsTop - 1; k >= 0; k--) {
          const px = x0 + pad + ((cellW - pad * 2) * k) / ptsTop;
          const jag = Math.sin(i * 1.7 + k * 2.9) * 6.5;
          ctx.lineTo(px, y0 + cellH - pad + jag);
        }
        for (let k = ptsTop - 1; k >= 1; k--) {
          const py = y0 + pad + ((cellH - pad * 2) * k) / ptsTop;
          const jag = Math.cos(i * 4.1 + k * 2.1) * 5.5;
          ctx.lineTo(x0 + pad + jag, py);
        }
        ctx.closePath();

        const paperGrad = ctx.createRadialGradient(
          x0 + cellW * 0.48,
          y0 + cellH * 0.46,
          30,
          x0 + cellW * 0.5,
          y0 + cellH * 0.5,
          cellW * 0.68
        );
        paperGrad.addColorStop(0.0, '#e8d8b5');
        paperGrad.addColorStop(0.68, '#d6c197');
        paperGrad.addColorStop(1.0, '#b3986c');
        ctx.fillStyle = paperGrad;
        ctx.fill();
        ctx.clip();

        // Aged giấy dó fiber streaks & damp corner tea/soot stains
        ctx.strokeStyle = 'rgba(92, 68, 42, 0.14)';
        ctx.lineWidth = 1.5;
        for (let f = 0; f < 26; f++) {
          const fy = y0 + 24 + ((f * 37 + i * 19) % (cellH - 48));
          ctx.beginPath();
          ctx.moveTo(x0 + 20, fy);
          ctx.lineTo(x0 + cellW - 20, fy + ((f % 3) - 1) * 8);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(72, 46, 26, 0.18)';
        ctx.beginPath();
        ctx.arc(x0 + cellW - 28, y0 + cellH - 26, 54, 0, Math.PI * 2);
        ctx.fill();

        // Double charcoal & sepia border frame
        ctx.strokeStyle = '#2d231b';
        ctx.lineWidth = 5;
        ctx.strokeRect(x0 + 28, y0 + 28, cellW - 56, cellH - 56);
        ctx.strokeStyle = 'rgba(58, 42, 28, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x0 + 36, y0 + 36, cellW - 72, cellH - 72);

        // Vermilion seal stamp & bold charcoal code header
        ctx.strokeStyle = '#9c2c1c';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(x0 + 48, y0 + 46, 98, 42);
        ctx.fillStyle = '#231b15';
        ctx.font = 'bold 28px "Noto Serif", serif';
        ctx.textAlign = 'center';
        ctx.fillText('CHÍ', x0 + 97, y0 + 77);

        // Detailed 1938 charcoal & sepia forensic drawing in center
        if (['BẪY3', 'BẪY4', 'BẪY5', 'BẪY6'].includes(sp.code)) {
          drawWallSketch(ctx, sp.id, x0 + 40, y0 + 134, cellW - 80, 228);
        } else {
          drawForensicSpecimen1938(ctx, sp.code, x0 + cellW * 0.5, y0 + cellH * 0.52);
        }

        // Handwritten-style charcoal field caption at bottom
        ctx.fillStyle = '#241c16';
        ctx.font = 'italic 20px "Noto Serif", serif';
        ctx.textAlign = 'center';
        ctx.fillText(observations[sp.id][0], x0 + cellW * 0.5, y0 + cellH - 52, cellW - 92);
        ctx.restore();
      }
      crimeWallAtlasTex = new THREE.CanvasTexture(cwCanvas);
      crimeWallAtlasTex.colorSpace = THREE.SRGBColorSpace;
      crimeWallAtlasTex.anisotropy = 4;
      crimeWallAtlasTex.needsUpdate = true;
    }

    const crimeWallCardMat = new THREE.MeshStandardMaterial({
      map: crimeWallAtlasTex || null,
      color: crimeWallAtlasTex ? 0xffffff : 0xdfd0ad,
      alphaTest: crimeWallAtlasTex ? 0.32 : 0.0,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    // 3. Hai bệ gạch nhô & 2 đĩa đèn dầu sành bấc lửa ấm hắt sáng rực rỡ toàn bộ vách gạch cong!
    for (const lampOffTheta of [-0.34, 0.34]) {
      const lTh = wallCenterTheta + lampOffTheta;
      const shelfR = wallRadiusLocal - 0.14;
      const sxL = Math.cos(lTh) * shelfR;
      const szL = Math.sin(lTh) * shelfR;
      const corbelShelf = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.075, 0.24),
        kilnBackingBrickMat
      );
      corbelShelf.position.set(sxL, 0.40, szL);
      corbelShelf.rotation.y = Math.PI * 0.5 - lTh;
      kiln.add(corbelShelf);

      // Đĩa đèn dầu sành cổ (`ceramic oil-lamp saucer`) trên bệ gạch
      const saucerMesh = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.001, 0.0),
            new THREE.Vector2(0.055, 0.0),
            new THREE.Vector2(0.082, 0.026),
            new THREE.Vector2(0.068, 0.028),
            new THREE.Vector2(0.045, 0.008),
          ],
          12
        ),
        forensicClayPotMat
      );
      saucerMesh.position.set(sxL * 0.96, 0.438, szL * 0.96);
      kiln.add(saucerMesh);

      kiln.add(
        createVietnameseOilLamp(
          mats,
          registry,
          new THREE.Vector3(sxL * 0.94, 0.45, szL * 0.94),
          2.85,
          10.5
        )
      );
    }
    // Pre-warm scrap of giấy dó always visible on left brick shelf so `crimeWallCardMat` compiles at boot (+0 runtime shader compiles!)
    {
      const pTh = wallCenterTheta - 0.34;
      const prewarmNote = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.16), crimeWallCardMat);
      prewarmNote.rotation.x = -Math.PI * 0.5;
      prewarmNote.position.set(
        Math.cos(pTh) * (wallRadiusLocal - 0.12),
        0.442,
        Math.sin(pTh) * (wallRadiusLocal - 0.12)
      );
      kiln.add(prewarmNote);
    }

    const crimeWallCardsById = new Map();
    const crimeWallPinPosById = new Map();
    for (let i = 0; i < CRIME_WALL_CARDS_SPEC.length; i++) {
      const sp = CRIME_WALL_CARDS_SPEC[i];
      const th = wallCenterTheta + sp.dTheta;
      const cxLocal = Math.cos(th) * wallRadiusLocal;
      const czLocal = Math.sin(th) * wallRadiusLocal;
      const inwardYaw = Math.atan2(-cxLocal, -czLocal);

      const cardGeo = new THREE.PlaneGeometry(0.35, 0.42);
      const uvAttr = cardGeo.attributes.uv;
      const u0 = sp.col / 5;
      const u1 = (sp.col + 1) / 5;
      const v1 = 1.0 - sp.row / 4;
      const v0 = 1.0 - (sp.row + 1) / 4;
      if (uvAttr) {
        uvAttr.setXY(0, u0, v1);
        uvAttr.setXY(1, u1, v1);
        uvAttr.setXY(2, u0, v0);
        uvAttr.setXY(3, u1, v0);
        uvAttr.needsUpdate = true;
      }

      const cardGrp = new THREE.Group();
      cardGrp.name = `CrimeWallCard_${sp.id}`;
      cardGrp.position.set(cxLocal, sp.yLocal, czLocal);
      cardGrp.rotation.y = inwardYaw;
      cardGrp.rotation.z = ((i % 3) - 1) * 0.032;

      const paperMesh = new THREE.Mesh(cardGeo, crimeWallCardMat);
      cardGrp.add(paperMesh);

      // Chốt đinh sắt/tre đóng ngập vào mạch vữa gạch + vòng nút dây đay đỏ quấn quanh đầu chốt
      const ironPeg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.007, 0.085, 7),
        forensicIronNailMat
      );
      ironPeg.rotation.x = Math.PI * 0.5;
      ironPeg.position.set(0, 0.168, 0.018);
      cardGrp.add(ironPeg);
      const pegHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.024, 0.008),
        forensicIronNailMat
      );
      pegHead.position.set(0, 0.168, 0.056);
      cardGrp.add(pegHead);
      const hempKnot = new THREE.Mesh(
        new THREE.TorusGeometry(0.014, 0.0048, 6, 10),
        forensicLacquerRedMat
      );
      hempKnot.position.set(0, 0.168, 0.044);
      cardGrp.add(hempKnot);

      cardGrp.visible = false;
      kiln.add(cardGrp);
      dynamicCrimeWallNodes.push(cardGrp);
      crimeWallCardsById.set(sp.id, cardGrp);

      const pinR = wallRadiusLocal - 0.042;
      crimeWallPinPosById.set(
        sp.id,
        new THREE.Vector3(Math.cos(th) * pinR, sp.yLocal + 0.168, Math.sin(th) * pinR)
      );
    }

    // 4. Dây đay đỏ võng tự nhiên theo đường cong dây xích (`CatmullRomCurve3` + `TubeGeometry`) ôm dọc mặt tường gạch cong!
    const GATE_TWINE_LINKS = {
      'gate-1': [
        ['clue-vet-dao-nguc', 'clue-vet-mau-ao-chi'],
        ['clue-vet-mau-ao-chi', 'clue-sac-mat-tu-thi'],
      ],
      'gate-2': [
        ['clue-de-giay-kho', 'clue-vet-hoen-tu-thi'],
        ['clue-vet-hoen-tu-thi', 'clue-tu-the-co-cung'],
      ],
      'gate-3': [
        ['clue-dan-cho-ba-kien', 'clue-ba-la-ngon-bep'],
        ['clue-ba-la-ngon-bep', 'clue-chi-to-hoa-hien'],
      ],
      'gate-4': [
        ['clue-khay-thuoc-phien', 'clue-guoc-moc-ba-ba'],
        ['clue-guoc-moc-ba-ba', 'clue-ao-lua-so-no-buong'],
      ],
    };
    const gateTwineMeshes = new Map();
    for (const [gateId, pairs] of Object.entries(GATE_TWINE_LINKS)) {
      const meshes = [];
      for (const [idA, idB] of pairs) {
        const pA = crimeWallPinPosById.get(idA);
        const pB = crimeWallPinPosById.get(idB);
        if (!pA || !pB) continue;
        const spanDist = pA.distanceTo(pB);
        const sagDepth = Math.min(0.11, 0.036 + spanDist * 0.045);
        const curvePts = [];
        const steps = 6;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const pt = new THREE.Vector3().lerpVectors(pA, pB, t);
          // Project intermediate points along the concave arc at `r = wallRadiusLocal - 0.055` so cord never clips brick wall
          if (k > 0 && k < steps) {
            const curR = Math.hypot(pt.x, pt.z);
            const safeR = Math.min(curR, wallRadiusLocal - 0.055);
            if (curR > 1e-4) {
              const pull = safeR / curR;
              pt.x *= pull;
              pt.z *= pull;
            }
          }
          // Natural parabolic/catenary gravity sag
          pt.y -= Math.sin(t * Math.PI) * sagDepth;
          curvePts.push(pt);
        }
        const hempCurve = new THREE.CatmullRomCurve3(curvePts);
        const twine = new THREE.Mesh(
          new THREE.TubeGeometry(hempCurve, 16, 0.0068, 6, false),
          forensicLacquerRedMat
        );
        twine.visible = false;
        kiln.add(twine);
        dynamicCrimeWallNodes.push(twine);
        meshes.push(twine);
      }
      gateTwineMeshes.set(gateId, meshes);
    }

    syncKilnCrimeWall = (pinnedIds = [], solvedGateIds = []) => {
      const pinSet = pinnedIds instanceof Set ? pinnedIds : new Set(Array.isArray(pinnedIds) ? pinnedIds : []);
      for (const [cid, grp] of crimeWallCardsById.entries()) {
        const vis = pinSet.has(cid);
        if (grp.visible !== vis) grp.visible = vis;
      }
      const gateSet = solvedGateIds instanceof Set ? solvedGateIds : new Set(Array.isArray(solvedGateIds) ? solvedGateIds : []);
      const aliasMap = { 'act-1': 'gate-1', 'act-2': 'gate-2', 'act-3': 'gate-3', 'act-4': 'gate-4' };
      for (const g of Array.from(gateSet)) {
        if (aliasMap[g]) gateSet.add(aliasMap[g]);
      }
      for (const [gid, list] of gateTwineMeshes.entries()) {
        const vis = gateSet.has(gid);
        for (let i = 0; i < list.length; i++) {
          if (list[i].visible !== vis) list[i].visible = vis;
        }
      }
    };

    getKilnCrimeWallPose = () => {
      const wcW = localToWorld(
        kx,
        kz,
        kRot,
        Math.cos(wallCenterTheta) * wallRadiusLocal,
        Math.sin(wallCenterTheta) * wallRadiusLocal,
        kScale
      );
      const plW = localToWorld(
        kx,
        kz,
        kRot,
        Math.cos(wallDoorTheta) * 0.85,
        Math.sin(wallDoorTheta) * 0.85,
        kScale
      );
      const yaw = Math.atan2(plW.x - wcW.x, plW.z - wcW.z);
      return {
        wallCenter: { x: wcW.x, y: ky + 1.18 * kScale, z: wcW.z },
        playerPose: { x: plW.x, y: ky + 0.04, z: plW.z, yaw, pitch: 0.02 },
      };
    };
    registry.kilnCrimeWall = {
      sync: syncKilnCrimeWall,
      getPose: getKilnCrimeWallPose,
    };

    registry.withOwner('arch:lo-gach-cu', () => {
      addLocalFootprint(registry, kx, kz, kRot, 0, 0, 12.8, 12.8, 'lo-gach', kScale);
      // Walkable packed ash floor slab inside hollow beehive kiln + entrance crawl tunnel!
      addLocalFloorSlab(registry, kx, kz, kRot, 0, 0, 7.6, 7.6, ky + 0.02, kScale);
      addLocalFloorSlab(registry, kx, kz, kRot, 1.75, 3.60, 1.85, 2.10, ky + 0.02, kScale, 1.12 - Math.PI * 0.5);

      // Keep the outer edge at 4.30, but stop the player before the inner
      // brick lining, evidence boards and shelves. Preserve the 1.12 rad doorway.
      const doorTheta = 1.12;
      const gapHalfAng = 0.255;
      const ringSegs = 20;
      const arcSpan = Math.PI * 2 - gapHalfAng * 2;
      const innerRadius = wallRadiusLocal - 0.28;
      const outerRadius = 4.30;
      const rWall = (innerRadius + outerRadius) / 2;
      const chordLen = 2 * outerRadius * Math.tan(arcSpan / (ringSegs * 2));
      for (let si = 0; si < ringSegs; si++) {
        const th = doorTheta + gapHalfAng + ((si + 0.5) / ringSegs) * arcSpan;
        const lx = Math.cos(th) * rWall;
        const lz = Math.sin(th) * rWall;
        addLocalWallCollider(registry, kx, kz, kRot, lx, lz, chordLen, outerRadius - innerRadius, kScale, Math.PI * 0.5 - th);
      }

      // Smooth side jambs & 3D Low Crawl-Arch Lintel (`minY = ky + 1.38m`: blocks standing 1.74m, allows [C] crouch 1.02m!)
      const dirX = Math.cos(doorTheta);
      const dirZ = Math.sin(doorTheta);
      const tanX = -dirZ;
      const tanZ = dirX;
      const tunnelRot = kRot + (Math.PI * 0.5 - doorTheta);
      for (const sgn of [-1, 1]) {
        const jx = dirX * 3.88 + tanX * (sgn * 0.98);
        const jz = dirZ * 3.88 + tanZ * (sgn * 0.98);
        addLocalWallCollider(registry, kx, kz, kRot, jx, jz, 0.42, 1.05, kScale, Math.PI * 0.5 - doorTheta);
      }
      const lintelW = localToWorld(kx, kz, kRot, dirX * 3.86, dirZ * 3.86, kScale);
      registry.addBoxCollider3D({
        cx: lintelW.x,
        cz: lintelW.z,
        minY: ky + 1.38,
        maxY: ky + 2.95,
        sizeX: 1.95 * kScale,
        sizeZ: 0.92 * kScale,
        rotY: tunnelRot,
        walkableTop: false,
      });

      // Foreground ruined brick walls with clear `1.92m` local footpath breach (`lx in [0.92 .. 2.84]`) right in front of archway!
      addLocalWallCollider(registry, kx, kz, kRot, -2.15, 4.65, 3.05, 0.42, kScale);
      addLocalWallCollider(registry, kx, kz, kRot, 0.15, 4.92, 1.55, 0.42, kScale);
      addLocalWallCollider(registry, kx, kz, kRot, 3.62, 4.65, 1.55, 0.42, kScale);

      // 3 Tương tác Safe House bên trong Lò Gạch Cũ (`localOnly: true` để tổng số manh mối cốt truyện chuẩn 15/15!)
      const wallHotspotW = localToWorld(
        kx,
        kz,
        kRot,
        Math.cos(wallCenterTheta) * 2.55,
        Math.sin(wallCenterTheta) * 2.55,
        kScale
      );
      placeClue(new THREE.Vector3(wallHotspotW.x, ky + 1.15, wallHotspotW.z), {
        id: 'kiln-crime-wall',
        localOnly: true,
        interactionKind: 'crime_wall',
        safeHouseAction: 'crime_wall',
        radius: 3.3,
        prompt: 'Soi Bức Tường Gạch Phá Án — Ghim tang vật & nối dây gai suy luận (Cần Vùng Vàng 26–65%)',
        title: 'Bức Tường Gạch Phá Án Trong Lò Gạch Cũ',
        body: 'Nơi Chí Phèo dùng than củi và đinh gỗ ghim 15 bản phác họa manh mối lên mặt tường gạch cong nung đỏ. Mọi tang vật đã ghim lên tường đều bất khả xâm phạm dù bị tuần đinh bắt giữ!',
      });

      const chaoHotspotW = localToWorld(kx, kz, kRot, 0.88, -0.45, kScale);
      placeClue(new THREE.Vector3(chaoHotspotW.x, ky + 0.36, chaoHotspotW.z), {
        id: 'kiln-chao-hanh-pot',
        localOnly: true,
        interactionKind: 'chao_hanh',
        safeHouseAction: 'eat_chao_hanh',
        radius: 2.8,
        prompt: 'Ăn Bát Cháo Hành nóng của Thị Nở (Kéo Cơn Say về Vùng Vàng 45% & hồi 100% Thể Lực)',
        title: 'Nồi Cháo Hành Nóng Thị Nở Ủ Bên Bếp Than Lò Gạch',
        body: 'Hơi cháo hành hoa và tía tô cay nồng giúp Chí Phèo toát mồ hôi giải độc rượu, đưa đầu óc về đúng Vùng Vàng Tỉnh Táo (45%) để nối dây gai suy luận trên tường gạch (Mỗi ngày 1 nồi).',
      });

      const bedHotspotW = localToWorld(kx, kz, kRot, -1.32, -0.78, kScale);
      placeClue(new THREE.Vector3(bedHotspotW.x, ky + 0.32, bedHotspotW.z), {
        id: 'kiln-straw-bed',
        localOnly: true,
        interactionKind: 'straw_bed',
        safeHouseAction: 'rest_kiln',
        radius: 2.8,
        prompt: 'Ngả lưng trên Ổ Rơm Lò Gạch (-6h an toàn, giảm Nghi Ngờ & nhờ Thị Nở tiếp tế)',
        title: 'Ổ Rơm Khô Nơi Ẩn Náu Lò Gạch Cũ',
        body: 'Ngủ lại 6 canh giờ trên ổ rơm ấm để qua giờ giới nghiêm, giảm -12% Nghi Ngờ toàn làng và dặn Thị Nở sáng sớm đi xin rượu đế, gom nắm cơm nguội hoặc nghe ngóng tin tức.',
      });
    });
    registry.registerEditableEntity({
      id: 'arch:lo-gach-cu',
      label: 'Lò Gạch Cũ Đại Hoàng — Chí Phèo (Khu III)',
      category: 'KienTruc',
      object3D: kiln,
      worldX: kx,
      worldY: ky - 0.04,
      worldZ: kz,
      rotY: kRot,
      scale: kScale,
      autoGround: true,
      yOffset: -0.04,
      prefabType: 'lo-gach-cu',
    });

    // 6 Nếp Nhà Vách Đất Xóm Nghèo Quy Hoạch Tự Nhiên Hai Bên Ngõ Xóm (100% Mở Cửa Chính & Hiên Đối Diện Nhau Qua Ngõ Đất!)
    const xomNgheoSpecs = [
      { id: 'arch:xom-ngheo-1', label: 'Nhà Binh Tư Đầu Ngõ (Xóm Nghèo)', x: -24.8, z: 12.6, rotDeg: 38.0, sc: 1.10, hearth: true },
      { id: 'arch:xom-ngheo-0', label: 'Nhà Vách Đất Tây Bắc (Xóm Nghèo)', x: -35.4, z: 18.4, rotDeg: 40.0, sc: 1.12, hearth: false },
      { id: 'arch:xom-ngheo-3', label: 'Nhà Vách Đất Bờ Sông Tây (Xóm Nghèo)', x: -44.6, z: 25.4, rotDeg: 48.0, sc: 1.10, hearth: false },
      { id: 'arch:xom-ngheo-2', label: 'Chái Nhà Ngụ Cư Đông (Xóm Nghèo)', x: -16.2, z: 24.2, rotDeg: -140.0, sc: 0.96, hearth: false },
      { id: 'arch:xom-ngheo-5', label: 'Nhà Thị Nở (Xóm Nghèo)', x: -23.4, z: 32.8, rotDeg: -138.0, sc: 1.08, hearth: true },
      { id: 'arch:xom-ngheo-4', label: 'Túp Lều Chí Phèo (Xóm Nghèo)', x: -32.4, z: 35.4, rotDeg: -132.0, sc: 1.10, hearth: true },
    ];
    for (const h of xomNgheoSpecs) {
      const res = buildHollowHouse({
        id: h.id,
        label: h.label,
        x: h.x,
        z: h.z,
        rotY: h.rotDeg * DEG2RAD,
        w: 6.0,
        scale: h.sc,
        isTiled: false,
        hasLitHearth: h.hearth,
      });
      if (h.id === 'arch:xom-ngheo-4') {
        registry.addSmokeSource(new THREE.Vector3(h.x, res.gy + 3.8, h.z), 1.15, h.id);
        const frontPt = localToWorld(h.x, h.z, h.rotDeg * DEG2RAD, 0.2, 3.6, h.sc);
        const chaoY = getTerrainElevation(frontPt.x, frontPt.z);
        whenProtoReady('woodBowl', (pBowl) => {
          const realBowl = pBowl.clone(true);
          realBowl.position.set(frontPt.x, chaoY + 0.02, frontPt.z);
          realBowl.scale.multiplyScalar(1.35);
          root.add(realBowl);
          registerDetailPropLod(realBowl, frontPt, 24.0, 50.0);
        });
        whenProtoReady('wineJug', (pJug) => {
          const realJug = pJug.clone(true);
          realJug.position.set(frontPt.x + 0.32, chaoY + 0.02, frontPt.z - 0.14);
          realJug.rotation.z = 1.15;
          root.add(realJug);
          registerDetailPropLod(realJug, frontPt, 24.0, 50.0);
        });

        registry.withOwner(h.id, () => {
          const baitY = getTerrainElevation(-24.2, 30.6);
          placeClue(new THREE.Vector3(-24.2, baitY + 0.62, 30.6), {
            id: 'rice-bait-bowl',
            localOnly: true,
            interactionKind: 'forage_bait',
            forageKind: 'dog_bait',
            radius: 3.2,
            prompt: 'Bốc nắm cơm nguội trộn mỡ ngoài hiên Thị Nở (+1 Bả Chó ném nhử chó dữ [G])',
            title: 'Rổ Cơm Nguội Trộn Nước Cá Kho Xóm Nghèo',
            body: 'Nắm cơm nguội dẻo thơm mùi mỡ hành dùng để ném nhử đàn chó săn nhà Bá Kiến im tiếng suốt 24 giây khi lẻn qua Vườn Chuối.',
          });
        });
      }
    }
  }

  // =========================================================================
  // 4. KHU IV — KHU TRUNG TÂM LÀNG: ĐÌNH VŨ ĐẠI, CÂY ĐA, CHỢ QUÊ & ĐẢO NHÀ NGÓI
  // Tọa độ chuẩn `04_Dinh_Lang_Cho_Que`: Sân Đình `(21.2, -10.1)` xoay `-26.5°`, Đình `(30.5, -22.0)`
  // =========================================================================
  {
    const scx = 21.2;
    const scz = -10.1;
    const dinhRot = -26.5 * DEG2RAD;
    const baseElev = getTerrainElevation(scx, scz);

    const centerGroup = new THREE.Group();
    centerGroup.name = 'San_Dinh_Va_4_Tru_Bieu_Khung_Moi';
    centerGroup.position.set(scx, baseElev, scz);
    centerGroup.rotation.y = dinhRot;
    root.add(centerGroup);

    const sanW = 34.0;
    const sanD = 26.0;

    registry.withOwner('arch:san-dinh-nghi-mon', () => {
      addLocalFootprint(registry, scx, scz, dinhRot, 0, 0, sanW + 3.0, sanD + 3.0, 'khu-trung-tam');
      addLocalFloorSlab(registry, scx, scz, dinhRot, 0, 0, sanW, sanD, baseElev + 0.06);

      const sanDinh = new THREE.Mesh(
        new THREE.BoxGeometry(sanW, 0.56, sanD),
        mats.courtyardBrickMat
      );
      sanDinh.position.set(0, -0.20, 0);
      sanDinh.receiveShadow = true;
      centerGroup.add(sanDinh);

      // 4 Trụ Biểu Đá Xanh Nghi Môn ở cạnh tiền Nam-Tây (`+Z` local = +13.0)
      for (const px of [-9.2, -3.2, 3.2, 9.2]) {
        if (customBlenderProtos.truBieu) {
          const tb = customBlenderProtos.truBieu.clone(true);
          tb.position.set(px, 0, sanD * 0.5);
          tb.scale.set(1.0, Math.abs(px) < 4.5 ? 1.0 : 0.8, 1.0);
          centerGroup.add(tb);
        } else {
          const pH = Math.abs(px) < 4.5 ? 5.65 : 4.45;
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.76, pH, 0.76), mats.bluestoneMat);
          pillar.position.set(px, pH * 0.5, sanD * 0.5);
          pillar.castShadow = true;
          centerGroup.add(pillar);
          const lotus = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.75, 8), mats.bluestoneMat);
          lotus.position.set(px, pH + 0.38, sanD * 0.5);
          centerGroup.add(lotus);
        }
        addLocalWallCollider(registry, scx, scz, dinhRot, px, sanD * 0.5, 0.88, 0.88);
      }

      // Tường Tây kín; Tường Đông mở Cửa Nách Nghi Môn & Bậc Đá Tam Cấp dẫn thẳng xuống Cầu Ao Tre (`lz = -0.55`)!
      const westW = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 1.32, sanD),
        mats.redBrickWallMat
      );
      westW.position.set(-sanW * 0.5, 0.66, 0);
      centerGroup.add(westW);
      addLocalWallCollider(registry, scx, scz, dinhRot, -sanW * 0.5, 0, 0.5, sanD);

      const eastNorthLen = 10.95; // lz: -13.0 .. -2.05
      const eastSouthLen = 12.15; // lz: +0.85 .. +13.0
      for (const [segLen, segCenterZ] of [
        [eastNorthLen, -13.0 + eastNorthLen * 0.5],
        [eastSouthLen, 13.0 - eastSouthLen * 0.5],
      ]) {
        const ew = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, 1.32, segLen),
          mats.redBrickWallMat
        );
        ew.position.set(sanW * 0.5, 0.66, segCenterZ);
        centerGroup.add(ew);
        addLocalWallCollider(registry, scx, scz, dinhRot, sanW * 0.5, segCenterZ, 0.5, segLen);
      }
      for (const pGateZ of [-2.05, 0.85]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.78, 0.56), mats.bluestoneMat);
        post.position.set(sanW * 0.5, 0.89, pGateZ);
        post.castShadow = true;
        centerGroup.add(post);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.45, 8), mats.bluestoneMat);
        cap.position.set(sanW * 0.5, 1.98, pGateZ);
        centerGroup.add(cap);
        addLocalWallCollider(registry, scx, scz, dinhRot, sanW * 0.5, pGateZ, 0.62, 0.62);
      }
      for (let st = 0; st < 2; st++) {
        const stepMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.68, 0.22, 2.35),
          mats.bluestoneMat
        );
        stepMesh.position.set(sanW * 0.5 + 0.42 + st * 0.52, -0.14 - st * 0.24, -0.60);
        stepMesh.receiveShadow = true;
        centerGroup.add(stepMesh);
        addLocalFloorSlab(
          registry,
          scx,
          scz,
          dinhRot,
          sanW * 0.5 + 0.42 + st * 0.52,
          -0.60,
          0.72,
          2.35,
          baseElev - 0.03 - st * 0.24
        );
      }
    });
    registry.registerEditableEntity({
      id: 'arch:san-dinh-nghi-mon',
      label: 'Sân Đình Gạch Đỏ & 4 Trụ Biểu Nghi Môn (Khu IV)',
      category: 'KienTruc',
      object3D: centerGroup,
      worldX: scx,
      worldY: baseElev,
      worldZ: scz,
      rotY: dinhRot,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
    });

    // Bồn Gạch Bát Giác Cây Đa Cổ Thụ Sân Đình (`[8.4, -13.4]` — Khoảng lùi chuẩn 0.00m chạm mái Đình Làng!)
    const planterWX = 8.4;
    const planterWZ = -13.4;
    const planterY = Math.max(baseElev, getTerrainElevation(planterWX, planterWZ));
    const planter = new THREE.Group();
    planter.name = 'Bon_Gach_Cay_Da_San_Dinh';
    planter.position.set(planterWX, planterY, planterWZ);
    if (customBlenderProtos.bonCayDa) {
      const bonClone = customBlenderProtos.bonCayDa.clone(true);
      bonClone.scale.set(0.96, 1.0, 0.96);
      planter.add(bonClone);
    } else {
      const outerOct = new THREE.Mesh(
        new THREE.CylinderGeometry(3.25, 3.35, 0.72, 8),
        mats.redBrickWallMat
      );
      outerOct.position.y = 0.36;
      outerOct.castShadow = true;
      planter.add(outerOct);
      const innerSoil = new THREE.Mesh(
        new THREE.CylinderGeometry(2.85, 2.85, 0.74, 8),
        mats.dirtPathMat
      );
      innerSoil.position.y = 0.37;
      planter.add(innerSoil);
    }
    root.add(planter);

    registry.withOwner('arch:bon-cay-da-dinh', () => {
      registry.addCircleCollider(planterWX, planterWZ, 3.15);
      addLocalFootprint(registry, planterWX, planterWZ, 0, 0, 0, 7.2, 7.2, 'planter');
      const fakeNote = new THREE.Mesh(
        new THREE.PlaneGeometry(0.18, 0.13),
        forensicParchmentMat
      );
      fakeNote.rotation.x = -Math.PI * 0.46;
      fakeNote.position.set(2.75, 0.75, 2.15);
      planter.add(fakeNote);
    });
    registry.registerEditableEntity({
      id: 'arch:bon-cay-da-dinh',
      label: 'Bồn Gạch Bát Giác Cây Đa Sân Đình',
      category: 'CanhQuan',
      object3D: planter,
      worldX: planterWX,
      worldY: planterY,
      worldZ: planterWZ,
      rotY: 0,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
    });

    // ĐÌNH LÀNG VŨ ĐẠI 360° REALITY-GRADE (`dinh_lang_vu_dai_co.glb`) tại `(28.2, -16.8)`, `rotY = -26.5°`!
    const dinhWX = 28.2;
    const dinhWZ = -16.8;
    const dinhScale = 1.24;
    const dinhBaseY = baseElev + 0.06;

    const dinh = new THREE.Group();
    dinh.name = 'Dinh_Lang_Vu_Dai_Co_Blender3D';
    dinh.position.set(dinhWX, dinhBaseY, dinhWZ);
    dinh.rotation.y = dinhRot;
    dinh.scale.setScalar(dinhScale);
    root.add(dinh);

    distantHallGroup = dinh;
    whenHeroReady('dinhLang', (proto) => {
      dinh.add(proto.clone(true));
    });
    distantHallLodEntry = registerShadowLodGroup(dinh, dinhWX, dinhWZ, 68, 84, null, Infinity);
    addContactAoDecal(dinh, 16.8, 16.2, 0.015, 0.52);

    whenProtoReady('palaceLantern', (pLantern) => {
      for (const lx of [-2.4, 2.4]) {
        const pl = pLantern.clone(true);
        pl.position.set(lx, 3.15, 3.6);
        dinh.add(pl);
        registerDetailPropLod(pl, dinh, 30.0, 50.0);
      }
    });
    whenProtoReady('brassCandles', (pCandles) => {
      for (const lx of [-0.75, 0.75]) {
        const bc = pCandles.clone(true);
        bc.position.set(lx, 1.98, -4.15);
        dinh.add(bc);
        registerDetailPropLod(bc, dinh, 28.0, 50.0);
      }
    });
    whenProtoReady('celadonVase', (pVase) => {
      const cv = pVase.clone(true);
      cv.position.set(0.55, 1.98, -4.05);
      dinh.add(cv);
      registerDetailPropLod(cv, dinh, 28.0, 50.0);
    });

    dinh.add(createVietnameseOilLamp(mats, registry, new THREE.Vector3(0, 2.40, -4.15), 3.2, 18));
    dinh.add(createVietnameseOilLamp(mats, registry, new THREE.Vector3(-1.18, 2.45, 2.45), 2.2, 14));

    registry.withOwner('arch:dinh-lang-vu-dai', () => {
      addLocalFootprint(registry, dinhWX, dinhWZ, dinhRot, 0, -0.5, 16.4, 18.2, 'dinh-lang', dinhScale);

      // 13-step Dragon Staircase (`OBB` rotated `-26.5°` so player walks smoothly right up into Đại Đình!)
      const nDinhSteps = 13;
      const stairRun = (7.92 - 4.22) / nDinhSteps;
      for (let s = 0; s < nDinhSteps; s++) {
        const localStepZ = 7.92 - (s + 0.5) * stairRun;
        const stepElev = dinhBaseY + ((s + 1) / nDinhSteps) * 1.20 * dinhScale;
        addLocalFloorSlab(
          registry,
          dinhWX,
          dinhWZ,
          dinhRot,
          0,
          localStepZ,
          2.95,
          stairRun + 0.14,
          stepElev,
          dinhScale
        );
      }
      addLocalFloorSlab(
        registry,
        dinhWX,
        dinhWZ,
        dinhRot,
        0,
        -0.70,
        14.6,
        9.9,
        dinhBaseY + 1.20 * dinhScale,
        dinhScale
      );

      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, -4.64, 5.91, 5.92, 3.38, dinhScale);
      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, 4.64, 5.91, 5.92, 3.38, dinhScale);
      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, -1.60, 6.25, 0.36, 4.10, dinhScale);
      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, 1.60, 6.25, 0.36, 4.10, dinhScale);
      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, -5.85, 3.88, 3.05, 0.72, dinhScale);
      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, 5.85, 3.88, 3.05, 0.72, dinhScale);
      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, -6.95, -0.96, 0.38, 8.95, dinhScale);
      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, 6.95, -0.96, 0.38, 8.95, dinhScale);
      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, -5.35, -2.60, 0.40, 5.95, dinhScale);
      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, 5.35, -2.60, 0.40, 5.95, dinhScale);
      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, 0.0, -6.80, 10.9, 2.80, dinhScale);
      addLocalWallCollider(registry, dinhWX, dinhWZ, dinhRot, 0.0, -4.55, 2.35, 1.15, dinhScale);

      const clueDinh = localToWorld(dinhWX, dinhWZ, dinhRot, -1.45, -2.45, dinhScale);
      const dinhShardMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.20, 0.14),
        forensicParchmentMat
      );
      dinhShardMesh.rotation.x = -Math.PI * 0.5;
      dinhShardMesh.rotation.z = 0.28;
      dinhShardMesh.position.set(-1.45, 1.23, -2.45);
      dinh.add(dinhShardMesh);
    });
    registry.registerEditableEntity({
      id: 'arch:dinh-lang-vu-dai',
      label: 'Đình Làng Vũ Đại — Chồng Diêm 8 Mái & Thành Bậc Rồng (Khu IV)',
      category: 'KienTruc',
      object3D: dinh,
      worldX: dinhWX,
      worldY: dinhBaseY,
      worldZ: dinhWZ,
      rotY: dinhRot,
      scale: dinhScale,
      autoGround: true,
      yOffset: 0.06,
      prefabType: 'dinh-lang',
    });

    // KHUÔN VIÊN ĐÔNG ĐÌNH VEN HỒ SEN — Bố cục chữ U khép tường vôi gọn gàng nhìn xuống Ao Đình Lớn, tách thoáng cả bờ Ao Bắc lẫn đường gạch!
    const { gy: edMainY } = buildHollowHouse({
      id: 'arch:dong-dinh-0',
      label: 'Nhà Chính 3 Gian Đông Đình Ven Hồ',
      x: 63.52,
      z: -29.05,
      rotY: -25.0 * DEG2RAD,
      w: 6.8,
      scale: 1.16,
      isTiled: true,
      hasLitHearth: true,
    });
    registry.addSmokeSource(new THREE.Vector3(63.52, edMainY + 3.9, -29.05), 1.2, 'arch:dong-dinh-0');

    {
      const ddx = 60.6;
      const ddz = -22.8;
      const ddRot = -25.0 * DEG2RAD;
      const ddy = getTerrainElevation(ddx, ddz);
      const ddYardGrp = new THREE.Group();
      ddYardGrp.position.set(ddx, ddy, ddz);
      ddYardGrp.rotation.y = ddRot;
      const ddYardMesh = new THREE.Mesh(
        new THREE.BoxGeometry(12.8, 0.56, 10.2),
        mats.courtyardBrickMat
      );
      ddYardMesh.position.y = -0.195;
      ddYardMesh.receiveShadow = true;
      ddYardGrp.add(ddYardMesh);
      const ddGrain = createPaddyDryingMatMesh(4.4, 3.2, paddyDryingMat);
      ddGrain.position.set(0.6, 0.088, -0.3);
      ddYardGrp.add(ddGrain);
      registerDetailPropLod(ddGrain, ddYardGrp, 40.0, 90.0);
      root.add(ddYardGrp);
      registry.withOwner('arch:san-gach-dong-dinh', () => {
        addLocalFootprint(registry, ddx, ddz, ddRot, 0, 0, 13.4, 10.8, 'courtyard');
        addLocalFloorSlab(registry, ddx, ddz, ddRot, 0, 0, 12.8, 10.2, ddy + 0.08);
      });
      registry.registerEditableEntity({
        id: 'arch:san-gach-dong-dinh',
        label: 'Sân Gạch Phơi Thóc Xóm Đông Đình',
        category: 'KienTruc',
        object3D: ddYardGrp,
        worldX: ddx,
        worldY: ddy,
        worldZ: ddz,
        rotY: ddRot,
        scale: 1.0,
        autoGround: true,
        yOffset: 0.0,
        prefabType: 'san-gach-do',
      });

      buildHollowHouse({
        id: 'arch:bep-dong-dinh',
        label: 'Nhà Ngang Bếp Xóm Đông Đình',
        x: 67.61,
        z: -19.86,
        rotY: -115.0 * DEG2RAD,
        w: 5.4,
        scale: 1.04,
        isTiled: true,
        isSideWing: true,
        hasLitHearth: true,
      });
      buildHollowHouse({
        id: 'arch:dong-dinh-1',
        label: 'Tả Vu Nhà Ngói Cổ Xóm Đông Đình',
        x: 54.68,
        z: -25.44,
        rotY: 65.0 * DEG2RAD,
        w: 5.4,
        scale: 1.04,
        isTiled: true,
        isSideWing: true,
      });
      spawnBrickPillarGate(
        'arch:cong-dong-dinh',
        'Cổng Ngõ Gạch Xóm Đông Đình (Đầu Ngõ Xương Cá)',
        58.15,
        -17.54,
        -25.0 * DEG2RAD,
        0.92
      );
      buildTerrainFollowingWallRibbon(
        'arch:tuong-dong-dinh-trai',
        'Tường Vôi Thấp Cánh Tây Cổng Xóm Đông Đình',
        [
          [55.63, -18.71],
          [53.85, -19.65],
          [54.32, -22.38],
        ],
        { height: 1.22, thickness: 0.30 }
      );
      buildTerrainFollowingWallRibbon(
        'arch:tuong-dong-dinh-phai',
        'Tường Vôi Thấp Cánh Đông Cổng Xóm Đông Đình',
        [
          [60.67, -16.37],
          [63.95, -14.84],
          [65.42, -17.62],
        ],
        { height: 1.22, thickness: 0.30 }
      );
      spawnSingleArecaPalm(
        'arch:cau-dong-dinh',
        'Hàng Cau Trước Hiên Đông Đình #1',
        55.8,
        -19.6,
        0.8,
        0.90,
        0
      );
      spawnSingleArecaPalm(
        'arch:cau-dong-dinh-1',
        'Hàng Cau Trước Hiên Đông Đình #2',
        62.8,
        -16.8,
        2.1,
        0.90,
        2
      );
      spawnRainwaterCistern(
        'arch:be-nuoc-dong-dinh',
        'Bể Nước Mưa Gạch Cổ Xóm Đông Đình',
        66.8,
        -15.0,
        -25.0 * DEG2RAD,
        0.95
      );
      spawnGourdTrellis(
        'arch:gian-bau-dong-dinh',
        'Giàn Bầu Tre Mát Bờ Ao Đông Đình',
        69.8,
        -12.6,
        -25.0 * DEG2RAD,
        0.96
      );
    }

    // Dãy 6 Lều Chợ Quê Ngay Ngắn Dọc Trục Đường Gạch Trước Sân Đình (bỏ lều thứ 7 sát ngã ba để nút giao thông thoáng!)
    const stallRot = -26.5 * DEG2RAD + Math.PI;
    KHUNG_MAP_SKELETON.marketStalls.slice(0, 6).forEach((st, idx) => {
      const stallId = `arch:leu-cho-${idx}`;
      // Nép sát mép Nam đường gạch `Road 1` & tách khe mái 0.45m để không mái tranh nào cọ nhau!
      const alongShift = idx === 0 ? -0.75 : idx === 1 ? -0.35 : 0.0;
      const sx = st.x - 1.4 + alongShift * 0.895;
      const sz = st.z + 2.8 + alongShift * 0.446;
      const sy = getTerrainElevation(sx, sz);
      const stall = new THREE.Group();
      stall.position.set(sx, sy, sz);
      stall.rotation.y = stallRot;

      addMarketStallStructure(stall, 1.0, 1.0, 1.0, dryBambooMat);
      if (idx !== 2) {
        populateMarketStallWares(stall, idx);
      } else {
        // Sạp Hiệu Thuốc Bắc Thầy Lang Ký: mặt ván gỗ tối + 3 hũ thuốc sành men nâu tránh chồng đĩa hoa quả!
        const counterBoard = new THREE.Mesh(
          new THREE.BoxGeometry(1.38, 0.024, 0.64),
          mats.ironwoodMat
        );
        counterBoard.position.set(0.16, 0.555, 0.10);
        stall.add(counterBoard);
        for (const [jx, jz, jh] of [
          [-0.24, -0.10, 0.15],
          [-0.08, -0.14, 0.12],
          [0.64, -0.08, 0.16],
        ]) {
          const herbJar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.044, 0.052, jh, 12),
            forensicClayPotMat
          );
          herbJar.position.set(jx, 0.567 + jh * 0.5, jz);
          stall.add(herbJar);
          const jarCap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.036, 0.040, 0.022, 12),
            forensicLacquerRedMat
          );
          jarCap.position.set(jx, 0.567 + jh + 0.011, jz);
          stall.add(jarCap);
        }
      }

      if (idx === 2) {
        const dieuCay = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.048, 0.82, 8),
          greenBambooMat
        );
        dieuCay.position.set(0.95, 0.82, 0.2);
        dieuCay.rotation.z = 0.24;
        stall.add(dieuCay);
        stall.add(
          createVietnameseOilLamp(mats, registry, new THREE.Vector3(-0.45, 0.56, 0.1), 2.3, 14)
        );
      }
      root.add(stall);

      registry.withOwner(stallId, () => {
        const bw = localToWorld(sx, sz, stallRot, 0, 0.1, 1.0);
        registry.addBoxCollider3D({
          cx: bw.x,
          cz: bw.z,
          minY: sy - 0.1,
          maxY: sy + 0.56,
          sizeX: 2.9,
          sizeZ: 1.2,
          rotY: stallRot,
          walkableTop: true,
        });
        // Low sloping thatch back-eave (standing hits head at ~1.55m, crouching [C] slips right underneath!)
        const ew = localToWorld(sx, sz, stallRot, 0, -1.05, 1.0);
        registry.addBoxCollider3D({
          cx: ew.x,
          cz: ew.z,
          minY: sy + 1.34,
          maxY: sy + 2.65,
          sizeX: 4.4,
          sizeZ: 0.65,
          rotY: stallRot,
        });
        addLocalFootprint(registry, sx, sz, stallRot, 0, 0, 4.6, 2.8, 'market-stall');
        if (idx === 2) {
          // Gói thuốc bắc giấy bản buộc lạt chéo + tờ bày vị thuốc thục địa/táo tàu & cân tiểu ly đồng (`clue-don-thuoc-lang-ky` [ĐC1])
          const apothecaryGrp = new THREE.Group();
          apothecaryGrp.name = 'Sap_Thuoc_Bac_Can_Tieu_Ly_Lang_Ky';
          apothecaryGrp.position.set(0.28, 0.565, 0.14);
          const foldedHerbPack = evidencePaper(new THREE.BoxGeometry(0.15, 0.048, 0.15), 'medicine');
          foldedHerbPack.position.set(0, 0.024, 0);
          foldedHerbPack.rotation.y = Math.PI * 0.25;
          apothecaryGrp.add(foldedHerbPack);
          for (const twRot of [Math.PI * 0.25, -Math.PI * 0.25]) {
            const twineTie = new THREE.Mesh(
              new THREE.BoxGeometry(0.156, 0.052, 0.008),
              forensicLacquerRedMat
            );
            twineTie.position.set(0, 0.024, 0);
            twineTie.rotation.y = twRot;
            apothecaryGrp.add(twineTie);
          }
          const openHerbSheet = evidencePaper(new THREE.PlaneGeometry(0.18, 0.16), 'wrapping');
          openHerbSheet.rotation.x = -Math.PI * 0.5;
          openHerbSheet.position.set(-0.22, 0.004, 0.02);
          apothecaryGrp.add(openHerbSheet);
          for (const [hx, hz, isJujube] of [
            [-0.24, 0.01, false],
            [-0.19, 0.04, true],
            [-0.21, -0.03, false],
            [-0.26, 0.05, true],
          ]) {
            const herbSlice = new THREE.Mesh(
              new THREE.SphereGeometry(0.016, 7, 6),
              isJujube ? forensicLacquerRedMat : forensicDarkBookMat
            );
            herbSlice.scale.set(1.2, 0.5, 0.9);
            herbSlice.position.set(hx, 0.012, hz);
            apothecaryGrp.add(herbSlice);
          }
          // Cân tiểu ly đồng (`miniature brass apothecary scale`)
          const scaleBeam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.0035, 0.0025, 0.24, 6),
            mats.ironwoodMat
          );
          scaleBeam.rotation.z = Math.PI * 0.48;
          scaleBeam.position.set(0.18, 0.095, -0.02);
          apothecaryGrp.add(scaleBeam);
          const scalePan = new THREE.Mesh(
            new THREE.CylinderGeometry(0.038, 0.028, 0.008, 12),
            forensicBrassMat
          );
          scalePan.position.set(0.28, 0.018, -0.02);
          apothecaryGrp.add(scalePan);
          const scaleWeight = new THREE.Mesh(
            new THREE.CylinderGeometry(0.010, 0.013, 0.024, 8),
            forensicBrassMat
          );
          scaleWeight.position.set(0.09, 0.022, -0.02);
          apothecaryGrp.add(scaleWeight);
          stall.add(apothecaryGrp);

          const rxY = getTerrainElevation(15.2, 9.1);
          placeClue(new THREE.Vector3(15.2, rxY + 0.72, 9.1), {
            id: 'clue-don-thuoc-lang-ky',
            radius: 3.8,
            prompt: 'Đọc sổ bốc thuốc & gói thảo dược trên sạp Thầy Lang Ký Phố Chợ [Đối Chứng]',
            title: '[Đối Chứng] Sổ Bốc Thuốc Thầy Lang Ký — Buồng Bà Ba Mua Nhựa Anh Túc & Rễ Độc',
            body: 'Sổ ghi chép trên quầy thuốc Phố Chợ của Thầy Lang Ký chứng thực chiều hôm trước con sen Tả Vu buồng Bà Ba đã lấy một lạng cao thuốc an thần cực mạnh cùng vị thảo dược khắc độc — chỉ chịu khai thêm khi Độ Nghi Ngờ dưới 60%!',
          });
        }
        if (idx === 4) {
          const waxBlock = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.09, 0.14),
            forensicBeeswaxMat
          );
          waxBlock.position.set(0.26, 0.61, 0.12);
          stall.add(waxBlock);
          placeClue(new THREE.Vector3(sx + 0.45, sy + 0.70, sz - 0.55), {
            id: 'wine-jar-refill',
            localOnly: true,
            interactionKind: 'forage_wine',
            forageKind: 'wine',
            radius: 3.2,
            prompt: 'Chắt trộm vò rượu đế nút lá chuối quán chợ (+1 Ngụm Rượu Đế [R])',
            title: 'Vò Rượu Đế Nút Lá Chuối Quán Chợ Quê',
            body: 'Rượu nếp trắng cay xè giúp Chí Phèo dập cơn vật rượu run tay hoặc rửa sạch máu khô trên sợi tơ tang vật (+22% Độ Say mỗi ngụm).',
          });
        }
      });
      const stallEntry = registry.registerEditableEntity({
        id: stallId,
        label: `Lều Chợ Quê Mái Tranh #${idx + 1}`,
        category: 'CanhQuan',
        object3D: stall,
        worldX: sx,
        worldY: sy,
        worldZ: sz,
        rotY: stallRot,
        scale: 1.0,
        autoGround: true,
        yOffset: 0.0,
        prefabType: 'leu-cho',
      });
      registerShadowLodGroup(stall, sx, sz, 0, 72.0, stallEntry, 90.0);
    });

    // Dãy 3 Lều Quán Bờ Ao Làng Đối Diện Phố Chợ (khớp 1:1 dãy quán mái lá ven Ao Đình trên ảnh mẫu `khung map/image.png`!)
    const pondStallSpecs = [
      { id: 'arch:quan-cho-ao-0', label: 'Quán Chè Xanh & Bánh Đúc Bờ Ao', x: 35.8, z: 11.2, variant: 2 },
      { id: 'arch:quan-cho-ao-1', label: 'Quán Chuối Ngự & Tương Bần Ven Ao', x: 41.2, z: 14.0, variant: 5 },
      { id: 'arch:quan-cho-ao-2', label: 'Quán Gốm Sành & Đồ Đan Tre Ven Ao', x: 46.6, z: 15.8, variant: 3 },
    ];
    const pondStallRot = -26.5 * DEG2RAD;
    for (const ps of pondStallSpecs) {
      const psy = getTerrainElevation(ps.x, ps.z);
      const pStall = new THREE.Group();
      pStall.position.set(ps.x, psy, ps.z);
      pStall.rotation.y = pondStallRot;
      addMarketStallStructure(pStall, 0.95, 0.97, 0.95, greenBambooMat);
      populateMarketStallWares(pStall, ps.variant);
      if (ps.variant === 2) {
        pStall.add(
          createVietnameseOilLamp(mats, registry, new THREE.Vector3(-0.55, 0.55, 0.12), 2.1, 13)
        );
      }
      root.add(pStall);

      registry.withOwner(ps.id, () => {
        const bw = localToWorld(ps.x, ps.z, pondStallRot, 0, 0.1, 1.0);
        registry.addBoxCollider3D({
          cx: bw.x,
          cz: bw.z,
          minY: psy - 0.1,
          maxY: psy + 0.54,
          sizeX: 2.75,
          sizeZ: 1.15,
          rotY: pondStallRot,
          walkableTop: true,
        });
        addLocalFootprint(registry, ps.x, ps.z, pondStallRot, 0, 0, 4.4, 2.7, 'market-stall');
      });
      const pStallEntry = registry.registerEditableEntity({
        id: ps.id,
        label: ps.label,
        category: 'CanhQuan',
        object3D: pStall,
        worldX: ps.x,
        worldY: psy,
        worldZ: ps.z,
        rotY: pondStallRot,
        scale: 1.0,
        autoGround: true,
        yOffset: 0.0,
        prefabType: 'leu-cho',
      });
      registerShadowLodGroup(pStall, ps.x, ps.z, 0, 58.0, pStallEntry, 90.0);
    }

    // Nhà ngói cổ đầu ngõ nối Phố Chợ với trục đường chính Cổng Làng (quay mặt tiền thẳng ra đường chính + sân gạch bám dốc mượt mà!)
    buildHollowHouse({
      id: 'arch:nha-dau-ngo-cho',
      label: 'Nhà Ngói 3 Gian Mặt Đường Chính Đầu Chợ (Khu VI)',
      x: -6.2,
      z: 5.4,
      rotY: -102.0 * DEG2RAD,
      w: 6.8,
      scale: 1.12,
      isTiled: true,
    });
    spawnForecourtBrickPad('arch:san-nha-dau-ngo-cho', 'Sân Gạch Trước Hiên Nhà Đầu Chợ', -6.2, 5.4, -102.0 * DEG2RAD, 7.2, 5.2);

    // GIA ĐÌNH NHO HỌC GIỮA LÀNG (Đồng bộ 100% từ NHO_HOC_COMPOUND_CONFIG:
    // Khung chữ U vuông góc chuẩn thước thợ, Cổng Nhà mở thẳng ra ngõ southIslandBrickLink, tường vôi khít 4 góc!)
    const nhMainCfg = NHO_HOC_COMPOUND_CONFIG.mainHouse;
    const nhStudyCfg = NHO_HOC_COMPOUND_CONFIG.sideWingStudy;
    const nhKitchenCfg = NHO_HOC_COMPOUND_CONFIG.kitchenWing;
    const nhYardCfg = NHO_HOC_COMPOUND_CONFIG.courtyard;
    const nhGateCfg = NHO_HOC_COMPOUND_CONFIG.gate;
    const nhScreenCfg = NHO_HOC_COMPOUND_CONFIG.scrollScreen;

    const { hut: ogHut, gy: ogY } = buildHollowHouse({
      id: nhMainCfg.id,
      label: 'Nhà Chính 3 Gian Gia Đình Nho Học (Khu VIII)',
      x: nhMainCfg.x,
      z: nhMainCfg.z,
      rotY: nhMainCfg.rotDeg * DEG2RAD,
      w: nhMainCfg.w,
      scale: nhMainCfg.scale,
      isTiled: true,
      hasStudyDesk: true,
    });
    whenProtoReady('spinningWheel', (pSw) => {
      const sw = pSw.clone(true);
      sw.position.set(2.05, 0.01, 2.92);
      sw.rotation.y = Math.PI * 0.5 - 0.14;
      ogHut.add(sw);
      registerDetailPropLod(sw, ogHut, 24.0, 50.0);
    });
    buildHollowHouse({
      id: nhStudyCfg.id,
      label: 'Tả Vu Thư Phòng Gia Đình Nho Học',
      x: nhStudyCfg.x,
      z: nhStudyCfg.z,
      rotY: nhStudyCfg.rotDeg * DEG2RAD,
      w: nhStudyCfg.w,
      scale: nhStudyCfg.scale,
      isTiled: true,
      isSideWing: true,
    });
    const { gy: ch3Y } = buildHollowHouse({
      id: nhKitchenCfg.id,
      label: 'Nhà Ngang Bếp Gia Đình Nho Học',
      x: nhKitchenCfg.x,
      z: nhKitchenCfg.z,
      rotY: nhKitchenCfg.rotDeg * DEG2RAD,
      w: nhKitchenCfg.w,
      scale: nhKitchenCfg.scale,
      isTiled: true,
      isSideWing: true,
      hasLitHearth: true,
    });
    registry.addSmokeSource(new THREE.Vector3(nhKitchenCfg.x, ch3Y + 3.85, nhKitchenCfg.z), 1.25, nhKitchenCfg.id);

    registry.withOwner(nhMainCfg.id, () => {
      const rxSheet = new THREE.Mesh(
        new THREE.PlaneGeometry(0.24, 0.18),
        forensicParchmentMat
      );
      rxSheet.rotation.x = -Math.PI * 0.5;
      rxSheet.position.set(1.76, 0.92, -0.36);
      ogHut.add(rxSheet);
    });

    for (const wCfg of NHO_HOC_COMPOUND_CONFIG.limeWalls) {
      buildTerrainFollowingWallRibbon(wCfg.id, wCfg.label, wCfg.points, {
        height: wCfg.height,
        thickness: wCfg.thickness,
      });
    }

    {
      const icx = nhYardCfg.x;
      const icz = nhYardCfg.z;
      const icRot = nhYardCfg.rotDeg * DEG2RAD;
      const icy = getTerrainElevation(icx, icz);
      const icGrp = new THREE.Group();
      icGrp.position.set(icx, icy, icz);
      icGrp.rotation.y = icRot;
      const icSlab = new THREE.Mesh(
        new THREE.BoxGeometry(nhYardCfg.width, 0.56, nhYardCfg.depth),
        mats.courtyardBrickMat
      );
      icSlab.position.y = -0.20;
      icSlab.receiveShadow = true;
      icGrp.add(icSlab);
      root.add(icGrp);
      registry.withOwner(nhYardCfg.id, () => {
        addLocalFootprint(registry, icx, icz, icRot, 0, 0, nhYardCfg.width + 0.6, nhYardCfg.depth + 0.6, 'courtyard');
        addLocalFloorSlab(registry, icx, icz, icRot, 0, 0, nhYardCfg.width, nhYardCfg.depth, icy + 0.08);
      });
      registry.registerEditableEntity({
        id: nhYardCfg.id,
        label: 'Sân Gạch Trung Tâm Khuôn Viên Nho Học',
        category: 'KienTruc',
        object3D: icGrp,
        worldX: icx,
        worldY: icy,
        worldZ: icz,
        rotY: icRot,
        scale: 1.0,
        autoGround: true,
        yOffset: 0.0,
        prefabType: 'san-gach-do',
      });

      spawnBrickPillarGate(
        nhGateCfg.id,
        nhGateCfg.label,
        nhGateCfg.x,
        nhGateCfg.z,
        nhGateCfg.rotDeg * DEG2RAD,
        nhGateCfg.scale,
        { initiallyOpen: nhGateCfg.initiallyOpen }
      );
      spawnScrollScreen(
        nhScreenCfg.id,
        'Bình Phong Cuốn Thư Khuôn Viên Nho Học',
        nhScreenCfg.x,
        nhScreenCfg.z,
        nhScreenCfg.rotDeg * DEG2RAD,
        nhScreenCfg.scale
      );
      spawnBambooFenceRun(
        NHO_HOC_COMPOUND_CONFIG.kitchenBambooFence.id,
        NHO_HOC_COMPOUND_CONFIG.kitchenBambooFence.label,
        NHO_HOC_COMPOUND_CONFIG.kitchenBambooFence.points
      );

      const jarSpot = localToWorld(nhMainCfg.x, nhMainCfg.z, nhMainCfg.rotDeg * DEG2RAD, -2.85, 4.45, nhMainCfg.scale);
      spawnLivedInProp(
        'arch:chum-nuoc-gao-nho-hoc',
        'Chum Nước Mưa Phù Lãng & Gáo Dừa Góc Sân',
        'chumNuocGaoDua',
        jarSpot.x,
        jarSpot.z,
        nhMainCfg.rotDeg * DEG2RAD + 0.35,
        1.0,
        { dampSplash: true, aoSize: 1.15 }
      );
      const niaSpot = localToWorld(nhMainCfg.x, nhMainCfg.z, nhMainCfg.rotDeg * DEG2RAD, 1.75, 4.45, nhMainCfg.scale);
      spawnLivedInProp(
        'arch:nia-ro-choi-nho-hoc',
        'Nia Tre, Rổ Tre & Chổi Rơm Góc Sân Gạch',
        'niaRoChoiRom',
        niaSpot.x,
        niaSpot.z,
        nhMainCfg.rotDeg * DEG2RAD,
        0.98,
        { aoSize: 1.2 }
      );
      // Đặt chõng tre nép sát tường vôi Đông sân gạch (tách hoàn toàn khỏi cửa ra vào Tả Vu!)
      spawnLivedInProp(
        'arch:chong-tre-ta-vu',
        'Chõng Tre Mộc Hóng Mát Bên Tường Sân',
        'chongTre',
        9.45,
        18.65,
        nhStudyCfg.rotDeg * DEG2RAD + Math.PI * 0.5,
        0.95,
        { aoSize: 1.45 }
      );
      spawnLivedInProp(
        'arch:bo-cui-bep-nho-hoc',
        'Bó Củi Khô Kê Gạch Vườn Sau Bếp',
        'boCuiBep',
        1.15,
        30.45,
        nhKitchenCfg.rotDeg * DEG2RAD,
        1.02,
        { aoSize: 1.15 }
      );
      spawnLivedInProp('arch:bo-cui-xom-ngheo', 'Bó Củi Khô Kê Gạch Xóm Nghèo', 'boCuiBep', -16.8, 29.4, 0.6, 1.02, { aoSize: 1.1 });
      spawnLivedInProp('arch:chum-nuoc-xom-ngheo', 'Chum Nước Mưa Vườn Xóm Nghèo', 'chumNuocGaoDua', -18.2, 28.0, 0.9, 0.96, { dampSplash: true, aoSize: 1.05 });
      for (const pCfg of NHO_HOC_COMPOUND_CONFIG.arecaPalms) {
        spawnSingleArecaPalm(pCfg.id, pCfg.label, pCfg.x, pCfg.z, pCfg.rotY, pCfg.scale, pCfg.variant);
      }
    }

    // Cầu Ao Tre Ao Làng Lớn (`[37.2, -3.0]` bờ Tây Ao Đình `[51.0, -3.0, rx=15.2]`)
    {
      const pier = new THREE.Group();
      pier.position.set(36.2, WATER_LEVEL_POND + 0.16, -3.0);
      if (customBlenderProtos.cauAo) {
        pier.add(customBlenderProtos.cauAo.clone(true));
      } else {
        for (let p = -1; p <= 1; p++) {
          const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(0.07, 0.07, 4.4, 7),
            dryBambooMat
          );
          pole.rotation.z = Math.PI * 0.5;
          pole.position.set(1.9, 0.02, p * 0.2);
          pier.add(pole);
        }
        for (const postX of [0.3, 2.0, 3.7]) {
          for (const pz of [-0.3, 0.3]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.3, 6), dryBambooMat);
            leg.position.set(postX, -0.55, pz);
            pier.add(leg);
          }
        }
        const railPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.45, 6), dryBambooMat);
        railPost.position.set(3.7, 0.38, 0.34);
        pier.add(railPost);
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.8, 6), dryBambooMat);
        rail.rotation.z = Math.PI * 0.5;
        rail.position.set(1.9, 1.0, 0.34);
        pier.add(rail);
      }
      root.add(pier);

      registry.withOwner('arch:cau-ao-tre', () => {
        registry.addFloorSlab(38.1, -3.0, 4.4, 1.1, WATER_LEVEL_POND + 0.22);
        const brokenPotGrp = new THREE.Group();
        brokenPotGrp.position.set(36.8, WATER_LEVEL_POND + 0.03, -2.1);
        for (let si = 0; si < 3; si++) {
          const shard = new THREE.Mesh(
            new THREE.CylinderGeometry(0.13, 0.09, 0.11, 7, 1, false, si * 1.1, 1.5),
            forensicClayPotMat
          );
          shard.position.set((si - 1) * 0.12, 0.03, (si % 2) * 0.09);
          shard.rotation.set(0.55, si * 0.9, 0.4);
          brokenPotGrp.add(shard);
        }
        const gelsemiumDreg = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 7, 5),
          forensicBeeswaxMat
        );
        gelsemiumDreg.position.set(0.02, 0.05, 0.03);
        brokenPotGrp.add(gelsemiumDreg);
        root.add(brokenPotGrp);
      });
      const pierEntry = registry.registerEditableEntity({
        id: 'arch:cau-ao-tre',
        label: 'Cầu Ao Tre Ao Làng Lớn',
        category: 'CanhQuan',
        object3D: pier,
        worldX: 36.2,
        worldY: WATER_LEVEL_POND + 0.16,
        worldZ: -3.0,
        rotY: 0,
        scale: 1.0,
        autoGround: false,
        yOffset: WATER_LEVEL_POND + 0.16,
      });
      registerShadowLodGroup(pier, 36.2, -3.0, 14.0, 42.0, pierEntry, 130.0);
    }
  }

  // =========================================================================
  // 5. KHU V — HAI GIA TRANG TRUNG NÔNG XÓM NAM & XÓM ĐÔNG AO CÁ (CHUẨN "NHÀ – SÂN – AO – VƯỜN" HƯỚNG ĐÔNG NAM!)
  // =========================================================================
  {
    // GIA TRANG A (Xóm Nam `center [47.2, 35.0]`, nối trực tiếp `namGiaTrangAlley`)
    const yardASpec = { x: 47.2, z: 35.0, w: 17.5, d: 13.5, rot: -32.0 * DEG2RAD };
    const yardAY = getTerrainElevation(yardASpec.x, yardASpec.z);
    const yardAGrp = new THREE.Group();
    yardAGrp.position.set(yardASpec.x, yardAY, yardASpec.z);
    yardAGrp.rotation.y = yardASpec.rot;
    const yardAMesh = new THREE.Mesh(
      new THREE.BoxGeometry(yardASpec.w, 0.56, yardASpec.d),
      mats.courtyardBrickMat
    );
    yardAMesh.position.y = -0.21;
    yardAMesh.receiveShadow = true;
    yardAGrp.add(yardAMesh);
    const riceMatA = createPaddyDryingMatMesh(6.2, 4.6, paddyDryingMat);
    riceMatA.position.set(1.2, 0.074, 0.4);
    yardAGrp.add(riceMatA);
    registerDetailPropLod(riceMatA, yardAGrp, 40.0, 90.0);
    root.add(yardAGrp);

    registry.withOwner('arch:san-gach-dan-thuong-a', () => {
      addLocalFootprint(registry, yardASpec.x, yardASpec.z, yardASpec.rot, 0, 0, 18.8, 14.8, 'courtyard');
      addLocalFloorSlab(registry, yardASpec.x, yardASpec.z, yardASpec.rot, 0, 0, 17.5, 13.5, yardAY + 0.06);
    });
    registry.registerEditableEntity({
      id: 'arch:san-gach-dan-thuong-a',
      label: 'Sân Gạch Phơi Thóc Gia Trang Xóm Nam (Khu IX)',
      category: 'KienTruc',
      object3D: yardAGrp,
      worldX: yardASpec.x,
      worldY: yardAY,
      worldZ: yardASpec.z,
      rotY: yardASpec.rot,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
    });

    // GIA TRANG B (Xóm Đông Ao Cá `center [65.2, 23.4]`, quy hoạch chữ U chuẩn mực 100% nhà quay hiên vào sân gạch, tách thoáng khỏi Ao Cá & đường trục!)
    const yardBSpec = { x: 65.2, z: 23.4, w: 12.6, d: 11.0, rot: -28.0 * DEG2RAD };
    const yardBY = getTerrainElevation(yardBSpec.x, yardBSpec.z);
    const yardBGrp = new THREE.Group();
    yardBGrp.position.set(yardBSpec.x, yardBY, yardBSpec.z);
    yardBGrp.rotation.y = yardBSpec.rot;
    const yardBMesh = new THREE.Mesh(
      new THREE.BoxGeometry(yardBSpec.w, 0.56, yardBSpec.d),
      mats.courtyardBrickMat
    );
    yardBMesh.position.y = -0.21;
    yardBMesh.receiveShadow = true;
    yardBGrp.add(yardBMesh);
    const riceMatB = createPaddyDryingMatMesh(4.8, 3.4, paddyDryingMat);
    riceMatB.position.set(0.4, 0.074, 0.2);
    yardBGrp.add(riceMatB);
    registerDetailPropLod(riceMatB, yardBGrp, 40.0, 90.0);
    root.add(yardBGrp);

    registry.withOwner('arch:san-gach-dan-thuong-b', () => {
      addLocalFootprint(registry, yardBSpec.x, yardBSpec.z, yardBSpec.rot, 0, 0, 13.4, 11.8, 'courtyard');
      addLocalFloorSlab(registry, yardBSpec.x, yardBSpec.z, yardBSpec.rot, 0, 0, 12.6, 11.0, yardBY + 0.06);
    });
    registry.registerEditableEntity({
      id: 'arch:san-gach-dan-thuong-b',
      label: 'Sân Gạch Gia Trang Đông Ao Cá (Khu IX)',
      category: 'KienTruc',
      object3D: yardBGrp,
      worldX: yardBSpec.x,
      worldY: yardBY,
      worldZ: yardBSpec.z,
      rotY: yardBSpec.rot,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
    });

    // Quy hoạch 10 Nếp Nhà Cổ Bắc Bộ: 100% nhà trong khuôn viên quay hiên vào sân gạch, nhà mặt đường quay thẳng ra đường & có sân gạch trước hiên!
    const danThuongHouses = [
      // Gia Trang A (Xóm Nam - Lão Hạc): Khung chữ U hướng Đông Nam `-32°`
      { id: 'arch:nha-lao-hac', label: 'Nhà Chính 3 Gian Gia Trang Xóm Nam (Khu IX)', x: 50.6, z: 27.6, rotDeg: -32.0, w: 6.8, sc: 1.22, isTiled: true, side: false, hearth: true },
      { id: 'arch:dan-a-bep', label: 'Nhà Ngang Bếp Gạch Cổ Gia Trang Nam', x: 54.4, z: 37.2, rotDeg: -122.0, w: 5.4, sc: 1.04, isTiled: true, side: true, hearth: true },
      { id: 'arch:dan-a-phai', label: 'Nhà Kho Thóc Nam Sân Gia Trang Nam', x: 43.4, z: 42.8, rotDeg: 148.0, w: 5.4, sc: 1.06, isTiled: true, side: true, hearth: false },
      // 3 Nếp nhà mặt đường gạch & trông ao Nam (mỗi nhà quay mặt tiền đúng hướng đường/ao + sân gạch bám địa hình nối liền mặt đường!)
      { id: 'arch:dan-a-trai-1', label: 'Nhà Cổ Thợ Dệt Mặt Đường Gạch Tây Nam', x: 25.0, z: 37.0, rotDeg: 54.0, w: 6.8, sc: 1.14, isTiled: true, side: false, hearth: false, forecourt: true },
      { id: 'arch:dan-a-trai-2', label: 'Nhà Ngói 3 Gian Ngã Ba Đường Gạch Đông Nam', x: 32.0, z: 26.4, rotDeg: 55.0, w: 6.8, sc: 1.12, isTiled: true, side: false, hearth: false, forecourt: true },
      { id: 'arch:dan-a-kho-dong', label: 'Nhà Vách Đất Vườn Đông Gia Trang Nam', x: 65.4, z: 42.8, rotDeg: -122.0, w: 6.0, sc: 1.06, isTiled: false, side: false, hearth: false },
      { id: 'arch:dan-nam-ao', label: 'Nhà Vách Đất Trông Ao Vườn Nam', x: 35.8, z: 55.4, rotDeg: 36.0, w: 6.0, sc: 1.06, isTiled: false, side: false, hearth: true },

      // Gia Trang B (Xóm Đông Ao Cá): Khung chữ U hướng `-28°`, Nhà Ngang Bếp `-118°` & Nhà Phụ `+152°` đều mở hiên thẳng vào sân gạch!
      { id: 'arch:dan-b-chinh', label: 'Nhà Chính 3 Gian Gia Trang Đông Ao Cá (Khu IX)', x: 68.77, z: 16.69, rotDeg: -28.0, w: 6.8, sc: 1.18, isTiled: true, side: false, hearth: true },
      { id: 'arch:dan-b-trai', label: 'Nhà Ngang Bếp Gia Trang Đông Ao Cá', x: 72.36, z: 26.98, rotDeg: -118.0, w: 5.4, sc: 1.05, isTiled: true, side: true, hearth: true },
      { id: 'arch:dan-b-phai', label: 'Nhà Ngang Nam Gia Trang Đông Ao Cá', x: 61.99, z: 30.30, rotDeg: 152.0, w: 5.4, sc: 1.04, isTiled: true, side: true, hearth: false },
    ];
    for (const h of danThuongHouses) {
      const res = buildHollowHouse({
        id: h.id,
        label: h.label,
        x: h.x,
        z: h.z,
        rotY: h.rotDeg * DEG2RAD,
        w: h.w,
        scale: h.sc,
        isTiled: h.isTiled ?? true,
        isSideWing: h.side,
        hasLitHearth: h.hearth,
      });
      if (h.forecourt) {
        spawnForecourtBrickPad(
          `arch:san-${h.id.slice(5)}`,
          `Sân Gạch Trước Hiên ${h.label}`,
          h.x,
          h.z,
          h.rotDeg * DEG2RAD,
          7.2,
          6.0
        );
      }
      if (h.id === 'arch:dan-a-trai-1') {
        whenProtoReady('spinningWheel', (pSw) => {
          const sw = pSw.clone(true);
          sw.position.set(1.85, 0.01, 2.68);
          sw.rotation.y = Math.PI * 0.5 + 0.12;
          res.hut.add(sw);
          registerDetailPropLod(sw, res.hut, 24.0, 50.0);
        });
      }
      if (h.id === 'arch:nha-lao-hac') {
        const hedgeX = 50.6;
        const hedgeZ = 30.8;
        const hedgeY = getTerrainElevation(hedgeX, hedgeZ);
        const hedgeGrp = new THREE.Group();
        hedgeGrp.position.set(hedgeX, hedgeY, hedgeZ);
        for (let bi = 0; bi < 3; bi++) {
          const bush = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.42 - bi * 0.05, 0),
            greenBambooMat
          );
          bush.position.set((bi - 1) * 0.34, 0.48 + (bi % 2) * 0.12, (bi - 1) * 0.14);
          hedgeGrp.add(bush);
        }
        const hedgeShard = new THREE.Mesh(
          new THREE.PlaneGeometry(0.18, 0.13),
          forensicParchmentMat
        );
        hedgeShard.position.set(0.08, 0.84, 0.26);
        hedgeShard.rotation.set(-0.35, 0.42, 0.24);
        hedgeGrp.add(hedgeShard);
        root.add(hedgeGrp);
      }
    }

    // Cổng Ngõ Xương Cá (cánh gỗ mở vào trong sân!), Tường Vôi Thấp Khép Đủ 2 Cánh Cổng, Bình Phong, Hàng Cau & Bể Nước!
    spawnBrickPillarGate(
      'arch:cong-gia-trang-nam',
      'Cổng Ngõ Mái Ngói Gia Trang Xóm Nam',
      39.6,
      35.2,
      -122.0 * DEG2RAD,
      0.92
    );
    buildTerrainFollowingWallRibbon(
      'arch:tuong-gia-trang-nam-bac',
      'Tường Vôi Thấp Cánh Bắc Cổng Gia Trang Xóm Nam',
      [
        [41.07, 32.84],
        [43.8, 28.4],
        [46.5, 27.2],
      ],
      { height: 1.22, thickness: 0.30 }
    );
    buildTerrainFollowingWallRibbon(
      'arch:tuong-gia-trang-nam-nam',
      'Tường Vôi Thấp Cánh Nam Cổng Gia Trang Xóm Nam',
      [
        [38.13, 37.56],
        [37.45, 39.20],
        [40.85, 41.35],
      ],
      { height: 1.22, thickness: 0.30 }
    );
    spawnScrollScreen(
      'arch:binh-phong-gia-trang-nam',
      'Bình Phong Cuốn Thư Gia Trang Xóm Nam',
      43.05,
      35.45,
      -122.0 * DEG2RAD,
      0.84
    );
    spawnSingleArecaPalm(
      'arch:cau-gia-trang-nam',
      'Hàng Cau Trước Sân Gia Trang Xóm Nam #1',
      43.2,
      30.4,
      0.4,
      0.90,
      0
    );
    spawnSingleArecaPalm(
      'arch:cau-gia-trang-nam-1',
      'Hàng Cau Trước Sân Gia Trang Xóm Nam #2',
      40.2,
      38.4,
      1.6,
      0.90,
      2
    );
    spawnRainwaterCistern(
      'arch:be-nuoc-gia-trang-nam',
      'Bể Nước Mưa Gạch Cổ Gia Trang Xóm Nam',
      56.6,
      33.4,
      -32.0 * DEG2RAD,
      0.94
    );
    spawnGourdTrellis(
      'arch:gian-bau-gia-trang-nam',
      'Giàn Bầu Tre Sau Bếp Gia Trang Xóm Nam',
      60.2,
      43.2,
      -32.0 * DEG2RAD,
      0.96
    );

    spawnBrickPillarGate(
      'arch:cong-gia-trang-dong',
      'Cổng Ngõ Mái Ngói Gia Trang Đông Ao Cá',
      58.49,
      19.83,
      -118.0 * DEG2RAD,
      0.92
    );
    buildTerrainFollowingWallRibbon(
      'arch:tuong-gia-trang-dong-bac',
      'Tường Vôi Thấp Nối Cổng – Nhà Chính Gia Trang Đông',
      [
        [59.79, 17.38],
        [61.40, 14.36],
        [65.15, 15.80],
      ],
      { height: 1.22, thickness: 0.30 }
    );
    buildTerrainFollowingWallRibbon(
      'arch:tuong-gia-trang-dong-nam',
      'Tường Vôi Thấp Nối Cổng – Nhà Phụ Nam Gia Trang Đông',
      [
        [57.19, 22.28],
        [55.80, 24.90],
        [59.65, 28.32],
      ],
      { height: 1.22, thickness: 0.30 }
    );
    spawnBambooFenceRun(
      'arch:rao-tre-vuon-ao-ca-dong',
      'Hàng Rào Tre Vườn Cây Bên Ao Cá Gia Trang Đông',
      [
        [72.6, 17.8],
        [75.4, 20.6],
        [75.0, 24.4],
      ]
    );
    spawnSingleArecaPalm(
      'arch:cau-gia-trang-dong',
      'Hàng Cau Sân Gia Trang Đông Ao Cá #1',
      60.8,
      18.6,
      1.1,
      0.90,
      2
    );
    spawnSingleArecaPalm(
      'arch:cau-gia-trang-dong-1',
      'Hàng Cau Sân Gia Trang Đông Ao Cá #2',
      58.6,
      23.8,
      2.4,
      0.90,
      1
    );
    spawnRainwaterCistern(
      'arch:be-nuoc-gia-trang-dong',
      'Bể Nước Mưa Gạch Cổ Gia Trang Đông',
      77.4,
      28.8,
      -118.0 * DEG2RAD,
      0.92
    );

    spawnSingleArecaPalm(
      'arch:cau-nha-tho-det',
      'Cây Cau Trước Hiên Nhà Thợ Dệt',
      31.8,
      33.6,
      -0.5,
      0.90,
      0
    );

    // 3 Cây Rơm Vàng Gọn Gàng Ven Vườn Ngoài Tường Sân
    spawnHaystack('arch:dong-rom-nam-0', 'Cây Rơm Vàng Vườn Tây Nam', 18.8, 44.2, 1.08);
    spawnHaystack('arch:dong-rom-nam-2', 'Cây Rơm Vàng Lớn Bìa Đồng Đông Nam', 52.4, 49.4, 1.22);
    spawnHaystack('arch:dong-rom-nam-3', 'Cây Rơm Vàng Vườn Đông Ao Cá', 69.8, 33.8, 1.02);
  }

  // =========================================================================
  // 6. KHU XI — THÁP LÒ GẠCH CỔ GIỮA ĐỒNG LÚA & CẦU VÁN GỖ HOÀNG HÔN (`X: 90.0, Z: -31.0`)
  //    Tách thoáng hoàn toàn khỏi vách núi Đông >22m & nối khít chân cầu vào `loGachDongLuaSpur`!
  // =========================================================================
  {
    const kx = 90.0;
    const kz = -31.0;
    const paddyY = getTerrainElevation(kx, kz);
    const sunsetGroup = new THREE.Group();
    sunsetGroup.name = 'Lo_Gach_Dong_Lua_Cau_Go_Blender3D';
    sunsetGroup.position.set(kx, paddyY + 0.02, kz);
    sunsetGroup.rotation.y = -Math.PI * 0.5;
    root.add(sunsetGroup);

    // Soft radial feathered paddy water under the wooden bridge (replaces hard rectangular dark box seam!)
    let paddyAlphaTex = null;
    if (typeof document !== 'undefined') {
      const pc = document.createElement('canvas');
      pc.width = 64;
      pc.height = 64;
      const pctx = pc.getContext('2d');
      const g = pctx.createRadialGradient(32, 32, 8, 32, 32, 31);
      g.addColorStop(0.0, 'rgba(255,255,255,0.72)');
      g.addColorStop(0.62, 'rgba(255,255,255,0.48)');
      g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      pctx.fillStyle = g;
      pctx.fillRect(0, 0, 64, 64);
      paddyAlphaTex = new THREE.CanvasTexture(pc);
    }
    const paddyTint = new THREE.Mesh(
      new THREE.CircleGeometry(12.2, 32),
      new THREE.MeshStandardMaterial({
        color: 0x3b4d2b,
        roughness: 0.16,
        alphaMap: paddyAlphaTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    paddyTint.rotation.x = -Math.PI * 0.5;
    paddyTint.scale.set(1.12, 0.80, 1.0);
    // Parented inside sunsetGroup (rotY = -90°) so moving Lò Gạch Đồng Lúa in Sa Bàn 3D moves its water patch together!
    paddyTint.position.set(2.0, 0.026, 6.2);
    sunsetGroup.add(paddyTint);

    whenHeroReady('loGachDongLua', (sunsetProto) => {
      sunsetGroup.add(sunsetProto.clone(true));
      registry.registerWalkableMesh('arch:lo-gach-dong-lua', sunsetGroup, sunsetProto);
    });
    registerShadowLodGroup(sunsetGroup, kx, kz, 58, 84, null, Infinity);

    // Subtle warm smoldering kiln lamp inside the hollow brick tower so players see the interior firing chamber & upper shaft!
    sunsetGroup.add(createVietnameseOilLamp(mats, registry, new THREE.Vector3(0.15, 0.48, -0.35), 1.85, 9));

    registry.withOwner('arch:lo-gach-dong-lua', () => {
      const towerRot = -Math.PI * 0.5 + 25.0 * DEG2RAD;
      registry.addFootprintBox(kx - 6.0, kz + 2.0, 25.0, 17.0, 'lo-gach-dong-lua');
      registry.addFloorSlab(kx - 11.5, kz + 3.7, 9.5, 3.8, paddyY + 0.32);
      registry.addFloorSlab(kx - 5.0, kz + 1.7, 8.0, 4.6, paddyY + 0.30);
      registry.addFloorSlab(kx, kz, 8.6, 8.6, paddyY + 0.27);

      // Hollow 4-wall battered brick tower colliders leaving the `1.56m × 2.15m` arched front doorway (`lx_t in [-0.60 .. +0.96]`) wide open!
      addLocalWallCollider(registry, kx, kz, towerRot, 0.0, -2.13, 4.68, 0.50);
      addLocalWallCollider(registry, kx, kz, towerRot, -2.13, 0.0, 0.50, 4.68);
      addLocalWallCollider(registry, kx, kz, towerRot, 2.13, 0.0, 0.50, 4.68);
      addLocalWallCollider(registry, kx, kz, towerRot, -1.51, 2.13, 1.72, 0.50);
      addLocalWallCollider(registry, kx, kz, towerRot, 1.69, 2.13, 1.36, 0.50);
      addLocalWallCollider(registry, kx, kz, towerRot, 0.0, -1.48, 2.85, 0.55);

      // Tráp gỗ sơn đỏ cỡ lớn vứt giấu sau lưng Lò Gạch Đồng Lúa (`clue-trap-son-lo-gach-dong`)
      const hiddenTrunkGrp = new THREE.Group();
      hiddenTrunkGrp.position.set(92.81, paddyY + 0.27, -32.31);
      hiddenTrunkGrp.rotation.y = towerRot + 0.28;
      const trunkBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.46, 0.48),
        forensicLacquerRedMat
      );
      trunkBody.position.y = 0.23;
      trunkBody.castShadow = true;
      hiddenTrunkGrp.add(trunkBody);
      const trunkClasp = new THREE.Mesh(
        new THREE.BoxGeometry(0.10, 0.09, 0.03),
        forensicBrassMat
      );
      trunkClasp.position.set(0, 0.30, 0.245);
      hiddenTrunkGrp.add(trunkClasp);
      root.add(hiddenTrunkGrp);

      // Cuốn Sổ Nợ Gốc bìa sơn đen giấu trong hốc gạch vòm Lò Gạch Đồng Lúa (`clue-so-no-goc-lo-gach-dong`)
      const ledgerNicheGrp = new THREE.Group();
      ledgerNicheGrp.position.set(88.7, paddyY + 1.06, -30.12);
      ledgerNicheGrp.rotation.y = towerRot;
      const masterLedger = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.065, 0.20),
        forensicDarkBookMat
      );
      masterLedger.castShadow = true;
      ledgerNicheGrp.add(masterLedger);
      const silkTie = new THREE.Mesh(
        new THREE.BoxGeometry(0.29, 0.07, 0.025),
        forensicSilkMarigoldMat
      );
      ledgerNicheGrp.add(silkTie);
      root.add(ledgerNicheGrp);
    });
    registry.registerEditableEntity({
      id: 'arch:lo-gach-dong-lua',
      label: 'Tháp Lò Gạch Đồng Lúa & Cầu Ván Gỗ Hoàng Hôn (Khu XI)',
      category: 'KienTruc',
      object3D: sunsetGroup,
      worldX: kx,
      worldY: paddyY + 0.02,
      worldZ: kz,
      rotY: -Math.PI * 0.5,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.02,
      prefabType: 'lo-gach-dong-lua',
    });
  }

  // =========================================================================
  // 7. KHU TÂM LINH ĐẦU LÀNG & ĐIẾM CANH TUẦN ĐINH (HOÀN THIỆN CẤU TRÚC LÀNG CỔ BẮC BỘ)
  // =========================================================================
  function createWatchpostMesh() {
    const wp = new THREE.Group();
    if (customBlenderProtos.diemCanh) {
      wp.add(customBlenderProtos.diemCanh.clone(true));
      return wp;
    }
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 3.2), mats.courtyardBrickMat);
    plinth.position.y = 0.14;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    wp.add(plinth);

    const step = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 0.45), mats.bluestoneMat);
    step.position.set(0, 0.07, 1.78);
    wp.add(step);

    // 4 cột gỗ lim & tường lửng gạch nung 3 phía
    for (const [cxp, czp] of [
      [-1.58, -1.28],
      [1.58, -1.28],
      [-1.58, 1.28],
      [1.58, 1.28],
    ]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 2.48, 10), mats.ironwoodMat);
      col.position.set(cxp, 1.5, czp);
      col.castShadow = true;
      wp.add(col);
    }

    const backLowWall = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.92, 0.22), mats.redBrickWallMat);
    backLowWall.position.set(0, 0.74, -1.28);
    backLowWall.castShadow = true;
    wp.add(backLowWall);

    for (const sideSgn of [-1, 1]) {
      const sideLowWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.78, 2.55), mats.redBrickWallMat);
      sideLowWall.position.set(sideSgn * 1.58, 0.67, 0);
      sideLowWall.castShadow = true;
      wp.add(sideLowWall);
    }

    // Chõng tre canh đêm & mõ tre treo cột
    const guardBed = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.95), dryBambooMat);
    guardBed.position.set(-0.55, 0.49, -0.42);
    guardBed.castShadow = true;
    wp.add(guardBed);

    const moTre = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.48, 8), greenBambooMat);
    moTre.position.set(1.42, 1.82, 1.18);
    moTre.rotation.z = 0.12;
    wp.add(moTre);

    const roof = createCurvedRoof(3.95, 3.35, 1.18, mats.roofTileMat, 0.48, 0.24);
    roof.position.y = 2.68;
    wp.add(roof);

    return wp;
  }

  {
    // 7A. Điếm Canh Tuần Đinh Ngã Ba Đường Gạch (`(-6.5, -13.5)` — Giữa Cổng Bá Kiến, Sân Đình & Phố Chợ)
    const dcx = -6.5;
    const dcz = -13.5;
    const dcRot = 0.46;
    const dcy = getTerrainElevation(dcx, dcz);
    const diemCanh = createWatchpostMesh();
    diemCanh.name = 'Diem_Canh_Tuan_Dinh_Lang_Vu_Dai';
    diemCanh.position.set(dcx, dcy, dcz);
    diemCanh.rotation.y = dcRot;
    diemCanh.add(createVietnameseOilLamp(mats, registry, new THREE.Vector3(1.38, 1.96, 1.24), 2.5, 16));
    root.add(diemCanh);

    registry.withOwner('arch:diem-canh-lang', () => {
      addLocalFootprint(registry, dcx, dcz, dcRot, 0, 0, 4.8, 4.2, 'watchpost');
      addLocalFloorSlab(registry, dcx, dcz, dcRot, 0, 0, 3.6, 3.0, dcy + 0.28);
      addLocalWallCollider(registry, dcx, dcz, dcRot, 0, -1.28, 3.35, 0.28);
      addLocalWallCollider(registry, dcx, dcz, dcRot, -1.58, 0, 0.28, 2.6);
      addLocalWallCollider(registry, dcx, dcz, dcRot, 1.58, 0, 0.28, 2.6);

      const watchRoster = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.032, 0.21),
        forensicParchmentMat
      );
      watchRoster.position.set(-0.38, 0.72, -0.25);
      watchRoster.rotation.y = 0.18;
      diemCanh.add(watchRoster);
    });
    registry.registerEditableEntity({
      id: 'arch:diem-canh-lang',
      label: 'Điếm Canh Tuần Đinh Ngã Ba Làng',
      category: 'KienTruc',
      object3D: diemCanh,
      worldX: dcx,
      worldY: dcy,
      worldZ: dcz,
      rotY: dcRot,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
      prefabType: 'diem-canh',
    });

    // 7B. Miếu Thổ Thần Cổ Rêu Phong Đầu Làng (Kiến trúc Miếu Gạch Rêu Phong Mái Ngói Đao Cong Chuẩn Bắc Bộ tại `(24.5, -58.5)`)
    {
      const mx = 24.5;
      const mz = -58.5;
      const mRot = 0.08;
      const my = getTerrainElevation(mx, mz);
      const shrineGroup = new THREE.Group();
      shrineGroup.name = 'Mieu_Tho_Than_Co_Dau_Lang';
      shrineGroup.position.set(mx, my, mz);
      shrineGroup.rotation.y = mRot;

      // Bệ đá xanh tam cấp rêu phong
      const plinth = new THREE.Mesh(
        scaleBoxUVsToMeters(new THREE.BoxGeometry(4.4, 0.34, 3.6), 1.8),
        mats.bluestoneMat
      );
      plinth.position.y = 0.17;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      shrineGroup.add(plinth);
      const frontStep = new THREE.Mesh(
        scaleBoxUVsToMeters(new THREE.BoxGeometry(2.1, 0.17, 0.56), 1.6),
        mats.bluestoneMat
      );
      frontStep.position.set(0, 0.085, 2.02);
      frontStep.receiveShadow = true;
      shrineGroup.add(frontStep);

      // Khối hậu cung gạch nung rêu cổ & hai cột trụ biểu miếu trước hiên
      const backWall = new THREE.Mesh(
        scaleBoxUVsToMeters(new THREE.BoxGeometry(3.1, 2.15, 0.36), 1.6),
        mats.redBrickWallMat
      );
      backWall.position.set(0, 1.41, -1.08);
      backWall.castShadow = true;
      backWall.receiveShadow = true;
      shrineGroup.add(backWall);

      for (const sgn of [-1, 1]) {
        const sideWall = new THREE.Mesh(
          scaleBoxUVsToMeters(new THREE.BoxGeometry(0.36, 2.15, 2.18), 1.6),
          mats.limePlasterWallMat || mats.redBrickWallMat
        );
        sideWall.position.set(sgn * 1.38, 1.41, -0.16);
        sideWall.castShadow = true;
        sideWall.receiveShadow = true;
        shrineGroup.add(sideWall);

        const frontPilaster = new THREE.Mesh(
          scaleBoxUVsToMeters(new THREE.BoxGeometry(0.46, 2.18, 0.46), 1.4),
          mats.redBrickWallMat
        );
        frontPilaster.position.set(sgn * 1.38, 1.43, 1.05);
        frontPilaster.castShadow = true;
        shrineGroup.add(frontPilaster);

        const wingPillar = new THREE.Mesh(
          scaleBoxUVsToMeters(new THREE.BoxGeometry(0.42, 2.58, 0.42), 1.4),
          mats.bluestoneMat
        );
        wingPillar.position.set(sgn * 2.02, 1.46, 1.56);
        wingPillar.castShadow = true;
        shrineGroup.add(wingPillar);
        const lotusCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 8), mats.bluestoneMat);
        lotusCap.position.set(sgn * 2.02, 2.94, 1.56);
        shrineGroup.add(lotusCap);
      }

      // Bàn hương án đá xanh & bài vị sơn son trong lòng miếu
      const altar = new THREE.Mesh(
        scaleBoxUVsToMeters(new THREE.BoxGeometry(1.55, 0.86, 0.72), 1.4),
        mats.bluestoneMat
      );
      altar.position.set(0, 0.77, -0.36);
      altar.castShadow = true;
      shrineGroup.add(altar);

      const tablet = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.72, 0.10),
        mats.ironwoodMat
      );
      tablet.position.set(0, 1.56, -0.52);
      shrineGroup.add(tablet);

      // Khung viền sơn son thếp vàng & ảnh thờ Thần Miếu Thổ Thần
      const shrineDeityFrame = new THREE.Mesh(
        new THREE.BoxGeometry(0.50, 0.50, 0.022),
        new THREE.MeshStandardMaterial({
          color: 0x9c7232,
          roughness: 0.42,
          metalness: 0.45,
        })
      );
      shrineDeityFrame.position.set(0, 1.64, -0.466);
      shrineGroup.add(shrineDeityFrame);

      const shrineDeityTex = new THREE.TextureLoader().load('/textures/mieu-tho-than-portrait.jpg');
      shrineDeityTex.colorSpace = THREE.SRGBColorSpace;
      const shrineDeityPortrait = new THREE.Mesh(
        new THREE.PlaneGeometry(0.45, 0.45),
        new THREE.MeshStandardMaterial({
          map: shrineDeityTex,
          emissiveMap: shrineDeityTex,
          emissive: new THREE.Color(0xffe0b2),
          emissiveIntensity: 0.24,
          roughness: 0.52,
          metalness: 0.04,
        })
      );
      shrineDeityPortrait.name = 'Mieu_Tho_Than_Portrait';
      shrineDeityPortrait.position.set(0, 1.64, -0.453);
      shrineGroup.add(shrineDeityPortrait);

      // Mái ngói mũi hài 2 tầng chồng diêm đao cong truyền thống Bắc Bộ + Hoành phi chữ Hán
      const lowerRoof = createCurvedRoof(3.75, 3.05, 0.92, mats.roofTileMat, 0.56, 0.38);
      lowerRoof.position.set(0, 2.52, -0.02);
      shrineGroup.add(lowerRoof);

      const upperRoof = createCurvedRoof(2.35, 1.88, 0.72, mats.roofTileMat, 0.38, 0.30);
      upperRoof.position.set(0, 3.24, -0.06);
      shrineGroup.add(upperRoof);

      const shrinePlaque = new THREE.Mesh(
        new THREE.PlaneGeometry(1.48, 0.42),
        createCalligraphyPlaqueMaterial({
          lines: ['土 神 古 廟'],
          subline: 'MIẾU THỔ THẦN',
        })
      );
      shrinePlaque.position.set(0, 2.26, 1.29);
      shrineGroup.add(shrinePlaque);

      addContactAoDecal(shrineGroup, 5.2, 4.4, 0.016, 0.48);
      registerShadowLodGroup(shrineGroup, mx, mz, 22, 68, null, Infinity);

      shrineGroup.add(createVietnameseOilLamp(mats, registry, new THREE.Vector3(-0.62, 1.22, -0.18), 2.2, 14));
      shrineGroup.add(createVietnameseOilLamp(mats, registry, new THREE.Vector3(0.62, 1.22, -0.18), 2.2, 14));
      root.add(shrineGroup);

      // Bát hương đá & mảnh giấy nợ cháy dở (`clue-giay-no-truong-tuan`) + Đôi giày nam cỡ 42 độn sáp ong (`clue-giay-nhet-gie-mieu-co`)
      const incenseBurner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.13, 0.18, 12),
        mats.bluestoneMat
      );
      incenseBurner.position.set(0, 1.29, -0.32);
      shrineGroup.add(incenseBurner);
      const burnedSlip = new THREE.Mesh(
        new THREE.PlaneGeometry(0.15, 0.11),
        forensicParchmentMat
      );
      burnedSlip.rotation.x = -Math.PI * 0.42;
      burnedSlip.position.set(0.02, 1.39, -0.31);
      shrineGroup.add(burnedSlip);

      const stuffedBootsGrp = new THREE.Group();
      stuffedBootsGrp.position.set(-0.74, 0.35, -0.78);
      stuffedBootsGrp.rotation.y = 0.45;
      for (const bxOff of [-0.09, 0.09]) {
        const bootFoot = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.09, 0.29),
          forensicDarkClothMat
        );
        bootFoot.position.set(bxOff, 0.045, 0);
        stuffedBootsGrp.add(bootFoot);
        const waxPlug = new THREE.Mesh(
          new THREE.SphereGeometry(0.036, 6, 5),
          forensicBeeswaxMat
        );
        waxPlug.position.set(bxOff, 0.055, -0.06);
        stuffedBootsGrp.add(waxPlug);
      }
      shrineGroup.add(stuffedBootsGrp);

      // Tàu lá chuối lót 2 đồng hào bạc trắng Đông Dương dập nổi & Bầu rượu hồ lô nút lá chuối của Tự Lãng (`clue-dong-bac-tu-lang` [BẪY1])
      const tuLangAltarProps = new THREE.Group();
      tuLangAltarProps.name = 'Bau_Ruou_Ho_Lo_Hai_Hao_Bac_Tu_Lang';
      tuLangAltarProps.position.set(-0.22, 1.202, -0.20);
      const altarBananaMat = new THREE.Mesh(
        new THREE.PlaneGeometry(0.24, 0.16),
        greenBambooMat
      );
      altarBananaMat.rotation.x = -Math.PI * 0.5;
      altarBananaMat.rotation.z = 0.18;
      altarBananaMat.position.set(0.05, 0.003, 0.01);
      tuLangAltarProps.add(altarBananaMat);
      for (const [cxOff, czOff] of [
        [0.03, -0.01],
        [0.095, 0.025],
      ]) {
        const silverCoin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.028, 0.028, 0.005, 16),
          forensicSilverCoinMat
        );
        silverCoin.position.set(cxOff, 0.007, czOff);
        tuLangAltarProps.add(silverCoin);
        const coinRim = new THREE.Mesh(
          new THREE.TorusGeometry(0.026, 0.0022, 5, 16),
          forensicSilverCoinMat
        );
        coinRim.rotation.x = Math.PI * 0.5;
        coinRim.position.set(cxOff, 0.0095, czOff);
        tuLangAltarProps.add(coinRim);
      }
      // Bầu rượu hồ lô 2 ngấn thắt dây đay đỏ + nút lá chuối xanh
      const gourdLower = new THREE.Mesh(
        new THREE.SphereGeometry(0.058, 12, 10),
        forensicBeeswaxMat
      );
      gourdLower.scale.set(1.0, 0.92, 1.0);
      gourdLower.position.set(-0.08, 0.052, -0.02);
      gourdLower.castShadow = true;
      tuLangAltarProps.add(gourdLower);
      const gourdUpper = new THREE.Mesh(
        new THREE.SphereGeometry(0.038, 12, 10),
        forensicBeeswaxMat
      );
      gourdUpper.position.set(-0.08, 0.128, -0.02);
      tuLangAltarProps.add(gourdUpper);
      const gourdCord = new THREE.Mesh(
        new THREE.TorusGeometry(0.026, 0.0045, 6, 12),
        forensicLacquerRedMat
      );
      gourdCord.rotation.x = Math.PI * 0.5;
      gourdCord.position.set(-0.08, 0.096, -0.02);
      tuLangAltarProps.add(gourdCord);
      const gourdStopper = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.015, 0.028, 8),
        greenBambooMat
      );
      gourdStopper.position.set(-0.08, 0.172, -0.02);
      tuLangAltarProps.add(gourdStopper);
      shrineGroup.add(tuLangAltarProps);

      registry.withOwner('arch:mieu-tho-than', () => {
        addLocalFootprint(registry, mx, mz, mRot, 0, 0, 5.4, 4.6, 'shrine', 1.0);
        addLocalFloorSlab(registry, mx, mz, mRot, 0, 0.2, 4.2, 3.8, my + 0.34, 1.0);
        addLocalWallCollider(registry, mx, mz, mRot, 0, -1.08, 3.2, 0.42, 1.0);
        addLocalWallCollider(registry, mx, mz, mRot, -1.38, -0.16, 0.42, 2.25, 1.0);
        addLocalWallCollider(registry, mx, mz, mRot, 1.38, -0.16, 0.42, 2.25, 1.0);
        addLocalWallCollider(registry, mx, mz, mRot, 0, -0.36, 1.6, 0.78, 1.0);

        placeClue(new THREE.Vector3(24.47, my + 1.24, -58.86), {
          id: 'clue-dong-bac-tu-lang',
          radius: 3.7,
          prompt: 'Soi hai đồng bạc trắng & mảnh giấy hẹn ma trên bệ thờ Miếu Cổ [Lời Nhắn Ma]',
          title: '[Lời Nhắn Ma] Hai Đồng Bạc Trắng Của Lão Tự Lãng & Mảnh Giấy Hẹn Giả Ra Nhà Ngang',
          body: 'Trên bệ hương án đá Miếu Thổ Thần Cổ đặt hai đồng bạc trắng Đông Dương mới tinh thơm mùi sáp phấn khuê phòng: kẻ giấu mặt đã thuê lão thầy cúng Tự Lãng say rượu nhét giấy hẹn giả nhử Lý Cường mò ra Nhà Ngang lúc Canh Ba!',
        });
      });
      registry.registerEditableEntity({
        id: 'arch:mieu-tho-than',
        label: 'Miếu Thổ Thần Cổ Đầu Làng (Bờ Bắc)',
        category: 'KienTruc',
        object3D: shrineGroup,
        worldX: mx,
        worldY: my,
        worldZ: mz,
        rotY: mRot,
        scale: 1.0,
        autoGround: true,
        yOffset: 0.0,
        prefabType: 'mieu-gach-co',
      });
      // Bình Phong Cuốn Thư đặt lùi sang phải lối vào để thông suốt đường đá bước dạo thẳng lên hương án Miếu!
      spawnScrollScreen(
        'arch:binh-phong-mieu-co',
        'Bình Phong Cuốn Thư Trước Miếu Thổ Thần',
        28.4,
        -53.6,
        mRot,
        0.84
      );
      spawnSingleArecaPalm(
        'arch:cau-mieu-co',
        'Cây Cau Cổ Trước Sân Miếu Thổ Thần',
        20.6,
        -55.2,
        0.5,
        0.96,
        0
      );
    }

    // =========================================================================
    // 4 VẬT CHỨNG BẪY & ĐỐI CHIẾU CỦA 5 NGHI PHẠM MỚI (BẪY 3 .. BẪY 6)
    // =========================================================================
    {
      const paperMat = new THREE.MeshStandardMaterial({ color: 0xdfd0ad, roughness: 0.88 });
      const arsenicMat = new THREE.MeshStandardMaterial({ color: 0x6f736d, roughness: 0.94 });
      const redLacquerMat = new THREE.MeshStandardMaterial({ color: 0x6e2017, roughness: 0.52 });
      const pitchMat = new THREE.MeshStandardMaterial({ color: 0x5c1c12, roughness: 0.38 });

      // 1. [BẪY3] Gói bả chó thạch tín dưới chõng tre nhà Lão Hạc (48.4, 34.8)
      const lhY = getTerrainElevation(48.4, 34.8) + 0.09;
      const lhGrp = new THREE.Group();
      lhGrp.name = 'Goi_Ba_Cho_Thach_Tin_Lao_Hac';
      lhGrp.position.set(48.4, lhY, 34.8);
      const cotWoodMat = dryBambooMat || mats.ironwoodMat;
      // Khung chõng tre 4 chân thoáng gầm để lộ rõ gói bả chó thạch tín & bột xám bên dưới!
      for (const lx of [-0.34, 0.34]) {
        for (const lz of [-0.22, 0.22]) {
          const cotLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.36, 8), cotWoodMat);
          cotLeg.position.set(lx, 0.14, lz);
          cotLeg.castShadow = true;
          lhGrp.add(cotLeg);
        }
      }
      for (const rz of [-0.22, 0.22]) {
        const longRail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.76, 8), cotWoodMat);
        longRail.rotation.z = Math.PI * 0.5;
        longRail.position.set(0, 0.30, rz);
        lhGrp.add(longRail);
      }
      for (let si = -3; si <= 3; si++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.014, 0.052), cotWoodMat);
        slat.position.set(0, 0.322, si * 0.068);
        slat.castShadow = true;
        lhGrp.add(slat);
      }
      const baitPack = evidencePaper(new THREE.BoxGeometry(0.20, 0.056, 0.18), 'bait');
      baitPack.position.set(-0.04, 0.062, 0.22);
      baitPack.rotation.y = 0.34;
      lhGrp.add(baitPack);
      const powderSpill = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), arsenicMat);
      powderSpill.rotation.x = -Math.PI * 0.5;
      powderSpill.position.set(0.15, 0.038, 0.29);
      lhGrp.add(powderSpill);
      root.add(lhGrp);
      placeClue(new THREE.Vector3(48.4, lhY + 0.34, 34.8), {
        id: 'clue-goi-ba-lao-hac',
        radius: 3.7,
        prompt: 'Kiểm tra gói giấy bản buộc bột bả xám dưới chõng tre nhà Lão Hạc [Bẫy Nghi Phạm]',
        title: '[Bẫy Nghi Phạm] Gói Bả Chó Thạch Tín Giấu Dưới Chõng Tre Nhà Lão Hạc',
        body: 'Dưới gầm chõng tre góc sân Lão Hạc giấu gói giấy bản đựng bả chó thạch tín xám ngoét — nhưng thạch tín gây nôn máu dữ dội, khác hẳn cái chết êm ru tím môi vì Lá ngón của Lý Cường!',
      });

      // 2. [BẪY4] Sách độc thảo Hán Nôm & đơn chuộc đất rách tại nhà Ông Giáo (2.45, 19.85)
      const ogY = getTerrainElevation(2.45, 19.85);
      const ogGrp = new THREE.Group();
      ogGrp.name = 'Sach_Doc_Thao_Don_Rach_Ong_Giao';
      ogGrp.position.set(2.45, ogY, 19.85);
      const deskWoodMat = mats.ironwoodMat || dryBambooMat;
      // Án thư gỗ lim 4 chân + yếm bàn + nghiên mực & bút lông nhà Ông Giáo
      const deskTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.042, 0.54), deskWoodMat);
      deskTop.position.y = 0.41;
      deskTop.castShadow = true;
      deskTop.receiveShadow = true;
      ogGrp.add(deskTop);
      const deskApron = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.075, 0.46), deskWoodMat);
      deskApron.position.y = 0.355;
      ogGrp.add(deskApron);
      for (const lx of [-0.36, 0.36]) {
        for (const lz of [-0.21, 0.21]) {
          const deskLeg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.40, 0.055), deskWoodMat);
          deskLeg.position.set(lx, 0.20, lz);
          deskLeg.castShadow = true;
          ogGrp.add(deskLeg);
        }
      }
      const inkstone = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.022, 0.13), forensicDarkBookMat);
      inkstone.position.set(-0.30, 0.442, -0.14);
      inkstone.rotation.y = 0.12;
      ogGrp.add(inkstone);
      const brushShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.19, 8), dryBambooMat);
      brushShaft.rotation.z = Math.PI * 0.5;
      brushShaft.rotation.y = -0.35;
      brushShaft.position.set(-0.22, 0.436, -0.18);
      ogGrp.add(brushShaft);
      const openBook = evidencePaper(new THREE.BoxGeometry(0.30, 0.028, 0.22), 'book');
      openBook.position.set(-0.08, 0.445, 0.04);
      openBook.rotation.y = -0.12;
      ogGrp.add(openBook);
      const tornDeed = evidencePaper(new THREE.PlaneGeometry(0.18, 0.22), 'deed');
      tornDeed.rotation.x = -Math.PI * 0.5;
      tornDeed.rotation.z = 0.36;
      tornDeed.position.set(0.21, 0.433, 0.05);
      ogGrp.add(tornDeed);
      root.add(ogGrp);
      placeClue(new THREE.Vector3(2.45, ogY + 0.56, 19.85), {
        id: 'clue-sach-duoc-ong-giao',
        radius: 3.7,
        prompt: 'Soi cuốn sách Nam Dược mở mục Lá ngón & tờ đơn rách trên bàn Ông Giáo [Bẫy Nghi Phạm]',
        title: '[Bẫy Nghi Phạm] Bản Thảo Độc Thảo Hán Nôm & Đơn Chuộc Vườn Bị Xé Nhà Ông Giáo',
        body: 'Trên án thư Ông Giáo mở sẵn sách Hán Nôm mục Lá ngón cạnh tờ đơn xin chuộc vườn bị Lý Cường xé toạc — nhưng đàn chó dữ nhà Bá Kiến đã sủa đuổi Ông Giáo ngay ngoài cổng sau từ đầu tối!',
      });

      // 3. [BẪY5] Vệt kéo hòm nặng & mái chèo bết nhựa vỏ sú đỏ sẫm tại Bến Đò Chính (12.2, 63.9)
      const bdYRaw = getTerrainElevation(12.2, 63.9);
      const bdY = Math.max(bdYRaw, WATER_LEVEL_RIVER + 0.26);
      const bdGrp = new THREE.Group();
      bdGrp.name = 'Mai_Cheo_Nhua_Su_Ben_Do_Chinh';
      bdGrp.position.set(12.2, bdY, 63.9);
      // Bậc gạch đá Bến Đò ghép khối nổi rõ trên mép nước sông + 2 vệt kéo hòm + mái chèo bết nhựa vỏ sú đỏ
      const stepMat = mats.brickMat || mats.darkBrickMat || forensicAshMat;
      for (let sxI = -1; sxI <= 1; sxI++) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 1.12), stepMat);
        block.position.set(sxI * 0.64 + 0.08, -0.15, 0.0);
        block.receiveShadow = true;
        bdGrp.add(block);
      }
      const lowerStep = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.22, 0.52), stepMat);
      lowerStep.position.set(0.08, -0.22, 0.72);
      bdGrp.add(lowerStep);
      for (const rzT of [-0.20, 0.20]) {
        const dragGroove = new THREE.Mesh(
          new THREE.BoxGeometry(1.52, 0.012, 0.085),
          forensicDarkBookMat
        );
        dragGroove.position.set(-0.02, 0.024, rzT);
        dragGroove.rotation.y = 0.22;
        bdGrp.add(dragGroove);
      }
      const oarShaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.025, 1.42, 10),
        mats.ironwoodMat || dryBambooMat
      );
      oarShaft.rotation.z = Math.PI * 0.5;
      oarShaft.rotation.y = 0.30;
      oarShaft.position.set(-0.05, 0.052, 0.04);
      bdGrp.add(oarShaft);
      const oarBlade = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.024, 0.14), pitchMat);
      oarBlade.position.set(0.54, 0.046, -0.14);
      oarBlade.rotation.y = 0.30;
      bdGrp.add(oarBlade);
      const pitchSmear = new THREE.Mesh(new THREE.CircleGeometry(0.085, 12), pitchMat);
      pitchSmear.rotation.x = -Math.PI * 0.5;
      pitchSmear.scale.set(1.3, 0.75, 1.0);
      pitchSmear.position.set(0.56, 0.025, -0.10);
      bdGrp.add(pitchSmear);
      root.add(bdGrp);
      addLandingTracks(scene, root, bdGrp.position, WATER_LEVEL_RIVER);
      placeClue(new THREE.Vector3(12.2, bdY + 0.34, 63.9), {
        id: 'clue-vet-keo-ben-do',
        radius: 3.8,
        prompt: 'Soi vệt kéo hòm nặng & chiếc mái chèo bết nhựa đỏ tại Bến Đò Chính [Bẫy Nghi Phạm]',
        title: '[Bẫy Nghi Phạm] Vệt Kéo Hòm Gỗ Nặng & Mái Chèo Bết Nhựa Đỏ Tại Bến Đò Chính',
        body: 'Bậc đá Bến Chính in rãnh kéo hòm nặng lúc mưa Canh Ba kèm mái chèo bết nhựa vỏ sú đỏ sẫm như máu — hãy dí [M4/M5] bóc mẽ để Lão Lái Đò thú nhận chuyện chở rượu lậu!',
      });

      // 4. [BẪY6] Giá gỗ tế lễ mất con dao bầu & sổ hương hỏa cạo sửa bên hiên Đình Làng (20.2, -3.4)
      const tdY = getTerrainElevation(20.2, -3.4);
      const tdGrp = new THREE.Group();
      tdGrp.name = 'Gia_Dao_Te_Dinh_Mat_Cap_Ong_Tu';
      tdGrp.position.set(20.2, tdY, -3.4);
      // Bệ gỗ sơn son thếp vàng 4 chân tiện + 2 trụ đỡ khuyết rãnh trống không nơi mất dao bầu + sổ Hương Hỏa
      const rackTop = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.042, 0.38), redLacquerMat);
      rackTop.position.y = 0.34;
      rackTop.castShadow = true;
      tdGrp.add(rackTop);
      const rackTrim = new THREE.Mesh(new THREE.BoxGeometry(0.675, 0.012, 0.395), forensicBrassMat);
      rackTrim.position.y = 0.315;
      tdGrp.add(rackTrim);
      const rackApron = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.28), redLacquerMat);
      rackApron.position.y = 0.27;
      tdGrp.add(rackApron);
      for (const lx of [-0.27, 0.27]) {
        for (const lz of [-0.14, 0.14]) {
          const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.32, 0.052), redLacquerMat);
          rLeg.position.set(lx, 0.16, lz);
          rLeg.castShadow = true;
          tdGrp.add(rLeg);
        }
      }
      const rackStretch = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.04), redLacquerMat);
      rackStretch.position.set(0, 0.09, 0);
      tdGrp.add(rackStretch);
      // Hai trụ gỗ sơn son có hèm khuyết hình chữ U trống không (nơi từng đặt con dao bầu cúng đình)
      for (const px of [-0.21, 0.21]) {
        const postBase = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.20, 0.055), redLacquerMat);
        postBase.position.set(px, 0.46, -0.05);
        tdGrp.add(postBase);
        const postCap = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.018, 0.072), forensicBrassMat);
        postCap.position.set(px, 0.56, -0.05);
        tdGrp.add(postCap);
        for (const prongZ of [-0.074, -0.026]) {
          const prong = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.065, 0.018), redLacquerMat);
          prong.position.set(px, 0.595, prongZ);
          tdGrp.add(prong);
        }
      }
      const rackCrossBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.028, 0.028), redLacquerMat);
      rackCrossBar.position.set(0, 0.43, -0.05);
      tdGrp.add(rackCrossBar);
      const ledgerBook = evidencePaper(new THREE.BoxGeometry(0.20, 0.032, 0.25), 'ledger');
      ledgerBook.position.set(0.04, 0.377, 0.06);
      ledgerBook.rotation.y = -0.14;
      tdGrp.add(ledgerBook);
      root.add(tdGrp);
      placeClue(new THREE.Vector3(20.2, tdY + 0.58, -3.4), {
        id: 'clue-vo-dao-hau-cung',
        radius: 3.8,
        prompt: 'Khám giá dao tế lễ trống không & sổ hương hỏa cạo sửa trước Đại Đình [Bẫy Nghi Phạm]',
        title: '[Bẫy Nghi Phạm] Giá Gỗ Tế Đình Mất Cắp Dao Bầu & Sổ Hương Hỏa Tẩy Xóa',
        body: 'Giá gỗ tế lễ của Ông Từ vừa mất đúng con dao bầu mổ lợn cúng đình — hãy dí [M1] Vết dao bầu không máu bắn tia để Ông Từ khai tên người trong dinh Bá Kiến đã mượn dao!',
      });
    }

    // Giàn Bầu Tre Mộc Mạc Xóm Thợ Gốm Ven Sông Tây Nam (đặt thoáng ở khoảng vườn trống, không chạm mái nhà!)
    spawnGourdTrellis(
      'arch:gian-bau-xom-gom',
      'Giàn Bầu Tre Sân Xóm Ven Sông',
      -28.6,
      25.2,
      40.0 * DEG2RAD,
      0.94
    );
  }

  const spawnArchitecturePrefab = createArchitecturePrefabSpawner({
    root,
    mats,
    registry,
    assetManager,
    customBlenderProtos,
    riverBoats,
    goldenStrawMat,
    dryBambooMat,
    marketThatchMat,
    applyAncientGateMaterials,
    buildHollowHouse,
    spawnBrickPillarGate,
    spawnSingleArecaPalm,
    addMarketStallStructure,
    populateMarketStallWares,
    createPaddyDryingMatMesh,
    createWatchpostMesh,
    addLocalWallCollider,
    addLocalFloorSlab,
    addLocalFootprint,
  });

  const { normalizeArchitecturalUVs, boxGeoCache } = createMetricUvNormalizer(mats);
  normalizeArchitecturalUVs(root);

  function refreshDynamicArchNodes() {
    for (let i = 0; i < clueRings.length; i++) {
      const cr = clueRings[i];
      if (cr) {
        dynamicArchNodes.add(cr);
        cr.traverse((child) => dynamicArchNodes.add(child));
      }
    }
    for (let i = 0; i < dynamicCrimeWallNodes.length; i++) {
      const n = dynamicCrimeWallNodes[i];
      if (n) {
        dynamicArchNodes.add(n);
        n.traverse((child) => dynamicArchNodes.add(child));
      }
    }
    for (let i = 0; i < riverBoats.length; i++) {
      if (riverBoats[i]?.mesh) dynamicArchNodes.add(riverBoats[i].mesh);
    }
    if (Array.isArray(registry.boats)) {
      for (let i = 0; i < registry.boats.length; i++) {
        if (registry.boats[i]?.mesh) dynamicArchNodes.add(registry.boats[i].mesh);
      }
    }
    if (Array.isArray(registry.doors)) {
      for (let i = 0; i < registry.doors.length; i++) {
        const d = registry.doors[i];
        if (d?.pivot) dynamicArchNodes.add(d.pivot);
        if (d?.pivot2) dynamicArchNodes.add(d.pivot2);
      }
    }
    if (Array.isArray(registry.flickerLights)) {
      for (let i = 0; i < registry.flickerLights.length; i++) {
        const fl = registry.flickerLights[i];
        if (fl?.flameMesh) dynamicArchNodes.add(fl.flameMesh);
        if (fl?.light) dynamicArchNodes.add(fl.light);
      }
    }
  }

  freezeStaticArchTree = (target) => {
    if (!target) return;
    refreshDynamicArchNodes();
    target.updateMatrixWorld(true);
    target.traverse((n) => {
      if (!n.matrixAutoUpdate) return;
      if (dynamicArchNodes.has(n)) return;
      n.updateMatrix();
      n.matrixAutoUpdate = false;
    });
    target.updateMatrixWorld(true);
  };

  // Batch strictly static procedural architecture meshes by (material, shadow flags, layer, attribute signature, 24m spatial cell)
  // within each shadowLodGroup (and static root subtrees) so LOD visibility, Map Editor entities, doors, clues & breakables stay 100% intact.
  function mergeStaticArchitectureMeshes() {
    refreshDynamicArchNodes();
    root.updateMatrixWorld(true);

    const STUDIO_ANCHOR_NAMES = new Set([
      'Bo_Khay_Den_Thuoc_Phien_Kham_Trai',
      'Guoc_Moc_Eo_Thon_Ba_Ba',
      'Ruong_Tu_Trang_Va_Hu_Gao_So_No_Ba_Ba',
      'Phan_Go_Lim_3_Tam_Nha_Ngang',
      'Dinh_Sat_Chi_To_Mau_Phan_Go',
      'Vo_Ruou_Me_Ca_Doc_Duoc_Nha_Ngang',
      'Chuong_Cho_Vuon_Chuoi_Ba_Kien',
      'Tro_Bep_La_Ngon_Chia_Khoa_Dong_Ba_Kien',
      'Dau_Giay_Dinh_Doi_Tao_Ngoai_Tuong',
      'Sap_Thuoc_Bac_Can_Tieu_Ly_Lang_Ky',
      'Bau_Ruou_Ho_Lo_Hai_Hao_Bac_Tu_Lang',
      'Goi_Ba_Cho_Thach_Tin_Lao_Hac',
      'Sach_Doc_Thao_Don_Rach_Ong_Giao',
      'Mai_Cheo_Nhua_Su_Ben_Do_Chinh',
      'Gia_Dao_Te_Dinh_Mat_Cap_Ong_Tu',
      'BaKien_CourtyardCeramics',
    ]);

    const excludedNodes = new Set();
    const markSubtreeExcluded = (obj) => {
      if (!obj || excludedNodes.has(obj)) return;
      obj.traverse((ch) => excludedNodes.add(ch));
    };
    for (let i = 0; i < clueRings.length; i++) markSubtreeExcluded(clueRings[i]);
    for (let i = 0; i < dynamicCrimeWallNodes.length; i++) markSubtreeExcluded(dynamicCrimeWallNodes[i]);
    for (let i = 0; i < riverBoats.length; i++) markSubtreeExcluded(riverBoats[i]?.mesh);
    if (Array.isArray(registry.boats)) {
      for (let i = 0; i < registry.boats.length; i++) markSubtreeExcluded(registry.boats[i]?.mesh);
    }
    if (Array.isArray(registry.doors)) {
      for (let i = 0; i < registry.doors.length; i++) {
        markSubtreeExcluded(registry.doors[i]?.pivot);
        markSubtreeExcluded(registry.doors[i]?.pivot2);
      }
    }
    if (Array.isArray(registry.flickerLights)) {
      for (let i = 0; i < registry.flickerLights.length; i++) {
        markSubtreeExcluded(registry.flickerLights[i]?.flameMesh);
        markSubtreeExcluded(registry.flickerLights[i]?.light);
      }
    }
    for (let i = 0; i < marketWaresGroups.length; i++) markSubtreeExcluded(marketWaresGroups[i]?.grp);
    if (Array.isArray(registry.clues)) {
      for (let i = 0; i < registry.clues.length; i++) markSubtreeExcluded(registry.clues[i]?.visualMesh);
    }
    root.traverse((n) => {
      if (dynamicArchNodes.has(n)) markSubtreeExcluded(n);
      if (n.userData?.lampBodyGrp) markSubtreeExcluded(n.userData.lampBodyGrp);
      if (n.name && STUDIO_ANCHOR_NAMES.has(n.name)) markSubtreeExcluded(n);
      if (n.userData?.noMerge || n.userData?.skipStaticMerge) markSubtreeExcluded(n);
    });

    const editableObjSet = new Set();
    if (registry.editableEntities) {
      for (const e of registry.editableEntities.values()) {
        if (e?.object3D) editableObjSet.add(e.object3D);
      }
    }

    const protectedGeos = new Set();
    if (boxGeoCache && typeof boxGeoCache.values === 'function') {
      for (const g of boxGeoCache.values()) protectedGeos.add(g);
    }

    // Count geometry references across root so we only dispose exclusively-owned merged source geometries
    const geomRefCounts = new Map();
    root.traverse((n) => {
      if (n.isMesh && n.geometry) {
        geomRefCounts.set(n.geometry, (geomRefCounts.get(n.geometry) || 0) + 1);
      }
    });

    const invContainer = new THREE.Matrix4();
    const relMatrix = new THREE.Matrix4();
    const tmpBox = new THREE.Box3();
    const tmpCenter = new THREE.Vector3();
    const CELL_SIZE = 24.0;
    const processedContainers = new Set();
    let totalMeshesRemoved = 0;
    let totalMergedCreated = 0;

    function cloneToMergeableGeo(srcGeo) {
      const dst = new THREE.BufferGeometry();
      if (srcGeo.index) {
        dst.setIndex(srcGeo.index.clone());
      }
      for (const name of Object.keys(srcGeo.attributes)) {
        const attr = srcGeo.attributes[name];
        if (!attr) continue;
        if (!attr.isInterleavedBufferAttribute && attr.array instanceof Float32Array && !attr.normalized) {
          dst.setAttribute(name, attr.clone());
        } else {
          // Safely de-interleave & de-quantize KHR_mesh_quantization / Meshopt attributes into Float32
          const count = attr.count;
          const itemSize = attr.itemSize;
          const out = new Float32Array(count * itemSize);
          for (let i = 0; i < count; i++) {
            const o = i * itemSize;
            out[o] = attr.getX(i);
            if (itemSize > 1) out[o + 1] = attr.getY(i);
            if (itemSize > 2) out[o + 2] = attr.getZ(i);
            if (itemSize > 3) out[o + 3] = attr.getW(i);
          }
          dst.setAttribute(name, new THREE.BufferAttribute(out, itemSize, false));
        }
      }
      return dst;
    }

    function mergeContainer(containerGrp, skipSet = null) {
      if (!containerGrp || excludedNodes.has(containerGrp) || !containerGrp.visible) return;
      if (processedContainers.has(containerGrp)) return;
      processedContainers.add(containerGrp);
      containerGrp.updateMatrixWorld(true);
      invContainer.copy(containerGrp.matrixWorld).invert();

      const buckets = new Map();
      const visit = (node) => {
        if (node !== containerGrp) {
          if (!node.visible || excludedNodes.has(node) || editableObjSet.has(node)) return;
          if (skipSet && skipSet.has(node)) return;
        }
        if (
          node.isMesh &&
          !node.isInstancedMesh &&
          !node.isSkinnedMesh &&
          !node.isBatchedMesh &&
          !(node.morphTargetInfluences && node.morphTargetInfluences.length > 0) &&
          node.geometry &&
          node.geometry.attributes?.position &&
          node.material &&
          !Array.isArray(node.material) &&
          !node.material.isShaderMaterial
        ) {
          const progKey =
            typeof node.material.customProgramCacheKey === 'function'
              ? String(node.material.customProgramCacheKey() || '')
              : '';
          if (!progKey.includes('wind')) {
            relMatrix.multiplyMatrices(invContainer, node.matrixWorld);
            if (relMatrix.determinant() > 1e-8) {
              const geo = node.geometry;
              if (!geo.boundingBox) geo.computeBoundingBox();
              tmpBox.copy(geo.boundingBox).applyMatrix4(node.matrixWorld);
              tmpBox.getCenter(tmpCenter);
              const cx = Math.floor(tmpCenter.x / CELL_SIZE);
              const cz = Math.floor(tmpCenter.z / CELL_SIZE);
              const attrNames = Object.keys(geo.attributes).sort();
              let attrSig = '';
              for (let a = 0; a < attrNames.length; a++) {
                const an = attrNames[a];
                const at = geo.attributes[an];
                attrSig += `${an}${at.itemSize},`;
              }
              const key = `${node.material.uuid}|${node.castShadow ? 1 : 0}|${node.receiveShadow ? 1 : 0}|${node.layers.mask}|${node.renderOrder}|${attrSig}|${cx},${cz}`;
              let bucket = buckets.get(key);
              if (!bucket) {
                bucket = [];
                buckets.set(key, bucket);
              }
              bucket.push({ mesh: node, relMatrix: relMatrix.clone() });
            }
          }
        }
        const ch = node.children;
        for (let i = 0; i < ch.length; i++) {
          visit(ch[i]);
        }
      };

      visit(containerGrp);

      for (const items of buckets.values()) {
        if (items.length < 2) continue;
        let hasIndexed = false;
        let hasNonIndexed = false;
        for (let i = 0; i < items.length; i++) {
          if (items[i].mesh.geometry.index) hasIndexed = true;
          else hasNonIndexed = true;
        }
        const forceNonIndexed = hasIndexed && hasNonIndexed;

        const clonedGeos = [];
        let ok = true;
        for (let i = 0; i < items.length; i++) {
          const srcGeo = items[i].mesh.geometry;
          let cg = cloneToMergeableGeo(srcGeo);
          if (forceNonIndexed && cg.index) {
            const ni = cg.toNonIndexed();
            cg.dispose();
            cg = ni;
          }
          cg.applyMatrix4(items[i].relMatrix);
          if (!cg.attributes.position) {
            cg.dispose();
            ok = false;
            break;
          }
          clonedGeos.push(cg);
        }
        let mergedGeo = null;
        if (ok && clonedGeos.length >= 2) {
          mergedGeo = mergeGeometries(clonedGeos, false);
        }
        for (let i = 0; i < clonedGeos.length; i++) clonedGeos[i].dispose();
        if (!mergedGeo) continue;

        mergedGeo.computeBoundingBox();
        mergedGeo.computeBoundingSphere();

        const sample = items[0].mesh;
        const mergedMesh = new THREE.Mesh(mergedGeo, sample.material);
        mergedMesh.castShadow = sample.castShadow;
        mergedMesh.receiveShadow = sample.receiveShadow;
        mergedMesh.layers.mask = sample.layers.mask;
        mergedMesh.renderOrder = sample.renderOrder;
        mergedMesh.frustumCulled = true;
        mergedMesh.matrixAutoUpdate = false;
        mergedMesh.updateMatrix();
        mergedMesh.userData.mergedStaticArch = true;
        containerGrp.add(mergedMesh);
        totalMergedCreated++;

        for (let i = 0; i < items.length; i++) {
          const m = items[i].mesh;
          const origGeo = m.geometry;
          if (m.parent) m.parent.remove(m);
          totalMeshesRemoved++;
          const rem = (geomRefCounts.get(origGeo) || 1) - 1;
          geomRefCounts.set(origGeo, rem);
          if (rem <= 0 && !protectedGeos.has(origGeo)) {
            origGeo.dispose();
          }
        }
      }
    }

    // 1. Merge inside every editable architecture entity under root (houses, compounds, bamboo fences, gates, walls)
    //    keeping each entity as its own independent Map Editor & LOD container!
    const isDescendantOfRoot = (obj) => {
      let p = obj;
      while (p) {
        if (p === root) return true;
        p = p.parent;
      }
      return false;
    };
    const getDepth = (obj) => {
      let d = 0;
      let p = obj;
      while (p && p !== root) {
        d++;
        p = p.parent;
      }
      return d;
    };
    const editableContainers = [];
    for (const obj of editableObjSet) {
      if (obj !== root && isDescendantOfRoot(obj)) {
        editableContainers.push(obj);
      }
    }
    editableContainers.sort((a, b) => getDepth(b) - getDepth(a));
    for (let i = 0; i < editableContainers.length; i++) {
      mergeContainer(editableContainers[i], null);
    }

    // 2. Merge inside shadowLodGroups not already processed as editable entities
    for (let i = 0; i < shadowLodGroups.length; i++) {
      const s = shadowLodGroups[i];
      if (!s?.grp) continue;
      mergeContainer(s.grp, processedContainers);
      s.meshes = null;
      s.trackedChildren = -1;
      s.extentChildren = -1;
    }

    // 3. Merge remaining static meshes directly under root
    mergeContainer(root, processedContainers);
    return { removed: totalMeshesRemoved, created: totalMergedCreated };
  }

  mergeStaticArchitectureMeshes();
  freezeStaticArchTree(root);

  const origSpawnArch = spawnArchitecturePrefab;
  async function wrappedSpawnArchitecturePrefab(opts) {
    const ent = await origSpawnArch(opts);
    if (ent?.object3D) {
      normalizeArchitecturalUVs(ent.object3D);
      bindVolumetricFogToScene(ent.object3D);
      freezeStaticArchTree(ent.object3D);
      lampBodiesIndexed = false;
    }
    return ent;
  }

  const lampBodyLodList = [];
  let lampBodiesIndexed = false;
  const _lampWorldTmp = new THREE.Vector3();

  function indexLampBodies() {
    lampBodyLodList.length = 0;
    root.updateMatrixWorld(true);
    root.traverse((n) => {
      if (n.userData?.lampBodyGrp) {
        n.getWorldPosition(_lampWorldTmp);
        lampBodyLodList.push({
          body: n.userData.lampBodyGrp,
          x: _lampWorldTmp.x,
          z: _lampWorldTmp.z,
        });
      }
    });
    lampBodiesIndexed = true;
  }

  const _archCullSphere = new THREE.Sphere();

  function updateDistanceLOD(camX, camZ, camY = 1.65, camDirX = 0, camDirZ = 0, frustum = null) {
    const forceRevealAll = camY > 500.0;
    const isAerial = camY > 14.0 && !forceRevealAll;
    if (!lampBodiesIndexed) indexLampBodies();

    if (forceRevealAll) {
      for (let i = 0; i < marketWaresGroups.length; i++) {
        marketWaresGroups[i].grp.visible = true;
      }
      for (let i = 0; i < lampBodyLodList.length; i++) {
        lampBodyLodList[i].body.visible = true;
      }
      for (let i = 0; i < clueRings.length; i++) {
        clueRings[i].visible = true;
      }
      for (let i = 0; i < shadowLodGroups.length; i++) {
        const s = shadowLodGroups[i];
        s.grp.visible = !s.entry?.deleted;
      }
      return;
    }

    if (isAerial) {
      // Aerial [V] & High-Orbit Sa Bàn [B] (`14 < camY <= 500`): tiered 3D Euclidean culling (50m / 90m / 130m / Infinity)!
      const dySq = (camY - 0.8) * (camY - 0.8);
      for (let i = 0; i < marketWaresGroups.length; i++) {
        const m = marketWaresGroups[i];
        const px = m.parent ? m.parent.position.x : m.x;
        const pz = m.parent ? m.parent.position.z : m.z;
        const dx = camX - px;
        const dz = camZ - pz;
        const vis = dx * dx + dySq + dz * dz <= (m.aerialMaxDistSq || 2500.0);
        if (m.grp.visible !== vis) m.grp.visible = vis;
      }

      for (let i = 0; i < lampBodyLodList.length; i++) {
        const lb = lampBodyLodList[i];
        const dx = camX - lb.x;
        const dz = camZ - lb.z;
        const vis = dx * dx + dySq + dz * dz <= 2500.0;
        if (lb.body.visible !== vis) lb.body.visible = vis;
      }

      for (let i = 0; i < clueRings.length; i++) {
        const r = clueRings[i];
        const dx = camX - r.position.x;
        const dy = camY - r.position.y;
        const dz = camZ - r.position.z;
        const vis = dx * dx + dy * dy + dz * dz <= 2500.0;
        if (r.visible !== vis) r.visible = vis;
      }

      for (let i = 0; i < shadowLodGroups.length; i++) {
        const s = shadowLodGroups[i];
        if (s.entry?.deleted) {
          if (s.grp.visible) s.grp.visible = false;
          continue;
        }
        const aLimSq = getShadowGroupAerialLimitSq(s);
        let vis = true;
        if (aLimSq < Infinity) {
          const ex = s.entry ? s.entry.x : s.x;
          const ez = s.entry ? s.entry.z : s.z;
          const dx = camX - ex;
          const dz = camZ - ez;
          vis = dx * dx + dySq + dz * dz <= aLimSq;
        }
        if (s.grp.visible !== vis) s.grp.visible = vis;
        if (s.lastShadow !== false) {
          s.lastShadow = false;
          syncShadowGroupCast(s, false);
        }
      }
      return;
    }

    // Ground 1:1 mode (`camY <= 14`): squared-distance checks + horizon-safe 25m sub-horizon cull + 2D behind-camera frustum cull
    const useHorizon25m = camY <= 9.5 && PERF_LOD_CONFIG.horizonSafe25mCull !== false;
    const hasFrustumDir = useHorizon25m && camDirX * camDirX + camDirZ * camDirZ > 0.5;
    const waresLimit = isCoarseMobileArch
      ? Math.min(PERF_LOD_CONFIG.marketWaresMaxDist, 12.0)
      : PERF_LOD_CONFIG.marketWaresMaxDist;
    const waresLimitSq = waresLimit * waresLimit;
    const waresHorizonCapSq = isCoarseMobileArch ? 18.5 * 18.5 : 26.8 * 26.8;
    for (let i = 0; i < marketWaresGroups.length; i++) {
      const m = marketWaresGroups[i];
      const px = m.parent ? m.parent.position.x : m.x;
      const pz = m.parent ? m.parent.position.z : m.z;
      const dx = camX - px;
      const dz = camZ - pz;
      const dSq = dx * dx + dz * dz;
      const baseSq = m.groundMaxDistSq || waresLimitSq;
      const limSq = useHorizon25m && baseSq > waresHorizonCapSq ? waresHorizonCapSq : baseSq;
      let vis = dSq <= limSq;
      if (vis && frustum && dSq > 16.0) {
        _archCullSphere.center.set(px, camY, pz);
        _archCullSphere.radius = 3.6;
        if (!frustum.intersectsSphere(_archCullSphere)) vis = false;
      } else if (vis && hasFrustumDir && dSq > 300.0 && -(dx * camDirX + dz * camDirZ) < -5.3) {
        vis = false;
      }
      if (m.grp.visible !== vis) m.grp.visible = vis;
    }

    const clueLimSq = useHorizon25m ? 650.25 : 1296.0; // 25.5m sub-horizon vs 36m
    for (let i = 0; i < clueRings.length; i++) {
      const r = clueRings[i];
      const dx = camX - r.position.x;
      const dz = camZ - r.position.z;
      const dSq = dx * dx + dz * dz;
      let vis = dSq <= clueLimSq;
      if (vis && frustum && dSq > 16.0) {
        _archCullSphere.center.copy(r.position);
        _archCullSphere.radius = 2.2;
        if (!frustum.intersectsSphere(_archCullSphere)) vis = false;
      } else if (vis && hasFrustumDir && dSq > 256.0 && -(dx * camDirX + dz * camDirZ) < -3.8) {
        vis = false;
      }
      if (r.visible !== vis) r.visible = vis;
    }

    const lampMeshLimSq = isCoarseMobileArch
      ? (useHorizon25m ? 324.0 : 484.0) // 18.0m vs 22.0m on mobile (glow halo stays unaffected)
      : (useHorizon25m ? 655.36 : 784.0); // 25.6m vs 28.0m on desktop
    for (let i = 0; i < lampBodyLodList.length; i++) {
      const lb = lampBodyLodList[i];
      const dx = camX - lb.x;
      const dz = camZ - lb.z;
      const dSq = dx * dx + dz * dz;
      let vis = dSq <= lampMeshLimSq;
      if (vis && frustum && dSq > 16.0) {
        _archCullSphere.center.set(lb.x, camY + 0.8, lb.z);
        _archCullSphere.radius = 2.8;
        if (!frustum.intersectsSphere(_archCullSphere)) vis = false;
      } else if (vis && hasFrustumDir && dSq > 265.0 && -(dx * camDirX + dz * camDirZ) < -4.2) {
        vis = false;
      }
      if (lb.body.visible !== vis) lb.body.visible = vis;
    }

    // On mobile, cap lazy bounding-box computation per LOD tick so first approach
    // into Phố Chợ never spikes with 20+ simultaneous updateMatrixWorld(true) traversals.
    let boundsBudget = isCoarseMobileArch ? 4 : Infinity;
    for (let i = 0; i < shadowLodGroups.length; i++) {
      const s = shadowLodGroups[i];
      if (s.entry?.deleted) {
        if (s.grp.visible) s.grp.visible = false;
        continue;
      }
      const ex = s.entry ? s.entry.x : s.x;
      const ez = s.entry ? s.entry.z : s.z;
      const dx = camX - ex;
      const dz = camZ - ez;
      const dSq = dx * dx + dz * dz;
      // No horizon or behind-camera check can exceed the hard range.
      if (dSq <= s.maxVisDistSq && (s.isSubHorizon === null || s.extentChildren !== s.grp.children.length)) {
        if (boundsBudget > 0) {
          ensureShadowGroupBounds(s);
          boundsBudget--;
        }
      }
      const visLimSq = useHorizon25m && s.isSubHorizon ? s.horizon25mVisSq : s.maxVisDistSq;
      let vis = dSq <= visLimSq;
      if (vis && frustum) {
        if (dSq > s.frustumNearSq) {
          _archCullSphere.center.set(
            ex + (s.centerOffX || 0),
            s.centerY ?? 2.2,
            ez + (s.centerOffZ || 0)
          );
          _archCullSphere.radius = s.frustumRadius;
          if (!frustum.intersectsSphere(_archCullSphere)) {
            vis = false;
          }
        }
      } else if (vis && hasFrustumDir) {
        const rad = s.horizRadius;
        const nearSafe = 15.5 + rad;
        if (dSq > nearSafe * nearSafe && -(dx * camDirX + dz * camDirZ) < -(rad + 3.5)) {
          vis = false;
        }
      }
      if (s.grp.visible !== vis) s.grp.visible = vis;
      if (shadowCastingEnabled) {
        const shd = vis && s.maxShadowDistSq > 0 && dSq <= s.maxShadowDistSq;
        if (s.lastShadow !== shd) {
          s.lastShadow = shd;
          syncShadowGroupCast(s, shd);
        }
      }
    }
  }

  function setShadowCastingEnabled(enabled) {
    const next = Boolean(enabled);
    if (next === shadowCastingEnabled) return;
    shadowCastingEnabled = next;
    for (let i = 0; i < shadowLodGroups.length; i++) {
      const s = shadowLodGroups[i];
      if (!next) {
        if (s.lastShadow !== false) {
          s.lastShadow = false;
          syncShadowGroupCast(s, false);
        }
      } else {
        s.lastShadow = null;
      }
    }
  }

  return {
    root,
    breakables,
    startDeferredStream: (deferHall = false) => startDeferredStreamFn?.(deferHall) ?? Promise.resolve(),
    streamDistantHall: () => streamDistantHall?.(),
    getDistantHallGroup: () => distantHallGroup,
    setShadowCastingEnabled,
    updateDistanceLOD,
    spawnArchitecturePrefab: wrappedSpawnArchitecturePrefab,
    syncKilnCrimeWall: (pinnedIds, solvedGateIds) => syncKilnCrimeWall(pinnedIds, solvedGateIds),
    getKilnCrimeWallPose: () => getKilnCrimeWallPose(),
    update(elapsed) {
      const pulse = 0.90 + Math.sin(elapsed * 2.8) * 0.10;
      const bobY = 0.045 + Math.sin(elapsed * 2.4) * 0.009;
      for (let i = 0; i < clueRings.length; i++) {
        const r = clueRings[i];
        if (r.visible) {
          r.scale.setScalar(pulse);
          const mote = r.userData?.moteMesh;
          if (mote) {
            mote.position.y = bobY;
            mote.rotation.y = elapsed * 1.35;
          }
        }
      }
    },
    dispose() {
      breakables.dispose();
      boxGeoCache.clear();
    },
  };
}
