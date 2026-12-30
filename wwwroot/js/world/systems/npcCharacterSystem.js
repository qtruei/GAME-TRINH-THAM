import * as THREE from 'three';
import { getTerrainElevation } from '../../config/villageConfig.js';
import { PERF_LOD_CONFIG } from '../../config/villageArtConfig.js';
import { createFootIK } from './footIK.js';
import {
  ensureNpcBrainAndGestureState,
  restoreNpcGestureBaseQuats,
  snapshotNpcGestureBaseQuats,
  updateNpcBrainAndGestures,
  resolveDynamicNpcDialogue,
  collectNpcBrainDiagnostics,
} from '../../gameplay/npcBrainAndGestures.js';

const DEG2RAD = Math.PI / 180;
const _protoUpdateMatrixWorld = THREE.Object3D.prototype.updateMatrixWorld;

export const MOBILE_NPC_PERF_CONFIG = Object.freeze({
  nearFullRateDist: 11.0,
  midTierMaxDist: 22.0,
  midTierStride: 2,
  midTierMinDt: 0.030,
  midTierMaxDt: 0.068,
  farTierStride: 3,
  farTierMinDt: 0.046,
  farTierMaxDt: 0.095,
  behindNearDist: 7.0,
  behindMidDist: 11.0,
  behindFarStride: 4,
  behindFarMinDt: 0.060,
  behindFarMaxDt: 0.110,
  ambientGroundCullDist: 20.5,
  ambientOpenCullDist: 30.0,
  ambientBehindCullDist: 11.5,
  ambientActiveMaxDist: 26.0,
  maxAccumDt: 0.10,
});

function isCoarsePointerMobile() {
  const mm = globalThis.matchMedia;
  if (typeof mm !== 'function') return false;
  return Boolean(
    mm('(hover: none) and (pointer: coarse)')?.matches ||
      mm('(pointer: coarse)')?.matches
  );
}

function installVisibilityGatedMatrixWorld(holder) {
  if (!holder) return;
  holder.updateMatrixWorld = function gatedNpcMatrixWorld(force) {
    if (!this.visible && !force) return;
    if (!force && this.userData._mobileSkipMatrixWorld) {
      const ud = this.userData;
      if (
        this.position.x === ud._mobileMatX &&
        this.position.y === ud._mobileMatY &&
        this.position.z === ud._mobileMatZ &&
        this.rotation.y === ud._mobileMatRotY
      ) {
        return;
      }
      ud._mobileSkipMatrixWorld = false;
    }
    _protoUpdateMatrixWorld.call(this, force);
    if (this.userData._mobileTrackMatrix) {
      const ud = this.userData;
      ud._mobileMatrixSynced = true;
      ud._mobileMatX = this.position.x;
      ud._mobileMatY = this.position.y;
      ud._mobileMatZ = this.position.z;
      ud._mobileMatRotY = this.rotation.y;
    }
  };
}

export function buildVictim(root, corpseWorldPt, nhaNgangFloorY, corpseYaw, assetManager) {
  const lyCuongCorpseHolder = new THREE.Group();
  lyCuongCorpseHolder.name = 'Thi_The_Ly_Cuong_Nha_Ngang_Vuon_Chuoi_1941';
  installVisibilityGatedMatrixWorld(lyCuongCorpseHolder);
  lyCuongCorpseHolder.position.set(corpseWorldPt.x, nhaNgangFloorY, corpseWorldPt.z);
  lyCuongCorpseHolder.rotation.y = corpseYaw;
  root.add(lyCuongCorpseHolder);

  if (typeof document !== 'undefined') {
    const bc = document.createElement('canvas');
    bc.width = 256;
    bc.height = 256;
    const bctx = bc.getContext('2d');
    bctx.clearRect(0, 0, 256, 256);

    // Multi-lobed organic coagulated post-mortem venous blood puddle + drag smear from phản gỗ (zero hard circle!)
    const lobes = [
      [124, 128, 66, 48, 0.22],
      [92, 118, 44, 34, -0.35],
      [156, 138, 46, 32, 0.48],
      [116, 156, 38, 26, -0.18],
      [142, 102, 34, 24, 0.62],
      [74, 138, 26, 18, 0.14],
      [178, 124, 24, 16, -0.42],
    ];
    for (const [lx, ly, rx, ry, rot] of lobes) {
      bctx.save();
      bctx.translate(lx, ly);
      bctx.rotate(rot);
      const lg = bctx.createRadialGradient(0, 0, 4, 0, 0, Math.max(rx, ry));
      lg.addColorStop(0.0, 'rgba(22, 2, 3, 0.98)');
      lg.addColorStop(0.52, 'rgba(48, 5, 6, 0.92)');
      lg.addColorStop(0.82, 'rgba(72, 10, 8, 0.58)');
      lg.addColorStop(1.0, 'rgba(38, 4, 4, 0.0)');
      bctx.fillStyle = lg;
      bctx.beginPath();
      bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    }
    // Subtle drag-smear streaks trailing from the wooden bed side
    for (let s = 0; s < 3; s++) {
      bctx.strokeStyle = `rgba(46, 5, 5, ${0.46 - s * 0.11})`;
      bctx.lineWidth = 10 - s * 2.5;
      bctx.lineCap = 'round';
      bctx.beginPath();
      bctx.moveTo(150 + s * 8, 96 + s * 10);
      bctx.quadraticCurveTo(196, 74 + s * 12, 236, 56 + s * 14);
      bctx.stroke();
    }

    const bloodTex = new THREE.CanvasTexture(bc);
    bloodTex.colorSpace = THREE.SRGBColorSpace;
    const bloodPool = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.82),
      new THREE.MeshStandardMaterial({
        map: bloodTex,
        transparent: true,
        roughness: 0.13,
        metalness: 0.08,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      })
    );
    bloodPool.rotation.x = -Math.PI * 0.5;
    bloodPool.position.set(0.06, 0.014, 0.04);
    bloodPool.renderOrder = 3;
    bloodPool.userData.skipGTAO = true;
    lyCuongCorpseHolder.add(bloodPool);
  }

  // Authentic Forged Vietnamese `Dao Bầu` (`Butcher Knife`): curved-belly steel blade, brass bolster ferrule (`khâu đồng`) & turned ironwood handle (`cán gỗ lim tiện tròn`)
  const daoBauGrp = new THREE.Group();
  daoBauGrp.name = 'Dao_Bau_Hung_Khi_Gia_Nha_Ngang';
  // Local to the holder, accounting for the offset and tilt of corpsePoseGrp.
  daoBauGrp.position.set(-0.215, 0.492, 0.26);
  daoBauGrp.rotation.set(-0.36, 0.28, -0.52);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.011, 0.0);
  bladeShape.lineTo(-0.013, -0.14);
  bladeShape.quadraticCurveTo(-0.010, -0.20, 0.002, -0.23); // Straight/slightly curved spine to sharp tip
  bladeShape.quadraticCurveTo(0.036, -0.15, 0.034, -0.055); // Classic wide curved `dao bầu` belly
  bladeShape.quadraticCurveTo(0.024, -0.012, 0.012, 0.0); // Heel narrowing into brass ferrule
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.0042,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.0014,
    bevelSegments: 1,
  });
  bladeGeo.translate(0, 0, -0.0021);
  const forgedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x62676e,
    roughness: 0.26,
    metalness: 0.84,
  });
  const knifeBlade = new THREE.Mesh(bladeGeo, forgedSteelMat);
  knifeBlade.castShadow = true;
  daoBauGrp.add(knifeBlade);

  // Coagulated dark venous blood coating the lower embedded half of the steel blade
  const bloodCoatGeo = new THREE.BoxGeometry(0.042, 0.11, 0.0062);
  const clottedBloodMat = new THREE.MeshStandardMaterial({
    color: 0x2a0304,
    roughness: 0.16,
    metalness: 0.06,
  });
  const bladeBloodCoat = new THREE.Mesh(bloodCoatGeo, clottedBloodMat);
  bladeBloodCoat.position.set(0.01, -0.11, 0);
  daoBauGrp.add(bladeBloodCoat);

  // Brass bolster ferrule (`khâu đồng cổ dao bầu`)
  const ferruleMat = new THREE.MeshStandardMaterial({
    color: 0xc89b3c,
    roughness: 0.30,
    metalness: 0.78,
  });
  const knifeFerrule = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0155, 0.0175, 0.030, 12),
    ferruleMat
  );
  knifeFerrule.position.y = 0.015;
  daoBauGrp.add(knifeFerrule);

  // Turned ironwood handle (`cán gỗ lim tiện phình giữa`) + brass pommel rivet
  const handlePts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.015, 0.004),
    new THREE.Vector2(0.0185, 0.048),
    new THREE.Vector2(0.021, 0.095),
    new THREE.Vector2(0.019, 0.126),
    new THREE.Vector2(0.012, 0.136),
    new THREE.Vector2(0.0, 0.139),
  ];
  const turnedWoodMat = new THREE.MeshStandardMaterial({
    color: 0x422110,
    roughness: 0.66,
    metalness: 0.04,
  });
  const knifeHandle = new THREE.Mesh(new THREE.LatheGeometry(handlePts, 12), turnedWoodMat);
  knifeHandle.position.y = 0.028;
  knifeHandle.castShadow = true;
  daoBauGrp.add(knifeHandle);

  const pommelPin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0035, 0.0035, 0.038, 6),
    ferruleMat
  );
  pommelPin.rotation.z = Math.PI * 0.5;
  pommelPin.position.y = 0.115;
  daoBauGrp.add(pommelPin);

  lyCuongCorpseHolder.add(daoBauGrp);

  const load = () => assetManager
    .createAnimatedClone('/models/custom/npc_ba_kien_rigged.glb', { targetHeight: 1.73 })
    .then(({ wrapper, animations, root: skRoot, neckBone, headBone }) => {
      // Younger silk-clad Lý Cường build, slumped on his back/side in the kiln ash
      wrapper.scale.set(0.94, 0.98, 0.94);
      wrapper.traverse((node) => {
        if (node.isMesh && node.material) {
          const clonedMat = Array.isArray(node.material)
            ? node.material.map((m) => m.clone())
            : node.material.clone();
          const arr = Array.isArray(clonedMat) ? clonedMat : [clonedMat];
          for (const m of arr) {
            if (m.color) m.color.multiplyScalar(0.78);
          }
          node.material = clonedMat;
        }
      });
      if (animations && animations.length > 0) {
        const poseMixer = new THREE.AnimationMixer(skRoot);
        const idleClip = animations.find((a) => /idle/i.test(a.name)) || animations[0];
        if (idleClip) {
          const act = poseMixer.clipAction(idleClip);
          act.play();
          poseMixer.update(0.15);
          poseMixer.stopAllAction();
        }
      }
      if (neckBone) neckBone.rotation.x -= 0.28;
      if (headBone) {
        headBone.rotation.x -= 0.24;
        headBone.rotation.y += 0.38;
      }

      // Face-down (`nằm úp sấp`) pose on Nhà Ngang floor, head turned sideways exposing cyanotic lips & livor mortis on back!
      const corpsePoseGrp = new THREE.Group();
      corpsePoseGrp.position.set(-0.02, 0.21, -0.96);
      corpsePoseGrp.rotation.set(Math.PI * 0.48, 0.08, 0.18);
      corpsePoseGrp.add(wrapper);

      // Dark livor mortis patch fixed flat along Lý Cường's upper back (`clue-vet-hoen-tu-thi`)
      const livorPatch = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, 0.42),
        new THREE.MeshStandardMaterial({
          color: 0x2c1124,
          roughness: 0.85,
          side: THREE.DoubleSide,
        })
      );
      livorPatch.position.set(0.0, 1.12, -0.14);
      corpsePoseGrp.add(livorPatch);

      lyCuongCorpseHolder.add(corpsePoseGrp);
      lyCuongCorpseHolder.updateMatrixWorld(true);
    });
  return { holder: lyCuongCorpseHolder, load };
}

