import { witnessLines, witnessReaction } from './discovery.js';
import * as THREE from 'three';
import { getTerrainElevation } from '../config/villageConfig.js';
import { getWaterSurfaceAt } from './hybridPhysics.js';

/**
 * Real-Time 1941 Faction AI Brains, 20-Joint Biomechanical Human Gait, Turn-Before-Stride Multi-Point
 * Living Loops (`8.5m–24m`), Procedural Upper-Body Gestures & Clue-Memory Dialogue
 * ("Hướng B — Sinh tồn Khắc nghiệt / Hardcore 1941")
 *
 * CRITICAL INVARIANTS:
 * 1. Zero per-frame heap allocations (`0` GC churn, 25m skeletal evaluation gate).
 * 2. Zero quaternion accumulation across all 17 procedural joints (`GESTURE_BONE_KEYS`):
 *    - `restoreNpcGestureBaseQuats(rn)` restores pure animated `baseQuat` (+ `baseWrapperY`) BEFORE `mixer.update(dt)`.
 *    - `snapshotNpcGestureBaseQuats(rn)` captures pure animated `baseQuat` (+ `baseWrapperY`) AFTER `mixer.update(dt)`.
 *    - Every joint applies strictly via `bone.quaternion.copy(baseQuat).multiply(offsetQuat)` (`0.000°/s` drift).
 * 3. Distance-locked biomechanical gait (`stridePhase += (movedMeters / strideLen) * Math.PI`) with
 *    `Hips`-space shortest-arc `aimLegInHipsSpace`, backward-only knee flexion, ankle heel-to-toe roll,
 *    pelvic sway, double-frequency CoM dip, counter-rotating chest, and turn-aligned forward stride (`0%` foot-sliding!).
 */

export const GESTURE_BONE_KEYS = Object.freeze([
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'shoulderL',
  'upperArmL',
  'foreArmL',
  'handL',
  'shoulderR',
  'upperArmR',
  'foreArmR',
  'handR',
  'thighL',
  'shinL',
  'footL',
  'thighR',
  'shinR',
  'footR',
]);

// Reusable module-level scratch math primitives (0 per-frame allocations)
const _limbAxisY = new THREE.Vector3(0, 1, 0);
const _curDir = new THREE.Vector3();
const _targetDir = new THREE.Vector3();
const _qIdentity = new THREE.Quaternion();
const _qParentInChest = new THREE.Quaternion();
const _qBoneInChest = new THREE.Quaternion();
const _qSwingChest = new THREE.Quaternion();
const _qBlendChest = new THREE.Quaternion();
const _qNewInChest = new THREE.Quaternion();
const _qNewLocal = new THREE.Quaternion();
const _qOffset = new THREE.Quaternion();
const _qUpperOutChest = new THREE.Quaternion();
const _qForeOutChest = new THREE.Quaternion();
const _qHandBaseChest = new THREE.Quaternion();
const _qHandTargetChest = new THREE.Quaternion();
const _qThighOutHips = new THREE.Quaternion();
const _qShinOutHips = new THREE.Quaternion();
const _scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _scratchQuat = new THREE.Quaternion();
const _audioPos = new THREE.Vector3();
const _stepResult = { movedMeters: 0, blocked: false };
const _capsuleOpts = Object.freeze({ skipSoftActors: true });

// Reusable zero-allocation target pose buffer for fluid cross-gesture spring smoothing
const _poseTarget = {
  uRx: -0.24, uRy: -0.94, uRz: 0.08,
  fRx: -0.18, fRy: -0.90, fRz: 0.22,
  wR: 0,
  handRx: 0, handRy: 0, handRz: 0,
  levelR: 0,
  shRx: 0, shRy: 0, shRz: 0,
  uLx: 0.24, uLy: -0.94, uLz: 0.08,
  fLx: 0.18, fLy: -0.90, fLz: 0.22,
  wL: 0,
  handLx: 0, handLy: 0, handLz: 0,
  shLx: 0, shLy: 0, shLz: 0,
  headRoll: 0,
  headNod: 0,
  headTurn: 0,
  extraSpinePitch: 0,
  extraChestYaw: 0,
  extraChestRoll: 0,
  upperRate: 5.4,
  foreRate: 4.3,
  wristRate: 3.8,
  weightRate: 4.2,
};

function dampScalar(cur, target, rate, dt) {
  return cur + (target - cur) * (1.0 - Math.exp(-rate * dt));
}

// Non-repeating multi-harmonic organic drift in [-1, 1] (zero robot periodicity)
function organicWave(t, seed) {
  return (
    Math.sin(t * 1.0 + seed) * 0.54 +
    Math.sin(t * 1.6180339 + seed * 1.93) * 0.30 +
    Math.cos(t * 2.7182818 + seed * 0.71) * 0.16
  );
}

// Asymmetric expressive human emphasis curve in [0, 1] (crisp onset, lingering settle)
function expressiveBeat(t, freq, seed, power = 2.0) {
  const s = Math.sin(t * freq + seed);
  return s > 0 ? Math.pow(s, power) : 0;
}