export function createVillageNpcSystem({
  root,
  assetManager,
  registry,
  track,
  trackActor = track,
  mobile = isCoarsePointerMobile(),
}) {
  const isMobileTouch = Boolean(mobile);
  let mobileFrameIndex = 0;
  const footIK = createFootIK(registry, isMobileTouch);
  const pVec = new THREE.Vector3();
  const pTan = new THREE.Vector3();
  let _npcContactShadowTex = null;
  let _npcContactShadowGeo = null;
  function attachNpcGroundContactShadow(holder, radius = 0.56, opacity = 0.66) {
    if (typeof document === 'undefined' || !holder) return null;
    if (!_npcContactShadowTex) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 5, 64, 64, 62);
      g.addColorStop(0.0, 'rgba(6, 5, 4, 0.88)');
      g.addColorStop(0.32, 'rgba(10, 8, 6, 0.56)');
      g.addColorStop(0.68, 'rgba(14, 11, 8, 0.20)');
      g.addColorStop(1.0, 'rgba(14, 11, 8, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      _npcContactShadowTex = new THREE.CanvasTexture(c);
      _npcContactShadowGeo = new THREE.PlaneGeometry(1.0, 1.0);
    }
    const mat = new THREE.MeshBasicMaterial({
      map: _npcContactShadowTex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const disc = new THREE.Mesh(_npcContactShadowGeo, mat);
    disc.rotation.x = -Math.PI * 0.5;
    disc.position.y = 0.018;
    disc.scale.set(radius * 2.0, radius * 1.85, 1.0);
    disc.renderOrder = 2;
    disc.userData.skipGTAO = true;
    disc.userData.baseRadius = radius;
    holder.add(disc);
    return disc;
  }

  // =========================================================================
  // 11. HỆ THỐNG TOÀN BỘ 9 NHÂN VẬT CỐT TRUYỆN & NHÂN CHỨNG KHUNG XƯƠNG 20 KHỚP
  //     (Tuần Đinh Đi Tuần Cầm Đèn Bão + Bá Kiến, Thị Nở, Chí Phèo, Ông Giáo, Lão Hạc, Ông Từ, Bà Hàng Nước, Lão Lái Đò)
  // =========================================================================
  const riggedStoryNpcs = [];
  const _lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _lookQuat = new THREE.Quaternion();
  const _tmpHolderQuat = new THREE.Quaternion();
  const _tmpBoneQuat = new THREE.Quaternion();

  function parentLanternToHandBone(holder, lanternGrp, rightHandBone, mixer = null) {
    if (!holder || !lanternGrp || !rightHandBone) return false;
    if (mixer) mixer.update(0);
    holder.updateMatrixWorld(true);
    holder.getWorldQuaternion(_tmpHolderQuat);
    rightHandBone.getWorldQuaternion(_tmpBoneQuat);
    const invLocalQuat = _tmpBoneQuat.clone().invert().multiply(_tmpHolderQuat);
    rightHandBone.add(lanternGrp);
    lanternGrp.quaternion.copy(invLocalQuat);
    lanternGrp.position.set(0, -0.02, 0.02).applyQuaternion(invLocalQuat);
    return true;
  }

  function parentStaffToHandBone(holder, staffGrp, leftHandBone, mixer = null) {
    if (!holder || !staffGrp || !leftHandBone) return false;
    if (mixer) mixer.update(0);
    holder.updateMatrixWorld(true);
    holder.getWorldQuaternion(_tmpHolderQuat);
    leftHandBone.getWorldQuaternion(_tmpBoneQuat);
    const invLocalQuat = _tmpBoneQuat.clone().invert().multiply(_tmpHolderQuat);
    const tiltQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, 0.04, -0.10, 'YXZ'));
    leftHandBone.add(staffGrp);
    staffGrp.quaternion.copy(invLocalQuat).multiply(tiltQ);
    staffGrp.position.set(0.01, 0.08, 0.04).applyQuaternion(invLocalQuat);
    return true;
  }

  function buildHangingBambooLantern() {
    const grp = new THREE.Group();
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0x5c4324, roughness: 0.78 });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.42, 6), bambooMat);
    stick.rotation.x = Math.PI * 0.44;
    stick.position.set(0, 0.04, 0.14);
    grp.add(stick);

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 5), bambooMat);
    cord.position.set(0, -0.02, 0.30);
    grp.add(cord);

    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.078, 0.03, 8), bambooMat);
    capTop.position.set(0, -0.09, 0.30);
    grp.add(capTop);

    const glowCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.054, 0.16, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc66d })
    );
    glowCore.position.set(0, -0.17, 0.30);
    grp.add(glowCore);

    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.025, 8), bambooMat);
    capBot.position.set(0, -0.26, 0.30);
    grp.add(capBot);

    const lightAnchor = new THREE.Object3D();
    lightAnchor.position.set(0, -0.17, 0.30);
    grp.add(lightAnchor);
    return { lanternGroup: grp, lightAnchor };
  }

  // Shared pre-compiled geometries & materials for 1.48m segmented bamboo watchman staffs (+0 runtime compiles!)
  const _staffShaftGeo = new THREE.CylinderGeometry(0.016, 0.021, 1.48, 8);
  const _staffNodeGeo = new THREE.TorusGeometry(0.0205, 0.0042, 5, 10);
  const _staffFerruleGeo = new THREE.CylinderGeometry(0.0195, 0.0215, 0.072, 8);
  const _staffBambooMat = new THREE.MeshStandardMaterial({ color: 0x78582d, roughness: 0.66 });
  const _staffNodeMat = new THREE.MeshStandardMaterial({ color: 0x4b3519, roughness: 0.76 });
  const _staffBrassMat = new THREE.MeshStandardMaterial({
    color: 0xc29742,
    roughness: 0.36,
    metalness: 0.76,
  });

  function buildWatchmanBambooStaff() {
    const staffGrp = new THREE.Group();
    staffGrp.name = 'Gay_Tre_Tuan_Dinh_1m48';
    const shaft = new THREE.Mesh(_staffShaftGeo, _staffBambooMat);
    shaft.castShadow = true;
    staffGrp.add(shaft);

    for (const ny of [-0.52, -0.26, 0.0, 0.26, 0.52]) {
      const nodeRing = new THREE.Mesh(_staffNodeGeo, _staffNodeMat);
      nodeRing.rotation.x = Math.PI * 0.5;
      nodeRing.position.y = ny;
      staffGrp.add(nodeRing);
    }

    const topCap = new THREE.Mesh(_staffFerruleGeo, _staffBrassMat);
    topCap.position.y = 0.704;
    staffGrp.add(topCap);

    const botCap = new THREE.Mesh(_staffFerruleGeo, _staffBrassMat);
    botCap.position.y = -0.704;
    staffGrp.add(botCap);

    return staffGrp;
  }

  const patrolCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(12.5, 0, 52.0),
    new THREE.Vector3(-4.0, 0, 27.5),
    new THREE.Vector3(-11.0, 0, 15.0),
    new THREE.Vector3(-18.0, 0, -12.0),
    new THREE.Vector3(2.0, 0, -1.0),
    new THREE.Vector3(24.0, 0, 10.0),
    new THREE.Vector3(46.0, 0, 20.5),
  ]);

  // Pre-sampled 256-point arc-length LUT: [x, y, z, tanX, tanZ] (0 runtime Vector3 allocations or binary searches!)
  const PATROL_LUT_STEPS = 256;
  const patrolLut = new Float32Array(PATROL_LUT_STEPS * 5);
  for (let i = 0; i < PATROL_LUT_STEPS; i++) {
    const u = i / (PATROL_LUT_STEPS - 1);
    patrolCurve.getPointAt(u, pVec);
    patrolCurve.getTangentAt(u, pTan);
    const base = i * 5;
    patrolLut[base] = pVec.x;
    patrolLut[base + 1] = getTerrainElevation(pVec.x, pVec.z);
    patrolLut[base + 2] = pVec.z;
    patrolLut[base + 3] = pTan.x;
    patrolLut[base + 4] = pTan.z;
  }

  const WATCHMAN_SPAWN_DEFS = [
    {
      entityId: 'eco:npc-truong-tuan',
      label: 'Trương Tuần #1 (Tuần Đinh Trục Cổng Làng – Xóm Nghèo – Lò Gạch)',
      x: -11.0,
      z: 15.0,
      rotY: 0.2,
    },
    {
      entityId: 'eco:tuan-dinh-1',
      label: 'Tuần Đinh #2 (Canh Cổng Tam Quan Dinh Cơ Bá Kiến)',
      x: -21.5,
      z: -13.0,
      rotY: 2.1,
    },
    {
      entityId: 'eco:tuan-dinh-2',
      label: 'Tuần Đinh #3 (Tuần Phố Chợ – Sân Đình – Ngõ Ông Giáo)',
      x: 12.5,
      z: 4.5,
      rotY: -0.8,
    },
    {
      entityId: 'eco:tuan-dinh-3',
      label: 'Tuần Đinh #4 (Tuần Bờ Ao Đình – Xóm Đông Lão Hạc)',
      x: 42.5,
      z: 16.5,
      rotY: -1.4,
    },
  ];

  let stealthControlled = false;
  let kilnAlertRequested = false;
  const watchmenAgents = [];

  WATCHMAN_SPAWN_DEFS.forEach((wDef, wIdx) => {
    const wHolder = new THREE.Group();
    wHolder.name = `RiggedWatchman_${wIdx}_${wDef.entityId}`;
    installVisibilityGatedMatrixWorld(wHolder);
    const wInitY = getTerrainElevation(wDef.x, wDef.z);
    wHolder.position.set(wDef.x, wInitY, wDef.z);
    wHolder.rotation.y = wDef.rotY;
    root.add(wHolder);

    const { lanternGroup: wLanternGrp, lightAnchor: wLanternLight } = buildHangingBambooLantern();
    wLanternGrp.position.set(-0.24, 1.02, 0.14);
    wHolder.add(wLanternGrp);
    registry.addFlickerLight(wLanternLight, 2.35);

    const wBambooStaff = buildWatchmanBambooStaff();
    wBambooStaff.position.set(0.24, 0.88, 0.12);
    wBambooStaff.rotation.set(0.46, 0.06, -0.14);
    wHolder.add(wBambooStaff);

    const alertPinMat = new THREE.MeshBasicMaterial({ color: 0xf5c85b });
    const alertPin = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), alertPinMat);
    alertPin.position.y = 2.14;
    alertPin.visible = false;
    wHolder.add(alertPin);

    const softCol = registry.withOwner(wDef.entityId, () =>
      typeof registry.addSoftActorCollider === 'function'
        ? registry.addSoftActorCollider(wDef.x, wDef.z, 0.38, wDef.entityId)
        : registry.addCircleCollider(wDef.x, wDef.z, 0.38, wDef.entityId)
    );

    const wState = {
      entityId: wDef.entityId,
      prefabType: 'tuan-dinh-cam-den',
      holder: wHolder,
      talkPin: alertPin,
      alertPinMat,
      pinBaseY: 2.14,
      targetHeight: 1.77,
      mixer: null,
      idleAction: null,
      walkAction: null,
      talkAction: null,
      activeLoco: null,
      locoSpeedScale: 1.0,
      wantsMoving: true,
      talkTimer: 0,
      bones: null,
      neckBone: null,
      headBone: null,
      baseNeckQuat: new THREE.Quaternion(),
      baseHeadQuat: new THREE.Quaternion(),
      hasLookOffset: false,
      baseQuatsCaptured: false,
      rightHandBone: null,
      leftHandBone: null,
      lanternGrp: wLanternGrp,
      staffGrp: wBambooStaff,
      curYaw: 0,
      curPitch: 0,
      alertMode: 'calm',
      isWatchman: true,
      watchmanIndex: wIdx,
      pinned: false,
      softCollider: softCol,
      entry: null,
    };

    const wEntry = registry.registerEditableEntity({
      id: wDef.entityId,
      label: wDef.label,
      category: 'NhanVat',
      object3D: wHolder,
      worldX: wDef.x,
      worldY: wInitY,
      worldZ: wDef.z,
      rotY: wDef.rotY,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
      prefabType: 'tuan-dinh-cam-den',
      onTransform(entry) {
        // Only pin/disable a stealth watchman if explicitly deleted in Sa Bàn (never freeze on legacy village-layout.json position load!)
        wState.pinned = Boolean(entry.deleted);
      },
    });
    wState.entry = wEntry;
    wState.contactDisc = attachNpcGroundContactShadow(wHolder, 0.54, 0.64);
    riggedStoryNpcs.push(wState);

    track(
      () =>
        assetManager
          .createAnimatedClone('/models/custom/npc_tuan_dinh_rigged.glb?v=2', { targetHeight: null })
          .then(({ wrapper, animations, root: skRoot, bones, neckBone, headBone, rightHandBone, leftHandBone }) => {
            wHolder.add(wrapper);
            wHolder.userData._mobileSkipMatrixWorld = false;
            wHolder.userData._mobileMatrixSynced = false;
            wState._mobileEverStepped = false;
            wState.bones = bones || null;
            wState.neckBone = neckBone;
            wState.headBone = headBone;
            if (neckBone) wState.baseNeckQuat.copy(neckBone.quaternion);
            if (headBone) wState.baseHeadQuat.copy(headBone.quaternion);
            wState.baseQuatsCaptured = Boolean(neckBone || headBone);
            wState.hasLookOffset = false;
            wState.rightHandBone = rightHandBone;
            wState.leftHandBone = leftHandBone;
            ensureNpcBrainAndGestureState(wState);
            snapshotNpcGestureBaseQuats(wState);
            if (animations && animations.length > 0) {
              const mixer = new THREE.AnimationMixer(skRoot);
              const idleClip = animations.find((a) => /idle/i.test(a.name)) || animations[0];
              const walkClip = animations.find((a) => /walk|run/i.test(a.name)) || idleClip;
              const talkClip = animations.find((a) => /talk/i.test(a.name)) || null;
              wState.mixer = mixer;
              if (idleClip) wState.idleAction = mixer.clipAction(idleClip);
              if (walkClip) wState.walkAction = mixer.clipAction(walkClip);
              if (talkClip) wState.talkAction = mixer.clipAction(talkClip);
              const startAct = wState.pinned
                ? wState.idleAction
                : wState.walkAction || wState.idleAction;
              if (startAct) {
                startAct.time = wIdx * 0.41;
                startAct.play();
                wState.activeLoco = startAct;
              }
            }
            if (rightHandBone) {
              wState.lanternParented = parentLanternToHandBone(
                wHolder,
                wLanternGrp,
                rightHandBone,
                wState.mixer
              );
            }
            if (leftHandBone) {
              wState.staffParented = parentStaffToHandBone(
                wHolder,
                wBambooStaff,
                leftHandBone,
                wState.mixer
              );
            }
            snapshotNpcGestureBaseQuats(wState);
            return null;
          }),
      true,
      wIdx
    );

    watchmenAgents.push({
      id: wDef.entityId,
      index: wIdx,
      label: wDef.label,
      holder: wHolder,
      state: wState,
      lanternLight: wLanternLight,
      initX: wDef.x,
      initZ: wDef.z,
      isPinned: () => Boolean(wState.pinned || wState.entry?.deleted),
      setWorldPose(wx, wy, wz, yaw, speedMps = 1.4, alertMode = 'calm') {
        stealthControlled = true;
        wState.alertMode = alertMode || 'calm';
        if (wState.entry?.deleted) return;
        wState.pinned = false;
        wHolder.position.set(wx, wy, wz);
        wHolder.rotation.y = yaw;
        if (wState.entry) {
          wState.entry.x = wx;
          wState.entry.y = wy;
          wState.entry.z = wz;
          wState.entry.rotY = yaw;
        }
        if (softCol) {
          const rad = softCol.radius || 0.38;
          softCol.cx = wx;
          softCol.cz = wz;
          softCol.minX = wx - rad;
          softCol.maxX = wx + rad;
          softCol.minZ = wz - rad;
          softCol.maxZ = wz + rad;
          if (!registry._spatialDirty && typeof registry._updateItemInGridCells === 'function') {
            registry._updateItemInGridCells(registry._colliderCells, softCol, 0.9);
          }
        }
        wState.wantsMoving = speedMps > 0.16;
        wState.locoSpeedScale = wState.wantsMoving
          ? Math.max(0.72, Math.min(2.35, speedMps / 1.72))
          : 1.0;

        if (captureCutsceneMode) {
          wHolder.visible = false;
          alertPin.visible = false;
          return;
        }
        if (alertMode === 'chase') {
          alertPin.visible = true;
          alertPinMat.color.setHex(0xff3528);
        } else if (alertMode === 'suspicious') {
          alertPin.visible = true;
          alertPinMat.color.setHex(0xffc94a);
        } else {
          alertPin.visible = false;
        }
      },
    });
  });

  const watchmanHolder = watchmenAgents[0].holder;
  const watchmanEntry = watchmenAgents[0].state.entry;
  let watchmanPinned = false;
  let watchmanT = 0.35;
  let watchmanDir = 1;
  let watchmanKilnAlertActive = false;
  let watchmanKilnAlertU = 0;
  let watchmanKilnAlertDir = 1;

  // Dedicated emergency search route outside Lò Gạch Cũ bamboo grove when mõ tre alarm fires!
  const kilnAlertCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-33.5, 0, 5.4),
    new THREE.Vector3(-39.8, 0, 2.6),
    new THREE.Vector3(-45.6, 0, -0.4),
    new THREE.Vector3(-50.2, 0, -2.1),
    new THREE.Vector3(-46.8, 0, 4.2),
  ]);
  const KILN_ALERT_LUT_STEPS = 96;
  const kilnAlertLut = new Float32Array(KILN_ALERT_LUT_STEPS * 5);
  for (let i = 0; i < KILN_ALERT_LUT_STEPS; i++) {
    const u = i / (KILN_ALERT_LUT_STEPS - 1);
    kilnAlertCurve.getPointAt(u, pVec);
    kilnAlertCurve.getTangentAt(u, pTan);
    const base = i * 5;
    kilnAlertLut[base] = pVec.x;
    kilnAlertLut[base + 1] = getTerrainElevation(pVec.x, pVec.z);
    kilnAlertLut[base + 2] = pVec.z;
    kilnAlertLut[base + 3] = pTan.x;
    kilnAlertLut[base + 4] = pTan.z;
  }

  // =========================================================================
  // HIỆN TRƯỜNG TRỌNG ÁN CÁCH A — BÊN TRONG NHÀ NGANG CUỐI VƯỜN CHUỐI (`(-52.4, -13.6)`):
  // - Thi thể Lý Cường nằm úp sấp trên nền gạch Nhà Ngang, dao bầu cắm sườn ngực & vũng máu tĩnh mạch rỉ đặc (không bắn tia!)
  // - Sau khi bị tuần đinh đánh gục (Soft-Fail), Chí Phèo tỉnh lại tại Nơi Ẩn Náu Lò Gạch Cũ (`kilnSafeHouseWakePose`)
  // =========================================================================
  const KILN_CX = -61.56;
  const KILN_CZ = -7.3;
  const KILN_ROT = 0.52;
  const KILN_SCALE = 1.18;
  const KILN_COS = Math.cos(KILN_ROT);
  const KILN_SIN = Math.sin(KILN_ROT);
  const kilnFloorY = getTerrainElevation(KILN_CX, KILN_CZ) + 0.02;

  function kilnLocalToWorld(lx, lz) {
    return {
      x: KILN_CX + (lx * KILN_COS + lz * KILN_SIN) * KILN_SCALE,
      z: KILN_CZ + (-lx * KILN_SIN + lz * KILN_COS) * KILN_SCALE,
    };
  }

  const kilnSafeWakePt = kilnLocalToWorld(-0.45, -0.25);
  const kilnSafeWallPt = kilnLocalToWorld(
    Math.cos(1.12 + Math.PI) * 3.35,
    Math.sin(1.12 + Math.PI) * 3.35
  );
  const kilnSafeHouseWakePose = {
    x: kilnSafeWakePt.x,
    y: kilnFloorY,
    z: kilnSafeWakePt.z,
    yaw: Math.atan2(kilnSafeWakePt.x - kilnSafeWallPt.x, kilnSafeWakePt.z - kilnSafeWallPt.z),
    pitch: -0.04,
    crouch: false,
  };

  // Tọa độ hiện trường Nhà Ngang Cuối Vườn Chuối (`arch:nha-phu-ba-kien` tại `(-52.4, -13.6)`, `rotY = 155°`, `scale = 1.04`)
  const NHA_NGANG_CX = -52.4;
  const NHA_NGANG_CZ = -13.6;
  const NHA_NGANG_ROT = (155.0 * Math.PI) / 180.0;
  const nhaNgangFloorY = getTerrainElevation(NHA_NGANG_CX, NHA_NGANG_CZ) + 0.208;

  const corpseWorldPt = { x: -52.15, z: -13.45 };
  const wakeWorldPt = { x: -52.68, z: -13.96 };
  const nhaNgangDoorEscapePt = {
    x: NHA_NGANG_CX + Math.sin(NHA_NGANG_ROT) * 1.85,
    z: NHA_NGANG_CZ + Math.cos(NHA_NGANG_ROT) * 1.85,
  };
  const wakeDx = corpseWorldPt.x - wakeWorldPt.x;
  const wakeDz = corpseWorldPt.z - wakeWorldPt.z;
  const wakeHoriz = Math.max(0.45, Math.hypot(wakeDx, wakeDz));
  const kilnWakePose = {
    x: wakeWorldPt.x,
    y: nhaNgangFloorY,
    z: wakeWorldPt.z,
    // Three.js YXZ camera looks along (-sin(yaw), sin(pitch), -cos(yaw))
    yaw: Math.atan2(-wakeDx, -wakeDz),
    pitch: Math.atan2(0.26 - 1.02, wakeHoriz),
    crouch: true,
  };
  const corpsePos = {
    x: corpseWorldPt.x,
    y: nhaNgangFloorY + 0.24,
    z: corpseWorldPt.z,
  };

  // Build Lý Cường's face-down (`nằm úp sấp`) 3D corpse + small dark venous ooze pool + wooden-handled butcher knife (`dao bầu`) inside Nhà Ngang!
  const corpseYaw = NHA_NGANG_ROT + 0.42;
  let victimReady = false;
  const { holder: lyCuongCorpseHolder, load } = buildVictim(root, corpseWorldPt, nhaNgangFloorY, corpseYaw, assetManager);
  riggedStoryNpcs.push({
    holder: lyCuongCorpseHolder,
    talkPin: null,
    pinBaseY: 0.5,
    targetHeight: 0.55,
    mixer: null,
    idleAction: null,
    talkAction: null,
    talkTimer: 0,
    neckBone: null,
    headBone: null,
    curYaw: 0,
    curPitch: 0,
    isStaticCorpse: true,
    entry: null,
  });

  track(() => load().then(() => { victimReady = true; }), true);

  // Dedicated 3rd-person Cutscene Actors (strictly hidden whenever !cutsceneMode && !captureCutsceneMode && !extortCutsceneMode so there is NEVER a duplicate Chí Phèo in 1st-person play!)
  let cutsceneMode = false;
  let captureCutsceneMode = false;
  let extortCutsceneMode = false;
  let extortTargetNpc = null;
  const extortSavedNpcPose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, hasSaved: false };
  const chiPheoCutsceneHolder = new THREE.Group();
  chiPheoCutsceneHolder.name = 'CutsceneActor_ChiPheo_1941';
  chiPheoCutsceneHolder.visible = false;
  root.add(chiPheoCutsceneHolder);
  attachNpcGroundContactShadow(chiPheoCutsceneHolder, 0.54, 0.66);

  const chiPheoActor = {
    holder: chiPheoCutsceneHolder,
    mixer: null,
    idleAction: null,
    walkAction: null,
    activeAction: null,
    neckBone: null,
    headBone: null,
    baseNeckQuat: new THREE.Quaternion(),
    baseHeadQuat: new THREE.Quaternion(),
    hasLookOffset: false,
    baseQuatsCaptured: false,
    pendingHeadDrop: 0,
    ready: false,
    setPose(
      x,
      z,
      yaw = 0,
      mode = 'walk',
      leanRoll = 0,
      yExtra = 0,
      pitchFwd = 0,
      surfaceY = null
    ) {
      if (!cutsceneMode && !captureCutsceneMode && !extortCutsceneMode) {
        chiPheoCutsceneHolder.visible = false;
        return;
      }
      const baseFloor =
        surfaceY !== null && Number.isFinite(surfaceY) ? surfaceY : getTerrainElevation(x, z);
      const gy = baseFloor + yExtra;
      chiPheoCutsceneHolder.position.set(x, gy, z);
      chiPheoCutsceneHolder.rotation.set(pitchFwd, yaw, leanRoll, 'YXZ');
      chiPheoCutsceneHolder.visible = true;
      const desired =
        mode === 'idle' || mode === 'kneel'
          ? this.idleAction || this.walkAction
          : this.walkAction || this.idleAction;
      if (desired && this.activeAction !== desired) {
        if (this.activeAction) this.activeAction.fadeOut(0.2);
        desired.reset().setEffectiveWeight(1).fadeIn(0.2).play();
        this.activeAction = desired;
      }
    },
    setHeadDrop(dropRad = 0) {
      this.pendingHeadDrop = Number(dropRad) || 0;
      if (Math.abs(this.pendingHeadDrop) <= 0.0005 && this.hasLookOffset) {
        if (this.neckBone) this.neckBone.quaternion.copy(this.baseNeckQuat);
        if (this.headBone) this.headBone.quaternion.copy(this.baseHeadQuat);
        this.hasLookOffset = false;
      }
    },
    updateMixer(dt, timeScale = 0.82) {
      if (this.mixer && chiPheoCutsceneHolder.visible) {
        if (this.hasLookOffset) {
          if (this.neckBone) this.neckBone.quaternion.copy(this.baseNeckQuat);
          if (this.headBone) this.headBone.quaternion.copy(this.baseHeadQuat);
          this.hasLookOffset = false;
        }
        this.mixer.timeScale = timeScale;
        this.mixer.update(dt);
        if (this.neckBone) this.baseNeckQuat.copy(this.neckBone.quaternion);
        if (this.headBone) this.baseHeadQuat.copy(this.headBone.quaternion);
        this.baseQuatsCaptured = Boolean(this.neckBone || this.headBone);

        const drop = this.pendingHeadDrop || 0;
        if (Math.abs(drop) > 0.0005) {
          if (this.neckBone) {
            _lookEuler.set(drop * 0.38, 0, 0, 'YXZ');
            _lookQuat.setFromEuler(_lookEuler);
            this.neckBone.quaternion.copy(this.baseNeckQuat).multiply(_lookQuat);
          }
          if (this.headBone) {
            _lookEuler.set(drop * 0.62, 0, 0, 'YXZ');
            _lookQuat.setFromEuler(_lookEuler);
            this.headBone.quaternion.copy(this.baseHeadQuat).multiply(_lookQuat);
          }
          this.hasLookOffset = true;
        }
      }
    },
  };

  track(
    () =>
      assetManager
        .createAnimatedClone('/models/custom/npc_chi_pheo_rigged.glb?v=2', { targetHeight: null })
        .then(({ wrapper, animations, root: skRoot, neckBone, headBone }) => {
          chiPheoCutsceneHolder.add(wrapper);
          chiPheoActor.neckBone = neckBone || null;
          chiPheoActor.headBone = headBone || null;
          if (neckBone) chiPheoActor.baseNeckQuat.copy(neckBone.quaternion);
          if (headBone) chiPheoActor.baseHeadQuat.copy(headBone.quaternion);
          chiPheoActor.baseQuatsCaptured = Boolean(neckBone || headBone);
          chiPheoActor.hasLookOffset = false;
          if (animations && animations.length > 0) {
            const mixer = new THREE.AnimationMixer(skRoot);
            const idleClip = animations.find((a) => /idle/i.test(a.name)) || animations[0];
            const walkClip = animations.find((a) => /walk|run|stagger/i.test(a.name)) || idleClip;
            chiPheoActor.mixer = mixer;
            if (idleClip) chiPheoActor.idleAction = mixer.clipAction(idleClip);
            if (walkClip) chiPheoActor.walkAction = mixer.clipAction(walkClip);
            const startAct = chiPheoActor.walkAction || chiPheoActor.idleAction;
            if (startAct) {
              startAct.play();
              chiPheoActor.activeAction = startAct;
            }
          }
          chiPheoActor.ready = true;
          return null;
        }),
    true,
    0
  );

  const shadowCulpritHolder = new THREE.Group();
  shadowCulpritHolder.name = 'CutsceneActor_BongDenHungThu_1941';
  shadowCulpritHolder.visible = false;
  root.add(shadowCulpritHolder);

  const shadowCulpritActor = {
    holder: shadowCulpritHolder,
    mixer: null,
    walkAction: null,
    ready: false,
    setPose(x, z, yaw = 0, visible = true) {
      if (!cutsceneMode || !visible) {
        shadowCulpritHolder.visible = false;
        return;
      }
      const gy = getTerrainElevation(x, z);
      shadowCulpritHolder.position.set(x, gy, z);
      shadowCulpritHolder.rotation.set(0, yaw, 0);
      shadowCulpritHolder.visible = true;
    },
    updateMixer(dt, timeScale = 1.45) {
      if (this.mixer && shadowCulpritHolder.visible) {
        this.mixer.timeScale = timeScale;
        this.mixer.update(dt);
      }
    },
  };

  track(
    () =>
      assetManager
        .createAnimatedClone('/models/custom/npc_tuan_dinh_rigged.glb?v=2', { targetHeight: null })
        .then(({ wrapper, animations, root: skRoot }) => {
          const darkCloakMat = new THREE.MeshStandardMaterial({
            color: 0x06080c,
            roughness: 0.92,
            metalness: 0.04,
          });
          wrapper.traverse((node) => {
            if (node.isMesh) {
              node.material = darkCloakMat;
              node.castShadow = true;
            }
          });
          shadowCulpritHolder.add(wrapper);
          if (animations && animations.length > 0) {
            const mixer = new THREE.AnimationMixer(skRoot);
            const walkClip = animations.find((a) => /walk|run/i.test(a.name)) || animations[0];
            shadowCulpritActor.mixer = mixer;
            if (walkClip) {
              shadowCulpritActor.walkAction = mixer.clipAction(walkClip);
              shadowCulpritActor.walkAction.play();
            }
          }
          shadowCulpritActor.ready = true;
          return null;
        }),
    true,
    4
  );

  // =========================================================================
  // PRE-WARMED 3D CAPTURE CUTSCENE STAGE: GẬY TRE ĐÁNH NGÃ & GÔNG GỖ LIM KHÓA CỔ 1941
  // (+0 new dynamic lights — reuses `registry.addFlickerLight`; pre-compiled during boot!)
  // =========================================================================
  const captureStageGroup = new THREE.Group();
  captureStageGroup.name = 'CutsceneStage_CaptureCangue_1941';
  installVisibilityGatedMatrixWorld(captureStageGroup);
  captureStageGroup.visible = false;
  root.add(captureStageGroup);

  const captureKeyLightAnchor = new THREE.Object3D();
  captureKeyLightAnchor.position.set(0.32, 1.52, 0.86);
  captureStageGroup.add(captureKeyLightAnchor);
  registry.addFlickerLight(captureKeyLightAnchor, 4.2);

  // 1. Primary Striker Tuần Đinh (with articulated swingable 1.48m bamboo staff + hanging bamboo lantern)
  const strikerHolder = new THREE.Group();
  strikerHolder.name = 'CaptureActor_TuanDinh_Striker';
  captureStageGroup.add(strikerHolder);
  attachNpcGroundContactShadow(strikerHolder, 0.54, 0.66);

  const { lanternGroup: strikerLanternGrp, lightAnchor: strikerLanternAnchor } =
    buildHangingBambooLantern();
  strikerLanternGrp.position.set(-0.26, 1.12, 0.26);
  strikerHolder.add(strikerLanternGrp);
  registry.addFlickerLight(strikerLanternAnchor, 3.2);

  const strikerStaffPivot = new THREE.Group();
  strikerStaffPivot.position.set(0.24, 1.32, 0.16);
  strikerHolder.add(strikerStaffPivot);
  const strikerStaffMesh = buildWatchmanBambooStaff();
  strikerStaffMesh.position.set(0, 0.46, 0);
  strikerStaffPivot.add(strikerStaffMesh);

  const strikerActor = {
    holder: strikerHolder,
    staffPivot: strikerStaffPivot,
    lanternGrp: strikerLanternGrp,
    mixer: null,
    idleAction: null,
    walkAction: null,
    ready: false,
    setStrikeSwing(swing01 = 0, mode = 'overhead') {
      const s = Math.max(0, Math.min(1, swing01));
      if (mode === 'jab') {
        // Beat 2: suppressive downward jab across kneeling Chí Phèo's shoulder/back
        const pulse = Math.sin(s * Math.PI);
        strikerStaffPivot.position.set(0.22 - pulse * 0.14, 1.24 - pulse * 0.22, 0.18 + pulse * 0.28);
        strikerStaffPivot.rotation.set(0.95 + pulse * 0.55, -0.25, 0.35 + pulse * 0.28, 'YXZ');
      } else {
        // Beat 1: raised high overhead right -> violent diagonal smash across 1st-person lens!
        strikerStaffPivot.position.set(
          0.28 - s * 0.34,
          1.46 - s * 0.42,
          0.12 + Math.sin(s * Math.PI) * 0.44
        );
        strikerStaffPivot.rotation.set(
          -1.28 + s * 2.46,
          0.32 - s * 0.78,
          -0.62 + s * 1.28,
          'YXZ'
        );
      }
    },
    updateMixer(dt, timeScale = 1.0) {
      if (this.mixer && captureStageGroup.visible) {
        this.mixer.timeScale = timeScale;
        this.mixer.update(dt);
      }
    },
  };

  track(
    () =>
      assetManager
        .createAnimatedClone('/models/custom/npc_tuan_dinh_rigged.glb?v=2', { targetHeight: null })
        .then(({ wrapper, animations, root: skRoot }) => {
          strikerHolder.add(wrapper);
          if (animations && animations.length > 0) {
            const mixer = new THREE.AnimationMixer(skRoot);
            const idleClip = animations.find((a) => /idle/i.test(a.name)) || animations[0];
            const walkClip = animations.find((a) => /walk|run/i.test(a.name)) || idleClip;
            strikerActor.mixer = mixer;
            if (idleClip) strikerActor.idleAction = mixer.clipAction(idleClip);
            if (walkClip) strikerActor.walkAction = mixer.clipAction(walkClip);
            const act = strikerActor.idleAction || strikerActor.walkAction;
            if (act) act.play();
          }
          strikerActor.ready = true;
          return null;
        }),
    true,
    1
  );

  // 2. Secondary Flanking Guard Tuần Đinh (locking the wooden neck cangue from behind)
  const flankGuardHolder = new THREE.Group();
  flankGuardHolder.name = 'CaptureActor_TuanDinh_FlankGuard';
  captureStageGroup.add(flankGuardHolder);
  attachNpcGroundContactShadow(flankGuardHolder, 0.54, 0.66);

  const flankStaffMesh = buildWatchmanBambooStaff();
  flankStaffMesh.position.set(0.26, 0.84, 0.08);
  flankStaffMesh.rotation.set(0.18, 0.05, -0.08);
  flankGuardHolder.add(flankStaffMesh);

  const flankGuardActor = {
    holder: flankGuardHolder,
    mixer: null,
    idleAction: null,
    ready: false,
    updateMixer(dt, timeScale = 0.92) {
      if (this.mixer && captureStageGroup.visible) {
        this.mixer.timeScale = timeScale;
        this.mixer.update(dt);
      }
    },
  };

  track(
    () =>
      assetManager
        .createAnimatedClone('/models/custom/npc_tuan_dinh_rigged.glb?v=2', { targetHeight: null })
        .then(({ wrapper, animations, root: skRoot }) => {
          flankGuardHolder.add(wrapper);
          if (animations && animations.length > 0) {
            const mixer = new THREE.AnimationMixer(skRoot);
            const idleClip = animations.find((a) => /idle/i.test(a.name)) || animations[0];
            flankGuardActor.mixer = mixer;
            if (idleClip) {
              flankGuardActor.idleAction = mixer.clipAction(idleClip);
              flankGuardActor.idleAction.time = 0.65;
              flankGuardActor.idleAction.play();
            }
          }
          flankGuardActor.ready = true;
          return null;
        }),
    true,
    2
  );

  // 3. Detailed 3D Wooden Neck Cangue (`Gông Gỗ Lim Khóa Cổ 1941`)
  const cangueGroup = new THREE.Group();
  cangueGroup.name = 'Gong_Go_Lim_Khoa_Co_1941';
  cangueGroup.position.set(0, 0.96, 0);
  captureStageGroup.add(cangueGroup);

  const limWoodMat = new THREE.MeshStandardMaterial({
    color: 0x3b2313,
    roughness: 0.74,
    metalness: 0.06,
  });
  const limCarvedCollarMat = new THREE.MeshStandardMaterial({
    color: 0x26150a,
    roughness: 0.82,
    metalness: 0.04,
  });
  const ironBoltMat = new THREE.MeshStandardMaterial({
    color: 0x24282e,
    roughness: 0.38,
    metalness: 0.84,
  });

  // Two parallel 0.94m x 0.072m x 0.055m weathered lim-wood main side-beams (front & back of shoulders/neck)
  const beamGeo = new THREE.BoxGeometry(0.94, 0.055, 0.072);
  const frontHalfGrp = new THREE.Group();
  const backHalfGrp = new THREE.Group();
  cangueGroup.add(frontHalfGrp);
  cangueGroup.add(backHalfGrp);

  const frontMainBeam = new THREE.Mesh(beamGeo, limWoodMat);
  frontMainBeam.castShadow = true;
  frontHalfGrp.add(frontMainBeam);

  const backMainBeam = new THREE.Mesh(beamGeo, limWoodMat);
  backMainBeam.castShadow = true;
  backHalfGrp.add(backMainBeam);

  // Carved semicircular neck-collar blocks (`frontBar`, `backBar` with semicircular neck cutouts)
  const collarBlockGeo = new THREE.BoxGeometry(0.11, 0.052, 0.056);
  const neckArcGeo = new THREE.TorusGeometry(0.074, 0.016, 6, 14, Math.PI);

  const frontCollarLeft = new THREE.Mesh(collarBlockGeo, limWoodMat);
  frontCollarLeft.position.set(-0.125, 0, -0.024);
  frontHalfGrp.add(frontCollarLeft);
  const frontCollarRight = new THREE.Mesh(collarBlockGeo, limWoodMat);
  frontCollarRight.position.set(0.125, 0, -0.024);
  frontHalfGrp.add(frontCollarRight);
  const frontNeckArc = new THREE.Mesh(neckArcGeo, limCarvedCollarMat);
  frontNeckArc.rotation.x = Math.PI * 0.5;
  frontNeckArc.position.set(0, 0, -0.036);
  frontHalfGrp.add(frontNeckArc);

  const backCollarLeft = new THREE.Mesh(collarBlockGeo, limWoodMat);
  backCollarLeft.position.set(-0.125, 0, 0.024);
  backHalfGrp.add(backCollarLeft);
  const backCollarRight = new THREE.Mesh(collarBlockGeo, limWoodMat);
  backCollarRight.position.set(0.125, 0, 0.024);
  backHalfGrp.add(backCollarRight);
  const backNeckArc = new THREE.Mesh(neckArcGeo, limCarvedCollarMat);
  backNeckArc.rotation.x = -Math.PI * 0.5;
  backNeckArc.position.set(0, 0, 0.036);
  backHalfGrp.add(backNeckArc);

  // Outer cross-brace guide rails & forged-iron locking bolt pins (`chốt sắt`)
  const railGeo = new THREE.BoxGeometry(0.044, 0.042, 0.56);
  for (const rx of [-0.36, 0.36]) {
    const rail = new THREE.Mesh(railGeo, limCarvedCollarMat);
    rail.position.set(rx, -0.004, 0);
    cangueGroup.add(rail);
  }

  const boltGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.145, 8);
  const boltHeadGeo = new THREE.BoxGeometry(0.032, 0.018, 0.032);
  const ironBolts = [];
  for (const bx of [-0.36, 0.36]) {
    for (const sideSign of [1, -1]) {
      const boltGrp = new THREE.Group();
      const pin = new THREE.Mesh(boltGeo, ironBoltMat);
      const head = new THREE.Mesh(boltHeadGeo, ironBoltMat);
      head.position.y = 0.072;
      boltGrp.add(pin);
      boltGrp.add(head);
      boltGrp.userData.bx = bx;
      boltGrp.userData.sideSign = sideSign;
      cangueGroup.add(boltGrp);
      ironBolts.push(boltGrp);
    }
  }

  // Hanging Magistrate Paper Seal (`Niêm Phong Huyện Đường 1941`)
  let sealMat;
  if (typeof document !== 'undefined') {
    const sc = document.createElement('canvas');
    sc.width = 64;
    sc.height = 192;
    const sctx = sc.getContext('2d');
    sctx.fillStyle = '#ead8b1';
    sctx.fillRect(0, 0, 64, 192);
    sctx.strokeStyle = '#241a12';
    sctx.lineWidth = 3;
    for (let y = 20; y < 168; y += 16) {
      sctx.beginPath();
      sctx.moveTo(22, y);
      sctx.lineTo(42, y + 6);
      sctx.stroke();
    }
    sctx.strokeStyle = 'rgba(172, 22, 18, 0.92)';
    sctx.lineWidth = 3.5;
    sctx.strokeRect(12, 118, 40, 44);
    sctx.fillStyle = 'rgba(164, 20, 16, 0.38)';
    sctx.fillRect(15, 121, 34, 38);
    const sealTex = new THREE.CanvasTexture(sc);
    sealMat = new THREE.MeshStandardMaterial({
      map: sealTex,
      roughness: 0.82,
      emissive: 0x2c1e0c,
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
    });
  } else {
    sealMat = new THREE.MeshStandardMaterial({
      color: 0xead8b1,
      roughness: 0.82,
      side: THREE.DoubleSide,
    });
  }
  const tallySealMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.22), sealMat);
  tallySealMesh.position.set(0.23, -0.125, 0.04);
  tallySealMesh.rotation.z = 0.08;
  frontHalfGrp.add(tallySealMesh);

  function setCangueState({
    visible = true,
    open01 = 0.0,
    tiltPitch = 0.24,
    headDrop = 0.0,
    neckX = 0.0,
    neckY = 0.96,
    neckZ = 0.08,
    yaw = 0.0,
  } = {}) {
    cangueGroup.visible = Boolean(visible);
    const op = Math.max(0.0, Math.min(1.0, Number(open01) || 0.0));
    // Slide from raised/open (±0.24m, +0.20m higher) to cleanly seated (±0.084m) around Chí Phèo's neck below his chin
    const halfGap = 0.084 + op * (0.24 - 0.084);
    frontHalfGrp.position.z = halfGap;
    backHalfGrp.position.z = -halfGap;

    const boltLift = op * 0.095;
    for (let i = 0; i < ironBolts.length; i++) {
      const b = ironBolts[i];
      b.position.set(b.userData.bx, 0.018 + boltLift, b.userData.sideSign * halfGap);
    }

    cangueGroup.position.set(neckX, neckY + op * 0.20, neckZ);
    cangueGroup.rotation.set(tiltPitch, yaw, Math.sin(op * Math.PI) * 0.04, 'YXZ');
    tallySealMesh.rotation.x = -tiltPitch * 0.65;
    chiPheoActor.setHeadDrop(headDrop);
  }
  setCangueState({ visible: true, open01: 1.0, tiltPitch: 0.22, headDrop: 0.0 });

  function clearVillagePoseOffsets() {
    for (const actor of riggedStoryNpcs) {
      if (!actor.isStaticCorpse) {
        restoreNpcGestureBaseQuats(actor);
        if (actor.holder?.userData) {
          actor.holder.userData._mobileSkipMatrixWorld = false;
          actor.holder.userData._mobileMatrixSynced = false;
        }
      }
    }
  }

  function setCutsceneMode(active) {
    if (active && !cutsceneMode) clearVillagePoseOffsets();
    cutsceneMode = Boolean(active);
    if (cutsceneMode) {
      for (let i = 0; i < watchmenAgents.length; i++) {
        if (watchmenAgents[i].holder) watchmenAgents[i].holder.visible = false;
      }
      for (let i = 0; i < riggedStoryNpcs.length; i++) {
        const rn = riggedStoryNpcs[i];
        if (!rn.isStaticCorpse && rn.holder) rn.holder.visible = false;
      }
    } else if (!captureCutsceneMode) {
      chiPheoCutsceneHolder.visible = false;
      shadowCulpritHolder.visible = false;
      chiPheoActor.setHeadDrop(0);
      for (let i = 0; i < watchmenAgents.length; i++) {
        if (watchmenAgents[i].holder) watchmenAgents[i].holder.visible = true;
      }
      for (let i = 0; i < riggedStoryNpcs.length; i++) {
        const rn = riggedStoryNpcs[i];
        if (!rn.entry?.deleted && rn.isWatchman && rn.holder) rn.holder.visible = true;
      }
    } else {
      shadowCulpritHolder.visible = false;
    }
  }

  function hideOverlappingBystanders(stageX, stageZ) {
    if (!captureCutsceneMode) return;
    for (let i = 0; i < watchmenAgents.length; i++) {
      if (watchmenAgents[i].holder.visible) watchmenAgents[i].holder.visible = false;
    }
    for (let i = 0; i < riggedStoryNpcs.length; i++) {
      const rn = riggedStoryNpcs[i];
      if (rn.entry?.deleted || rn.isStaticCorpse) continue;
      if (rn.isWatchman) {
        if (rn.holder.visible) rn.holder.visible = false;
        continue;
      }
      const sdx = rn.holder.position.x - stageX;
      const sdz = rn.holder.position.z - stageZ;
      if (sdx * sdx + sdz * sdz < 6.76 && rn.holder.visible) {
        rn.holder.visible = false;
      }
    }
  }

  function setCaptureCutsceneMode(active) {
    if (active && !captureCutsceneMode) clearVillagePoseOffsets();
    captureCutsceneMode = Boolean(active);
    captureStageGroup.visible = captureCutsceneMode;
    if (captureCutsceneMode) {
      hideOverlappingBystanders(captureStageGroup.position.x, captureStageGroup.position.z);
    } else {
      chiPheoActor.setHeadDrop(0);
      if (!cutsceneMode) {
        chiPheoCutsceneHolder.visible = false;
      }
      for (let i = 0; i < riggedStoryNpcs.length; i++) {
        const rn = riggedStoryNpcs[i];
        if (!rn.entry?.deleted && !rn.holder.visible) {
          rn.holder.visible = true;
        }
      }
    }
  }

  function getCaptureSceneData() {
    return {
      stageGroup: captureStageGroup,
      keyLightAnchor: captureKeyLightAnchor,
      strikerActor,
      flankGuardActor,
      chiPheoActor,
      cangueGroup,
      setCangueState,
      hideOverlappingBystanders,
      kilnWakePose: { ...kilnSafeHouseWakePose },
    };
  }

  // =========================================================================
  // PRE-WARMED 3D EXTORTION CUTSCENE STAGE: CHÍ PHÈO CHỬI ĐỔNG & RẠCH MẶT ĂN VẠ
  // (+0 new dynamic lights — reuses `registry.addFlickerLight`; pre-built at boot!)
  // =========================================================================
  const extortStageGroup = new THREE.Group();
  extortStageGroup.name = 'CutsceneStage_ChiPheoAnVa_1938';
  installVisibilityGatedMatrixWorld(extortStageGroup);
  extortStageGroup.visible = false;
  root.add(extortStageGroup);

  const extortKeyLightAnchor = new THREE.Object3D();
  extortKeyLightAnchor.position.set(0.18, 1.54, 0.72);
  extortStageGroup.add(extortKeyLightAnchor);
  registry.addFlickerLight(extortKeyLightAnchor, 4.4);

  // 1. Articulated Jagged Glazed-Ceramic Shard (`Mảnh sành vò rượu rạch mặt`) attached to Chí Phèo
  const extortShardPivot = new THREE.Group();
  extortShardPivot.name = 'ChiPheo_ManhSanhRachMat_Pivot';
  extortShardPivot.visible = false;
  chiPheoCutsceneHolder.add(extortShardPivot);

  {
    const shardShape = new THREE.Shape();
    shardShape.moveTo(0, 0);
    shardShape.lineTo(0.036, 0.045);
    shardShape.lineTo(0.022, 0.135);
    shardShape.lineTo(-0.008, 0.175); // Razor jagged tip
    shardShape.lineTo(-0.032, 0.105);
    shardShape.lineTo(-0.024, 0.028);
    shardShape.closePath();

    const shardGeo = new THREE.ExtrudeGeometry(shardShape, {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 1,
    });
    const ceramicBodyMat = new THREE.MeshStandardMaterial({
      color: 0x4b2a17,
      roughness: 0.34,
      metalness: 0.08,
    });
    const shardBody = new THREE.Mesh(shardGeo, ceramicBodyMat);
    extortShardPivot.add(shardBody);

    // Gleaming fractured white-clay sharp cutting edge + wet crimson blood tip
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0xd8cfc0,
      roughness: 0.25,
      metalness: 0.15,
    });
    const sharpEdge = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.145, 0.011), edgeMat);
    sharpEdge.position.set(0.012, 0.095, 0.004);
    sharpEdge.rotation.z = -0.18;
    extortShardPivot.add(sharpEdge);

    const bloodTipMat = new THREE.MeshStandardMaterial({
      color: 0x7a0909,
      emissive: 0x240202,
      roughness: 0.14,
      metalness: 0.05,
    });
    const bloodTip = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.058, 5), bloodTipMat);
    bloodTip.position.set(-0.006, 0.156, 0.005);
    bloodTip.rotation.z = 0.14;
    bloodTip.visible = false;
    extortShardPivot.userData.bloodTip = bloodTip;
    extortShardPivot.add(bloodTip);
  }

  // 2. Fresh Wet Crimson Cheek-Slash Blood Ribbon (`Vết máu rạch mặt ăn vạ`) on Chí Phèo's right cheek
  const extortCheekGash = new THREE.Group();
  extortCheekGash.name = 'ChiPheo_VetMauRachMat';
  extortCheekGash.visible = false;
  {
    const wetBloodMat = new THREE.MeshStandardMaterial({
      color: 0x840a0a,
      emissive: 0x2a0303,
      roughness: 0.12,
      metalness: 0.06,
    });
    const mainGash = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, 0.078, 3, 6), wetBloodMat);
    mainGash.rotation.set(0.22, 0.18, -0.58);
    extortCheekGash.add(mainGash);

    const dripStreak = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.062, 3, 5), wetBloodMat);
    dripStreak.position.set(0.014, -0.048, 0.012);
    dripStreak.rotation.z = 0.08;
    extortCheekGash.add(dripStreak);
  }
  chiPheoCutsceneHolder.add(extortCheekGash);

  // 3. Tossed Ransom Props (`Bầu rượu sành nút lá chuối` + `2 Đồng hào bạc trắng Đông Dương`)
  const extortLootGroup = new THREE.Group();
  extortLootGroup.name = 'ExtortLoot_BauRuou_2HaoBac';
  extortLootGroup.visible = false;
  extortStageGroup.add(extortLootGroup);

  const extortGourdHolder = new THREE.Group();
  const extortCoin1Mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.0045, 14),
    new THREE.MeshStandardMaterial({
      color: 0xe6ebf0,
      emissive: 0x1c2026,
      roughness: 0.2,
      metalness: 0.9,
    })
  );
  const extortCoin2Mesh = extortCoin1Mesh.clone();
  {
    const gourdPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.078, 0.015),
      new THREE.Vector2(0.105, 0.075),
      new THREE.Vector2(0.088, 0.145),
      new THREE.Vector2(0.036, 0.185),
      new THREE.Vector2(0.056, 0.235),
      new THREE.Vector2(0.032, 0.285),
      new THREE.Vector2(0.024, 0.315),
    ];
    const gourdMat = new THREE.MeshStandardMaterial({
      color: 0x5c341d,
      roughness: 0.36,
      metalness: 0.06,
    });
    const gourdMesh = new THREE.Mesh(new THREE.LatheGeometry(gourdPts, 14), gourdMat);
    extortGourdHolder.add(gourdMesh);

    const redCord = new THREE.Mesh(
      new THREE.TorusGeometry(0.038, 0.006, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0x8f1d14, roughness: 0.78 })
    );
    redCord.rotation.x = Math.PI * 0.5;
    redCord.position.y = 0.186;
    extortGourdHolder.add(redCord);

    const leafPlug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.020, 0.023, 0.038, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b4d22, roughness: 0.85 })
    );
    leafPlug.position.y = 0.326;
    extortGourdHolder.add(leafPlug);

    extortLootGroup.add(extortGourdHolder);
    extortLootGroup.add(extortCoin1Mesh);
    extortLootGroup.add(extortCoin2Mesh);
  }

  function setExtortPropsState({
    shardVisible = false,
    slashPhase = 0,
    slashed = false,
    lootToss01 = -1,
  } = {}) {
    // Keep unparented shard hidden because npc_chi_pheo_rigged.glb already clutches a ceramic bottle in his right hand!
    void shardVisible;
    void slashPhase;
    extortShardPivot.visible = false;

    extortCheekGash.visible = Boolean(slashed);
    if (slashed) {
      if (chiPheoActor.headBone) {
        chiPheoCutsceneHolder.updateMatrixWorld(true);
        const headWorld = new THREE.Vector3().setFromMatrixPosition(
          chiPheoActor.headBone.matrixWorld
        );
        chiPheoCutsceneHolder.worldToLocal(headWorld);
        extortCheekGash.position.set(headWorld.x - 0.068, headWorld.y - 0.018, headWorld.z + 0.088);
      } else {
        extortCheekGash.position.set(-0.068, 1.50, 0.095);
      }
    }

    if (lootToss01 < 0) {
      extortLootGroup.visible = false;
    } else {
      extortLootGroup.visible = true;
      const u = Math.max(0, Math.min(1, lootToss01));
      const arcY = Math.sin(Math.min(1, u * 1.35) * Math.PI) * 0.34 * (1 - u * 0.45);
      const handStartY = Math.max(0, (1 - Math.min(1, u * 1.4)) * 0.72);
      const gz = 0.86 - Math.min(1, u * 1.2) * 0.34;
      extortGourdHolder.position.set(-0.06, handStartY + arcY * 0.75, gz);
      extortGourdHolder.rotation.set(u * 0.25, u * 1.4, Math.sin(u * 9.0) * 0.14 * (1 - u));

      const coinBounce1 = u > 0.65 ? Math.abs(Math.sin((u - 0.65) * 14.0)) * 0.05 * (1 - u) : 0;
      const coinBounce2 = u > 0.7 ? Math.abs(Math.sin((u - 0.7) * 16.0)) * 0.04 * (1 - u) : 0;
      extortCoin1Mesh.position.set(0.10, handStartY * 0.9 + arcY + coinBounce1 + 0.008, gz - 0.05);
      extortCoin1Mesh.rotation.set(u * 6.2 * (1 - u), u * 2.1, 0);
      extortCoin2Mesh.position.set(0.17, handStartY * 0.85 + arcY * 0.9 + coinBounce2 + 0.008, gz + 0.04);
      extortCoin2Mesh.rotation.set(u * 5.4 * (1 - u), -u * 1.8, 0);
    }
  }

  function setExtortCutsceneMode(active, targetNpcId = '') {
    const want = Boolean(active);
    if (want && !extortCutsceneMode) clearVillagePoseOffsets();
    if (!want) {
      extortCutsceneMode = false;
      extortStageGroup.visible = false;
      setExtortPropsState({ shardVisible: false, slashed: false, lootToss01: -1 });
      chiPheoActor.setHeadDrop(0);
      if (!cutsceneMode && !captureCutsceneMode) {
        chiPheoCutsceneHolder.visible = false;
      }
      if (extortTargetNpc && extortSavedNpcPose.hasSaved) {
        extortTargetNpc.holder.position.set(
          extortSavedNpcPose.x,
          extortSavedNpcPose.y,
          extortSavedNpcPose.z
        );
        extortTargetNpc.holder.rotation.set(
          extortSavedNpcPose.rx,
          extortSavedNpcPose.ry,
          extortSavedNpcPose.rz
        );
        extortTargetNpc.holder.visible = true;
      }
      extortTargetNpc = null;
      extortSavedNpcPose.hasSaved = false;
      for (let i = 0; i < watchmenAgents.length; i++) {
        if (watchmenAgents[i].holder) watchmenAgents[i].holder.visible = true;
      }
      for (let i = 0; i < riggedStoryNpcs.length; i++) {
        const rn = riggedStoryNpcs[i];
        if (!rn.entry?.deleted && !rn.holder.visible) rn.holder.visible = true;
      }
      return;
    }

    const cleanId = String(targetNpcId || '').replace(/^eco:/, '');
    let found = null;
    for (let i = 0; i < riggedStoryNpcs.length; i++) {
      const rn = riggedStoryNpcs[i];
      if (rn.entry?.deleted || rn.isStaticCorpse) continue;
      if (rn.npcRef?.id === cleanId || rn.holder?.userData?.npcId === cleanId) {
        found = rn;
        break;
      }
    }
    extortTargetNpc = found;
    if (found?.holder) {
      extortSavedNpcPose.x = found.holder.position.x;
      extortSavedNpcPose.y = found.holder.position.y;
      extortSavedNpcPose.z = found.holder.position.z;
      extortSavedNpcPose.rx = found.holder.rotation.x;
      extortSavedNpcPose.ry = found.holder.rotation.y;
      extortSavedNpcPose.rz = found.holder.rotation.z;
      extortSavedNpcPose.hasSaved = true;
      found.holder.visible = true;
    }
    extortCutsceneMode = true;
    extortStageGroup.visible = true;
    for (let i = 0; i < watchmenAgents.length; i++) {
      if (watchmenAgents[i].holder) watchmenAgents[i].holder.visible = false;
    }
  }

  function getExtortSceneData() {
    return {
      stageGroup: extortStageGroup,
      keyLightAnchor: extortKeyLightAnchor,
      chiPheoActor,
      targetNpcState: extortTargetNpc,
      savedNpcPose: extortSavedNpcPose,
      setExtortPropsState,
      restoreTargetGestureQuats: () => {
        if (extortTargetNpc) restoreNpcGestureBaseQuats(extortTargetNpc);
      },
    };
  }

  function getPrologueSceneData() {
    return {
      chiPheoActor,
      shadowCulpritActor,
      kilnWakePose: { ...kilnWakePose },
      corpsePos: { ...corpsePos },
      kilnArchWorld: { ...nhaNgangDoorEscapePt },
    };
  }

  function triggerKilnWatchmanAlert() {
    kilnAlertRequested = true;
    watchmanKilnAlertActive = true;
    watchmanKilnAlertU = 0.0;
    watchmanKilnAlertDir = 1;
    watchmanPinned = false;
    watchmanHolder.visible = true;
    if (!stealthControlled) {
      const wy = kilnAlertLut[1];
      watchmanHolder.position.set(kilnAlertLut[0], wy, kilnAlertLut[2]);
      watchmanHolder.rotation.y = Math.atan2(kilnAlertLut[3], kilnAlertLut[4]);
    }
  }

  function getWatchmenAgents() {
    return watchmenAgents;
  }

  function consumeKilnAlertRequested() {
    if (!kilnAlertRequested) return false;
    kilnAlertRequested = false;
    return true;
  }

  const baKienYardBaseY = getTerrainElevation(-36.5, -22.5);
  const nhoHocYardBaseY = getTerrainElevation(4.8, 21.0);
  const storyRiggedDefs = [
    {
      entityId: 'eco:npc-ba-kien',
      prefabType: 'ba-kien-rigged',
      modelUrl: '/models/custom/npc_ba_kien_rigged.glb',
      targetHeight: 1.78,
      bodyHeight: 1.78,
      girthXZ: [1.10, 1.14], // Béo tốt, bụng phệ quyền uy của Tiên chỉ đại địa chủ
      x: -37.6,
      z: -23.9,
      yOffset: (baKienYardBaseY + 0.08) - getTerrainElevation(-37.6, -23.9),
      rotY: 65.0 * DEG2RAD,
      npc: {
        id: 'npc-ba-kien',
        radius: 4.0,
        prompt: 'Đối chất trực diện Cụ Bá Kiến trước thềm Gian Chính Dinh Cơ',
        speaker: 'Cụ Bá Kiến (Tiên Chỉ Làng Vũ Đại)',
        role: 'Đại địa chủ Dinh Cơ Khu Tây Bắc — Kẻ thù bảy năm lao tù',
        lines: [
          'Hừ... Chí Phèo đấy ư? Bảy năm cơm tù vẫn chưa gọt hết cái đầu trọc với mặt chằng chịt sẹo của mày nhỉ, nửa đêm còn dám vác xác qua cổng Tam Quan vào tận thềm dinh nhà ông?!',
          'Thằng Lý Cường con ông vừa bỏ mạng ngoài cái Lò Gạch Cũ chỗ mày nằm say! Cả đêm nay Bà Ba ngồi tiêm thuốc phiện hầu ông trong buồng ấm không rời nửa bước — chỉ có cái mạng tù tội của mày ngoài lò gạch thôi!',
          'Muốn giữ cái mạng chó ấy thì cút khỏi thềm nhà ông! Trước khi gà gáy sáng mà mày không lôi được chứng cứ đứa nào hạ sát con trai ông ra ánh sáng, thì gông gỗ lim sẽ khóa chặt cổ mày!',
        ],
      },
    },
    {
      entityId: 'eco:npc-ba-ba',
      prefabType: 'ba-ba-rigged',
      modelUrl: '/models/custom/npc_phu_nu_cho_rigged.glb?v=2',
      targetHeight: null,
      bodyHeight: 1.66,
      girthXZ: [0.95, 0.94],
      silkTintHex: 0xb83a24,
      silkRoughness: 0.42,
      x: -40.6,
      z: -25.8,
      yOffset: (baKienYardBaseY + 0.08) - getTerrainElevation(-40.6, -25.8),
      rotY: 65.0 * DEG2RAD,
      npc: {
        id: 'npc-ba-ba',
        radius: 4.0,
        prompt: 'Thẩm vấn Bà Ba Bá Kiến đang phe phẩy tà áo lụa trước hiên Tả Vu',
        speaker: 'Bà Ba Bá Kiến',
        role: 'Vợ ba trẻ của Cụ Bá — Nghi phạm trong buồng khuê',
        lines: [
          'Ấy chết... anh Chí! Anh đi đứng khẽ cái chân chứ, Cụ lớn vừa mới chợp mắt bên bàn đèn thuốc phiện trong buồng ấm kia kìa... nửa đêm sương gió lạnh buốt thế này em có dám đặt chân ra khỏi bậc hiên Tả Vu nửa bước đâu!',
          'Cậu Lý Cường là con trưởng cụ cả, cậu ấy đi uống rượu hương ẩm ngoài Đại Đình rồi ra Lò Gạch Cũ gặp ai em phận đàn bà khuê phòng làm sao biết được... Anh nhìn đôi guốc mộc em xếp ngay ngắn dưới hiên kia thì rõ!',
          'Chìa khóa rương tư trang trong buồng em đánh rơi đâu mất từ chiều chưa kịp tìm, anh đừng có nghe lời đồn nhảm mà mò vào buồng riêng của em kẻo Cụ lớn tỉnh dậy gọi tuần đinh trói gô lại đấy!',
        ],
      },
    },
    {
      entityId: 'eco:npc-thi-no',
      prefabType: 'thi-no-rigged',
      modelUrl: '/models/custom/npc_thi_no_rigged.glb',
      targetHeight: 1.67,
      bodyHeight: 1.67,
      girthXZ: [1.08, 1.08], // Đậm người, thô kệch tương phản rõ với thôn nữ chợ quê
      x: -36.4,
      z: 30.8,
      yOffset: 0.0,
      lx: -32.8,
      lz: 34.2,
      npc: {
        id: 'npc-thi-no',
        radius: 4.0,
        prompt: 'Gặp Thị Nở đang đứng ngóng bên vườn chuối cạnh túp lều cũ',
        speaker: 'Thị Nở',
        role: 'Người đàn bà duy nhất còn đợi Chí Phèo bên Vườn Chuối Xóm Nghèo',
        lines: [
          'Ái dà... anh Chí! Đúng là anh Chí bằng xương bằng thịt ra tù về thật rồi ư?! Tôi nấu sẵn bát cháo hành còn bốc khói đặt trước sân lều cũ đằng kia đợi anh từ chập tối tới giờ...',
          'Ơ hay, sao tay áo anh lấm tro than với tanh nồng mùi máu thế kia?! Lúc sương mới buông tôi nấp dưới gốc chuối thấy một bóng áo chùng đen đi giày hạ gót sắt lẻn từ Lò Gạch Cũ vòng tắt lên ngõ sau dinh cụ Bá — chẳng phải dáng đi lảo đảo của anh đâu!',
          'Anh mau húp miếng cháo cho tỉnh men rượu rồi lẻn sang hỏi Ông Giáo xem mảnh giấy dấu đỏ kia viết chữ gì, chứ tuần đinh đang khua mõ tre vây chặt lối bờ sông rồi đấy!',
        ],
      },
    },
    {
      entityId: 'eco:npc-ong-giao',
      prefabType: 'ong-giao-rigged',
      modelUrl: '/models/custom/npc_ong_giao_rigged.glb?v=2',
      targetHeight: null,
      bodyHeight: 1.84,
      x: 3.85,
      z: 20.55,
      yOffset: (nhoHocYardBaseY + 0.08) - getTerrainElevation(3.85, 20.55),
      rotY: 63.5 * DEG2RAD,
      npc: {
        id: 'npc-ong-giao',
        radius: 4.0,
        prompt: 'Nhờ Ông Giáo soi mảnh khế ước máu trước hiên Nhà Nho Học',
        speaker: 'Ông Giáo (Thầy Đồ Thứ)',
        role: 'Tri thức nghèo Khuôn Viên Nho Học Giữa Làng',
        lines: [
          'Anh Chí... đừng sợ, bước nhanh vào bóng hiên đèn đây tôi xem nào. Bảy năm tù đày oan nghiệt đã đủ vắt kiệt một kiếp người, tôi không tin một người say mềm vừa đặt chân về làng lại hạ sát Lý Cường bằng nhát dao lạnh lùng chuẩn xác đến thế.',
          'Đưa mảnh giấy rách kẹt dưới móng tay hắn tôi soi dưới ngọn đèn dầu... Trời đất ơi, nửa dấu triện son này thuộc bộ khế ước thâu tóm ruộng đất dân ngụ cư mà Lý Cường và phe cánh Đội Tảo đang cấu xé tranh đoạt ngay trong lòng hào lý!',
          'Anh cứ mở cửa vào gian trong đọc bản thảo tôi chép trên bàn sách, rồi sang nhà Lão Hạc và gian khách dinh Bá Kiến đối chiếu văn tự gốc — đó là con đường duy nhất giải nỗi oan tày đình cho anh đêm nay!',
        ],
      },
    },
    {
      entityId: 'eco:npc-ba-hang-nuoc',
      prefabType: 'ba-ban-rong-rigged',
      modelUrl: '/models/custom/npc_ba_ban_rong_rigged.glb?v=4',
      targetHeight: null,
      bodyHeight: 1.72,
      x: 14.5,
      z: 6.5,
      yOffset: 0.0,
      lx: 16.5,
      lz: 3.5,
      npc: {
        id: 'npc-ba-hang-nuoc',
        radius: 4.0,
        prompt: 'Tra hỏi Bà Bán Rong đang gánh hàng trước dãy Chợ Quê',
        speaker: 'Bà Bán Rong Gánh Hàng Phố Chợ',
        role: 'Gánh hàng hoa quả dãy chợ đối diện Sân Đình',
        lines: [
          'Ối giời đất ơi... thằng Chí Phèo mới ở tù về! Nửa đêm đầu trọc mặt sẹo lù lù bước ra từ màn sương làm tôi rụng rời cả đôi quang gánh dứa chín đây này — tôi lạy anh, tôi không nợ nần gì anh đâu!',
          'Tôi nói thật cho anh biết, quãng đầu canh hai lúc anh đã say khướt ngoài bãi bồi, chính mắt tôi thấy hai bóng người bịt khăn đen từ phía Đại Đình rẽ gấp xuống lối mòn Lò Gạch Cũ, đánh rơi cả chiếc nút lá chuối sặc mùi thạch tín dưới chõng hàng nước đằng kia kìa!',
        ],
      },
    },
    {
      entityId: 'eco:npc-ong-tu-dinh',
      prefabType: 'ky-muc-khan-xep',
      modelUrl: '/models/custom/npc_ong_tu_rigged.glb?v=2',
      targetHeight: null,
      bodyHeight: 1.75,
      x: 18.5,
      z: -1.5,
      yOffset: 0.0,
      lx: 15.5,
      lz: 4.0,
      npc: {
        id: 'npc-ong-tu-dinh',
        radius: 3.8,
        prompt: 'Hỏi Ông Từ Giữ Đình về buổi mật nghị của Lý Cường trước khi chết',
        speaker: 'Ông Từ Giữ Đình Vũ Đại',
        role: 'Thủ từ Khu Trung Tâm Làng',
        lines: [
          'Mô Phật... anh Chí đấy ư? Chốn cửa Đình thâm nghiêm đêm khuya hương lạnh, anh mang mối hận bảy năm lao tù trở về xin đừng vung dao làm kinh động thần linh làng Vũ Đại...',
          'Đầu giờ tối các bậc hào lý vừa bãi chiếu rượu mật nghị trên sàn gỗ Đại Đình: Lý Cường cãi vã dữ dội chuyện chia chác sổ tịch biên đất bãi sông rồi đùng đùng ôm chiếc tráp sơn đỏ bỏ ra hướng Lò Gạch Cũ — cuốn sổ sưu thuế vẫn còn bỏ quên cạnh trống cái trong đình đấy!',
        ],
      },
    },
    {
      entityId: 'eco:npc-lao-hac',
      prefabType: 'lao-hac-rigged',
      modelUrl: '/models/custom/npc_lao_hac_rigged.glb?v=4',
      targetHeight: null,
      bodyHeight: 1.74,
      x: 46.8,
      z: 36.4,
      yOffset: 0.0,
      lx: 44.2,
      lz: 35.6,
      npc: {
        id: 'npc-lao-hac',
        radius: 3.8,
        prompt: 'Trò chuyện cùng Lão Hạc bên sân phơi thóc vàng',
        speaker: 'Lão Hạc',
        role: 'Lão nông Khu Nhà Dân Thường',
        lines: [
          'Anh Chí đấy à... Khổ thân anh, bảy năm biệt xứ nơi ngục tối nay trở về chẳng còn tấc đất cắm dùi, vừa đặt lưng xuống lò gạch hoang đã vướng ngay vạ máu giữa đêm trăng lạnh!',
          'Chiều tối nay thằng Lý Cường còn vác giấy khế ước giả sang ép lão điểm chỉ bán rẻ mảnh vườn rau của thằng con đi phu đồn điền; lão uất quá sang gửi văn tự gốc nhờ Ông Giáo giữ hộ, còn gói bả chó trên phản gỗ trong nhà lão vẫn chưa nỡ bóc đâu anh ạ.',
        ],
      },
    },
    {
      entityId: 'eco:npc-lao-lai-do',
      prefabType: 'dan-lang-non-la',
      modelUrl: '/models/custom/npc_tuan_dinh_rigged.glb?v=2',
      targetHeight: null,
      bodyHeight: 1.82,
      girthXZ: [0.95, 0.94],
      x: 13.6,
      z: 62.8,
      yOffset: 0.0,
      lx: 16.1,
      lz: 64.5,
      npc: {
        id: 'npc-lao-lai-do',
        radius: 3.8,
        prompt: 'Hỏi Lão Lái Đò về bóng người rửa máu dưới Bến Sông Châu Giang',
        speaker: 'Lão Lái Đò Châu Giang',
        role: 'Chở đò dọc 4 bến nước',
        lines: [
          'Suỵt... hạ thấp đèn xuống anh Chí! Tuần đinh nhà cụ Bá vừa truyền lệnh phong tỏa hết bốn bến đò dọc vòng chữ C sông Châu Giang để chặn đường anh vượt sông trốn khỏi làng đấy!',
          'Trước lúc tiếng mõ tre ngoài Lò Gạch Cũ rộ lên chừng nửa khắc, lão thấy một bóng áo tơi đen lẻn xuống bậc đá Bến Chính rửa vội lưỡi dao mảnh bén ngót dưới nước sông, để lại vệt bùn đất sét đỏ kéo ngược qua Cổng Làng lên cổng Tam Quan nhà cụ Bá kìa!',
        ],
      },
    },
    {
      entityId: 'eco:npc-ong-an-xin',
      prefabType: 'ong-an-xin-rigged',
      modelUrl: '/models/custom/npc_ong_an_xin_rigged.glb?v=4',
      targetHeight: null,
      bodyHeight: 1.73,
      x: 4.2,
      z: -0.6,
      yOffset: 0.0,
      lx: 1.2,
      lz: -2.2,
      npc: {
        id: 'npc-ong-an-xin',
        radius: 4.0,
        prompt: 'Hỏi Ông Hành Khất nằm co ro đầu ngã ba Phố Chợ – Sân Đình',
        speaker: 'Ông Hành Khất Già',
        role: 'Lão ăn xin chống gậy đầu Phố Chợ – Ngã Ba Đình',
        lines: [
          'Ấy... cậu Chí tha cho lão hành khất già này, lão cũng là phận tứ cố vô thân bị hào lý xua đuổi nằm co ro đầu ngã ba chợ giữa đêm sương giá giống cậu thôi!',
          'Lão nằm im trong bóng tối nghe rõ mồn một tiếng giày hạ da của hai bóng đen từ lối mòn Lò Gạch Cũ chạy tắt qua bồn gạch Cây Đa Sân Đình, miệng thì thào: "Cứ đổ vấy hết tội cắt cổ Lý Cường lên đầu thằng Chí mới ra tù là êm chuyện khế ước!"...',
          'Chúng giấu mảnh giấy hẹn mật nghị ngay gờ gạch bồn Cây Đa Sân Đình đằng kia kìa — cậu Chí mau qua đó tìm trước khi trời sáng!',
        ],
      },
    },
    {
      entityId: 'eco:npc-thang-co',
      prefabType: 'tre-con-nam-rigged',
      modelUrl: '/models/custom/npc_tre_con_nam_rigged.glb?v=4',
      targetHeight: null,
      bodyHeight: 1.34,
      x: 10.6,
      z: 51.2,
      yOffset: 0.0,
      lx: 13.2,
      lz: 54.8,
      npc: {
        id: 'npc-thang-co',
        radius: 4.0,
        prompt: 'Hỏi chuyện Thằng Cò đang đứng co ro dưới gốc đa Cổng Làng',
        speaker: 'Thằng Cò (Cậu Bé Chăn Trâu)',
        role: 'Đứa trẻ nghèo đứng ngóng trâu bên Cổng Làng Cây Đa',
        lines: [
          'Á... chú Chí đầu trọc! Chú đừng dọa cháu, cháu đứng nép dưới gốc đa Cổng Làng ngóng con trâu lạc từ tối nên cháu thấy chú lúc mới bước chân về làng mà!',
          'Lúc chú Chí vừa tu chai rượu vừa lảo đảo đi qua Cổng Làng chưa được bao lâu, có một bóng người cao gầy bịt mặt cầm vật gì sáng loáng bám sát theo gót chú rẽ về phía Lò Gạch Cũ ven sông ấy chú ơi!',
          'Bà cháu dặn đêm nay cấm bén mảng gần giếng đình với cổng nhà cụ Bá vì tuần đinh đang vây bắt chú đấy — chú đi trong sương nhớ cúi thấp đầu xuống nhé!',
        ],
      },
    },
    {
      entityId: 'eco:npc-tu-lang',
      prefabType: 'ky-muc-khan-xep',
      modelUrl: '/models/custom/npc_ong_tu_rigged.glb?v=2',
      targetHeight: null,
      bodyHeight: 1.72,
      x: 23.2,
      z: -56.2,
      yOffset: 0.0,
      lx: 24.5,
      lz: -58.5,
      npc: {
        id: 'npc-tu-lang',
        radius: 3.8,
        prompt: 'Tra hỏi Thầy Cúng Tự Lãng say rượu bên Miếu Thổ Thần Cổ',
        speaker: 'Thầy Cúng Tự Lãng',
        role: 'Thầy cúng nghiện rượu bạn nhậu cũ của Chí Phèo — Miếu Cổ Bờ Bắc',
        lines: [
          'Khà... anh Chí đấy à? Lão tưởng anh bị cùm trong huyện đường rồi chứ! Đêm qua có bóng người đàn bà trùm khăn lụa kín mặt, thơm nức mùi sáp phấn khuê phòng dúi cho lão tận hai đồng bạc trắng Đông Dương mới coóng...',
          'Người ấy thuê lão nhét mảnh giấy hẹn nặc danh vào tay thằng Lý Cường lúc nó tan tiệc đình, bảo đúng Canh Ba ra Nhà Ngang cuối vườn chuối có việc mật! Hai đồng bạc lão còn đặt tạ lễ trên hương án đá trong Miếu Cổ kia kìa!',
        ],
      },
    },
    {
      entityId: 'eco:npc-lang-ky',
      prefabType: 'ong-giao-rigged',
      modelUrl: '/models/custom/npc_ong_giao_rigged.glb?v=2',
      targetHeight: null,
      bodyHeight: 1.73,
      x: 16.4,
      z: 10.6,
      yOffset: 0.0,
      lx: 15.2,
      lz: 9.1,
      npc: {
        id: 'npc-lang-ky',
        radius: 3.8,
        prompt: 'Thẩm vấn Thầy Lang Ký bên quầy thuốc bắc Phố Chợ',
        speaker: 'Thầy Lang Ký',
        role: 'Thầy thuốc bắc Phố Chợ Vũ Đại (Chỉ chịu mở lời khi Nghi Ngờ < 60% hoặc đút lót)',
        lines: [
          'Suỵt... anh Chí nói khẽ chứ! Tôi làm nghề bốc thuốc cứu người, đâu dám dây vào việc tày đình trong dinh Cụ Bá...',
          'Chiều hôm trước con sen Tả Vu buồng Bà Ba có ra tiệm tôi lấy một lạng cao thuốc an thần cực mạnh để pha đèn thuốc phiện cho Cụ lớn dễ ngủ, còn hỏi dò tôi triệu chứng ngộ độc rễ Lá Ngón làm sao cho êm không thổ huyết!',
        ],
      },
    },
    {
      entityId: 'eco:npc-doi-tao',
      prefabType: 'dan-lang-non-la',
      modelUrl: '/models/custom/npc_tuan_dinh_rigged.glb?v=2',
      targetHeight: null,
      bodyHeight: 1.80,
      girthXZ: [1.08, 1.08],
      x: -7.2,
      z: -41.5,
      yOffset: 0.0,
      lx: -9.8,
      lz: -37.2,
      npc: {
        id: 'npc-doi-tao',
        radius: 3.9,
        prompt: 'Chất vấn Đội Tảo trong sân gạch Gia Trang Xóm Bắc',
        speaker: 'Đội Tảo',
        role: 'Đầu đảng phe đối lập Bá Kiến — Gia Trang Xóm Bắc',
        lines: [
          'Mày nhìn cái gì hả thằng Chí Phèo?! Đúng, tối qua ông đi đôi giày da đóng đinh sắt rình ngoài bờ tường gạch Vườn Chuối nhà lão Bá Kiến để canh chừng thằng Lý Cường định cướp bãi bồi đấy!',
          'Nhưng tường gạch cao quá đầu, cửa sau khóa trong — ông chỉ đứng rình bên ngoài tới đầu Canh Tư thấy im ắng rồi về Xóm Bắc, tuyệt nhiên chưa bước nửa bàn chân vào Nhà Ngang! Đứa nào đổ vấy cho ông, ông băm vằm!',
        ],
      },
    },
  ];

  // Sort story NPC downloads by spawn proximity (`ZONES[0]` Cổng Làng `(15.0, 58.0)`) while registering deterministic entity IDs
  const sortedStoryRiggedDefs = [...storyRiggedDefs].sort((a, b) => {
    const da = (a.x - 15.0) * (a.x - 15.0) + (a.z - 58.0) * (a.z - 58.0);
    const db = (b.x - 15.0) * (b.x - 15.0) + (b.z - 58.0) * (b.z - 58.0);
    return da - db;
  });

  for (const def of sortedStoryRiggedDefs) {
    const holder = new THREE.Group();
    holder.name = `RiggedNPC_${def.npc.id}`;
    holder.userData.npcId = def.npc.id;
    installVisibilityGatedMatrixWorld(holder);
    const gy = getTerrainElevation(def.x, def.z) + (def.yOffset || 0.0);
    holder.position.set(def.x, gy, def.z);
    if (typeof def.rotY === 'number') {
      holder.rotation.y = def.rotY;
    } else if (typeof def.lx === 'number' && typeof def.lz === 'number') {
      holder.rotation.y = Math.atan2(def.lx - def.x, def.lz - def.z);
    }
    root.add(holder);

    const effH = def.bodyHeight || def.targetHeight || 1.65;
    const talkPin = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshBasicMaterial({ color: 0xf5c85b })
    );
    const pinBaseY = effH + 0.26;
    talkPin.position.y = pinBaseY;
    holder.add(talkPin);

    const state = {
      entityId: def.entityId,
      prefabType: def.prefabType,
      holder,
      talkPin,
      pinBaseY,
      targetHeight: effH,
      mixer: null,
      idleAction: null,
      talkAction: null,
      talkTimer: 0,
      bones: null,
      neckBone: null,
      headBone: null,
      baseNeckQuat: new THREE.Quaternion(),
      baseHeadQuat: new THREE.Quaternion(),
      hasLookOffset: false,
      baseQuatsCaptured: false,
      curYaw: 0,
      curPitch: 0,
      softCollider: null,
      npcRef: null,
      entry: null,
    };

    const triggerTalkGesture = () => {
      if (state.talkAction && state.idleAction) {
        if (state.talkTimer <= 0) {
          state.talkAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(0.28).play();
          state.idleAction.fadeOut(0.28);
        }
      }
      state.talkTimer = 4.2;
    };

    registry.withOwner(def.entityId, () => {
      state.softCollider =
        typeof registry.addSoftActorCollider === 'function'
          ? registry.addSoftActorCollider(def.x, def.z, 0.44, def.entityId)
          : registry.addCircleCollider(def.x, def.z, 0.44, def.entityId);
      state.npcRef = {
        ...def.npc,
        pos: new THREE.Vector3(def.x, gy + effH * 0.86, def.z),
        onTalk: triggerTalkGesture,
      };
      registry.addNpc(state.npcRef);
    });

    state.entry = registry.registerEditableEntity({
      id: def.entityId,
      label: `Nhân Vật: ${def.npc.speaker}`,
      category: 'NhanVat',
      object3D: holder,
      worldX: def.x,
      worldY: gy,
      worldZ: def.z,
      rotY: holder.rotation.y,
      scale: 1.0,
      autoGround: true,
      yOffset: def.yOffset || 0.0,
      prefabType: def.prefabType,
    });

    state.contactDisc = attachNpcGroundContactShadow(
      holder,
      def.entityId.includes('ba-ban-rong') ? 0.76 : def.targetHeight && def.targetHeight < 1.45 ? 0.44 : 0.56,
      0.68
    );
    riggedStoryNpcs.push(state);

    trackActor(
      () =>
        assetManager
          .createAnimatedClone(def.modelUrl, { targetHeight: def.targetHeight })
          .then(({ wrapper, animations, root: skRoot, bones, neckBone, headBone }) => {
            if (def.girthXZ) {
              wrapper.scale.set(def.girthXZ[0], 1.0, def.girthXZ[1]);
            }
            wrapper.userData.npcId = def.npc.id;
            if (typeof def.silkTintHex === 'number') {
              const meshNodes = [];
              wrapper.traverse((node) => {
                if (node.isMesh && node.material) meshNodes.push(node);
              });
              const hasSeparateCloth = meshNodes.some((n) => {
                const nm = `${n.name || ''} ${Array.isArray(n.material) ? '' : n.material.name || ''}`;
                return /ao|dress|cloth|skirt|tunic|fabric|body|robe/i.test(nm);
              });
              for (let mi = 0; mi < meshNodes.length; mi++) {
                const node = meshNodes[mi];
                const cloned = Array.isArray(node.material)
                  ? node.material.map((m) => m.clone())
                  : node.material.clone();
                const matsArr = Array.isArray(cloned) ? cloned : [cloned];
                for (let k = 0; k < matsArr.length; k++) {
                  const m = matsArr[k];
                  const tag = `${node.name || ''} ${m.name || ''}`;
                  if (/skin|face|head|hand|foot|hair|eye|teeth|hat|non|cone/i.test(tag)) continue;
                  if (hasSeparateCloth && !/ao|dress|cloth|skirt|tunic|fabric|body|robe/i.test(tag)) {
                    continue;
                  }
                  m.userData = m.userData || {};
                  m.userData.silkTintHex = def.silkTintHex;
                  if (typeof def.silkRoughness === 'number' && typeof m.roughness === 'number') {
                    m.roughness = def.silkRoughness;
                  }
                  if (hasSeparateCloth) {
                    if (m.color) m.color.setHex(def.silkTintHex);
                  } else {
                    // Single-atlas character (`npc_phu_nu_cho_rigged.glb`): keep `m.color = 0xffffff` so face,
                    // hands, bare feet & straw hat stay 100% natural, and remap ONLY dark cloth texels in
                    // torso/skirt bind-pose Y band (`0.11m..1.33m`) to marigold-vermilion Hà Đông silk (#b83a24)!
                    if (m.color) m.color.setHex(0xffffff);
                    const prevCompile = m.onBeforeCompile;
                    const prevKey = m.customProgramCacheKey;
                    m.onBeforeCompile = function (shader, renderer) {
                      if (prevCompile) prevCompile.call(this, shader, renderer);
                      shader.vertexShader =
                        'varying vec3 vBaBaBindPos;\n' +
                        shader.vertexShader.replace(
                          '#include <begin_vertex>',
                          '#include <begin_vertex>\n  vBaBaBindPos = position;'
                        );
                      shader.fragmentShader =
                        'varying vec3 vBaBaBindPos;\n' +
                        shader.fragmentShader.replace(
                          '#include <map_fragment>',
                          `#include <map_fragment>
  {
    float yCloth = smoothstep(0.11, 0.16, vBaBaBindPos.y) * (1.0 - smoothstep(1.27, 1.33, vBaBaBindPos.y));
    float maxCh = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
    float darkCloth = 1.0 - smoothstep(0.11, 0.19, maxCh);
    float warmSkin = smoothstep(1.32, 1.62, diffuseColor.r / max(diffuseColor.g, 0.004)) * smoothstep(0.07, 0.14, diffuseColor.r);
    float silkMask = clamp(yCloth * darkCloth * (1.0 - warmSkin), 0.0, 1.0);
    float clothLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    vec3 marigoldSilk = vec3(0.52, 0.062, 0.024) * (0.28 + clamp(clothLum * 11.5, 0.0, 1.15));
    diffuseColor.rgb = mix(diffuseColor.rgb, marigoldSilk, silkMask);
  }`
                        );
                    };
                    m.customProgramCacheKey = function () {
                      return `${prevKey ? prevKey.call(this) : ''}_ba_ba_silk_v1`;
                    };
                    m.needsUpdate = true;
                  }
                }
                node.material = cloned;
              }
            }
            holder.add(wrapper);
            holder.userData._mobileSkipMatrixWorld = false;
            holder.userData._mobileMatrixSynced = false;
            state._mobileEverStepped = false;
            state.bones = bones || null;
            state.neckBone = neckBone;
            state.headBone = headBone;
            if (neckBone) state.baseNeckQuat.copy(neckBone.quaternion);
            if (headBone) state.baseHeadQuat.copy(headBone.quaternion);
            state.baseQuatsCaptured = Boolean(neckBone || headBone);
            state.hasLookOffset = false;
            ensureNpcBrainAndGestureState(state);
            snapshotNpcGestureBaseQuats(state);
            if (animations && animations.length > 0) {
              const mixer = new THREE.AnimationMixer(skRoot);
              const idleClip =
                animations.find((a) => /idle/i.test(a.name)) || animations[0];
              const talkClip =
                animations.find((a) => /talk/i.test(a.name)) || null;
              state.mixer = mixer;
              if (idleClip) {
                state.idleAction = mixer.clipAction(idleClip);
                state.idleAction.time = Math.random() * 1.8;
                state.idleAction.play();
              }
              if (talkClip && talkClip !== idleClip) {
                state.talkAction = mixer.clipAction(talkClip);
              }
            }
            return null;
          }),
      true, holder, def.entityId
    );
  }

  function spawnAmbientRiggedVillager({
    id,
    label,
    x,
    z,
    rotY = 0,
    prefab,
    modelUrl,
    bodyHeight = 1.72,
    bodyScale = [1.0, 1.0, 1.0],
  }) {
    const holder = new THREE.Group();
    holder.name = `RiggedVillager_${id}`;
    installVisibilityGatedMatrixWorld(holder);
    const ay = getTerrainElevation(x, z);
    holder.position.set(x, ay, z);
    holder.rotation.y = rotY;
    root.add(holder);

    const softCol = registry.withOwner(id, () =>
      typeof registry.addSoftActorCollider === 'function'
        ? registry.addSoftActorCollider(x, z, 0.42, id)
        : registry.addCircleCollider(x, z, 0.42, id)
    );
    const entry = registry.registerEditableEntity({
      id,
      label,
      category: 'NhanVat',
      object3D: holder,
      worldX: x,
      worldY: ay,
      worldZ: z,
      rotY,
      scale: 1.0,
      autoGround: true,
      yOffset: 0.0,
      prefabType: prefab,
    });

    const state = {
      entityId: id,
      prefabType: prefab,
      holder,
      talkPin: null,
      pinBaseY: bodyHeight + 0.24,
      targetHeight: bodyHeight,
      mixer: null,
      idleAction: null,
      talkAction: null,
      talkTimer: 0,
      bones: null,
      neckBone: null,
      headBone: null,
      baseNeckQuat: new THREE.Quaternion(),
      baseHeadQuat: new THREE.Quaternion(),
      hasLookOffset: false,
      baseQuatsCaptured: false,
      curYaw: 0,
      curPitch: 0,
      softCollider: softCol,
      entry,
      isAmbient: true,
    };
    state.contactDisc = attachNpcGroundContactShadow(
      holder,
      bodyHeight < 1.45 ? 0.44 : 0.54,
      0.64
    );
    riggedStoryNpcs.push(state);

    trackActor(() =>
      assetManager
        .createAnimatedClone(modelUrl, { targetHeight: null })
        .then(({ wrapper, animations, root: skRoot, bones, neckBone, headBone }) => {
          wrapper.scale.set(bodyScale[0], bodyScale[1], bodyScale[2]);
          holder.add(wrapper);
          holder.userData._mobileSkipMatrixWorld = false;
          holder.userData._mobileMatrixSynced = false;
          state._mobileEverStepped = false;
          state.bones = bones || null;
          state.neckBone = neckBone;
          state.headBone = headBone;
          if (neckBone) state.baseNeckQuat.copy(neckBone.quaternion);
          if (headBone) state.baseHeadQuat.copy(headBone.quaternion);
          state.baseQuatsCaptured = Boolean(neckBone || headBone);
          state.hasLookOffset = false;
          ensureNpcBrainAndGestureState(state);
          snapshotNpcGestureBaseQuats(state);
          if (animations && animations.length > 0) {
            const mixer = new THREE.AnimationMixer(skRoot);
            const idleClip = animations.find((a) => /idle/i.test(a.name)) || animations[0];
            state.mixer = mixer;
            if (idleClip) {
              state.idleAction = mixer.clipAction(idleClip);
              state.idleAction.time = Math.random() * 2.2;
              state.idleAction.play();
            }
          }
          return null;
        }), false, holder, id
    );
  }

  function updateDistanceLOD(camX, camZ, isElevated, camY = 1.65, camDirX = 0, camDirZ = 0) {
    const forceRevealAll = camY > 500.0;
    const useHorizon25m = camY <= 9.5 && PERF_LOD_CONFIG.horizonSafe25mCull !== false;
    const hasFrustumDir = useHorizon25m && camDirX * camDirX + camDirZ * camDirZ > 0.5;
    // Sub-horizon rigged villagers (`topHeight <= 1.9m <= 3.6m`): cull at 25.85m, while active lantern-bearing Tuần Đinh watchmen stay visible up to 42m!
    const npcCullSq = useHorizon25m ? 25.85 * 25.85 : 38.0 * 38.0;
    const ambientCullSq = isMobileTouch
      ? useHorizon25m
        ? MOBILE_NPC_PERF_CONFIG.ambientGroundCullDist * MOBILE_NPC_PERF_CONFIG.ambientGroundCullDist
        : MOBILE_NPC_PERF_CONFIG.ambientOpenCullDist * MOBILE_NPC_PERF_CONFIG.ambientOpenCullDist
      : npcCullSq;
    const ambientBehindKeepSq = isMobileTouch
      ? MOBILE_NPC_PERF_CONFIG.ambientBehindCullDist * MOBILE_NPC_PERF_CONFIG.ambientBehindCullDist
      : 240.25;
    const watchmanCullSq = 42.0 * 42.0;
    const aerialNpcCullSq = 90.0 * 90.0; // 90m 3D Euclidean cull in Aerial [V] / Sa Bàn [B] (14 < camY <= 500)
    if (forceRevealAll) {
      captureStageGroup.visible = true;
    } else if (captureStageGroup.visible !== captureCutsceneMode) {
      captureStageGroup.visible = captureCutsceneMode;
    }
    for (let i = 0; i < riggedStoryNpcs.length; i++) {
      const rn = riggedStoryNpcs[i];
      if (rn.entry?.deleted || (cutsceneMode && !rn.isStaticCorpse)) {
        if (rn.holder.visible) {
          rn.holder.visible = false;
          rn.holder.userData._mobileSkipMatrixWorld = false;
          rn.holder.userData._mobileMatrixSynced = false;
        }
        continue;
      }
      if (forceRevealAll) {
        if (!rn.holder.visible) {
          rn.holder.visible = true;
          rn.holder.userData._mobileSkipMatrixWorld = false;
          rn.holder.userData._mobileMatrixSynced = false;
        }
        continue;
      }
      if (captureCutsceneMode) {
        if (rn.isWatchman) {
          if (rn.holder.visible) rn.holder.visible = false;
          continue;
        }
        if (!rn.isStaticCorpse) {
          const sdx = rn.holder.position.x - captureStageGroup.position.x;
          const sdz = rn.holder.position.z - captureStageGroup.position.z;
          if (sdx * sdx + sdz * sdz < 6.76) {
            if (rn.holder.visible) rn.holder.visible = false;
            continue;
          }
        }
      }
      const nx = rn.holder.position.x;
      const nz = rn.holder.position.z;
      const dx = camX - nx;
      const dz = camZ - nz;
      let vis;
      if (isElevated) {
        const dy = camY - (rn.holder.position.y + 0.9);
        vis = dx * dx + dy * dy + dz * dz <= aerialNpcCullSq;
      } else {
        const dSq = dx * dx + dz * dz;
        const limSq = rn.isWatchman
          ? watchmanCullSq
          : rn.isAmbient
            ? ambientCullSq
            : npcCullSq;
        vis = dSq <= limSq;
        if (
          vis &&
          hasFrustumDir &&
          dSq > (rn.isWatchman ? 784.0 : rn.isAmbient ? ambientBehindKeepSq : 240.25)
        ) {
          // Outside shadow throw: cull NPCs > 3.85m behind camera plane (28m near-keep for lantern watchmen)
          const dot = (nx - camX) * camDirX + (nz - camZ) * camDirZ;
          if (dot < -3.85) vis = false;
        }
      }
      if (rn.holder.visible !== vis) {
        rn.holder.visible = vis;
        if (isMobileTouch) {
          rn.holder.userData._mobileSkipMatrixWorld = false;
          rn.holder.userData._mobileMatrixSynced = false;
        }
      }
    }
  }

  function update(elapsed, dt, eyeX, eyeY, eyeZ, camDirX = 0, camDirZ = 0, brainContext = null) {
    if (!stealthControlled && !watchmanPinned && !watchmanEntry?.deleted) {
      let wx;
      let wy;
      let wz;
      let tx;
      let tz;
      let moveSign;
      if (watchmanKilnAlertActive) {
        watchmanKilnAlertU += dt * 0.048 * watchmanKilnAlertDir;
        if (watchmanKilnAlertU > 0.97) watchmanKilnAlertDir = -1;
        if (watchmanKilnAlertU < 0.03) watchmanKilnAlertDir = 1;
        const clampedU = Math.max(0, Math.min(1, watchmanKilnAlertU));
        const fIdx = clampedU * (KILN_ALERT_LUT_STEPS - 1);
        const i0 = Math.min(KILN_ALERT_LUT_STEPS - 2, fIdx | 0);
        const frac = fIdx - i0;
        const b0 = i0 * 5;
        const b1 = b0 + 5;
        wx = kilnAlertLut[b0] + (kilnAlertLut[b1] - kilnAlertLut[b0]) * frac;
        wy = kilnAlertLut[b0 + 1] + (kilnAlertLut[b1 + 1] - kilnAlertLut[b0 + 1]) * frac;
        wz = kilnAlertLut[b0 + 2] + (kilnAlertLut[b1 + 2] - kilnAlertLut[b0 + 2]) * frac;
        tx = kilnAlertLut[b0 + 3] + (kilnAlertLut[b1 + 3] - kilnAlertLut[b0 + 3]) * frac;
        tz = kilnAlertLut[b0 + 4] + (kilnAlertLut[b1 + 4] - kilnAlertLut[b0 + 4]) * frac;
        moveSign = watchmanKilnAlertDir;
      } else {
        watchmanT += dt * 0.009 * watchmanDir;
        if (watchmanT > 0.97) watchmanDir = -1;
        if (watchmanT < 0.03) watchmanDir = 1;

        const clampedU = Math.max(0, Math.min(1, watchmanT));
        const fIdx = clampedU * (PATROL_LUT_STEPS - 1);
        const i0 = Math.min(PATROL_LUT_STEPS - 2, fIdx | 0);
        const frac = fIdx - i0;
        const b0 = i0 * 5;
        const b1 = b0 + 5;
        wx = patrolLut[b0] + (patrolLut[b1] - patrolLut[b0]) * frac;
        wy = patrolLut[b0 + 1] + (patrolLut[b1 + 1] - patrolLut[b0 + 1]) * frac;
        wz = patrolLut[b0 + 2] + (patrolLut[b1 + 2] - patrolLut[b0 + 2]) * frac;
        tx = patrolLut[b0 + 3] + (patrolLut[b1 + 3] - patrolLut[b0 + 3]) * frac;
        tz = patrolLut[b0 + 4] + (patrolLut[b1 + 4] - patrolLut[b0 + 4]) * frac;
        moveSign = watchmanDir;
      }

      watchmanHolder.position.set(wx, wy, wz);
      watchmanHolder.rotation.y = Math.atan2(tx * moveSign, tz * moveSign);
      watchmenAgents[0].state.alertMode = watchmanKilnAlertActive ? 'suspicious' : 'calm';
      if (watchmanEntry) {
        watchmanEntry.x = wx;
        watchmanEntry.y = wy;
        watchmanEntry.z = wz;
        watchmanEntry.rotY = watchmanHolder.rotation.y;
      }
    }

    if (isMobileTouch) {
      mobileFrameIndex = (mobileFrameIndex + 1) | 0;
    }
    const isElevated = eyeY > 14.0;
    const maxActiveSq = isElevated ? 4624.0 : 1444.0; // 68m aerial / 38m ground fog
    const mobileAmbientMaxSq =
      MOBILE_NPC_PERF_CONFIG.ambientActiveMaxDist * MOBILE_NPC_PERF_CONFIG.ambientActiveMaxDist;
    const mobileNearSq =
      MOBILE_NPC_PERF_CONFIG.nearFullRateDist * MOBILE_NPC_PERF_CONFIG.nearFullRateDist;
    const mobileMidSq =
      MOBILE_NPC_PERF_CONFIG.midTierMaxDist * MOBILE_NPC_PERF_CONFIG.midTierMaxDist;
    const mobileBehindNearSq =
      MOBILE_NPC_PERF_CONFIG.behindNearDist * MOBILE_NPC_PERF_CONFIG.behindNearDist;
    const mobileBehindMidSq =
      MOBILE_NPC_PERF_CONFIG.behindMidDist * MOBILE_NPC_PERF_CONFIG.behindMidDist;
    const hasCamDir = camDirX !== 0 || camDirZ !== 0;

    for (let idx = 0; idx < riggedStoryNpcs.length; idx++) {
      const rn = riggedStoryNpcs[idx];
      if (rn.isStaticCorpse) continue;
      if (rn.entry?.deleted) {
        if (isMobileTouch) {
          rn.mobileAccumDt = 0;
          rn.holder.userData._mobileSkipMatrixWorld = false;
        }
        restoreNpcGestureBaseQuats(rn);
        continue;
      }
      if (captureCutsceneMode && !rn.holder.visible) continue;
      if (extortCutsceneMode && rn === extortTargetNpc) continue;

      const nx = rn.holder.position.x;
      const ny = rn.holder.position.y;
      const nz = rn.holder.position.z;
      const dx = eyeX - nx;
      const dz = eyeZ - nz;
      const dSq = dx * dx + dz * dz;
      const effMaxSq = !isElevated
        ? rn.isWatchman
          ? 1936.0
          : isMobileTouch && rn.isAmbient
            ? mobileAmbientMaxSq
            : maxActiveSq
        : maxActiveSq;
      if (dSq > effMaxSq) {
        if (isMobileTouch) {
          rn.mobileAccumDt = 0;
          rn.holder.userData._mobileSkipMatrixWorld = false;
        }
        restoreNpcGestureBaseQuats(rn);
        continue;
      }

      // Off-frustum hibernation: skip skeletal mixer & 20-joint bone math when NPC is >5m behind camera,
      // while still advancing multi-waypoint living loops & Faction Brain sensory checks within 38m (0.00ms bone cost!)
      const toNpcDot = -dx * camDirX - dz * camDirZ;
      const isBehindCamera =
        !rn.holder.visible ||
        (hasCamDir && dSq > 25.0 && toNpcDot < 0 && toNpcDot * toNpcDot > 0.09 * dSq);
      if (isBehindCamera) {
        if (isMobileTouch) {
          rn.holder.userData._mobileSkipMatrixWorld = false;
        }
        restoreNpcGestureBaseQuats(rn);
        if (!isElevated && !cutsceneMode && !captureCutsceneMode && dSq <= (isMobileTouch && rn.isAmbient ? mobileAmbientMaxSq : 1444.0)) {
          if (isMobileTouch) {
            const behindAccum = (rn.mobileAccumDt || 0) + dt;
            if (dSq <= mobileBehindNearSq || rn.talkTimer > 0) {
              rn.mobileAccumDt = 0;
              updateNpcBrainAndGestures(
                rn,
                idx,
                elapsed,
                Math.min(behindAccum, MOBILE_NPC_PERF_CONFIG.maxAccumDt),
                eyeX,
                eyeY,
                eyeZ,
                dSq,
                brainContext,
                false,
                true
              );
            } else {
              const bStride =
                dSq <= mobileBehindMidSq
                  ? MOBILE_NPC_PERF_CONFIG.midTierStride
                  : MOBILE_NPC_PERF_CONFIG.behindFarStride;
              const bMinDt =
                dSq <= mobileBehindMidSq
                  ? MOBILE_NPC_PERF_CONFIG.midTierMinDt
                  : MOBILE_NPC_PERF_CONFIG.behindFarMinDt;
              const bMaxDt =
                dSq <= mobileBehindMidSq
                  ? MOBILE_NPC_PERF_CONFIG.midTierMaxDt
                  : MOBILE_NPC_PERF_CONFIG.behindFarMaxDt;
              const bPhase = (mobileFrameIndex + idx) % bStride === 0;
              if ((bPhase && behindAccum >= bMinDt) || behindAccum >= bMaxDt) {
                rn.mobileAccumDt = 0;
                updateNpcBrainAndGestures(
                  rn,
                  idx,
                  elapsed,
                  Math.min(behindAccum, MOBILE_NPC_PERF_CONFIG.maxAccumDt),
                  eyeX,
                  eyeY,
                  eyeZ,
                  dSq,
                  brainContext,
                  false,
                  true
                );
              } else {
                rn.mobileAccumDt = behindAccum;
              }
            }
          } else {
            updateNpcBrainAndGestures(
              rn,
              idx,
              elapsed,
              dt,
              eyeX,
              eyeY,
              eyeZ,
              dSq,
              brainContext,
              false
            );
          }
        }
        continue;
      }

      // Mobile distance-tiered, phase-staggered cadence (strictly mobile-gated; Desktop PC remains 100% bit-identical).
      let stepDt = dt;
      if (isMobileTouch) {
        const alertWatchman =
          rn.isWatchman && (rn.alertMode === 'chase' || rn.alertMode === 'suspicious');
        const activeAlarm =
          rn.brain && (rn.brain.state === 'PANIC_ALARM' || rn.brain.state === 'COMPOUND_ALARM');
        const mobileFullRate =
          (!isElevated && dSq <= mobileNearSq) ||
          rn.talkTimer > 0 ||
          alertWatchman ||
          activeAlarm ||
          Boolean(rn.bones && !rn.gestureQuatsCaptured) ||
          !rn._mobileEverStepped;

        if (mobileFullRate) {
          stepDt = Math.min((rn.mobileAccumDt || 0) + dt, MOBILE_NPC_PERF_CONFIG.maxAccumDt);
          rn.mobileAccumDt = 0;
        } else {
          const acc = (rn.mobileAccumDt || 0) + dt;
          const inMidTier = !isElevated && dSq <= mobileMidSq;
          const stride = inMidTier
            ? MOBILE_NPC_PERF_CONFIG.midTierStride
            : MOBILE_NPC_PERF_CONFIG.farTierStride;
          const minDt = inMidTier
            ? MOBILE_NPC_PERF_CONFIG.midTierMinDt
            : MOBILE_NPC_PERF_CONFIG.farTierMinDt;
          const maxDt = inMidTier
            ? MOBILE_NPC_PERF_CONFIG.midTierMaxDt
            : MOBILE_NPC_PERF_CONFIG.farTierMaxDt;
          const phaseMatch = (mobileFrameIndex + idx) % stride === 0;
          if (!((phaseMatch && acc >= minDt) || acc >= maxDt)) {
            rn.mobileAccumDt = acc;
            if (!rn.isWatchman && rn.holder.visible && rn.holder.userData._mobileMatrixSynced) {
              rn.holder.userData._mobileSkipMatrixWorld = true;
            }
            continue;
          }
          stepDt = Math.min(acc, MOBILE_NPC_PERF_CONFIG.maxAccumDt);
          rn.mobileAccumDt = 0;
        }
        rn.holder.userData._mobileTrackMatrix = true;
        rn.holder.userData._mobileSkipMatrixWorld = false;
        rn._mobileEverStepped = true;
      }

      if (rn.isWatchman) {
        const moving = stealthControlled ? rn.wantsMoving : !rn.pinned;
        const desiredLoco = moving ? rn.walkAction || rn.idleAction : rn.idleAction;
        if (desiredLoco && rn.activeLoco !== desiredLoco) {
          if (rn.activeLoco) rn.activeLoco.fadeOut(0.24);
          desiredLoco.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(0.24).play();
          rn.activeLoco = desiredLoco;
        }
        if (rn.activeLoco) {
          rn.activeLoco.setEffectiveTimeScale(moving ? rn.locoSpeedScale || 1.0 : 1.0);
        }
      } else if (rn.talkTimer > 0) {
        rn.talkTimer -= stepDt;
        if (rn.talkTimer <= 0 && rn.idleAction && rn.talkAction) {
          rn.idleAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).fadeIn(0.42).play();
          rn.talkAction.fadeOut(0.42);
        }
      }

      // One-time bone parenting for any Sa Bàn spawned `tuan-dinh-cam-den` carrying a bamboo lantern
      if (rn.lanternGrp && rn.rightHandBone && !rn.lanternParented) {
        rn.lanternParented = parentLanternToHandBone(
          rn.holder,
          rn.lanternGrp,
          rn.rightHandBone,
          rn.mixer
        );
      }

      // The brain update below also runs setup. Only initialize here if the
      // mixer still needs its first snapshot or the model just arrived.
      if (!rn.gestureBaseQuats || !rn.brain || !rn.rigWrapper) ensureNpcBrainAndGestureState(rn);

      // 25m full 20-joint biomechanical gait + upper-body bone gate (`dSq <= 625.0` ground / `2500.0` aerial); 30Hz mixer tier beyond 25m
      const within25m = isElevated ? dSq <= 2500.0 : dSq <= 625.0;
      const needsFullRate =
        isMobileTouch ||
        within25m ||
        rn.talkTimer > 0 ||
        Boolean(rn.hasGestureOffset) ||
        Boolean(rn.hasLookOffset) ||
        Math.abs(rn.curYaw) > 0.001 ||
        Math.abs(rn.curPitch) > 0.001;

      // CRITICAL: Restore pure pre-gesture animated bone quaternions BEFORE mixer.update(dt)!
      // Three.js PropertyMixer.apply() dirty-skips constant 2-keyframe tracks on Frame 2..∞,
      // so restoring `gestureBaseQuats` before `mixer.update` guarantees 0.000° accumulation across all 20 joints!
      let mixerStepped = false;
      if (rn.mixer) {
        if (needsFullRate) {
          restoreNpcGestureBaseQuats(rn);
          rn.accumDt = 0;
          rn.mixer.update(stepDt);
          mixerStepped = true;
        } else {
          rn.accumDt = (rn.accumDt || 0) + stepDt;
          if (rn.accumDt >= 0.0333) {
            restoreNpcGestureBaseQuats(rn);
            rn.mixer.update(rn.accumDt);
            rn.accumDt = 0;
            mixerStepped = true;
          }
        }
      } else {
        restoreNpcGestureBaseQuats(rn);
      }

      if (mixerStepped || !rn.gestureQuatsCaptured) {
        snapshotNpcGestureBaseQuats(rn);
      }

      if (rn.talkPin) {
        rn.talkPin.position.y = rn.pinBaseY + Math.sin(elapsed * 3.0 + idx * 1.7) * 0.055;
        rn.talkPin.rotation.y = elapsed * 2.0;
      }

      // Dynamic lantern-responsive ground contact shadow under bare feet, sandals, canes & yokes
      if (rn.contactDisc) {
        const baseR = rn.contactDisc.userData.baseRadius || 0.54;
        if (dSq < 169.0 && dSq > 0.09) {
          const dist = Math.sqrt(dSq);
          const lampPull = Math.max(0, 1.0 - dist / 13.0);
          const worldOffX = (-dx / dist) * (0.14 * lampPull);
          const worldOffZ = (-dz / dist) * (0.14 * lampPull);
          // Camera motion changes the shadow offset, but not a stationary actor's basis.
          const yaw = -rn.holder.rotation.y;
          if (!Object.is(rn.shadowYaw, yaw)) {
            rn.shadowYaw = yaw;
            rn.shadowCos = Math.cos(yaw);
            rn.shadowSin = Math.sin(yaw);
          }
          const cosR = rn.shadowCos;
          const sinR = rn.shadowSin;
          rn.contactDisc.position.x = worldOffX * cosR + worldOffZ * sinR;
          rn.contactDisc.position.z = -worldOffX * sinR + worldOffZ * cosR;
          const stretch = 1.0 + 0.24 * lampPull;
          rn.contactDisc.scale.set(baseR * 2.0, baseR * 1.85 * stretch, 1.0);
          rn.contactDisc.material.opacity = 0.56 + 0.20 * lampPull;
        } else if (rn.contactDisc.position.x !== 0 || rn.contactDisc.position.z !== 0) {
          rn.contactDisc.position.x = 0;
          rn.contactDisc.position.z = 0;
        }
      }

      // Evaluate Faction AI Brain, Turn-Before-Stride Waypoint Loop + (within 25m `dSq <= 625.0`) 20-joint biomechanical gait & gestures
      const activeBrainCtx = !cutsceneMode && !captureCutsceneMode ? brainContext : null;
      updateNpcBrainAndGestures(
        rn,
        idx,
        elapsed,
        stepDt,
        eyeX,
        eyeY,
        eyeZ,
        dSq,
        activeBrainCtx,
        within25m,
        isMobileTouch
      );
      if (!isElevated && !cutsceneMode && !captureCutsceneMode && !extortCutsceneMode) {
        footIK.consider(rn, dSq);
      }
    }
    footIK.apply(elapsed, dt);
  }

  function dispose() {
    clearVillagePoseOffsets();
    for (const rn of riggedStoryNpcs) {
      rn.mixer?.stopAllAction();
    }
    riggedStoryNpcs.length = 0;
    chiPheoActor.mixer?.stopAllAction();
    shadowCulpritActor.mixer?.stopAllAction();
    strikerActor.mixer?.stopAllAction();
    flankGuardActor.mixer?.stopAllAction();
    setExtortCutsceneMode(false);
    setCaptureCutsceneMode(false);
    setCutsceneMode(false);
  }

  return {
    riggedStoryNpcs,
    attachNpcGroundContactShadow,
    buildHangingBambooLantern,
    buildWatchmanBambooStaff,
    spawnAmbientRiggedVillager,
    isVictimReady: () => victimReady,
    getPrologueSceneData,
    setCutsceneMode,
    setCaptureCutsceneMode,
    getCaptureSceneData,
    setExtortCutsceneMode,
    getExtortSceneData,
    triggerKilnWatchmanAlert,
    getWatchmenAgents,
    consumeKilnAlertRequested,
    resolveNpcDialogue: (
      npcId,
      npcEntry,
      discoveredClues,
      stealthUiState = null,
      mysteryState = null
    ) => resolveDynamicNpcDialogue(npcId, npcEntry, discoveredClues, stealthUiState, mysteryState),
    getNpcBrainDiagnostics: () => collectNpcBrainDiagnostics(riggedStoryNpcs),
    updateDistanceLOD,
    update,
    dispose,
  };
}