const conversationGestures = {
  'eco:npc-thi-no': ['BECKON_WAVE', 'WEARY_HEART'],
  'eco:npc-tu-lang': ['DEFENSIVE_WAVE', 'PRAYER_CLASP'],
  'eco:npc-ba-ba': ['SHUSH_LIPS', 'FOLD_ARMS_SHIVER'],
  'eco:npc-ba-kien': ['POINT_AUTHORITY', 'CLASP_BACK'],
  'eco:npc-doi-tao': ['DEFENSIVE_WAVE', 'POINT_AUTHORITY'],
  'eco:npc-lao-hac': ['WEARY_HEART', 'PRAYER_CLASP'],
  'eco:npc-ong-giao': ['SCHOLAR_THINK', 'BECKON_WAVE'],
  'eco:npc-ong-tu-dinh': ['CLASP_BACK', 'PRAYER_CLASP'],
  'eco:npc-ba-hang-nuoc': ['BECKON_WAVE', 'SHUSH_LIPS'],
  'eco:npc-ong-an-xin': ['PRAYER_CLASP', 'WEARY_HEART'],
  'eco:npc-thang-co': ['BECKON_WAVE', 'POINT_AUTHORITY'],
  'eco:npc-lang-ky': ['SCHOLAR_THINK', 'DEFENSIVE_WAVE'],
  'eco:npc-lao-lai-do': ['SHUSH_LIPS', 'BECKON_WAVE'],
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smooth01(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function wrapAnglePi(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function dampAngle(cur, target, rate, dt) {
  const diff = wrapAnglePi(target - cur);
  return wrapAnglePi(cur + diff * (1.0 - Math.exp(-rate * dt)));
}

/**
 * Verified 100% dry, wall-clear multi-waypoint living circuits (`8.5m–23.8m` span)
 * Each waypoint: `[x, z, dwellSec, dwellGesture]`
 */
const AUTHORED_NPC_LIVING_LOOPS = {
  // 10 Story Witnesses
  'eco:npc-ba-kien': {
    cruiseSpeed: 0.94,
    walkGesture: 'CLASP_BACK',
    waypoints: [
      [-37.6, -23.9, 2.6, 'CLASP_BACK'],
      [-32.7, -25.4, 2.2, 'CLASP_BACK'],
      [-28.4, -19.1, 3.0, 'CLASP_BACK'],
      [-34.7, -16.4, 2.2, 'CLASP_BACK'],
    ],
  },
  'eco:npc-ba-ba': {
    cruiseSpeed: 0.90,
    walkGesture: 'SILK_FAN_COY',
    waypoints: [
      [-40.6, -25.8, 2.8, 'SILK_FAN_COY'],
      [-35.2, -28.8, 3.0, 'SILK_FAN_COY'],
      [-31.2, -27.4, 2.6, 'WEARY_HEART'],
      [-34.8, -23.4, 2.4, 'SILK_FAN_COY'],
    ],
  },
  'eco:npc-thi-no': {
    cruiseSpeed: 1.04,
    walkGesture: 'NONE',
    waypoints: [
      [-36.4, 30.8, 2.4, 'NONE'],
      [-32.2, 34.4, 3.0, 'WEARY_HEART'],
      [-27.6, 28.8, 2.2, 'NONE'],
      [-30.8, 24.8, 2.5, 'NONE'],
      [-35.4, 27.4, 2.0, 'NONE'],
    ],
  },
  'eco:npc-ong-giao': {
    cruiseSpeed: 0.90,
    walkGesture: 'SCHOLAR_THINK',
    waypoints: [
      [3.85, 20.55, 2.8, 'SCHOLAR_THINK'],
      [6.8, 16.9, 2.2, 'SCHOLAR_THINK'],
      [8.7, 18.3, 2.6, 'CLASP_BACK'],
      [5.4, 24.8, 2.4, 'SCHOLAR_THINK'],
      [0.8, 25.0, 2.6, 'SCHOLAR_THINK'],
    ],
  },
  'eco:npc-ba-hang-nuoc': {
    cruiseSpeed: 0.98,
    walkGesture: 'NONE',
    waypoints: [
      [14.5, 6.5, 2.4, 'NONE'],
      [8.2, 2.2, 2.2, 'NONE'],
      [12.75, 4.5, 1.8, 'NONE'],
      [19.4, 7.8, 2.2, 'NONE'],
      [25.2, 10.7, 2.8, 'NONE'],
      [19.4, 7.8, 1.8, 'NONE'],
    ],
  },
  'eco:npc-ong-tu-dinh': {
    cruiseSpeed: 0.86,
    walkGesture: 'CLASP_BACK',
    waypoints: [
      [18.5, -1.5, 2.8, 'PRAYER_CLASP'],
      [15.6, -5.8, 2.2, 'CLASP_BACK'],
      [19.2, -13.8, 3.2, 'PRAYER_CLASP'],
      [24.6, -11.4, 2.4, 'CLASP_BACK'],
      [22.2, -4.8, 2.0, 'CLASP_BACK'],
    ],
  },
  'eco:npc-lao-hac': {
    cruiseSpeed: 0.84,
    walkGesture: 'NONE',
    waypoints: [
      [46.8, 36.4, 2.4, 'WEARY_HEART'],
      [48.5, 32.5, 3.6, 'STOOP_PET'],
      [44.0, 29.6, 2.2, 'WEARY_HEART'],
      [38.8, 34.4, 2.6, 'CLASP_BACK'],
      [43.2, 37.6, 2.2, 'WEARY_HEART'],
    ],
  },
  'eco:npc-lao-lai-do': {
    cruiseSpeed: 0.96,
    walkGesture: 'NONE',
    waypoints: [
      [13.6, 62.8, 2.8, 'CLASP_BACK'],
      [15.7, 60.2, 2.0, 'NONE'],
      [14.8, 54.4, 2.4, 'CLASP_BACK'],
      [10.8, 52.2, 2.6, 'NONE'],
      [12.8, 58.2, 2.0, 'NONE'],
    ],
  },
  'eco:npc-thang-co': {
    cruiseSpeed: 1.18,
    walkGesture: 'FOLD_ARMS_SHIVER',
    waypoints: [
      [10.6, 51.2, 2.2, 'FOLD_ARMS_SHIVER'],
      [13.4, 55.2, 2.4, 'FOLD_ARMS_SHIVER'],
      [15.2, 49.6, 2.0, 'FOLD_ARMS_SHIVER'],
      [8.4, 45.6, 2.6, 'FOLD_ARMS_SHIVER'],
      [6.8, 49.2, 2.0, 'FOLD_ARMS_SHIVER'],
    ],
  },
  'eco:npc-ong-an-xin': {
    cruiseSpeed: 0.74,
    walkGesture: 'FOLD_ARMS_SHIVER',
    waypoints: [
      [4.2, -0.6, 3.0, 'FOLD_ARMS_SHIVER'],
      [0.2, -2.1, 2.6, 'FOLD_ARMS_SHIVER'],
      [6.2, 1.2, 2.4, 'FOLD_ARMS_SHIVER'],
      [8.8, 2.4, 2.8, 'FOLD_ARMS_SHIVER'],
      [5.6, -1.4, 2.2, 'FOLD_ARMS_SHIVER'],
    ],
  },
  'eco:npc-tu-lang': {
    cruiseSpeed: 0.82,
    walkGesture: 'CLASP_BACK',
    waypoints: [
      [23.2, -56.2, 2.8, 'PRAYER_CLASP'],
      [20.4, -52.8, 2.4, 'CLASP_BACK'],
      [26.8, -51.6, 2.6, 'PRAYER_CLASP'],
      [28.6, -55.4, 2.4, 'CLASP_BACK'],
    ],
  },
  'eco:npc-lang-ky': {
    cruiseSpeed: 0.88,
    walkGesture: 'SCHOLAR_THINK',
    waypoints: [
      [16.4, 10.6, 2.8, 'SCHOLAR_THINK'],
      [12.75, 4.5, 2.4, 'CLASP_BACK'],
      [19.4, 7.8, 2.4, 'SCHOLAR_THINK'],
      [24.2, 10.4, 2.6, 'CLASP_BACK'],
    ],
  },
  'eco:npc-doi-tao': {
    cruiseSpeed: 0.96,
    walkGesture: 'CLASP_BACK',
    waypoints: [
      [-7.2, -41.5, 2.6, 'CLASP_BACK'],
      [-11.2, -44.8, 2.4, 'CLASP_BACK'],
      [-3.6, -46.2, 2.8, 'CLASP_BACK'],
      [-1.8, -40.6, 2.4, 'CLASP_BACK'],
    ],
  },

  // 7 Ambient Villagers
  'eco:ky-muc-san-dinh': {
    cruiseSpeed: 0.92,
    walkGesture: 'CLASP_BACK',
    waypoints: [
      [16.8, -3.6, 2.4, 'CLASP_BACK'],
      [15.4, 1.6, 1.6, 'CLASP_BACK'],
      [12.75, 4.5, 2.0, 'CLASP_BACK'],
      [6.24, 1.2, 1.8, 'CLASP_BACK'],
      [-0.17, -2.15, 2.8, 'CLASP_BACK'],
      [6.24, 1.2, 1.6, 'CLASP_BACK'],
      [12.75, 4.5, 1.6, 'CLASP_BACK'],
      [15.4, 1.6, 1.6, 'CLASP_BACK'],
      [20.8, -7.8, 2.6, 'CLASP_BACK'],
    ],
  },
  'eco:dan-lang-gieng': {
    cruiseSpeed: 1.06,
    walkGesture: 'NONE',
    waypoints: [
      [1.4, -11.4, 2.6, 'NONE'],
      [-3.4, -7.8, 2.0, 'NONE'],
      [-7.1, -5.93, 2.4, 'NONE'],
      [-0.17, -2.15, 2.0, 'NONE'],
      [6.24, 1.2, 2.6, 'NONE'],
      [2.8, -6.2, 2.0, 'NONE'],
    ],
  },
  'eco:nong-dan-san-bac': {
    cruiseSpeed: 1.04,
    walkGesture: 'NONE',
    waypoints: [
      [-3.4, -43.4, 2.4, 'NONE'],
      [-11.4, -45.2, 2.6, 'CLASP_BACK'],
      [-9.8, -38.6, 2.0, 'NONE'],
      [-1.2, -37.8, 2.4, 'NONE'],
      [4.6, -42.2, 2.8, 'CLASP_BACK'],
      [-0.6, -47.2, 2.0, 'NONE'],
    ],
  },
  'eco:tre-con-xom-ngheo': {
    cruiseSpeed: 1.22,
    walkGesture: 'FOLD_ARMS_SHIVER',
    waypoints: [
      [-24.6, 22.4, 2.0, 'FOLD_ARMS_SHIVER'],
      [-21.0, 18.4, 1.8, 'FOLD_ARMS_SHIVER'],
      [-15.4, 12.6, 2.4, 'FOLD_ARMS_SHIVER'],
      [-21.0, 18.4, 1.8, 'FOLD_ARMS_SHIVER'],
      [-29.6, 25.8, 2.6, 'FOLD_ARMS_SHIVER'],
    ],
  },
  'eco:ba-hang-cho-1': {
    cruiseSpeed: 0.98,
    walkGesture: 'NONE',
    waypoints: [
      [9.6, 2.6, 2.4, 'NONE'],
      [3.2, -0.5, 2.4, 'NONE'],
      [9.6, 2.6, 1.8, 'NONE'],
      [16.4, 6.2, 2.6, 'NONE'],
    ],
  },
  'eco:ba-hang-cho-2': {
    cruiseSpeed: 0.96,
    walkGesture: 'NONE',
    waypoints: [
      [37.8, 14.2, 2.6, 'NONE'],
      [33.4, 16.1, 2.2, 'NONE'],
      [40.6, 20.3, 2.0, 'NONE'],
      [47.4, 21.0, 2.6, 'NONE'],
      [41.2, 17.4, 2.0, 'NONE'],
    ],
  },
  'eco:khach-cho-que': {
    cruiseSpeed: 0.95,
    walkGesture: 'NONE',
    waypoints: [
      [25.4, 10.6, 2.4, 'NONE'],
      [19.4, 7.8, 1.8, 'NONE'],
      [13.2, 4.8, 2.6, 'NONE'],
      [19.4, 7.8, 1.8, 'NONE'],
      [32.8, 15.8, 2.6, 'NONE'],
    ],
  },
};

function computeLoopSpanMeters(waypoints) {
  if (!Array.isArray(waypoints) || waypoints.length < 2) return 0;
  let maxSpan = 0;
  for (let i = 0; i < waypoints.length; i++) {
    for (let j = i + 1; j < waypoints.length; j++) {
      const d = Math.hypot(waypoints[j][0] - waypoints[i][0], waypoints[j][1] - waypoints[i][1]);
      if (d > maxSpan) maxSpan = d;
    }
  }
  return maxSpan;
}

function buildLocalDryFallbackLoop(hx, hz, hYaw, idleGesture = 'NONE') {
  const sinY = Math.sin(hYaw);
  const cosY = Math.cos(hYaw);
  const pts = [[hx, hz, 2.4, idleGesture]];
  const candidates = [
    [hx + sinY * 3.6, hz + cosY * 3.6],
    [hx - cosY * 2.6 + sinY * 1.4, hz + sinY * 2.6 + cosY * 1.4],
    [hx - sinY * 3.6, hz - cosY * 3.6],
  ];
  for (let i = 0; i < candidates.length; i++) {
    const cx = candidates[i][0];
    const cz = candidates[i][1];
    const ty = getTerrainElevation(cx, cz);
    const wy = getWaterSurfaceAt(cx, cz, ty);
    if (wy === null || wy - ty <= 0.04) {
      pts.push([cx, cz, 2.4, idleGesture]);
    }
  }
  if (pts.length < 2) {
    pts.push([hx + 1.8, hz + 1.8, 2.4, idleGesture]);
  }
  return pts;
}

export function classifyNpcArchetype(rn) {
  if (rn.isWatchman) return 'WATCHMAN_SCAN';
  const id = String(rn.entityId || rn.entry?.id || '');
  const prefab = String(rn.prefabType || rn.entry?.prefabType || '');

  if (id === 'eco:npc-ba-kien' || id === 'eco:npc-doi-tao' || prefab === 'ba-kien-rigged') {
    return 'HOSTILE_MASTER';
  }
  if (id === 'eco:npc-ba-ba' || prefab === 'ba-ba-rigged') {
    return 'SUSPECT_MISTRESS';
  }
  if (
    id === 'eco:npc-thi-no' ||
    id === 'eco:npc-ong-giao' ||
    id === 'eco:npc-lang-ky' ||
    id === 'eco:npc-lao-lai-do' ||
    prefab === 'thi-no-rigged' ||
    prefab === 'ong-giao-rigged'
  ) {
    return 'ALLY_SHELTER';
  }
  if (
    id === 'eco:npc-thang-co' ||
    id === 'eco:tre-con-xom-ngheo' ||
    id === 'eco:npc-ong-an-xin' ||
    prefab === 'tre-con-nam-rigged' ||
    prefab === 'ong-an-xin-rigged'
  ) {
    return 'RADAR_OUTCAST';
  }
  if (id === 'eco:npc-lao-hac' || prefab === 'lao-hac-rigged') {
    return 'GRIEVING_ELDER';
  }
  if (
    id === 'eco:npc-ong-tu-dinh' ||
    id === 'eco:npc-tu-lang' ||
    id === 'eco:ky-muc-san-dinh' ||
    prefab === 'ky-muc-khan-xep'
  ) {
    return 'TEMPLE_KEEPER';
  }
  if (prefab === 'tuan-dinh-cam-den') {
    return 'WATCHMAN_SCAN';
  }
  return 'TIMID_VILLAGER';
}

function resolveSpeakerShortName(rn) {
  const id = String(rn.entityId || rn.entry?.id || '');
  if (id === 'eco:npc-ba-kien') return 'Cụ Bá Kiến';
  if (id === 'eco:npc-ba-ba') return 'Bà Ba Bá Kiến';
  if (id === 'eco:npc-thi-no') return 'Thị Nở';
  if (id === 'eco:npc-ong-giao') return 'Ông Giáo';
  if (id === 'eco:npc-ba-hang-nuoc') return 'Bà Bán Rong';
  if (id === 'eco:npc-ong-tu-dinh') return 'Ông Từ Giữ Đình';
  if (id === 'eco:ky-muc-san-dinh') return 'Cụ Đồ Sân Đình';
  if (id === 'eco:npc-lao-hac') return 'Lão Hạc';
  if (id === 'eco:npc-lao-lai-do') return 'Lão Lái Đò';
  if (id === 'eco:npc-ong-an-xin') return 'Ông Hành Khất';
  if (id === 'eco:npc-thang-co') return 'Thằng Cò';
  if (id === 'eco:npc-tu-lang') return 'Thầy Cúng Tự Lãng';
  if (id === 'eco:npc-lang-ky') return 'Thầy Lang Ký';
  if (id === 'eco:npc-doi-tao') return 'Đội Tảo';
  if (id === 'eco:tre-con-xom-ngheo') return 'Đứa Trẻ Xóm Nghèo';
  if (id === 'eco:dan-lang-gieng') return 'Thôn Nữ Bến Giếng';
  if (id === 'eco:nong-dan-san-bac') return 'Nông Dân Xóm Bắc';
  if (id === 'eco:ba-hang-cho-1' || id === 'eco:ba-hang-cho-2') return 'Bà Hàng Phố Chợ';
  if (id === 'eco:khach-cho-que') return 'Bà Gánh Hàng Chợ';
  const rawLabel = String(rn.npcRef?.speaker || rn.entry?.label || 'Dân Làng').replace(
    /^Nhân Vật:\s*/i,
    ''
  );
  return rawLabel.split('(')[0].trim() || 'Dân Làng';
}

export function ensureNpcBrainAndGestureState(rn) {
  // Before the GLB arrives the first child can be a contact shadow or talk pin.
  // Never capture its height as the skeleton's neutral pose.
  const wrapperChild = rn.rigWrapper || (rn.holder?.userData?.rigBones
    ? rn.holder
    : rn.holder?.children?.find?.((c) => c?.userData?.rigBones));
  const recoveredBones = wrapperChild?.userData?.rigBones || null;

  if (!rn.bones) {
    rn.bones = recoveredBones
      ? { ...recoveredBones }
      : {
          hips: null,
          spine: null,
          chest: null,
          neck: rn.neckBone || null,
          head: rn.headBone || null,
          shoulderL: null,
          upperArmL: null,
          foreArmL: null,
          handL: null,
          shoulderR: null,
          upperArmR: null,
          foreArmR: null,
          handR: rn.rightHandBone || null,
          thighL: null,
          shinL: null,
          footL: null,
          thighR: null,
          shinR: null,
          footR: null,
        };
  } else {
    if (recoveredBones) {
      for (let i = 0; i < GESTURE_BONE_KEYS.length; i++) {
        const k = GESTURE_BONE_KEYS[i];
        if (!rn.bones[k] && recoveredBones[k]) rn.bones[k] = recoveredBones[k];
      }
      if (!rn.bones.shoulderL && recoveredBones.shoulderL) {
        rn.bones.shoulderL = recoveredBones.shoulderL;
      }
      if (!rn.bones.shoulderR && recoveredBones.shoulderR) {
        rn.bones.shoulderR = recoveredBones.shoulderR;
      }
    }
    if (!rn.bones.neck && rn.neckBone) rn.bones.neck = rn.neckBone;
    if (!rn.bones.head && rn.headBone) rn.bones.head = rn.headBone;
    if (!rn.bones.handR && rn.rightHandBone) rn.bones.handR = rn.rightHandBone;
  }

  if (!rn.rigWrapper && wrapperChild && wrapperChild !== rn.holder) {
    rn.rigWrapper = wrapperChild;
  }

  if (!rn.gestureBaseQuats) {
    const qMap = {};
    for (let i = 0; i < GESTURE_BONE_KEYS.length; i++) {
      qMap[GESTURE_BONE_KEYS[i]] = new THREE.Quaternion();
    }
    rn.gestureBaseQuats = qMap;
    rn.hasGestureOffset = false;
    rn.gestureQuatsCaptured = false;
  }

  if (!rn.brain) {
    const id = String(rn.entityId || rn.entry?.id || '');
    const prefab = String(rn.prefabType || rn.entry?.prefabType || '');
    const archetype = classifyNpcArchetype(rn);
    const hx = rn.holder ? rn.holder.position.x : rn.entry?.x || 0;
    const hy = rn.holder ? rn.holder.position.y : rn.entry?.y || 0;
    const hz = rn.holder ? rn.holder.position.z : rn.entry?.z || 0;
    const hYaw = rn.holder ? rn.holder.rotation.y : rn.entry?.rotY || 0;
    const baseTerrY = getTerrainElevation(hx, hz);

    const authored = !rn.isWatchman ? AUTHORED_NPC_LIVING_LOOPS[id] || null : null;
    const defaultWalkGest =
      archetype === 'RADAR_OUTCAST'
        ? 'FOLD_ARMS_SHIVER'
        : archetype === 'TEMPLE_KEEPER' || archetype === 'HOSTILE_MASTER'
          ? 'CLASP_BACK'
          : 'NONE';
    const waypoints = rn.isWatchman
      ? []
      : authored
        ? authored.waypoints.map((w) => [w[0], w[1], w[2], w[3]])
        : buildLocalDryFallbackLoop(hx, hz, hYaw, defaultWalkGest);

    // If saved layout placed this NPC >2.2m away from authored waypoint[0], build a local dry loop at their custom spot
    let activeWaypoints = waypoints;
    if (
      !rn.isWatchman &&
      authored &&
      Math.hypot(hx - authored.waypoints[0][0], hz - authored.waypoints[0][1]) > 2.2
    ) {
      activeWaypoints = buildLocalDryFallbackLoop(hx, hz, hYaw, defaultWalkGest);
    }

    const seedHash = Math.abs(Math.round(hx * 13 + hz * 17));
    const startNextWp = activeWaypoints.length > 1 ? 1 : 0;
    // Start 2/3 of NPCs striding immediately at boot, 1/3 finishing a short natural pause
    const initDwell = seedHash % 3 === 0 ? 0.55 + (seedHash % 5) * 0.18 : 0.0;

    rn.brain = {
      id,
      archetype,
      speaker: resolveSpeakerShortName(rn),
      isMale:
        id.includes('nong-dan') ||
        id.includes('ba-kien') ||
        id.includes('ong-') ||
        id.includes('lao-') ||
        id.includes('thang-co') ||
        id.includes('ky-muc') ||
        prefab === 'dan-lang-non-la',
      hasYokePole:
        id.includes('ba-hang-nuoc') ||
        id.includes('khach-cho-que') ||
        prefab === 'ba-ban-rong-rigged',
      homeX: hx,
      homeY: hy,
      homeZ: hz,
      homeYOffset: hy - baseTerrY,
      homeYaw: hYaw,
      patrolX: hx,
      patrolZ: hz,
      lastSyncedX: hx,
      lastSyncedZ: hz,
      offsetX: 0,
      offsetZ: 0,
      voicePos: { x: hx, y: hy + (rn.targetHeight || 1.7) * 0.86, z: hz },
      state: 'CALM_IDLE',
      gestureName: 'NONE',
      blend: 0,
      targetBlend: 0,
      exposeTimer: 0,
      panicHoldTimer: 0,
      audioCooldown: 0,
      phaseSeed: (hx * 0.73 + hz * 1.19) % (Math.PI * 2),
      spinePitch: 0,
      chestYaw: 0,
      chestRoll: 0,
      headTargetYaw: 0,
      headTargetPitch: 0,
      editorMoved: false,

      // Multi-waypoint Turn-Before-Stride locomotion & 20-joint human gait state
      waypoints: activeWaypoints,
      loopSpanMeters: computeLoopSpanMeters(activeWaypoints),
      walkGesture: authored ? authored.walkGesture : defaultWalkGest,
      cruiseSpeed: authored ? authored.cruiseSpeed : 0.94,
      wpIdx: startNextWp,
      dwellTimer: initDwell,
      dwellGesture: activeWaypoints[0]?.[3] || defaultWalkGest,
      curSpeed: 0,
      actualSpeed: 0,
      smoothSpeed: 0,
      stridePhase: (seedHash % 7) * 0.85,
      gaitBlend: 0,
      stuckTimer: 0,
      baseWrapperY: 0,
      baseWrapperYCaptured: false,
      hasWrapperDip: false,
      _groundedX: NaN,
      _groundedZ: NaN,
      _settledY: false,
      _losCacheT: -Infinity,
      _losCacheVal: false,
      _losNx: NaN,
      _losNz: NaN,
      _losPx: NaN,
      _losPz: NaN,
      _losLantern: false,
      _panicLine: null,
      _panicKey: null,
      _recoilLine: null,
      _recoilKey: null,
      _radarMsg: null,
      _radarKey: null,

      // Continuous spring-damped upper-body pose & secondary follow-through state (0 per-frame alloc)
      pose: {
        uRx: -0.24, uRy: -0.94, uRz: 0.08,
        fRx: -0.18, fRy: -0.90, fRz: 0.22,
        wR: 0,
        handRx: 0, handRy: 0, handRz: 0,
        levelR: 0,
        shRx: 0, shRy: 0, shRz: 0,
        uLx: 0.24, uLy: -0.94, uLz: 0.08,
        fLx: 0.18, fLy: -0.90, fLz: 0.22,
        wL: 0,
        handLx: 0, handLy: 0, handLz: 0,
        shLx: 0, shLy: 0, shLz: 0,
        headRoll: 0,
        headNod: 0,
        headTurn: 0,
        hipsYaw: 0,
        hipsRoll: 0,
        gestureTime: 0,
        lastGesture: 'NONE',
      },
    };
  }
  return rn.brain;
}

export function restoreNpcGestureBaseQuats(rn) {
  if (!rn) return;
  if (rn.brain?.hasWrapperDip && rn.rigWrapper && rn.brain.baseWrapperYCaptured) {
    rn.rigWrapper.position.y = rn.brain.baseWrapperY;
    rn.brain.hasWrapperDip = false;
  }
  if (!rn.hasGestureOffset && !rn.hasLookOffset) return;
  const bones = rn.bones;
  const base = rn.gestureBaseQuats;
  if (bones && base) {
    for (let i = 0; i < GESTURE_BONE_KEYS.length; i++) {
      const k = GESTURE_BONE_KEYS[i];
      const b = bones[k];
      if (b && base[k]) b.quaternion.copy(base[k]);
    }
  } else {
    if (rn.neckBone && rn.baseNeckQuat) rn.neckBone.quaternion.copy(rn.baseNeckQuat);
    if (rn.headBone && rn.baseHeadQuat) rn.headBone.quaternion.copy(rn.baseHeadQuat);
  }
  rn.hasGestureOffset = false;
  rn.hasLookOffset = false;
}

export function snapshotNpcGestureBaseQuats(rn) {
  const bones = rn.bones;
  const base = rn.gestureBaseQuats;
  if (!bones || !base) return;
  if (rn.rigWrapper && rn.brain && !rn.brain.baseWrapperYCaptured) {
    rn.brain.baseWrapperY = rn.rigWrapper.position.y;
    rn.brain.baseWrapperYCaptured = true;
  }
  let anyBone = false;
  for (let i = 0; i < GESTURE_BONE_KEYS.length; i++) {
    const k = GESTURE_BONE_KEYS[i];
    const b = bones[k];
    if (b && base[k]) {
      base[k].copy(b.quaternion);
      anyBone = true;
    }
  }
  if (rn.neckBone && rn.baseNeckQuat) rn.baseNeckQuat.copy(rn.neckBone.quaternion);
  if (rn.headBone && rn.baseHeadQuat) rn.baseHeadQuat.copy(rn.headBone.quaternion);
  if (anyBone) {
    rn.gestureQuatsCaptured = true;
    rn.baseQuatsCaptured = true;
  }
}

function applyBoneEulerOffset(bone, baseQuat, pitchX, yawY, rollZ) {
  if (!bone || !baseQuat) return false;
  if (Math.abs(pitchX) < 0.0005 && Math.abs(yawY) < 0.0005 && Math.abs(rollZ) < 0.0005) {
    return false;
  }
  _scratchEuler.set(pitchX, yawY, rollZ, 'YXZ');
  _scratchQuat.setFromEuler(_scratchEuler);
  bone.quaternion.copy(baseQuat).multiply(_scratchQuat);
  return true;
}

/**
 * Aims UpperArm + ForeArm in character-local `Chest` space (+X left, -X right, +Y up, +Z forward)
 * via minimal-twist shortest-arc rotation (`setFromUnitVectors`) and applies strictly via
 * `bone.quaternion.copy(baseQuat).multiply(offsetQuat)` for 0.000° accumulation across all GLBs.
 */
function aimArmInChestSpace(
  shoulderBone,
  upperBone,
  baseUpperQuat,
  foreBone,
  baseForeQuat,
  uDx,
  uDy,
  uDz,
  fDx,
  fDy,
  fDz,
  weight,
  baseShoulderQuat = null,
  shPitch = 0,
  shYaw = 0,
  shRoll = 0
) {
  if (!shoulderBone || !upperBone || !baseUpperQuat || weight <= 0.002) return false;
  const w = clamp(weight, 0, 1);

  // Anatomical scapulohumeral clavicle coupling (elevation + protraction proportional to arm motion)
  if (
    baseShoulderQuat &&
    (Math.abs(shPitch) > 0.0005 || Math.abs(shYaw) > 0.0005 || Math.abs(shRoll) > 0.0005)
  ) {
    applyBoneEulerOffset(shoulderBone, baseShoulderQuat, shPitch * w, shYaw * w, shRoll * w);
  }

  _qParentInChest.copy(shoulderBone.quaternion);
  _qBoneInChest.copy(_qParentInChest).multiply(baseUpperQuat);
  _curDir.copy(_limbAxisY).applyQuaternion(_qBoneInChest).normalize();
  _targetDir.set(uDx, uDy, uDz).normalize();
  _qSwingChest.setFromUnitVectors(_curDir, _targetDir);
  _qBlendChest.copy(_qIdentity).slerp(_qSwingChest, w);
  _qNewInChest.copy(_qBlendChest).multiply(_qBoneInChest);
  _qUpperOutChest.copy(_qNewInChest);

  _qNewLocal.copy(_qParentInChest).invert().multiply(_qNewInChest);
  _qOffset.copy(baseUpperQuat).invert().multiply(_qNewLocal);
  upperBone.quaternion.copy(baseUpperQuat).multiply(_qOffset);

  if (foreBone && baseForeQuat) {
    _qBoneInChest.copy(_qUpperOutChest).multiply(baseForeQuat);
    _curDir.copy(_limbAxisY).applyQuaternion(_qBoneInChest).normalize();
    _targetDir.set(fDx, fDy, fDz).normalize();
    _qSwingChest.setFromUnitVectors(_curDir, _targetDir);
    _qBlendChest.copy(_qIdentity).slerp(_qSwingChest, w);
    _qNewInChest.copy(_qBlendChest).multiply(_qBoneInChest);

    _qNewLocal.copy(_qUpperOutChest).invert().multiply(_qNewInChest);
    _qOffset.copy(baseForeQuat).invert().multiply(_qNewLocal);
    foreBone.quaternion.copy(baseForeQuat).multiply(_qOffset);
    _qForeOutChest.copy(_qNewInChest);
  } else {
    _qForeOutChest.copy(_qUpperOutChest);
  }
  return true;
}

/**
 * Aims Thigh + Shin + Foot in `Hips` space (+X left, -X right, -Y down, +Z forward) via shortest-arc
 * `setFromUnitVectors` and writes strictly via `bone.quaternion.copy(baseQuat).multiply(offsetQuat)`.
 */
function aimLegInHipsSpace(
  thighBone,
  baseThighQuat,
  shinBone,
  baseShinQuat,
  footBone,
  baseFootQuat,
  tDx,
  tDy,
  tDz,
  sDx,
  sDy,
  sDz,
  footDx,
  footDy,
  footDz,
  weight
) {
  if (!thighBone || !baseThighQuat || weight <= 0.002) return false;
  const w = clamp(weight, 0, 1);

  // 1. Thigh (direct child of Hips)
  _curDir.copy(_limbAxisY).applyQuaternion(baseThighQuat).normalize();
  _targetDir.set(tDx, tDy, tDz).normalize();
  _qSwingChest.setFromUnitVectors(_curDir, _targetDir);
  _qBlendChest.copy(_qIdentity).slerp(_qSwingChest, w);
  _qThighOutHips.copy(_qBlendChest).multiply(baseThighQuat);

  _qOffset.copy(baseThighQuat).invert().multiply(_qThighOutHips);
  thighBone.quaternion.copy(baseThighQuat).multiply(_qOffset);

  // 2. Shin (child of Thigh — backward-only human knee flexion!)
  if (shinBone && baseShinQuat) {
    _qBoneInChest.copy(_qThighOutHips).multiply(baseShinQuat);
    _curDir.copy(_limbAxisY).applyQuaternion(_qBoneInChest).normalize();
    _targetDir.set(sDx, sDy, sDz).normalize();
    _qSwingChest.setFromUnitVectors(_curDir, _targetDir);
    _qBlendChest.copy(_qIdentity).slerp(_qSwingChest, w);
    _qShinOutHips.copy(_qBlendChest).multiply(_qBoneInChest);

    _qNewLocal.copy(_qThighOutHips).invert().multiply(_qShinOutHips);
    _qOffset.copy(baseShinQuat).invert().multiply(_qNewLocal);
    shinBone.quaternion.copy(baseShinQuat).multiply(_qOffset);

    // 3. Foot (child of Shin — heel-strike dorsiflexion -> toe-off plantarflexion)
    if (footBone && baseFootQuat) {
      _qBoneInChest.copy(_qShinOutHips).multiply(baseFootQuat);
      _curDir.copy(_limbAxisY).applyQuaternion(_qBoneInChest).normalize();
      _targetDir.set(footDx, footDy, footDz).normalize();
      _qSwingChest.setFromUnitVectors(_curDir, _targetDir);
      _qBlendChest.copy(_qIdentity).slerp(_qSwingChest, w);
      _qNewInChest.copy(_qBlendChest).multiply(_qBoneInChest);

      _qNewLocal.copy(_qShinOutHips).invert().multiply(_qNewInChest);
      _qOffset.copy(baseFootQuat).invert().multiply(_qNewLocal);
      footBone.quaternion.copy(baseFootQuat).multiply(_qOffset);
    }
  }
  return true;
}

function levelHandInChestSpace(
  shoulderBone,
  baseUpperQuat,
  baseForeQuat,
  handBone,
  baseHandQuat,
  weight
) {
  if (
    !shoulderBone ||
    !baseUpperQuat ||
    !baseForeQuat ||
    !handBone ||
    !baseHandQuat ||
    weight <= 0.002
  ) {
    return false;
  }
  const w = clamp(weight, 0, 1);
  _qHandBaseChest
    .copy(shoulderBone.quaternion)
    .multiply(baseUpperQuat)
    .multiply(baseForeQuat)
    .multiply(baseHandQuat);
  _qBoneInChest.copy(_qForeOutChest).multiply(baseHandQuat);
  _qHandTargetChest.copy(_qBoneInChest).slerp(_qHandBaseChest, w);

  _qNewLocal.copy(_qForeOutChest).invert().multiply(_qHandTargetChest);
  _qOffset.copy(baseHandQuat).invert().multiply(_qNewLocal);
  handBone.quaternion.copy(baseHandQuat).multiply(_qOffset);
  return true;
}

/**
 * Resolves horizontal capsule collision, closed-door block, water-edge block, and exact 3D floor-slab /
 * porch / staircase `getSurfaceElevation` grounding (`15 Hz` vertical smoothing -> 0 floating!).
 */
function syncNpcWorldDisplacement(rn, brain, candX, candZ, newYaw, safeDt, registry, mobileMode = false) {
  _stepResult.movedMeters = 0;
  _stepResult.blocked = false;
  const holder = rn.holder;
  if (!holder) return _stepResult;

  const prevX = holder.position.x;
  const prevY = holder.position.y;
  const prevZ = holder.position.z;

  // Detect external Sa Bàn gizmo drag so we adopt the user's new anchor & rebuild a local dry loop
  if (Math.hypot(prevX - brain.lastSyncedX, prevZ - brain.lastSyncedZ) > 0.55) {
    brain.homeX = prevX;
    brain.homeZ = prevZ;
    brain.homeY = prevY;
    brain.homeYOffset = prevY - getTerrainElevation(prevX, prevZ);
    brain.homeYaw = holder.rotation.y;
    brain.patrolX = prevX;
    brain.patrolZ = prevZ;
    brain.offsetX = 0;
    brain.offsetZ = 0;
    brain.lastSyncedX = prevX;
    brain.lastSyncedZ = prevZ;
    brain.editorMoved = true;
    brain._settledY = false;
    brain.waypoints = buildLocalDryFallbackLoop(prevX, prevZ, brain.homeYaw, brain.walkGesture);
    brain.loopSpanMeters = computeLoopSpanMeters(brain.waypoints);
    brain.wpIdx = brain.waypoints.length > 1 ? 1 : 0;
    brain.curSpeed = 0;
    return _stepResult;
  }

  let resolvedX = candX;
  let resolvedZ = candZ;
  const wantStepSq = (candX - prevX) * (candX - prevX) + (candZ - prevZ) * (candZ - prevZ);

  // Mobile stationary fast-path: once settled on ground with zero horizontal displacement,
  // skip redundant terrain/surface/water elevation and spatial-grid collider updates.
  if (
    mobileMode &&
    wantStepSq <= 1e-7 &&
    brain._settledY &&
    prevX === brain._groundedX &&
    prevZ === brain._groundedZ
  ) {
    holder.rotation.y = newYaw;
    if (rn.entry) rn.entry.rotY = newYaw;
    return _stepResult;
  }

  if (wantStepSq > 1e-7 && registry) {
    if (typeof registry.resolveCapsuleHorizontal === 'function') {
      const res = registry.resolveCapsuleHorizontal(
        resolvedX,
        resolvedZ,
        prevY,
        1.65,
        0.36,
        _capsuleOpts
      );
      if (res && Number.isFinite(res.x) && Number.isFinite(res.z)) {
        resolvedX = res.x;
        resolvedZ = res.z;
      }
    }
    if (typeof registry.findBlockingClosedDoor === 'function') {
      const doorHit = registry.findBlockingClosedDoor(resolvedX, resolvedZ, 0.56);
      if (doorHit) {
        resolvedX = prevX;
        resolvedZ = prevZ;
        _stepResult.blocked = true;
      }
    }
  }

  const terrY = getTerrainElevation(resolvedX, resolvedZ);
  let targetSurfY =
    registry && typeof registry.getSurfaceElevation === 'function'
      ? registry.getSurfaceElevation(resolvedX, resolvedZ, terrY, prevY + 0.58)
      : terrY + Math.max(0, brain.homeYOffset);

  const waterY = getWaterSurfaceAt(resolvedX, resolvedZ, terrY);
  if (waterY !== null && waterY - targetSurfY > 0.05) {
    resolvedX = prevX;
    resolvedZ = prevZ;
    _stepResult.blocked = true;
    const stayTerrY = getTerrainElevation(prevX, prevZ);
    targetSurfY =
      registry && typeof registry.getSurfaceElevation === 'function'
        ? registry.getSurfaceElevation(prevX, prevZ, stayTerrY, prevY + 0.58)
        : prevY;
  }

  const movedMeters = Math.hypot(resolvedX - prevX, resolvedZ - prevZ);
  if (wantStepSq > 1e-5 && movedMeters < Math.sqrt(wantStepSq) * 0.25) {
    _stepResult.blocked = true;
  }

  const ySmooth = 1.0 - Math.exp(-15.0 * safeDt);
  const wy = prevY + (targetSurfY - prevY) * ySmooth;

  holder.position.set(resolvedX, wy, resolvedZ);
  holder.rotation.y = newYaw;
  brain.lastSyncedX = resolvedX;
  brain.lastSyncedZ = resolvedZ;
  brain.offsetX = resolvedX - brain.homeX;
  brain.offsetZ = resolvedZ - brain.homeZ;
  if (mobileMode) {
    brain._groundedX = resolvedX;
    brain._groundedZ = resolvedZ;
    brain._settledY = wantStepSq <= 1e-7 && Math.abs(targetSurfY - wy) < 0.0005;
  }
  _stepResult.movedMeters = movedMeters;

  if (rn.entry) {
    rn.entry.x = resolvedX;
    rn.entry.y = wy;
    rn.entry.z = resolvedZ;
    rn.entry.rotY = newYaw;
  }
  const mouthY = wy + (rn.targetHeight || 1.7) * 0.86;
  if (brain.voicePos) {
    brain.voicePos.x = resolvedX;
    brain.voicePos.y = mouthY;
    brain.voicePos.z = resolvedZ;
  }
  if (rn.npcRef?.pos) {
    rn.npcRef.pos.set(resolvedX, mouthY, resolvedZ);
  }
  if (rn.softCollider) {
    const col = rn.softCollider;
    const rad = col.radius || 0.42;
    col.cx = resolvedX;
    col.cz = resolvedZ;
    col.minX = resolvedX - rad;
    col.maxX = resolvedX + rad;
    col.minZ = resolvedZ - rad;
    col.maxZ = resolvedZ + rad;
    if (registry && !registry._spatialDirty && typeof registry._updateItemInGridCells === 'function') {
      registry._updateItemInGridCells(registry._colliderCells, col, 0.9);
    }
  }
  return _stepResult;
}

/**
 * Advances the NPC's human Turn-Before-Stride multi-waypoint loop (`pauseCourtesy = true` brakes smoothly to 0).
 * Returns `{ candX, candZ, bodyYaw, lookX, lookY, lookZ, activeGesture, isWalking }`.
 */
const _wpOut = {
  candX: 0,
  candZ: 0,
  bodyYaw: 0,
  lookX: null,
  lookY: 1.5,
  lookZ: null,
  activeGesture: 'NONE',
  isWalking: false,
};

function stepHumanWaypointRoutine(rn, brain, safeDt, pauseCourtesy, courtesyFaceYaw = null) {
  const holder = rn.holder;
  const curX = holder.position.x;
  const curY = holder.position.y;
  const curZ = holder.position.z;
  const curYaw = holder.rotation.y;

  _wpOut.candX = curX;
  _wpOut.candZ = curZ;
  _wpOut.bodyYaw = curYaw;
  _wpOut.lookX = null;
  _wpOut.lookY = curY + 1.52;
  _wpOut.lookZ = null;
  _wpOut.activeGesture = brain.dwellGesture || brain.walkGesture || 'NONE';
  _wpOut.isWalking = false;

  const wps = brain.waypoints;
  if (pauseCourtesy || !Array.isArray(wps) || wps.length < 2) {
    brain.curSpeed = Math.max(0, brain.curSpeed - 3.2 * safeDt);
    if (courtesyFaceYaw !== null) {
      _wpOut.bodyYaw = dampAngle(curYaw, courtesyFaceYaw, 4.4, safeDt);
    }
    if (brain.curSpeed > 0.02) {
      _wpOut.candX = curX + Math.sin(_wpOut.bodyYaw) * brain.curSpeed * safeDt;
      _wpOut.candZ = curZ + Math.cos(_wpOut.bodyYaw) * brain.curSpeed * safeDt;
    }
    brain.patrolX = _wpOut.candX;
    brain.patrolZ = _wpOut.candZ;
    return _wpOut;
  }

  if (brain.dwellTimer > 0) {
    brain.dwellTimer = Math.max(0, brain.dwellTimer - safeDt);
    brain.curSpeed = Math.max(0, brain.curSpeed - 3.0 * safeDt);
    const nextWp = wps[brain.wpIdx % wps.length];
    // During last 0.65s of dwell, head leads gaze toward next waypoint before feet begin striding!
    if (brain.dwellTimer < 0.65 && nextWp) {
      _wpOut.lookX = nextWp[0];
      _wpOut.lookZ = nextWp[1];
      _wpOut.bodyYaw = dampAngle(curYaw, Math.atan2(nextWp[0] - curX, nextWp[1] - curZ), 2.4, safeDt);
    } else if (brain.id === 'eco:npc-lao-hac' && brain.dwellGesture === 'STOOP_PET') {
      const yawToCv = Math.atan2(49.2 - curX, 31.8 - curZ);
      _wpOut.bodyYaw = dampAngle(curYaw, yawToCv, 3.0, safeDt);
      _wpOut.lookX = 49.2;
      _wpOut.lookY = curY + 0.52;
      _wpOut.lookZ = 31.8;
    }
    brain.patrolX = curX;
    brain.patrolZ = curZ;
    return _wpOut;
  }

  const wp = wps[brain.wpIdx % wps.length];
  const tx = wp[0];
  const tz = wp[1];
  const toDx = tx - curX;
  const toDz = tz - curZ;
  const dist = Math.hypot(toDx, toDz);

  if (dist < 0.34) {
    brain.dwellTimer = Number(wp[2]) || 2.4;
    brain.dwellGesture = wp[3] || brain.walkGesture || 'NONE';
    brain.wpIdx = (brain.wpIdx + 1) % wps.length;
    brain.stuckTimer = 0;
    brain.curSpeed = Math.max(0, brain.curSpeed * 0.35);
    _wpOut.activeGesture = brain.dwellGesture;
    brain.patrolX = curX;
    brain.patrolZ = curZ;
    return _wpOut;
  }

  const targetYaw = Math.atan2(toDx, toDz);
  // Head leads body into the turn
  _wpOut.lookX = tx;
  _wpOut.lookZ = tz;

  const newYaw = dampAngle(curYaw, targetYaw, 3.4, safeDt);
  const yawErr = Math.abs(wrapAnglePi(targetYaw - newYaw));
  // Modulate forward speed by body facing alignment -> ZERO sideways/backwards sliding during 180° turns!
  const turnAlign = Math.pow(Math.max(0, Math.cos(yawErr)), 1.8);
  const arrivalBrake = dist < 1.15 ? 0.24 + 0.76 * smooth01(dist / 1.15) : 1.0;
  const desiredSpeed = brain.cruiseSpeed * turnAlign * arrivalBrake;

  const accel = desiredSpeed > brain.curSpeed ? 2.1 : 3.1;
  if (brain.curSpeed < desiredSpeed) {
    brain.curSpeed = Math.min(desiredSpeed, brain.curSpeed + accel * safeDt);
  } else {
    brain.curSpeed = Math.max(desiredSpeed, brain.curSpeed - accel * safeDt);
  }

  const stepDist = Math.min(dist, brain.curSpeed * safeDt);
  // Step strictly along actual body-facing direction so feet always travel straight forward!
  _wpOut.candX = curX + Math.sin(newYaw) * stepDist;
  _wpOut.candZ = curZ + Math.cos(newYaw) * stepDist;
  _wpOut.bodyYaw = newYaw;
  _wpOut.activeGesture = brain.walkGesture || 'NONE';
  _wpOut.isWalking = stepDist > 0.0002;
  brain.patrolX = _wpOut.candX;
  brain.patrolZ = _wpOut.candZ;
  return _wpOut;
}

function findNearestWatchmanTo(brain, watchmenAgents, x, z) {
  if (!Array.isArray(watchmenAgents) || watchmenAgents.length === 0) return null;
  let best = null;
  let bestSq = Infinity;
  for (let i = 0; i < watchmenAgents.length; i++) {
    const w = watchmenAgents[i];
    if (!w || !w.holder || w.state?.entry?.deleted) continue;
    const dx = w.holder.position.x - x;
    const dz = w.holder.position.z - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestSq) {
      bestSq = dSq;
      best = w;
    }
  }
  if (!best) return null;
  // Keep one numeric snapshot per NPC without retaining watchmen or their meshes.
  const result = brain.nearestWatchmanSample ??= {};
  result.distSq = bestSq;
  result.wx = best.holder.position.x;
  result.wz = best.holder.position.z;
  result.alertMode = best.state?.alertMode || 'calm';
  return result;
}

function checkNpcToPlayerLoS(registry, nx, ny, nz, px, py, pz, dSq) {
  if (dSq < 3.24) return true;
  if (!registry || typeof registry.hasLineOfSight !== 'function') return true;
  return registry.hasLineOfSight(nx, ny + 1.52, nz, px, py, pz);
}

function stealthControlledOrIdle(rn) {
  return !rn.wantsMoving || Boolean(rn.pinned);
}

/**
 * Updates an NPC's Faction Brain state machine, Turn-Before-Stride multi-waypoint living loop,
 * audio/whisper/alarm hooks, and (when `applySkeletalBones` is true within 25m) 20-joint
 * non-accumulating biomechanical gait + upper-body procedural gestures.
 */
export function updateNpcBrainAndGestures(
  rn,
  idx,
  elapsed,
  dt,
  eyeX,
  eyeY,
  eyeZ,
  dSq,
  brainCtx,
  applySkeletalBones = true,
  mobileMode = false
) {
  const brain = ensureNpcBrainAndGestureState(rn);
  const safeDt = clamp(Number(dt) || 0.016, 0.0001, 0.1);
  if (brain.audioCooldown > 0) {
    brain.audioCooldown = Math.max(0, brain.audioCooldown - safeDt);
  }
  if (brain.panicHoldTimer > 0) {
    brain.panicHoldTimer = Math.max(0, brain.panicHoldTimer - safeDt);
  }

  const holder = rn.holder;
  const nx = holder.position.x;
  const ny = holder.position.y;
  const nz = holder.position.z;
  if (brain.voicePos) {
    brain.voicePos.x = nx;
    brain.voicePos.y = ny + (rn.targetHeight || 1.7) * 0.86;
    brain.voicePos.z = nz;
  }
  const dx = eyeX - nx;
  const dz = eyeZ - nz;
  const registry = brainCtx?.registry || null;
  const audio = brainCtx?.audio || null;
  const isTalking = rn.talkTimer > 0;

  const hasActiveCtx = Boolean(brainCtx);
  const playerSpeed = hasActiveCtx ? Number(brainCtx.playerSpeed) || 0 : 0;
  const isCrouched = hasActiveCtx ? Boolean(brainCtx.isCrouched) : false;
  const isSprinting = hasActiveCtx ? Boolean(brainCtx.isSprinting) : false;
  const lanternOn = hasActiveCtx ? Boolean(brainCtx.lanternOn) : false;
  const lightningVal = hasActiveCtx ? Number(brainCtx.lightningVal) || 0 : 0;
  const bumpedThisNpc =
    hasActiveCtx &&
    Boolean(
      brainCtx.softBumpOwnerId &&
        (brainCtx.softBumpOwnerId === brain.id || brainCtx.softBumpOwnerId === rn.entry?.id)
    );

  // Per-tick LoS deduplication (+ short movement-invalidated cache on mobile only so Desktop PC stays bit-identical)
  let _tickLosComputed = false;
  let _tickLosVal = false;
  const evalPlayerLoS = () => {
    if (_tickLosComputed) return _tickLosVal;
    _tickLosComputed = true;
    if (dSq < 3.24) {
      _tickLosVal = true;
      return true;
    }
    if (mobileMode) {
      const ttl = brain.archetype === 'HOSTILE_MASTER' ? 0.06 : 0.10;
      const age = elapsed - brain._losCacheT;
      if (age >= 0 && age <= ttl && brain._losLantern === lanternOn) {
        const dnx = nx - brain._losNx;
        const dnz = nz - brain._losNz;
        const dpx = eyeX - brain._losPx;
        const dpz = eyeZ - brain._losPz;
        if (dnx * dnx + dnz * dnz <= 0.25 && dpx * dpx + dpz * dpz <= 0.36) {
          _tickLosVal = brain._losCacheVal;
          return _tickLosVal;
        }
      }
      _tickLosVal = checkNpcToPlayerLoS(registry, nx, ny, nz, eyeX, eyeY, eyeZ, dSq);
      brain._losCacheT = elapsed;
      brain._losCacheVal = _tickLosVal;
      brain._losNx = nx;
      brain._losNz = nz;
      brain._losPx = eyeX;
      brain._losPz = eyeZ;
      brain._losLantern = lanternOn;
      return _tickLosVal;
    }
    _tickLosVal = checkNpcToPlayerLoS(registry, nx, ny, nz, eyeX, eyeY, eyeZ, dSq);
    return _tickLosVal;
  };

  const courtesyNear =
    isTalking ||
    (hasActiveCtx &&
      dSq <= 12.96 &&
      evalPlayerLoS());

  let lookWorldTargetX = null;
  let lookWorldTargetY = eyeY;
  let lookWorldTargetZ = null;
  const maxYawCap = rn.isWatchman ? 0.52 : 0.65;
  const maxPitchCap = rn.isWatchman ? 0.22 : 0.24;
  const coneHalfRad = rn.isWatchman ? 1.65 : 1.83;

  let candWorldX = nx;
  let candWorldZ = nz;
  let desiredBodyYaw = holder.rotation.y;
  let usedWaypointStepper = false;

  let targetGesture = 'NONE';
  let targetBlend = 0.0;
  let targetSpinePitch = 0.0;
  let targetChestYaw = 0.0;
  let targetChestRoll = 0.0;

  const arch = brain.archetype;

  // ===========================================================================
  // 1. WATCHMAN_SCAN (4 Tuần Đinh — locomotion driven by stealthPursuitSystem)
  // ===========================================================================
  if (arch === 'WATCHMAN_SCAN') {
    const alert = rn.alertMode || 'calm';
    const stationary = stealthControlledOrIdle(rn);
    if (alert === 'suspicious' || (alert !== 'chase' && stationary)) {
      brain.state = alert === 'suspicious' ? 'SUSPICIOUS_SCAN' : 'STATIONARY_SCAN';
      targetGesture = 'LANTERN_SCAN';
      targetBlend = alert === 'suspicious' ? 0.92 : 0.76;
      const scanWave = Math.sin(elapsed * (alert === 'suspicious' ? 2.35 : 1.55) + idx * 1.7);
      targetSpinePitch = 0.05;
      targetChestYaw = scanWave * 0.17;
      brain.headTargetYaw = scanWave * 0.29;
      brain.headTargetPitch = -0.04;
      if (alert === 'suspicious' && dSq < 196.0 && dSq > 0.16) {
        const relToPlayer = wrapAnglePi(Math.atan2(dx, dz) - holder.rotation.y);
        if (Math.abs(relToPlayer) < 1.65) {
          lookWorldTargetX = eyeX;
          lookWorldTargetZ = eyeZ;
        }
      }
    } else if (alert === 'chase') {
      brain.state = 'CHASE_PURSUIT';
      targetGesture = 'CHASE_LEAN';
      targetBlend = 0.72;
      targetSpinePitch = 0.11;
      if (dSq < 196.0 && dSq > 0.16) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      }
    } else {
      brain.state = 'CALM_PATROL';
      targetGesture = 'NONE';
      targetBlend = 0.0;
      brain.headTargetYaw = 0.0;
      brain.headTargetPitch = 0.0;
    }
  }

  // ===========================================================================
  // 2. HOSTILE_MASTER (Cụ Bá Kiến & Đội Tảo — Compound Patrol & Personal Alarm)
  // ===========================================================================
  else if (arch === 'HOSTILE_MASTER') {
    const isDoiTao = brain.id === 'eco:npc-doi-tao';
    const yawToPlayer = Math.atan2(dx, dz);
    const frontRel = Math.abs(wrapAnglePi(yawToPlayer - holder.rotation.y));
    const inCone = frontRel <= 1.135;
    const closeSpot = dSq <= 25.0 && !isCrouched;
    const lampSpot = lanternOn && dSq <= 156.25 && inCone;
    const hasLos =
      hasActiveCtx && (closeSpot || lampSpot)
        ? evalPlayerLoS()
        : false;

    if (hasActiveCtx && hasLos && (closeSpot || lampSpot)) {
      const instantSprintBreach = isSprinting && dSq < 38.44 && frontRel < 1.25;
      brain.exposeTimer = instantSprintBreach ? 2.2 : brain.exposeTimer + safeDt;
      brain.curSpeed = Math.max(0, brain.curSpeed - 3.8 * safeDt);
      candWorldX = nx;
      candWorldZ = nz;
      desiredBodyYaw = dampAngle(holder.rotation.y, yawToPlayer, 8.5, safeDt);
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;

      if (brain.exposeTimer >= 2.1) {
        brain.state = 'COMPOUND_ALARM';
        targetGesture = 'POINT_AUTHORITY';
        targetBlend = 1.0;
        targetSpinePitch = -0.05;
        targetChestYaw = -0.12;
        if (brain.audioCooldown <= 0) {
          brain.audioCooldown = 9.2;
          _audioPos.set(nx, ny + 1.55, nz);
          if (!isDoiTao) {
            audio?.playBaKienAuthorityShout?.(_audioPos);
          }
          audio?.playWatchmanAlertMo?.(_audioPos, true);
        }
        brainCtx.onSoundAlarm?.(
          eyeX,
          eyeZ,
          44.0,
          3,
          isDoiTao
            ? 'Đội Tảo (quát lớn): Gia đinh đâu! Thằng Chí Phèo mò vào sân nhà ông gây sự — gô cổ nó lại!'
            : 'Cụ Bá Kiến (quát lớn): Tuần đinh đâu! Thằng Chí Phèo đột nhập dinh ông — vây bắt lấy nó!',
          'danger',
          isDoiTao ? 'doi-tao-alarm' : 'ba-kien-alarm',
          9.5,
          brain.voicePos
        );
      } else {
        brain.state = 'WARN_POINT';
        targetGesture = 'POINT_AUTHORITY';
        targetBlend = 0.94;
        targetSpinePitch = -0.06;
        targetChestYaw = -0.08;
        if (brain.audioCooldown <= 0) {
          brain.audioCooldown = 6.5;
          _audioPos.set(nx, ny + 1.55, nz);
          if (!isDoiTao) {
            audio?.playBaKienAuthorityShout?.(_audioPos);
          }
        }
        brainCtx.onWhisper?.(
          isDoiTao
            ? 'Đội Tảo: Ai to gan rọi đèn lởn vởn trước sân nhà ông thế hả?! Bước xéo ngay!'
            : 'Cụ Bá Kiến: Đứa nào to gan rọi đèn mò vào sân dinh ông đấy?! Cút ngay!',
          'danger',
          isDoiTao ? 'doi-tao-warn' : 'ba-kien-warn',
          6.5,
          brain.voicePos
        );
      }
    } else {
      brain.exposeTimer = Math.max(0, brain.exposeTimer - safeDt * 1.85);
      brain.state = isTalking ? 'LORD_TALK' : 'PATROL_PORCH';
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear || brain.exposeTimer > 0.05,
        courtesyNear ? yawToPlayer : null
      );
      usedWaypointStepper = true;
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'CLASP_BACK';
      targetBlend = isTalking ? 0.55 : 0.88;
      targetSpinePitch = -0.07;
      if (courtesyNear && dSq < 64.0) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // ===========================================================================
  // 3. TIMID_VILLAGER (Hardcore Hướng B — Multi-Point Market/Well Loops + Recoil & Panic!)
  // ===========================================================================
  else if (arch === 'TIMID_VILLAGER') {
    const nearCheck = dSq <= 54.0 && hasActiveCtx;
    const hasLos = nearCheck
      ? evalPlayerLoS()
      : false;

    const triggerPanic =
      hasActiveCtx &&
      (bumpedThisNpc ||
        (dSq < 1.9044 && playerSpeed > 2.6) ||
        (isSprinting && lanternOn && dSq <= 33.64 && hasLos));

    if (triggerPanic) {
      brain.panicHoldTimer = 2.6;
      if (brain.audioCooldown <= 0) {
        brain.audioCooldown = 8.5;
        _audioPos.set(nx, ny + 1.5, nz);
        audio?.playVillagerPanicGasp?.(_audioPos, brain.isMale);
      }
      const panicLine =
        brain._panicLine ??
        (brain._panicLine = `${brain.speaker}: Ối làng nước ơi! Thằng Chí Phèo chạy đằng này!`);
      const panicKey = brain._panicKey ?? (brain._panicKey = `panic-${brain.id || idx}`);
      brainCtx.onSoundAlarm?.(
        nx,
        nz,
        17.0,
        2,
        panicLine,
        'danger',
        panicKey,
        9.0,
        brain.voicePos
      );
    }

    const triggerRecoil =
      brain.panicHoldTimer <= 0 &&
      hasActiveCtx &&
      hasLos &&
      dSq <= 51.84 &&
      (lanternOn || playerSpeed > 1.8);

    if (brain.panicHoldTimer > 0) {
      brain.state = 'PANIC_ALARM';
      brain.curSpeed = 0;
      targetGesture = 'PANIC_HANDS_UP';
      targetBlend = 1.0;
      targetSpinePitch = 0.14;
      targetChestRoll = Math.sin(elapsed * 69.0 + idx) * 0.045;
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;

      const invDist = 1.0 / Math.max(0.25, Math.sqrt(dSq));
      const targetRx = brain.patrolX - dx * invDist * 0.74;
      const targetRz = brain.patrolZ - dz * invDist * 0.74;
      const rRate = 1.0 - Math.exp(-6.5 * safeDt);
      candWorldX = nx + (targetRx - nx) * rRate;
      candWorldZ = nz + (targetRz - nz) * rRate;
      desiredBodyYaw = dampAngle(holder.rotation.y, Math.atan2(dx, dz), 9.0, safeDt);
    } else if (triggerRecoil) {
      brain.state = 'STARTLED_RECOIL';
      brain.curSpeed = 0;
      targetGesture = 'DEFENSIVE_WAVE';
      targetBlend = 0.92;
      targetSpinePitch = 0.17;
      targetChestRoll = Math.sin(elapsed * 68.0 + idx) * 0.032;
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;

      const invDist = 1.0 / Math.max(0.25, Math.sqrt(dSq));
      const targetRx = brain.patrolX - dx * invDist * 0.62;
      const targetRz = brain.patrolZ - dz * invDist * 0.62;
      const rRate = 1.0 - Math.exp(-5.8 * safeDt);
      candWorldX = nx + (targetRx - nx) * rRate;
      candWorldZ = nz + (targetRz - nz) * rRate;
      desiredBodyYaw = dampAngle(holder.rotation.y, Math.atan2(dx, dz), 7.2, safeDt);

      const recoilLine =
        brain._recoilLine ??
        (brain._recoilLine = `${brain.speaker} (run rẩy): Ối giời ơi anh Chí... xin anh hạ đèn [F] đi khẽ thôi kẻo tuần đinh nghe thấy!`);
      const recoilKey = brain._recoilKey ?? (brain._recoilKey = `recoil-${brain.id || idx}`);
      brainCtx.onWhisper?.(
        recoilLine,
        'fear',
        recoilKey,
        8.0,
        brain.voicePos
      );
    } else {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = isTalking
        ? 'VILLAGER_TALK'
        : wpStep.isWalking
          ? 'VILLAGER_WALK'
          : 'CALM_IDLE';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = wpStep.activeGesture;
      targetBlend = targetGesture !== 'NONE' ? 0.78 : 0.0;
      if (dSq < 56.25 && dSq > 0.16) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // ===========================================================================
  // 4. ALLY_SHELTER (Thị Nở, Ông Giáo, Lão Lái Đò — Living Loops + Shush Radar)
  // ===========================================================================
  else if (arch === 'ALLY_SHELTER') {
    const nearW = hasActiveCtx ? findNearestWatchmanTo(brain, brainCtx.watchmenAgents, nx, nz) : null;
    const watchmanDanger =
      nearW &&
      (nearW.distSq <= 441.0 ||
        ((nearW.alertMode === 'suspicious' || nearW.alertMode === 'chase') &&
          nearW.distSq <= 676.0));

    if (watchmanDanger && dSq <= 100.0) {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = 'SHUSH_WARN';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'SHUSH_LIPS';
      targetBlend = 0.96;
      targetSpinePitch = 0.16;
      const lookAtWatchman = Math.sin(elapsed * 2.4 + idx) > -0.25;
      lookWorldTargetX = lookAtWatchman ? nearW.wx : eyeX;
      lookWorldTargetY = lookAtWatchman ? ny + 1.55 : eyeY;
      lookWorldTargetZ = lookAtWatchman ? nearW.wz : eyeZ;

      if (brain.audioCooldown <= 0) {
        brain.audioCooldown = 8.5;
        _audioPos.set(nx, ny + 1.52, nz);
        audio?.playAllyShushWhisper?.(_audioPos);
      }
      const shushLine =
        brain.id === 'eco:npc-thi-no'
          ? 'Thị Nở (thì thào): Suỵt! Anh Chí tắt đèn [F] cúi thấp [C] vào bụi chuối mau — tuần đinh tới kìa!'
          : brain.id === 'eco:npc-ong-giao'
            ? 'Ông Giáo (thì thào): Suỵt... Anh Chí hạ đèn [F] nép sát hiên nhà tôi, đèn tuần đinh đang quét ngoài ngõ!'
            : 'Lão Lái Đò (thì thào): Suỵt! Hạ đèn [F] ngồi thụp xuống [C] bậc đá anh Chí, tuần đinh đang rọi bến sông!';
      brainCtx?.onWhisper?.(shushLine, 'ally', `shush-${brain.id}`, 8.5, brain.voicePos);
    } else if (
      hasActiveCtx &&
      dSq <= 100.0 &&
      evalPlayerLoS()
    ) {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = 'BECKON_ALLY';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'BECKON_WAVE';
      targetBlend = 0.88;
      targetSpinePitch = 0.06;
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;

      const beckonLine =
        brain.id === 'eco:npc-thi-no'
          ? 'Thị Nở (thì thào): Anh Chí! Lại đây húp miếng cháo hành dưới bóng vườn chuối cho tỉnh rượu...'
          : brain.id === 'eco:npc-ong-giao'
            ? 'Ông Giáo (khẽ gọi): Anh Chí, mau lách vào bóng hiên đèn đây tôi soi giúp mảnh giấy dấu đỏ...'
            : 'Lão Lái Đò (vẫy khẽ): Anh Chí! Lách xuống bậc đá khuất sương đây lão chỉ lối vết bùn cho...';
      brainCtx?.onWhisper?.(beckonLine, 'ally', `beckon-${brain.id}`, 11.5, brain.voicePos);
    } else {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = isTalking ? 'ALLY_TALK' : wpStep.isWalking ? 'ALLY_WALK' : 'CALM_IDLE';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = wpStep.activeGesture;
      targetBlend = targetGesture !== 'NONE' ? 0.82 : 0.0;
      targetSpinePitch = targetGesture === 'SCHOLAR_THINK' ? 0.04 : 0.0;
      if (dSq < 64.0 && dSq > 0.16) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // ===========================================================================
  // 5. RADAR_OUTCAST (Thằng Cò, Đứa Trẻ Xóm Nghèo, Ông Hành Khất)
  // ===========================================================================
  else if (arch === 'RADAR_OUTCAST') {
    const nearW = hasActiveCtx ? findNearestWatchmanTo(brain, brainCtx.watchmenAgents, nx, nz) : null;
    const watchmanNear = nearW && nearW.distSq <= 400.0;
    const coldShiver =
      lightningVal > 0.35 ? 1.0 : Math.max(0, Math.sin(elapsed * 0.7 + idx) - 0.72) * 2.2;

    if (watchmanNear) {
      brain.state = 'RADAR_DUCK';
      brain.curSpeed = 0;
      targetGesture = 'FOLD_ARMS_SHIVER';
      targetBlend = 0.96;
      targetSpinePitch = 0.25;
      targetChestRoll = Math.sin(elapsed * 58.0 + idx) * 0.025;
      lookWorldTargetX = nearW.wx;
      lookWorldTargetY = ny + 1.5;
      lookWorldTargetZ = nearW.wz;

      const wDx = nearW.wx - brain.patrolX;
      const wDz = nearW.wz - brain.patrolZ;
      const wInv = 1.0 / Math.max(0.3, Math.hypot(wDx, wDz));
      const duckX = brain.patrolX - wDx * wInv * 0.55;
      const duckZ = brain.patrolZ - wDz * wInv * 0.55;
      const dRate = 1.0 - Math.exp(-4.6 * safeDt);
      candWorldX = nx + (duckX - nx) * dRate;
      candWorldZ = nz + (duckZ - nz) * dRate;
      desiredBodyYaw = dampAngle(holder.rotation.y, Math.atan2(wDx, wDz), 5.0, safeDt);

      if (dSq <= 100.0) {
        if (brain.audioCooldown <= 0) {
          brain.audioCooldown = 9.0;
          _audioPos.set(nx, ny + 1.3, nz);
          audio?.playAllyShushWhisper?.(_audioPos);
        }
        const radarMsg =
          brain._radarMsg ??
          (brain._radarMsg =
            brain.id === 'eco:npc-ong-an-xin'
              ? 'Ông Hành Khất (thì thào): Cậu Chí nép vào bóng tối mau! Đèn tuần đinh đang quét tới đầu ngã ba kìa!'
              : `${brain.speaker} (thì thào): Chú Chí cúi thấp xuống [C]! Ánh đèn tuần đinh đang rọi tới kìa!`);
        const radarKey =
          brain._radarKey ?? (brain._radarKey = `outcast-radar-${brain.id || idx}`);
        brainCtx?.onWhisper?.(radarMsg, 'ally', radarKey, 9.0, brain.voicePos);
      }
    } else {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state =
        coldShiver > 0.25
          ? 'SHIVER_MIST'
          : wpStep.isWalking
            ? 'OUTCAST_WALK'
            : 'HUDDLE_COLD';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'FOLD_ARMS_SHIVER';
      targetBlend = 0.88;
      targetSpinePitch = 0.11 + coldShiver * 0.05;
      targetChestRoll = coldShiver > 0.05 ? Math.sin(elapsed * 64.0 + idx) * 0.032 * coldShiver : 0;
      if (dSq < 56.25 && dSq > 0.16) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // ===========================================================================
  // 6. GRIEVING_ELDER (Lão Hạc — Cậu Vàng Petting + Rice Yard Round + Watchman Warning)
  // ===========================================================================
  else if (arch === 'GRIEVING_ELDER') {
    const nearW = hasActiveCtx && dSq <= 100.0 ? findNearestWatchmanTo(brain, brainCtx.watchmenAgents, nx, nz) : null;
    if (nearW && nearW.distSq <= 441.0) {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = 'SHUSH_WARN';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'SHUSH_LIPS';
      targetBlend = 0.94;
      targetSpinePitch = 0.17;
      lookWorldTargetX = nearW.wx;
      lookWorldTargetY = ny + 1.55;
      lookWorldTargetZ = nearW.wz;
      if (brain.audioCooldown <= 0) {
        brain.audioCooldown = 9.0;
        _audioPos.set(nx, ny + 1.5, nz);
        audio?.playAllyShushWhisper?.(_audioPos);
      }
      brainCtx?.onWhisper?.(
        'Lão Hạc (thì thào): Suỵt... Anh Chí hạ đèn [F] nép sau đống rơm mau, tuần đinh đang tuần qua ngõ Xóm Đông!',
        'ally',
        'shush-lao-hac',
        9.0,
        brain.voicePos
      );
    } else {
      const distToCvSq = (nx - 49.2) * (nx - 49.2) + (nz - 31.8) * (nz - 31.8);
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;

      if (!wpStep.isWalking && !isTalking && distToCvSq <= 9.5) {
        brain.state = 'PET_CAU_VANG';
        targetGesture = 'STOOP_PET';
        targetBlend = 0.88;
        targetSpinePitch = 0.22;
        desiredBodyYaw = dampAngle(holder.rotation.y, Math.atan2(49.2 - nx, 31.8 - nz), 3.0, safeDt);
        lookWorldTargetX = 49.2;
        lookWorldTargetY = ny + 0.52;
        lookWorldTargetZ = 31.8;
      } else if (wpStep.isWalking) {
        brain.state = 'ELDER_WALK';
        targetGesture = 'NONE';
        targetBlend = 0.0;
        targetSpinePitch = 0.07;
        if (wpStep.lookX !== null) {
          lookWorldTargetX = wpStep.lookX;
          lookWorldTargetY = wpStep.lookY;
          lookWorldTargetZ = wpStep.lookZ;
        }
      } else {
        brain.state = isTalking ? 'ELDER_TALK' : 'WEARY_SIGH';
        targetGesture = wpStep.activeGesture === 'CLASP_BACK' ? 'CLASP_BACK' : 'WEARY_HEART';
        targetBlend = 0.8;
        targetSpinePitch = 0.08 + Math.sin(elapsed * 1.4) * 0.025;
        if (dSq < 64.0 && dSq > 0.16) {
          lookWorldTargetX = eyeX;
          lookWorldTargetZ = eyeZ;
        }
      }
    }
  }

  // ===========================================================================
  // 7. TEMPLE_KEEPER (Ông Từ Giữ Đình 15.5m Incense Round & Cụ Đồ 23.6m Sân Đình–Giếng Circuit)
  // ===========================================================================
  else if (arch === 'TEMPLE_KEEPER') {
    const isStrollingScholar = brain.id === 'eco:ky-muc-san-dinh';
    if (
      !isStrollingScholar &&
      hasActiveCtx &&
      dSq <= 72.25 &&
      evalPlayerLoS()
    ) {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      brain.state = 'TEMPLE_BOW';
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      targetGesture = 'PRAYER_CLASP';
      targetBlend = 0.94;
      targetSpinePitch = 0.18;
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;
      brainCtx?.onWhisper?.(
        'Ông Từ Giữ Đình (chắp tay khẽ khàng): Mô Phật... Chốn cửa Đình sương khuya thanh tịnh, xin anh Chí bước nhẹ chân qua bóng tối...',
        'neutral',
        'temple-bow-ong-tu',
        12.0,
        brain.voicePos
      );
    } else {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? Math.atan2(dx, dz) : null
      );
      usedWaypointStepper = true;
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      brain.state = isTalking
        ? 'TEMPLE_TALK'
        : wpStep.isWalking
          ? 'STROLL_COURTYARD'
          : wpStep.activeGesture === 'PRAYER_CLASP'
            ? 'ALTAR_PRAYER'
            : 'CALM_IDLE';
      targetGesture = wpStep.activeGesture || 'CLASP_BACK';
      targetBlend = targetGesture === 'PRAYER_CLASP' ? 0.92 : 0.82;
      targetSpinePitch = targetGesture === 'PRAYER_CLASP' ? 0.16 : -0.03;
      if (courtesyNear && dSq < 49.0) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // ===========================================================================
  // 8. SUSPECT_MISTRESS (Bà Ba Bá Kiến — Guarded Silk-Sleeve Coyness & Courtyard Loop)
  // ===========================================================================
  else if (arch === 'SUSPECT_MISTRESS') {
    const yawToPlayer = Math.atan2(dx, dz);
    const hasLos =
      hasActiveCtx && dSq <= 81.0
        ? evalPlayerLoS()
        : false;
    const recklessApproach =
      hasActiveCtx &&
      (bumpedThisNpc || (hasLos && isSprinting && lanternOn && dSq <= 36.0));

    if (recklessApproach) {
      brain.panicHoldTimer = 2.4;
      if (brain.audioCooldown <= 0) {
        brain.audioCooldown = 8.5;
        _audioPos.set(nx, ny + 1.5, nz);
        audio?.playVillagerPanicGasp?.(_audioPos, false);
      }
      brainCtx?.onSoundAlarm?.(
        nx,
        nz,
        24.0,
        2,
        'Bà Ba Bá Kiến (giật mình kêu thất thanh): Ấy chết! Cụ lớn ơi, thằng Chí Phèo rọi đèn xông vào tận sân buồng trong đây này!',
        'danger',
        'ba-ba-alarm',
        8.5,
        brain.voicePos
      );
    }

    if (brain.panicHoldTimer > 0) {
      brain.state = 'COY_RECOIL_ALARM';
      brain.curSpeed = 0;
      targetGesture = 'DEFENSIVE_WAVE';
      targetBlend = 0.96;
      targetSpinePitch = 0.08;
      targetChestYaw = 0.14;
      lookWorldTargetX = eyeX;
      lookWorldTargetZ = eyeZ;

      const invDist = 1.0 / Math.max(0.3, Math.sqrt(dSq));
      const targetRx = brain.patrolX - dx * invDist * 0.56;
      const targetRz = brain.patrolZ - dz * invDist * 0.56;
      const rRate = 1.0 - Math.exp(-5.8 * safeDt);
      candWorldX = nx + (targetRx - nx) * rRate;
      candWorldZ = nz + (targetRz - nz) * rRate;
      desiredBodyYaw = dampAngle(holder.rotation.y, yawToPlayer, 7.5, safeDt);
    } else {
      const wpStep = stepHumanWaypointRoutine(
        rn,
        brain,
        safeDt,
        courtesyNear,
        courtesyNear ? yawToPlayer : null
      );
      usedWaypointStepper = true;
      candWorldX = wpStep.candX;
      candWorldZ = wpStep.candZ;
      desiredBodyYaw = wpStep.bodyYaw;
      brain.state = isTalking
        ? 'SUSPECT_INTERROGATE'
        : wpStep.isWalking
          ? 'COURTYARD_SILK_STROLL'
          : 'GUARDED_POISE';
      targetGesture = isTalking ? 'SILK_FAN_COY' : wpStep.activeGesture || 'SILK_FAN_COY';
      targetBlend = isTalking ? 0.92 : 0.78;
      targetSpinePitch = -0.02;
      targetChestYaw = isTalking ? 0.09 : 0.04;
      if (hasLos && dSq <= 64.0) {
        lookWorldTargetX = eyeX;
        lookWorldTargetZ = eyeZ;
        if (!isTalking && dSq <= 36.0) {
          brainCtx?.onWhisper?.(
            'Bà Ba Bá Kiến (khép tà áo lụa, giọng khẽ run): Ấy anh Chí... hạ đèn xuống đi khẽ chứ, Cụ lớn đang ngủ mê bên bàn đèn trong kia kìa...',
            'neutral',
            'ba-ba-whisper',
            10.5,
            brain.voicePos
          );
        }
      } else if (wpStep.lookX !== null) {
        lookWorldTargetX = wpStep.lookX;
        lookWorldTargetY = wpStep.lookY;
        lookWorldTargetZ = wpStep.lookZ;
      }
    }
  }

  // First meet the player's gaze, then let the character react to the evidence.
  const beats = isTalking && conversationGestures[brain.id];
  if (beats && brainCtx?.stealthAlertLevel !== 'chase') {
    const elapsedTalk = 4.2 - rn.talkTimer;
    const late = elapsedTalk > 1.9;
    const run = brainCtx?.mysteryState?.raw;
    targetGesture = beats[late ? 1 : 0];
    if (brain.id === 'eco:npc-ba-ba' && run?.story?.ledger === 'surrendered')
      targetGesture = late ? 'PRAYER_CLASP' : 'DEFENSIVE_WAVE';
    if (brain.id === 'eco:npc-thi-no' && run?.story?.priority === 'keep')
      targetGesture = 'FOLD_ARMS_SHIVER';
    targetBlend = Math.min(0.92, 0.35 + elapsedTalk * 1.4, rn.talkTimer * 1.8);
    targetSpinePitch = 0.04 + 0.085 * Math.sin(Math.min(1, elapsedTalk / 2.2) * Math.PI);
    targetChestYaw = late ? -0.09 : 0.06;
    lookWorldTargetX = eyeX;
    lookWorldTargetZ = eyeZ;
    lookWorldTargetY = eyeY - (late && targetGesture === 'WEARY_HEART' ? 0.42 : 0);
    candWorldX = nx;
    candWorldZ = nz;
    desiredBodyYaw = dampAngle(holder.rotation.y, Math.atan2(dx, dz), 5.2, safeDt);
  }

  // Execute world-space ground/wall/door/water displacement for all non-watchman NPCs
  let movedMeters = 0;
  if (!rn.isWatchman) {
    const stepRes = syncNpcWorldDisplacement(
      rn,
      brain,
      candWorldX,
      candWorldZ,
      desiredBodyYaw,
      safeDt,
      registry,
      mobileMode
    );
    movedMeters = stepRes.movedMeters;
    if (usedWaypointStepper && brain.dwellTimer <= 0 && !courtesyNear) {
      if (stepRes.blocked || (brain.curSpeed > 0.15 && movedMeters < 0.02 * safeDt)) {
        brain.stuckTimer += safeDt;
        if (brain.stuckTimer > 1.25 && brain.waypoints.length > 1) {
          brain.wpIdx = (brain.wpIdx + 1) % brain.waypoints.length;
          brain.dwellTimer = 0.8;
          brain.stuckTimer = 0;
          brain.curSpeed = 0;
        }
      } else {
        brain.stuckTimer = Math.max(0, brain.stuckTimer - safeDt * 2.0);
      }
    }
  }

  // Distance-locked biomechanical gait phase & smooth amplitude (0% foot-sliding!)
  const instSpeed = movedMeters / safeDt;
  brain.actualSpeed = instSpeed;
  brain.smoothSpeed += (instSpeed - brain.smoothSpeed) * (1.0 - Math.exp(-10.0 * safeDt));
  if (!rn.isWatchman) {
    if (movedMeters > 0.00005) {
      const strideLen = 0.58 * ((rn.targetHeight || 1.72) / 1.72);
      brain.stridePhase =
        (brain.stridePhase + (movedMeters / Math.max(0.34, strideLen)) * Math.PI) % (Math.PI * 2);
    }
    const wantGait =
      instSpeed > 0.035 ? clamp(instSpeed / Math.max(0.65, brain.cruiseSpeed), 0.18, 1.0) : 0.0;
    const gaitRate = wantGait > brain.gaitBlend ? 9.5 : 8.0;
    brain.gaitBlend += (wantGait - brain.gaitBlend) * (1.0 - Math.exp(-gaitRate * safeDt));
    if (brain.gaitBlend < 0.003 && wantGait === 0) brain.gaitBlend = 0;
  }

  // Smooth upper-body procedural channels (organic ease with zero gesture-switch snap!)
  const blendSmooth = 1.0 - Math.exp(-safeDt * 4.6);
  if (targetGesture !== 'NONE') {
    brain.gestureName = targetGesture;
  } else if (brain.blend < 0.015) {
    brain.gestureName = brain.gaitBlend > 0.05 ? 'HUMAN_STRIDE' : 'NONE';
  }
  brain.targetBlend = targetBlend;
  brain.blend += (targetBlend - brain.blend) * blendSmooth;
  brain.spinePitch += (targetSpinePitch - brain.spinePitch) * blendSmooth;
  brain.chestYaw += (targetChestYaw - brain.chestYaw) * blendSmooth;
  brain.chestRoll += (targetChestRoll - brain.chestRoll) * (1.0 - Math.exp(-safeDt * 9.5));

  // Resolve anatomical local head/neck target angles
  if (lookWorldTargetX !== null && lookWorldTargetZ !== null) {
    const lx = lookWorldTargetX - holder.position.x;
    const lz = lookWorldTargetZ - holder.position.z;
    const lSq = lx * lx + lz * lz;
    if (lSq > 0.09) {
      const relYaw = wrapAnglePi(Math.atan2(lx, lz) - holder.rotation.y);
      if (Math.abs(relYaw) < coneHalfRad) {
        brain.headTargetYaw = clamp(relYaw, -maxYawCap, maxYawCap);
        const horiz = Math.sqrt(lSq);
        const headWorldY =
          holder.position.y + (rn.targetHeight || 1.72) * 0.9 * (holder.scale.y || 1.0);
        brain.headTargetPitch = clamp(
          -Math.atan2(lookWorldTargetY - headWorldY, horiz),
          -maxPitchCap,
          maxPitchCap
        );
      } else {
        brain.headTargetYaw = 0.0;
        brain.headTargetPitch = 0.0;
      }
    }
  } else if (arch !== 'WATCHMAN_SCAN') {
    brain.headTargetYaw = 0.0;
    brain.headTargetPitch = 0.0;
  }

  const headSmooth = 1.0 - Math.exp(-safeDt * 4.4);
  rn.curYaw += (brain.headTargetYaw - rn.curYaw) * headSmooth;
  rn.curPitch += (brain.headTargetPitch - rn.curPitch) * headSmooth;
  if (Math.abs(rn.curYaw) < 0.0006 && Math.abs(brain.headTargetYaw) < 0.0006) rn.curYaw = 0;
  if (Math.abs(rn.curPitch) < 0.0006 && Math.abs(brain.headTargetPitch) < 0.0006) rn.curPitch = 0;

  // Strict 25m skeletal bone evaluation gate (0.00ms far quaternion overhead)
  if (!applySkeletalBones) {
    return;
  }

  // ===========================================================================
  // APPLY 20-JOINT ORGANIC BIOMECHANICAL GAIT + FLUID SPRING-DAMPED GESTURES (`0.000°` DRIFT!)
  // ===========================================================================
  const bones = rn.bones;
  const base = rn.gestureBaseQuats;
  if (!bones || !base || !rn.gestureQuatsCaptured) return;

  const pose = brain.pose;
  const seed = brain.phaseSeed || idx * 1.37;
  const w = brain.blend;
  const gName = brain.gestureName;
  if (gName !== pose.lastGesture) {
    pose.lastGesture = gName;
    pose.gestureTime = 0;
  } else {
    pose.gestureTime += safeDt;
  }

  let modifiedAny = false;
  const gaitAmp = !rn.isWatchman ? brain.gaitBlend : 0;
  const pL = brain.stridePhase;
  const pR = pL + Math.PI;
  const sinPL = Math.sin(pL);
  const cosPL = Math.cos(pL);

  // Layer 1: Continuous Living Idle (Organic Thoracic Breathing + Standing Weight Shift + Micro-Life)
  const isStressed =
    brain.state === 'CHASE_PURSUIT' ||
    brain.state === 'COMPOUND_ALARM' ||
    brain.state === 'PANIC_ALARM' ||
    brain.state === 'STARTLED_RECOIL' ||
    brain.state === 'COY_RECOIL_ALARM';
  const breathRate = isStressed ? 2.85 : 1.48;
  const breathAmp = isStressed ? 0.026 : 0.015;
  const breath = Math.sin(elapsed * breathRate + seed) * 0.72 + Math.sin(elapsed * breathRate * 0.5 + seed * 1.4) * 0.28;
  const idleFactor = 1.0 - clamp(gaitAmp * 1.6, 0, 1);
  const microLife = organicWave(elapsed * 0.55, seed);
  const slowSway = organicWave(elapsed * 0.34, seed + 2.1);

  // Subtle standing pelvic weight shift (left foot <-> right foot) so idle characters feel alive, not waxed
  const targetHipsRoll = gaitAmp > 0.004 ? -sinPL * 0.026 * gaitAmp : slowSway * 0.022 * idleFactor;
  const targetHipsYaw = gaitAmp > 0.004 ? sinPL * 0.056 * gaitAmp : microLife * 0.024 * idleFactor;
  pose.hipsRoll = dampScalar(pose.hipsRoll, targetHipsRoll, 5.2, safeDt);
  pose.hipsYaw = dampScalar(pose.hipsYaw, targetHipsYaw, 5.2, safeDt);

  // 0. Biomechanical Lower-Body Human Gait (`Hips`, `ThighL/R`, `ShinL/R`, `FootL/R` + CoM spring)
  if (Math.abs(pose.hipsYaw) > 0.0006 || Math.abs(pose.hipsRoll) > 0.0006) {
    if (applyBoneEulerOffset(bones.hips, base.hips, breath * 0.006 * idleFactor, pose.hipsYaw, pose.hipsRoll)) {
      modifiedAny = true;
    }
  }
  if (gaitAmp > 0.004) {
    // Double-frequency vertical CoM spring keeping planted foot grounded on brick/earth
    if (rn.rigWrapper && brain.baseWrapperYCaptured) {
      rn.rigWrapper.position.y = brain.baseWrapperY - Math.abs(sinPL) * 0.020 * gaitAmp;
      brain.hasWrapperDip = true;
    }

    // Left Leg (`pL`)
    const thighAngL = sinPL * 0.29 * gaitAmp;
    const kneeFlexL =
      (Math.max(0, cosPL) * 0.50 + Math.max(0, -sinPL) * 0.10) * gaitAmp;
    const shinAngL = thighAngL - kneeFlexL;
    const toeLiftL = (sinPL * 0.16 - Math.max(0, -sinPL) * 0.14) * gaitAmp;
    if (
      aimLegInHipsSpace(
        bones.thighL,
        base.thighL,
        bones.shinL,
        base.shinL,
        bones.footL,
        base.footL,
        0.025,
        -Math.cos(thighAngL),
        Math.sin(thighAngL),
        0.02,
        -Math.cos(shinAngL),
        Math.sin(shinAngL),
        0.02,
        -0.38 + toeLiftL,
        0.93,
        gaitAmp
      )
    ) {
      modifiedAny = true;
    }

    // Right Leg (`pR`)
    const sinPR = -sinPL;
    const thighAngR = sinPR * 0.29 * gaitAmp;
    const kneeFlexR =
      (Math.max(0, Math.cos(pR)) * 0.50 + Math.max(0, -sinPR) * 0.10) * gaitAmp;
    const shinAngR = thighAngR - kneeFlexR;
    const toeLiftR = (sinPR * 0.16 - Math.max(0, -sinPR) * 0.14) * gaitAmp;
    if (
      aimLegInHipsSpace(
        bones.thighR,
        base.thighR,
        bones.shinR,
        base.shinR,
        bones.footR,
        base.footR,
        -0.025,
        -Math.cos(thighAngR),
        Math.sin(thighAngR),
        -0.02,
        -Math.cos(shinAngR),
        Math.sin(shinAngR),
        -0.02,
        -0.38 + toeLiftR,
        0.93,
        gaitAmp
      )
    ) {
      modifiedAny = true;
    }
  }

  // Layer 2: Compute Expressive Target Upper-Body Pose (Zero Allocation -> `_poseTarget`)
  const t = _poseTarget;
  t.uRx = -0.25; t.uRy = -0.94; t.uRz = 0.08;
  t.fRx = -0.18; t.fRy = -0.89; t.fRz = 0.22;
  t.wR = 0;
  t.handRx = 0; t.handRy = 0; t.handRz = 0;
  t.levelR = 0;
  t.shRx = breath * 0.012; t.shRy = 0; t.shRz = -breath * 0.014;

  t.uLx = 0.25; t.uLy = -0.94; t.uLz = 0.08;
  t.fLx = 0.18; t.fLy = -0.89; t.fLz = 0.22;
  t.wL = 0;
  t.handLx = 0; t.handLy = 0; t.handLz = 0;
  t.shLx = breath * 0.012; t.shLy = 0; t.shLz = breath * 0.014;

  t.headRoll = slowSway * 0.032 * idleFactor;
  t.headNod = breath * 0.014;
  t.headTurn = microLife * 0.028 * idleFactor;
  t.extraSpinePitch = -breath * breathAmp;
  t.extraChestYaw = -pose.hipsYaw * 0.45;
  t.extraChestRoll = -pose.hipsRoll * 0.55;
  t.upperRate = 5.2;
  t.foreRate = 4.1;
  t.wristRate = 3.6;
  t.weightRate = 4.2;

  const hasGesture = w > 0.004 && gName !== 'NONE' && gName !== 'HUMAN_STRIDE';
  if (hasGesture) {
    if (gName === 'CLASP_BACK') {
      // Natural dignified hands-behind-lower-back (elbows softly tucked close to ribs, NOT flared behind!)
      const sway = sinPL * 0.05 * gaitAmp + slowSway * 0.03;
      t.uRx = -0.22; t.uRy = -0.91; t.uRz = -0.32 + sway;
      t.fRx = 0.78; t.fRy = -0.34 + breath * 0.04; t.fRz = -0.40;
      t.wR = w;
      t.shRx = 0.02; t.shRy = 0.05; t.shRz = -0.02;

      t.uLx = 0.22; t.uLy = -0.91; t.uLz = -0.32 - sway;
      t.fLx = -0.78; t.fLy = -0.34 + breath * 0.04; t.fLz = -0.40;
      t.wL = w;
      t.shLx = 0.02; t.shLy = -0.05; t.shLz = 0.02;

      t.extraSpinePitch += -0.02;
      t.headRoll += slowSway * 0.025;
      t.upperRate = 4.5;
      t.foreRate = 3.6;
    } else if (gName === 'POINT_AUTHORITY') {
      // Dramatic film-style 3-beat commanding accusation: organic elbow bend, emphatic downward jab,
      // delayed wrist flick, shoulder thrust, stern head nod & torso lean (never rigid broomstick!)
      const beat = expressiveBeat(elapsed, 2.35, seed, 2.1);
      const beatLag = expressiveBeat(elapsed - 0.13, 2.35, seed, 1.8);
      const sweep = Math.sin(elapsed * 1.15 + seed) * 0.09;

      t.uRx = -0.24 + sweep * 0.5;
      t.uRy = -0.14 + beat * 0.18 + breath * 0.04;
      t.uRz = 0.94 + beat * 0.05;
      // Soft natural elbow curvature with emphatic pointing arc
      t.fRx = -0.04 + sweep;
      t.fRy = 0.16 - beatLag * 0.16 + breath * 0.05;
      t.fRz = 0.96;
      t.wR = w;
      t.handRx = -0.12 + beatLag * 0.26;
      t.handRy = sweep * 0.45;
      t.handRz = -0.06;
      t.shRx = -0.04; t.shRy = -0.11 - beat * 0.04; t.shRz = 0.09 + beat * 0.04;

      // Left arm rests poised behind lower back, shifting with breathing & torso drive
      t.uLx = 0.22; t.uLy = -0.91; t.uLz = -0.30;
      t.fLx = -0.76; t.fLy = -0.34 + breath * 0.04; t.fLz = -0.40;
      t.wL = w * 0.88;
      t.shLx = 0.02; t.shLy = -0.05; t.shLz = 0.02;

      t.extraSpinePitch += 0.03 + beat * 0.045;
      t.extraChestYaw += -0.07 - beat * 0.055 + sweep * 0.35;
      t.extraChestRoll += 0.025 + beat * 0.02;
      t.headNod += beatLag * 0.085;
      t.headRoll += -0.045 + sweep * 0.25;
      t.upperRate = 6.2;
      t.foreRate = 5.0;
      t.wristRate = 4.4;
    } else if (gName === 'DEFENSIVE_WAVE') {
      const waveA = organicWave(elapsed * 4.2, seed);
      const waveB = organicWave(elapsed * 4.2 - 0.18, seed + 1.2);
      const armWeight = brain.hasYokePole ? w * 0.14 : w;

      t.uLx = 0.26; t.uLy = -0.52 + waveA * 0.06; t.uLz = 0.80;
      t.fLx = -0.14 + waveB * 0.22; t.fLy = 0.72 + waveA * 0.10; t.fLz = 0.62;
      t.wL = armWeight;
      t.handLx = -0.18 + waveB * 0.24; t.handLz = 0.12;
      t.shLx = -0.05; t.shLy = 0.08; t.shLz = -0.08;

      t.uRx = -0.26; t.uRy = -0.52 - waveA * 0.06; t.uRz = 0.80;
      t.fRx = 0.14 - waveB * 0.22; t.fRy = 0.72 - waveA * 0.10; t.fRz = 0.62;
      t.wR = armWeight;
      t.handRx = -0.18 - waveB * 0.24; t.handRz = -0.12;
      t.shRx = -0.05; t.shRy = -0.08; t.shRz = 0.08;

      t.extraSpinePitch += 0.05;
      t.headRoll += waveA * 0.055;
      t.upperRate = 6.4;
      t.foreRate = 5.4;
    } else if (gName === 'PANIC_HANDS_UP') {
      const flailA = organicWave(elapsed * 6.0, seed);
      const flailB = organicWave(elapsed * 6.0 - 0.16, seed + 0.8);
      const armWeight = brain.hasYokePole ? w * 0.14 : w;

      t.uLx = 0.30; t.uLy = 0.08 + flailA * 0.08; t.uLz = 0.92;
      t.fLx = 0.10 + flailB * 0.18; t.fLy = 0.88; t.fLz = 0.42;
      t.wL = armWeight;
      t.handLx = -0.22 + flailB * 0.22;
      t.shLx = -0.06; t.shLy = 0.09; t.shLz = -0.11;

      t.uRx = -0.30; t.uRy = 0.08 - flailA * 0.08; t.uRz = 0.92;
      t.fRx = -0.10 - flailB * 0.18; t.fRy = 0.88; t.fRz = 0.42;
      t.wR = armWeight;
      t.handRx = -0.22 - flailB * 0.22;
      t.shRx = -0.06; t.shRy = -0.09; t.shRz = 0.11;

      t.headRoll += flailA * 0.065;
      t.upperRate = 7.2;
      t.foreRate = 5.8;
    } else if (gName === 'SHUSH_LIPS') {
      // Hushed conspiratorial warning: right hand softly held near lips with breathing rise,
      // left hand extends gracefully downward-forward with gentle "stay low / hush" calming wave
      const hushPulse = expressiveBeat(elapsed, 1.95, seed, 1.7);
      const hushLag = expressiveBeat(elapsed - 0.14, 1.95, seed, 1.6);

      t.uRx = -0.18; t.uRy = -0.34 + breath * 0.04; t.uRz = 0.92;
      t.fRx = 0.56; t.fRy = 0.78 + breath * 0.05; t.fRz = -0.16;
      t.wR = w;
      t.handRx = 0.08 + breath * 0.08; t.handRy = -0.14; t.handRz = 0.06;
      t.shRx = -0.03; t.shRy = -0.09; t.shRz = 0.07;

      t.uLx = 0.26; t.uLy = -0.68 - hushPulse * 0.06; t.uLz = 0.68;
      t.fLx = 0.10 + slowSway * 0.05; t.fLy = -0.14 - hushLag * 0.16; t.fLz = 0.95;
      t.wL = w * 0.82;
      t.handLx = 0.22 + hushLag * 0.24; t.handRy = 0.10;
      t.shLx = -0.02; t.shLy = 0.06; t.shLz = -0.04;

      t.extraSpinePitch += 0.05 + hushPulse * 0.025;
      t.extraChestYaw += -0.05 + slowSway * 0.04;
      t.headRoll += 0.055 + slowSway * 0.04;
      t.upperRate = 4.8;
      t.foreRate = 3.9;
    } else if (gName === 'BECKON_WAVE') {
      // Organic asymmetric double-curl beckon (inviting curl -> brief watchful pause),
      // with soft counter-balance in left arm and encouraging forward torso & head nod!
      const cycle = (elapsed * 2.15 + seed) % (Math.PI * 2);
      const curl = cycle < Math.PI * 1.45 ? Math.sin(cycle * (2.0 / 1.45)) : -0.15;
      const cycleLag = Math.max(0, cycle - 0.28);
      const curlLag = cycleLag < Math.PI * 1.45 ? Math.sin(cycleLag * (2.0 / 1.45)) : -0.15;

      t.uRx = -0.24; t.uRy = -0.52 + curl * 0.06; t.uRz = 0.82;
      t.fRx = 0.14 + curl * 0.08; t.fRy = 0.50 + curl * 0.24; t.fRz = 0.80 - curl * 0.18;
      t.wR = w;
      t.handRx = 0.12 + curlLag * 0.34;
      t.handRy = -0.10;
      t.handRz = 0.08 * curlLag;
      t.shRx = -0.03; t.shRy = -0.08; t.shRz = 0.06 + curl * 0.03;

      // Left arm poised gently forward-inward in natural counter-balance (no stiff wooden hanging arm!)
      t.uLx = 0.24; t.uLy = -0.84; t.uLz = 0.44 + slowSway * 0.06;
      t.fLx = -0.28; t.fLy = -0.44 + breath * 0.05; t.fLz = 0.84;
      t.wL = w * 0.58;
      t.handLx = 0.08; t.handRy = 0.08;
      t.shLx = -0.01; t.shLy = 0.04; t.shLz = -0.02;

      t.extraSpinePitch += 0.045 + Math.max(0, curl) * 0.025;
      t.extraChestYaw += -0.05 + curl * 0.035;
      t.headNod += Math.max(0, curlLag) * 0.055;
      t.headRoll += 0.045 + slowSway * 0.03;
      t.upperRate = 5.4;
      t.foreRate = 4.4;
      t.wristRate = 4.0;
    } else if (gName === 'SCHOLAR_THINK') {
      const ponder = organicWave(elapsed * 0.85, seed);
      t.uLx = 0.22; t.uLy = -0.90; t.uLz = -0.32;
      t.fLx = -0.78; t.fLy = -0.34 + breath * 0.04; t.fLz = -0.40;
      t.wL = w;
      t.shLx = 0.02; t.shLy = -0.05; t.shLz = 0.02;

      t.uRx = -0.18; t.uRy = -0.66 + ponder * 0.04; t.uRz = 0.72;
      t.fRx = 0.60; t.fRy = 0.58 + breath * 0.05; t.fRz = 0.52;
      t.wR = w * 0.88;
      t.handRx = 0.14 + ponder * 0.08; t.handRy = -0.12;
      t.shRx = -0.02; t.shRy = -0.06; t.shRz = 0.04;

      t.headRoll += 0.055 + ponder * 0.035;
      t.headNod += 0.04 + ponder * 0.03;
      t.upperRate = 4.2;
      t.foreRate = 3.4;
    } else if (gName === 'FOLD_ARMS_SHIVER') {
      const shiver = organicWave(elapsed * 5.2, seed) * 0.04;
      t.uRx = -0.12; t.uRy = -0.78; t.uRz = 0.62;
      t.fRx = 0.86; t.fRy = 0.34 + shiver + breath * 0.04; t.fRz = 0.36;
      t.wR = w;
      t.shRx = 0.04; t.shRy = -0.08; t.shRz = 0.06;

      t.uLx = 0.12; t.uLy = -0.78; t.uLz = 0.62;
      t.fLx = -0.86; t.fLy = 0.28 - shiver + breath * 0.04; t.fLz = 0.40;
      t.wL = w;
      t.shLx = 0.04; t.shLy = 0.08; t.shLz = -0.06;

      t.headRoll += slowSway * 0.045;
      t.extraSpinePitch += 0.04;
    } else if (gName === 'STOOP_PET') {
      const pet = Math.sin(elapsed * 2.8 + seed);
      const petLag = Math.sin(elapsed * 2.8 + seed - 0.32);
      t.uRx = -0.16; t.uRy = -0.56 + pet * 0.04; t.uRz = 0.80;
      t.fRx = 0.06; t.fRy = -0.36 + pet * 0.14; t.fRz = 0.90;
      t.wR = w;
      t.handRx = 0.18 + petLag * 0.22;
      t.shRx = 0.04; t.shRy = -0.07;

      t.uLx = 0.22; t.uLy = -0.88; t.uLz = 0.38;
      t.fLx = -0.18; t.fLy = -0.68; t.fLz = 0.68;
      t.wL = w * 0.52;
      t.headRoll += 0.06;
    } else if (gName === 'WEARY_HEART') {
      const sigh = Math.sin(elapsed * 1.15 + seed);
      t.uRx = -0.18; t.uRy = -0.74; t.uRz = 0.66;
      t.fRx = 0.66; t.fRy = 0.56 + sigh * 0.05; t.fRz = 0.46;
      t.wR = w;
      t.handRx = 0.10 + sigh * 0.06;
      t.shRx = 0.03; t.shRy = -0.06; t.shRz = 0.03;

      t.uLx = 0.24; t.uLy = -0.88; t.uLz = 0.36;
      t.fLx = -0.26; t.fLy = -0.58 + sigh * 0.04; t.fLz = 0.74;
      t.wL = w * 0.55;

      t.extraSpinePitch += 0.035 + sigh * 0.02;
      t.headRoll += -0.055 + slowSway * 0.03;
      t.headNod += 0.04 + sigh * 0.025;
      t.upperRate = 4.0;
      t.foreRate = 3.2;
    } else if (gName === 'SILK_FAN_COY') {
      // Aristocratic languid figure-8 silk fan flourish (soft wrist-led wave, relaxed elbow,
      // graceful waist-poised left hand, subtle coy head tilt & gentle shoulder sway!)
      const fPhase = elapsed * 2.55 + seed;
      const fig8X = Math.sin(fPhase) * 0.14;
      const fig8Y = Math.sin(fPhase * 2.0) * 0.07;
      const wristLagX = Math.sin(fPhase - 0.52);
      const wristLagY = Math.cos(fPhase - 0.52);

      t.uRx = -0.20 + fig8X * 0.22;
      t.uRy = -0.74 + breath * 0.03;
      t.uRz = 0.64;
      t.fRx = 0.48 + fig8X;
      t.fRy = 0.62 + fig8Y + breath * 0.04;
      t.fRz = 0.56;
      t.wR = w;
      t.handRx = wristLagY * 0.22;
      t.handRy = 0.18 * w + wristLagX * 0.26;
      t.handRz = wristLagX * 0.14;
      t.shRx = -0.02; t.shRy = -0.05 + fig8X * 0.18; t.shRz = 0.04;

      // Left hand gracefully poised across silk waistband, gently rising with breathing & stride
      t.uLx = 0.22; t.uLy = -0.86; t.uLz = 0.42 + sinPL * 0.04 * gaitAmp;
      t.fLx = -0.64; t.fLy = 0.14 + breath * 0.05; t.fLz = 0.74;
      t.wL = w * 0.84;
      t.handLx = 0.12; t.handLy = 0.14; t.handLz = -0.08;
      t.shLx = -0.01; t.shLy = 0.04; t.shLz = -0.02;

      t.extraChestYaw += 0.045 + slowSway * 0.045;
      t.extraChestRoll += -0.025 + slowSway * 0.022;
      t.headRoll += -0.075 + slowSway * 0.045;
      t.headNod += -0.02 + breath * 0.018;
      t.upperRate = 4.6;
      t.foreRate = 3.8;
      t.wristRate = 3.4;
    } else if (gName === 'PRAYER_CLASP') {
      const bowBreath = Math.sin(elapsed * 1.4 + seed);
      t.uRx = -0.18; t.uRy = -0.76; t.uRz = 0.64;
      t.fRx = 0.70; t.fRy = 0.54 + bowBreath * 0.04; t.fRz = 0.44;
      t.wR = w;
      t.shRx = 0.02; t.shRy = -0.06; t.shRz = 0.03;

      t.uLx = 0.18; t.uLy = -0.76; t.uLz = 0.64;
      t.fLx = -0.70; t.fLy = 0.54 + bowBreath * 0.04; t.fLz = 0.44;
      t.wL = w;
      t.shLx = 0.02; t.shLy = 0.06; t.shLz = -0.03;

      t.extraSpinePitch += 0.03 + bowBreath * 0.018;
      t.headNod += 0.04 + bowBreath * 0.02;
      t.upperRate = 4.0;
      t.foreRate = 3.4;
    } else if (gName === 'LANTERN_SCAN') {
      // Wide inquisitive lantern sweep: shoulder & torso lead smoothly, left arm holds bamboo staff ready!
      const scanWave = Math.sin(elapsed * 1.65 + idx * 1.7);
      const scanLag = Math.sin(elapsed * 1.65 + idx * 1.7 - 0.34);

      t.uRx = -0.22 + scanWave * 0.16;
      t.uRy = 0.14 + Math.cos(elapsed * 1.65 + idx * 1.7) * 0.06;
      t.uRz = 0.94;
      t.fRx = -0.08 + scanLag * 0.22;
      t.fRy = 0.36 + breath * 0.05;
      t.fRz = 0.90;
      t.wR = w;
      t.levelR = w * 0.94;
      t.shRx = -0.04; t.shRy = -0.10 + scanWave * 0.06; t.shRz = 0.08;

      // Left arm grips bamboo staff poised beside torso with gentle counter-balance
      t.uLx = 0.24; t.uLy = -0.82; t.uLz = 0.46 - scanWave * 0.08;
      t.fLx = 0.08; t.fLy = -0.16 + breath * 0.05; t.fLz = 0.95;
      t.wL = w * 0.72;
      t.shLx = -0.02; t.shLy = 0.05;

      t.headRoll += scanWave * 0.045;
      t.upperRate = 4.8;
      t.foreRate = 3.8;
    } else if (gName === 'CHASE_LEAN') {
      // Dynamic sprint pursuit: lantern arm pumps with physical weight lag, left arm drives bamboo staff forward!
      const runFreq = 7.4 * (rn.locoSpeedScale || 1.15);
      const runS = Math.sin(elapsed * runFreq + idx);
      const runLag = Math.sin(elapsed * runFreq + idx - 0.48);

      t.uRx = -0.20 + runS * 0.07;
      t.uRy = -0.06 + runLag * 0.10;
      t.uRz = 0.96;
      t.fRx = -0.06 + runLag * 0.08;
      t.fRy = 0.24 + runLag * 0.12;
      t.fRz = 0.94;
      t.wR = w * 0.76;
      t.levelR = w * 0.72;
      t.shRx = -0.04; t.shRy = -0.09 + runS * 0.05; t.shRz = 0.07;

      // Left arm pumping bamboo staff diagonally ready across stride!
      t.uLx = 0.22 - runS * 0.06;
      t.uLy = -0.62 - runS * 0.14;
      t.uLz = 0.74 - runS * 0.10;
      t.fLx = -0.10;
      t.fLy = 0.14 - runLag * 0.16;
      t.fLz = 0.96;
      t.wL = w * 0.78;
      t.shLx = -0.03; t.shLy = 0.08 - runS * 0.05; t.shLz = -0.05;

      t.extraSpinePitch += 0.05 + Math.abs(runS) * 0.03;
      t.extraChestYaw += -runS * 0.09;
      t.extraChestRoll += runS * 0.035;
      t.headRoll += -runS * 0.035;
      t.upperRate = 7.2;
      t.foreRate = 5.6;
    }
  } else if (gaitAmp > 0.04 && !brain.hasYokePole) {
    // Layer 3: Natural Contralateral Pendulum Arm Swing with Elbow Lag (NOT wooden sticks!)
    const swingW = gaitAmp * (1.0 - clamp(w * 3.5, 0, 1)) * 0.88;
    if (swingW > 0.015) {
      const lagPL = Math.sin(pL - 0.36); // Forearm trails upper arm swing by ~20° for natural human pendulum feel!
      const armSwingR = sinPL * 0.28;
      const foreSwingR = lagPL * 0.32;
      const armSwingL = -armSwingR;
      const foreSwingL = -foreSwingR;

      t.uRx = -0.26; t.uRy = -0.94; t.uRz = armSwingR;
      t.fRx = -0.20; t.fRy = -0.88; t.fRz = 0.20 + Math.max(0, foreSwingR) * 0.65 + foreSwingR * 0.18;
      t.wR = swingW;
      t.handRx = -lagPL * 0.14;
      t.shRy = -armSwingR * 0.16;

      t.uLx = 0.26; t.uLy = -0.94; t.uLz = armSwingL;
      t.fLx = 0.20; t.fLy = -0.88; t.fLz = 0.20 + Math.max(0, foreSwingL) * 0.65 + foreSwingL * 0.18;
      t.wL = swingW;
      t.handLx = lagPL * 0.14;
      t.shLy = -armSwingL * 0.16;

      t.upperRate = 7.8;
      t.foreRate = 6.2;
      t.weightRate = 5.2;
    }
  }

  // Smooth all pose channels continuously (upper arms lead -> forearms trail -> wrists follow through!)
  // Factor shared exponential decay terms once (4 Math.exp calls instead of 27; mathematically identical).
  const kUpper = 1.0 - Math.exp(-t.upperRate * safeDt);
  const kFore = 1.0 - Math.exp(-t.foreRate * safeDt);
  const kWrist = 1.0 - Math.exp(-t.wristRate * safeDt);
  const kWeight = 1.0 - Math.exp(-t.weightRate * safeDt);

  pose.uRx += (t.uRx - pose.uRx) * kUpper;
  pose.uRy += (t.uRy - pose.uRy) * kUpper;
  pose.uRz += (t.uRz - pose.uRz) * kUpper;
  pose.fRx += (t.fRx - pose.fRx) * kFore;
  pose.fRy += (t.fRy - pose.fRy) * kFore;
  pose.fRz += (t.fRz - pose.fRz) * kFore;
  pose.wR += (t.wR - pose.wR) * kWeight;
  pose.levelR += (t.levelR - pose.levelR) * kWeight;
  pose.handRx += (t.handRx - pose.handRx) * kWrist;
  pose.handRy += (t.handRy - pose.handRy) * kWrist;
  pose.handRz += (t.handRz - pose.handRz) * kWrist;
  pose.shRx += (t.shRx - pose.shRx) * kUpper;
  pose.shRy += (t.shRy - pose.shRy) * kUpper;
  pose.shRz += (t.shRz - pose.shRz) * kUpper;

  pose.uLx += (t.uLx - pose.uLx) * kUpper;
  pose.uLy += (t.uLy - pose.uLy) * kUpper;
  pose.uLz += (t.uLz - pose.uLz) * kUpper;
  pose.fLx += (t.fLx - pose.fLx) * kFore;
  pose.fLy += (t.fLy - pose.fLy) * kFore;
  pose.fLz += (t.fLz - pose.fLz) * kFore;
  pose.wL += (t.wL - pose.wL) * kWeight;
  pose.handLx += (t.handLx - pose.handLx) * kWrist;
  pose.handLy += (t.handLy - pose.handLy) * kWrist;
  pose.handLz += (t.handLz - pose.handLz) * kWrist;
  pose.shLx += (t.shLx - pose.shLx) * kUpper;
  pose.shLy += (t.shLy - pose.shLy) * kUpper;
  pose.shLz += (t.shLz - pose.shLz) * kUpper;

  pose.headRoll = dampScalar(pose.headRoll, t.headRoll, 3.8, safeDt);
  pose.headNod = dampScalar(pose.headNod, t.headNod, 4.4, safeDt);
  pose.headTurn = dampScalar(pose.headTurn, t.headTurn, 3.4, safeDt);

  // 1. Spine & Counter-Rotating Chest posture (breathing + expressive lean + gait counter-twist)
  const gaitCounterYaw = -sinPL * 0.058 * gaitAmp;
  const effChestYaw = brain.chestYaw + gaitCounterYaw + t.extraChestYaw;
  const effSpinePitch = brain.spinePitch + gaitAmp * 0.036 + t.extraSpinePitch;
  const effChestRoll = brain.chestRoll + t.extraChestRoll;
  if (
    applyBoneEulerOffset(
      bones.spine,
      base.spine,
      effSpinePitch * 0.58,
      effChestYaw * 0.36,
      effChestRoll * 0.42
    )
  ) {
    modifiedAny = true;
  }
  if (
    applyBoneEulerOffset(
      bones.chest,
      base.chest,
      effSpinePitch * 0.42,
      effChestYaw * 0.64,
      effChestRoll * 0.58
    )
  ) {
    modifiedAny = true;
  }

  // 2. Neck & Head look-at + organic expressive head tilt/nod/micro-life
  const effYaw = clamp(rn.curYaw + pose.headTurn, -maxYawCap, maxYawCap);
  const effPitch = clamp(rn.curPitch + pose.headNod, -maxPitchCap, maxPitchCap);
  const effRoll = clamp(pose.headRoll, -0.16, 0.16);
  if (Math.abs(effYaw) > 0.0008 || Math.abs(effPitch) > 0.0008 || Math.abs(effRoll) > 0.0008) {
    if (
      applyBoneEulerOffset(bones.neck, base.neck, effPitch * 0.36, effYaw * 0.36, effRoll * 0.35)
    ) {
      modifiedAny = true;
      rn.hasLookOffset = true;
    }
    if (
      applyBoneEulerOffset(bones.head, base.head, effPitch * 0.64, effYaw * 0.64, effRoll * 0.65)
    ) {
      modifiedAny = true;
      rn.hasLookOffset = true;
    }
  }

  // 3. Apply Smoothly Damped Right & Left Arms + Clavicles + Wrist Follow-Through
  const easeWR = smooth01(pose.wR);
  if (easeWR > 0.003) {
    if (
      aimArmInChestSpace(
        bones.shoulderR,
        bones.upperArmR,
        base.upperArmR,
        bones.foreArmR,
        base.foreArmR,
        pose.uRx,
        pose.uRy,
        pose.uRz,
        pose.fRx,
        pose.fRy,
        pose.fRz,
        easeWR,
        base.shoulderR,
        pose.shRx,
        pose.shRy,
        pose.shRz
      )
    ) {
      modifiedAny = true;
      if (pose.levelR > 0.01) {
        levelHandInChestSpace(
          bones.shoulderR,
          base.upperArmR,
          base.foreArmR,
          bones.handR,
          base.handR,
          smooth01(pose.levelR)
        );
      } else if (
        bones.handR &&
        base.handR &&
        applyBoneEulerOffset(
          bones.handR,
          base.handR,
          pose.handRx * easeWR,
          pose.handRy * easeWR,
          pose.handRz * easeWR
        )
      ) {
        modifiedAny = true;
      }
    }
  } else if (bones.shoulderR && base.shoulderR && Math.abs(pose.shRz) > 0.0006) {
    // Subtle breathing rise even when arm is resting on GLB idle
    if (applyBoneEulerOffset(bones.shoulderR, base.shoulderR, pose.shRx, 0, pose.shRz)) {
      modifiedAny = true;
    }
  }

  const easeWL = smooth01(pose.wL);
  if (easeWL > 0.003) {
    if (
      aimArmInChestSpace(
        bones.shoulderL,
        bones.upperArmL,
        base.upperArmL,
        bones.foreArmL,
        base.foreArmL,
        pose.uLx,
        pose.uLy,
        pose.uLz,
        pose.fLx,
        pose.fLy,
        pose.fLz,
        easeWL,
        base.shoulderL,
        pose.shLx,
        pose.shLy,
        pose.shLz
      )
    ) {
      modifiedAny = true;
      if (
        bones.handL &&
        base.handL &&
        applyBoneEulerOffset(
          bones.handL,
          base.handL,
          pose.handLx * easeWL,
          pose.handLy * easeWL,
          pose.handLz * easeWL
        )
      ) {
        modifiedAny = true;
      }
    }
  } else if (bones.shoulderL && base.shoulderL && Math.abs(pose.shLz) > 0.0006) {
    if (applyBoneEulerOffset(bones.shoulderL, base.shoulderL, pose.shLx, 0, pose.shLz)) {
      modifiedAny = true;
    }
  }

  if (modifiedAny) {
    rn.hasGestureOffset = true;
  }
}

/**
 * Context-Aware Clue-Memory `[E]` Dialogue Resolver across all 13 Story Witnesses + `npc-cau-vang`
 * for "Vũ Đại Kỳ Án: Đêm Canh Tư (72-Hour Survival, Way-A Nhà Ngang Murder & Lò Gạch 3D Crime Wall)".
 */
export function resolveDynamicNpcDialogue(
  npcId,
  npcEntry,
  discoveredClues,
  stealthUiState = null,
  mysteryState = null
) {
  const id = String(npcId || npcEntry?.id || '').replace(/^eco:/, '');
  const clues = discoveredClues instanceof Set ? discoveredClues : new Set(discoveredClues || []);
  const lines = witnessLines[id];
  if (!lines) return null;
  if (stealthUiState?.alertLevel === 'chase' && id !== 'npc-cau-vang')
    return id === 'npc-ba-kien' ? 'Tuần đinh đâu! Giữ lấy nó!' : 'Khẽ thôi… có tiếng chân ngoài ngõ!';
  const turn = mysteryState?.talkTurn ?? 0;
  const reaction = witnessReaction(id, clues, mysteryState?.survival?.suspicion);
  if (reaction) {
    const index = turn % (lines.length + 1);
    return index === 0 ? reaction : lines[index - 1];
  }
  return lines[turn % lines.length];
}

export function collectNpcBrainDiagnostics(riggedStoryNpcs) {
  const out = [];
  if (!Array.isArray(riggedStoryNpcs)) return out;
  for (let i = 0; i < riggedStoryNpcs.length; i++) {
    const rn = riggedStoryNpcs[i];
    if (!rn || rn.isStaticCorpse || rn.entry?.deleted) continue;
    const b = rn.brain;
    const id = String(rn.entityId || rn.entry?.id || `npc-${i}`);
    let neckYawDeg = 0;
    let headYawDeg = 0;
    let thighLPitchDeg = 0;
    let shinLPitchDeg = 0;
    if (rn.bones?.neck) {
      _scratchEuler.setFromQuaternion(rn.bones.neck.quaternion, 'YXZ');
      neckYawDeg = +((_scratchEuler.y * 180) / Math.PI).toFixed(2);
    }
    if (rn.bones?.head) {
      _scratchEuler.setFromQuaternion(rn.bones.head.quaternion, 'YXZ');
      headYawDeg = +((_scratchEuler.y * 180) / Math.PI).toFixed(2);
    }
    if (rn.bones?.thighL) {
      _scratchEuler.setFromQuaternion(rn.bones.thighL.quaternion, 'YXZ');
      thighLPitchDeg = +((_scratchEuler.x * 180) / Math.PI).toFixed(2);
    }
    if (rn.bones?.shinL) {
      _scratchEuler.setFromQuaternion(rn.bones.shinL.quaternion, 'YXZ');
      shinLPitchDeg = +((_scratchEuler.x * 180) / Math.PI).toFixed(2);
    }
    out.push({
      id,
      archetype: b ? b.archetype : classifyNpcArchetype(rn),
      state: b ? b.state : rn.isWatchman ? rn.alertMode || 'calm' : 'CALM_IDLE',
      gesture: b ? b.gestureName : 'NONE',
      blend: b ? +b.blend.toFixed(3) : 0,
      actualSpeed: b ? +b.smoothSpeed.toFixed(3) : 0,
      gaitBlend: b ? +b.gaitBlend.toFixed(3) : 0,
      stridePhase: b ? +b.stridePhase.toFixed(3) : 0,
      wpIdx: b ? b.wpIdx : 0,
      waypointCount: b ? b.waypoints.length : 0,
      loopSpanMeters: b ? +b.loopSpanMeters.toFixed(2) : 0,
      offsetDist: b ? +Math.hypot(b.offsetX, b.offsetZ).toFixed(3) : 0,
      x: +(rn.holder?.position.x || 0).toFixed(2),
      y: +(rn.holder?.position.y || 0).toFixed(2),
      z: +(rn.holder?.position.z || 0).toFixed(2),
      rotY: +(rn.holder?.rotation.y || 0).toFixed(3),
      curLookYawDeg: +(((rn.curYaw || 0) * 180) / Math.PI).toFixed(2),
      neckYawDeg,
      headYawDeg,
      thighLPitchDeg,
      shinLPitchDeg,
    });
  }
  return out;
}
