import * as THREE from 'three';
import { getTerrainElevation } from '../config/villageConfig.js';

const KILN_CX = -61.56;
const KILN_CZ = -7.3;

const NHA_NGANG_CX = -52.4;
const NHA_NGANG_CZ = -13.6;
const NHA_NGANG_ROT = (155.0 * Math.PI) / 180.0;

function buildFallbackNhaNgangWakePose() {
  const floorY = getTerrainElevation(NHA_NGANG_CX, NHA_NGANG_CZ) + 0.21;
  const wakeX = -52.68;
  const wakeZ = -13.96;
  const corpseX = -52.15;
  const corpseZ = -13.45;
  const dx = corpseX - wakeX;
  const dz = corpseZ - wakeZ;
  const horiz = Math.max(0.4, Math.hypot(dx, dz));
  return {
    x: wakeX,
    y: floorY,
    z: wakeZ,
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(0.26 - 1.02, horiz),
    crouch: true,
  };
}

function buildKilnSafeHouseWakePose() {
  const floorY = getTerrainElevation(KILN_CX, KILN_CZ) + 0.02;
  return {
    x: -61.85,
    y: floorY,
    z: -7.15,
    yaw: 0.48,
    pitch: -0.05,
    crouch: false,
  };
}

function smooth01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function smoother01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Non-repeating multi-harmonic handheld 35mm camera breathing & footstep micro-jolt
 * (zero heap allocation; writes into reusable `_shakeOut`).
 */
const _shakeOut = { x: 0, y: 0, roll: 0 };
function sampleHandheldRig(t, posAmp = 0.025, rollAmp = 0.014, stepFreq = 0) {
  const bx =
    Math.sin(t * 1.37) * 0.52 +
    Math.sin(t * 2.93 + 1.1) * 0.31 +
    Math.cos(t * 4.71 + 0.4) * 0.17;
  const by =
    Math.sin(t * 1.83 + 0.6) * 0.55 +
    Math.cos(t * 3.47 + 2.1) * 0.29 +
    Math.sin(t * 5.89) * 0.16;
  const stepImpact =
    stepFreq > 0 ? Math.pow(Math.max(0, Math.sin(t * stepFreq)), 4.0) * -0.45 : 0;
  const br =
    Math.sin(t * 1.19 + 0.3) * 0.58 +
    Math.sin(t * 2.61 + 1.7) * 0.28 +
    Math.cos(t * 4.13) * 0.14;
  _shakeOut.x = bx * posAmp;
  _shakeOut.y = (by + stepImpact) * posAmp;
  _shakeOut.roll = br * rollAmp * 0.48;
  return _shakeOut;
}

const SUBTITLE_CUE_LIST = [
  {
    start: 0.35,
    end: 4.95,
    location: 'CỔNG LÀNG VŨ ĐẠI · ĐÊM MƯA PHÙN THÁNG MƯỜI',
    speaker: 'BẢY NĂM TÙ ĐÀY TRỞ VỀ',
    text: 'Bảy năm lao tù không giết nổi Chí Phèo, nhưng đã bào mòn sạch sẽ gã canh điền hiền lành năm xưa.',
  },
  {
    start: 5.15,
    end: 9.45,
    location: 'HỒI TƯỞNG · ĐƯỜNG GẠCH ĐẦU LÀNG · CANH BA',
    speaker: 'KẺ KHÔNG NHÀ, KHÔNG ĐẤT',
    text: 'Hắn bước về làng với cái đầu trọc lốc, mặt chằng chịt sẹo và mối hận ngùn ngụt nhắm thẳng vào nhà Bá Kiến — kẻ đã đẩy hắn vào chốn ngục tù.',
  },
  {
    start: 9.85,
    end: 16.55,
    location: 'CỔNG TAM QUAN DINH CƠ BÁ KIẾN',
    speaker: 'HƯƠNG THÔN MỤC NÁT',
    text: 'Giữa đêm mưa lạnh chốn hương thôn mục nát, thứ duy nhất hắn còn lại là hơi men rẻ tiền và lời chửi thề rạch mặt ăn vạ trước cổng nhà họ Bá.',
  },
  {
    start: 17.05,
    end: 23.55,
    location: 'LỐI MÒN VƯỜN CHUỐI · NHÀ NGANG BÁ KIẾN',
    speaker: 'LỜI NHẮN MA & CHÉN RƯỢU ĐỘC',
    text: 'Tự Lãng bảo cậu Cường có thưởng. Chí đến Nhà Ngang. Trên phản đã có một chén rượu. Sao rượu hôm nay đắng thế?',
  },
  {
    start: 23.95,
    end: 29.15,
    location: 'NỀN GẠCH NHÀ NGANG · GIỮA CANH TƯ',
    speaker: 'HIỆN TRƯỜNG GIẢ TRONG BÓNG TỐI',
    text: 'Nền gạch lạnh ngắt. Có tiếng lá chuối sột soạt. Chí cố mở mắt mà không sao nhấc nổi đầu.',
  },
  {
    start: 29.45,
    end: 32.05,
    location: 'NHÀ NGANG CUỐI VƯỜN CHUỐI · GIỜ 0 / 72 GIỜ',
    speaker: 'CANH TƯ · TIẾNG MÕ PHÁT HIỆN ÁN MẠNG',
    text: 'Chí tỉnh dậy bên xác Lý Cường. Tiếng cụ Bá ngoài hiên. “Ba ngày. Mày tìm ra đứa giết con tao và cuốn sổ, hay để tao giải lên phủ?”',
  },
];

const TOTAL_CUTSCENE_DURATION = 32.2;
const TOTAL_CAPTURE_DURATION = 6.6;
const TOTAL_SOFT_FAIL_DURATION = 2.65;
const TOTAL_EXTORT_DURATION = 6.45;
const PROLOGUE_EYEBROW = 'VŨ ĐẠI KỲ ÁN · THÁNG MƯỜI 1941';
const CAPTURE_EYEBROW = 'SA LƯỚI TUẦN ĐINH · ÁP GIẢI PHỦ ĐƯỜNG';
const SOFT_FAIL_EYEBROW = 'SA LƯỚI TUẦN ĐINH · TRỪ 6 GIỜ SINH TỒN';
const EXTORT_EYEBROW = 'NGHỆ THUẬT CHÍ PHÈO · CHỬI ĐỔNG & RẠCH MẶT ĂN VẠ';

function buildExtortSubtitles(targetNpcId) {
  const clean = String(targetNpcId || '').replace(/^eco:/, '');
  if (clean === 'npc-tu-lang') {
    return [
      {
        start: 0.08,
        end: 2.02,
        lineId: 'extort-tulang-0',
        speakerId: 'chi-pheo',
        location: 'MIẾU THỔ THẦN CỔ · BỜ BẮC SÔNG CHÂU GIANG',
        speaker: 'CHÍ PHÈO ĐẬP VÒ SÀNH GÀO CHỬI',
        text: '“Ối làng nước Vũ Đại ôi! Lão Tự Lãng nhận bạc đâm thuê, lừa ông xuống Nhà Ngang uống rượu độc để gài án chém đầu cho ông đây này!”',
      },
      {
        start: 2.12,
        end: 4.08,
        lineId: 'extort-tulang-1',
        speakerId: 'chi-pheo',
        location: 'MIẾU THỔ THẦN CỔ · MÁU ĐỔ TRƯỚC HƯƠNG ÁN',
        speaker: 'VUNG MẢNH SÀNH RẠCH MẶT ĂN VẠ',
        text: 'Xoẹt! Chí Phèo nghiến răng rạch mảnh sành ngang má, máu nóng văng đỏ mặt: “Ông nằm chết vạ ngay trước miếu — mày không khai đứa nào thuê thì cả lò nhà mày mọt gông!”',
      },
      {
        start: 4.18,
        end: 6.36,
        lineId: 'npc-tu-lang-confess',
        speakerId: 'npc-tu-lang',
        location: 'THU ĐƯỢC +2 HÀO BẠC, +1 BẦU RƯỢU · MỞ KHÓA MANH MỐI [M13/ĐC1]',
        speaker: 'THẦY CÚNG TỰ LÃNG QUỲ SỤP KHAI THẬT',
        text: 'Tự Lãng xanh mặt quỳ thụp đẩy 2 hào bạc trắng cùng bầu rượu ra đất: “Con lạy anh Chí! Là người đàn bà trùm khăn lụa thơm mùi phấn sáp trong dinh cụ Bá thuê lão!”',
      },
    ];
  }
  if (clean === 'npc-doi-tao') {
    return [
      {
        start: 0.08,
        end: 2.02,
        lineId: 'extort-doitao-0',
        speakerId: 'chi-pheo',
        location: 'GIA TRANG ĐỘI TẢO · XÓM BẮC LÀNG VŨ ĐẠI',
        speaker: 'CHÍ PHÈO ĐẬP MẢNH CHAI LA LÀNG',
        text: '“Ối làng nước ôi! Thằng Đội Tảo cho đàn em rình bờ tường vườn chuối định đổ vấy án giết thằng Lý Cường lên cổ bố mày đây này!”',
      },
      {
        start: 2.12,
        end: 4.08,
        lineId: 'extort-doitao-1',
        speakerId: 'chi-pheo',
        location: 'SÂN GẠCH GIA TRANG · RẠCH MẶT ĐỔ MÁU',
        speaker: 'VUNG MẢNH SÀNH RẠCH MẶT ĂN VẠ',
        text: 'Xoẹt! Chí vung mảnh sành rạch toạc gò má đầy sẹo: “Hôm nay ông đổ máu nằm vạ ngay giữa cổng nhà mày cho tuần đinh cả tổng kéo tới khám nhà!”',
      },
      {
        start: 4.18,
        end: 6.36,
        lineId: 'npc-doi-tao-deny',
        speakerId: 'npc-doi-tao',
        location: 'THU ĐƯỢC +2 HÀO BẠC, +1 BẦU RƯỢU · MỞ KHÓA MANH MỐI [BẪY 1]',
        speaker: 'ĐỘI TẢO TÁI MẶT QUĂNG BẠC ĐUỔI KHÉO',
        text: 'Đội Tảo tái mặt quăng vội 2 hào bạc trắng và bầu rượu: “Cầm lấy rồi cút ngay! Đàn em tao chỉ đứng ngoài tường hóng mua Sổ Nợ Gốc chứ chưa bước nửa chân vào Nhà Ngang!”',
      },
    ];
  }
  return [
    {
      start: 0.08,
      end: 2.02,
      lineId: 'chi-pheo-extort',
      speakerId: 'chi-pheo',
      location: 'ĐƯỜNG LÀNG VŨ ĐẠI · ĐÊM CANH TƯ',
      speaker: 'CHÍ PHÈO ĐẬP MẢNH SÀNH CHỬI ĐỔNG',
      text: '“Ối làng nước Vũ Đại ôi! Cả cái làng này hùa nhau gài bẫy giết thằng Chí Phèo này rồi!”',
    },
    {
      start: 2.12,
      end: 4.08,
      location: 'ĐƯỜNG LÀNG VŨ ĐẠI · RẠCH MẶT ĂN VẠ',
      speaker: 'VUNG MẢNH SÀNH RẠCH MẶT ĐỔ MÁU',
      text: 'Xoẹt! Mảnh sành sắc lẹm rạch ngang má Chí Phèo, máu tươi túa xuống vạt áo nâu!',
    },
    {
      start: 4.18,
      end: 6.36,
      location: 'THU ĐƯỢC +2 HÀO BẠC, +1 BẦU RƯỢU',
      speaker: 'KHIẾP VÍA QUĂNG BẠC & RƯỢU CẦU XIN',
      text: 'Khiếp vía trước vệt máu ăn vạ, đối phương vội quăng ra 2 hào bạc trắng cùng bầu rượu sành khai hết sự thật!',
    },
  ];
}

// Deterministic blood droplets splattering onto the 35mm camera lens during Beat 2 cheek-slash
const LENS_BLOOD_DROPS = [
  { x: 0.68, y: 0.36, r: 16.5, drip: 36, a: 0.64 },
  { x: 0.74, y: 0.46, r: 10.5, drip: 26, a: 0.56 },
  { x: 0.61, y: 0.28, r: 8.2, drip: 19, a: 0.52 },
  { x: 0.79, y: 0.31, r: 12.8, drip: 31, a: 0.58 },
  { x: 0.64, y: 0.53, r: 7.4, drip: 18, a: 0.48 },
  { x: 0.84, y: 0.52, r: 9.2, drip: 22, a: 0.45 },
  { x: 0.56, y: 0.41, r: 5.8, drip: 14, a: 0.42 },
];

const CAPTURE_SUBTITLE_CUE_LIST = [
  {
    start: 0.12,
    end: 2.12,
    lineId: 'narrator-capture-1',
    speakerId: 'narrator',
    speaker: 'SA LƯỚI TUẦN ĐINH',
    text: 'Ánh đèn tre rọi chói lòa — gậy tuần đinh vung xuống quật Chí Phèo ngã sấp xuống nền đất lạnh!',
  },
  {
    start: 2.28,
    end: 5.78,
    // Resolve the current outcome by text instead of playing the old dual-cause recording.
    lineId: 'narrator-capture-outcome',
    speakerId: 'narrator',
    speaker: 'GÔNG LIM KHÓA CỔ · HẾT ĐƯỜNG SỐNG',
    outcome: true,
    text: 'Chí bị đóng gông giải lên phủ đường!',
  },
];

const SOFT_FAIL_SUBTITLE_CUE_LIST = [
  {
    start: 0.08,
    end: 2.55,
    lineId: 'narrator-soft-fail-1',
    speakerId: 'narrator',
    speaker: 'VỤT GẬY TRE · TỊCH THU TANG VẬT CHƯA GHIM',
    text: 'Tuần đinh lục soát tịch thu tang vật trong vạt áo, quẳng xác Chí về Lò Gạch Cũ — Mất trắng 6 Giờ trong quỹ 72 Giờ!',
  },
];

// Deterministic raindrop pool on 35mm camera lens (zero runtime allocation)
const LENS_DROP_COUNT = 22;
const lensDrops = Array.from({ length: LENS_DROP_COUNT }, (_, i) => ({
  x: ((i * 0.6180339887) % 1) * 0.92 + 0.04,
  y: ((i * 0.3819660113) % 1),
  speed: 0.055 + (i % 5) * 0.018,
  len: 0.032 + (i % 4) * 0.016,
  r: 1.4 + (i % 3) * 0.85,
  alpha: 0.12 + (i % 4) * 0.045,
}));

/**
 * Real-Time In-Engine 3D 35mm Cinema Prologue ("Vũ Đại Kỳ Án: Đêm Canh Tư")
 * + Authentic 35mm Nitrate Projector Overlay, Lens Raindrops & Curved Anatomical Wet Eyelids
 * + Real-Time 3D Capture Cutscene ("Gậy Tre Đánh Ngã & Gông Gỗ Lim Khóa Cổ")
 * + Seamless Zero-Cut POV Collapse & Awakening Beside Lý Cường's Corpse Inside Nhà Ngang.
 */
export function createIntroCutsceneDirector({
  scene: _scene,
  camera,
  atmosphere,
  audio,
  voice,
  npcSystem,
  onSetDread,
  onAwakenInKiln,
  onComplete,
} = {}) {
  const resolveNpc = () => (typeof npcSystem === 'function' ? npcSystem() : npcSystem);
  const fallbackWakePose = buildFallbackNhaNgangWakePose();
  const kilnSafeWakePose = buildKilnSafeHouseWakePose();
  const _lookTarget = new THREE.Vector3();
  const _camPos = new THREE.Vector3();
  const _camForward = new THREE.Vector3();
  const _neckWorld = new THREE.Vector3();
  const _neckLocal = new THREE.Vector3();

  /** @type {'idle' | 'playing' | 'awakening' | 'capture_playing' | 'capture_ended' | 'extort_playing'} */
  let phase = 'idle';
  let elapsed = 0;
  let awakenElapsed = 0;
  let awakenDuration = 4.6;
  let currentEyelidAmount = 0;
  let bloodPulseAmount = 0;
  let lensRainAmount = 0;
  let lensBloodAmount = 0;
  let lensBloodDripProgress = 0;

  // Extortion ("Chửi đổng & Rạch mặt ăn vạ") sequence state
  let extortElapsed = 0;
  let extortTargetNpcId = 'npc-tu-lang';
  let extortCues = [];
  let extortBeat1End = 2.1;
  let extortBeat2End = 4.15;
  let extortTotalDuration = TOTAL_EXTORT_DURATION;
  let extortOnComplete = null;
  let extortNpcX = 0;
  let extortNpcZ = 0;
  let extortChiX = 0;
  let extortChiZ = 0;
  let extortFloorY = 0;
  let extortAxisYaw = 0; // Yaw from Chí Phèo -> Witness
  let extortCamSideSign = 1;
  let extortCamDist2 = 1.95;
  let firedExtortSmash = false;
  let firedExtortSlash = false;
  let firedExtortCoins = false;

  // Dynamic voice-synced prologue timeline (6 narrator beats across 5 cinema shots)
  let prologueCues = SUBTITLE_CUE_LIST.map((c, idx) => ({
    ...c,
    lineId: `narrator-intro-${idx + 1}`,
  }));
  let prologueShots = {
    s1End: 9.6,
    s2End: 16.8,
    s3End: 23.8,
    s4End: 29.4,
    totalDuration: TOTAL_CUTSCENE_DURATION,
  };
  let prologuePlayGen = 0;
  let voiceBeatToken = 0;
  /** @type {{ token: number, mode: 'prologue' | 'extort', cueIdx: number, pending: boolean, holdCapRemaining: number } | null} */
  let activeBeatVoice = null;

  // Timed foley flags for the 5-shot prologue
  let nextFootstepAt = 0.75;
  let firedShot2Thunder = false;
  let firedWineGulp = false;
  let firedCupDrop = false;
  let firedCollapseImpact = false;
  let firedShot4Lightning = false;
  let firedShot5BlackoutAudio = false;
  let firedSecondHeartbeat = false;
  let firedAwakenGasp = false;

  let alarmDreadRemaining = 0;
  let alarmBannerTimer = 0;
  let lastCueIdx = -2;

  // Capture sequence state
  let captureElapsed = 0;
  let captureSoftFailMode = false;
  let customSoftFailCue = null;
  let captureCues = CAPTURE_SUBTITLE_CUE_LIST;
  let pendingAwakenPoseOverride = null;
  let pendingRestartCallback = null;
  let firedBeat1Smash = false;
  let firedBeat2Jab = false;
  let firedBeat2CangueLock = false;
  let capStageX = 0;
  let capStageFloorY = 0;
  let capStageZ = 0;
  let capBeat1Yaw = 0;
  let capSolvedYaw = 0;
  let capCamWorldAzimuth = 0;
  let capCamDistStart = 1.98;
  let capCamDistEnd = 1.42;
  let capStartEyeY = 1.52;
  let capStartLookX = 0;
  let capStartLookY = 1.45;
  let capStartLookZ = -1;

  // Self-mounted DOM
  let overlayEl = null;
  let filmCanvasEl = null;
  let filmCtx = null;
  let eyelidTopEl = null;
  let eyelidBotEl = null;
  let topBarEl = null;
  let chapterEyebrowEl = null;
  let locationStampEl = null;
  let titleCardEl = null;
  let progressFillEl = null;
  let skipBtnEl = null;
  let captureRestartBtnEl = null;
  let subWrapEl = null;
  let subSpeakerEl = null;
  let subTextEl = null;
  let alarmBannerEl = null;
  let domAbort = null;

  const hiddenClueGlints = [];

  function setClueGlintsHidden(hide) {
    if (!_scene) return;
    if (hide) {
      if (hiddenClueGlints.length === 0) {
        _scene.traverse((node) => {
          if (node.userData?.moteMesh) {
            hiddenClueGlints.push(node);
          }
        });
      }
      for (let i = 0; i < hiddenClueGlints.length; i++) {
        hiddenClueGlints[i].visible = false;
      }
    } else if (hiddenClueGlints.length > 0) {
      for (let i = 0; i < hiddenClueGlints.length; i++) {
        hiddenClueGlints[i].visible = true;
      }
      hiddenClueGlints.length = 0;
    }
  }

  function ensureDomMounted() {
    if (typeof document === 'undefined') return;
    if (!overlayEl) {
      overlayEl = document.getElementById('intro-cutscene-overlay');
      if (!overlayEl) {
        overlayEl = document.createElement('div');
        overlayEl.id = 'intro-cutscene-overlay';
        overlayEl.className = 'intro-cutscene-overlay';
        overlayEl.setAttribute('aria-live', 'polite');
        overlayEl.innerHTML = `
          <canvas class="intro-film-canvas" width="640" height="360" aria-hidden="true"></canvas>
          <div class="intro-eyelid-top"></div>
          <div class="intro-eyelid-bottom"></div>
          <div class="intro-letterbox-top"></div>
          <div class="intro-letterbox-bottom">
            <div class="intro-timeline-track"><div class="intro-timeline-fill"></div></div>
          </div>
          <div class="intro-top-bar">
            <div class="intro-header-meta">
              <div class="intro-chapter-eyebrow">${PROLOGUE_EYEBROW}</div>
              <div class="intro-location-stamp"></div>
            </div>
            <button type="button" id="btn-skip-intro" class="intro-skip-btn" aria-label="Bỏ qua Mở đầu">
              Bỏ qua mở đầu
            </button>
          </div>
          <div class="intro-title-card" aria-hidden="true">
            <div class="intro-title-kicker">HỒ SƠ ÁN MẠNG ĐÔNG DƯƠNG · ĐẠI HOÀNG</div>
            <div class="intro-title-main">VŨ ĐẠI KỲ ÁN</div>
            <div class="intro-title-sub">THÁNG MƯỜI 1941</div>
          </div>
          <div class="intro-subtitle-wrap">
            <div class="intro-subtitle-speaker"></div>
            <div class="intro-subtitle-text"></div>
          </div>
          <button type="button" id="btn-capture-restart" class="capture-restart-cta" aria-label="Chơi Lại Từ Đầu">
            Chơi Lại Từ Đầu
          </button>
        `;
        document.body.appendChild(overlayEl);
      }
      filmCanvasEl = overlayEl.querySelector('.intro-film-canvas');
      filmCtx = filmCanvasEl ? filmCanvasEl.getContext('2d') : null;
      eyelidTopEl = overlayEl.querySelector('.intro-eyelid-top');
      eyelidBotEl = overlayEl.querySelector('.intro-eyelid-bottom');
      if (eyelidTopEl) eyelidTopEl.style.transition = 'none';
      if (eyelidBotEl) eyelidBotEl.style.transition = 'none';
      topBarEl = overlayEl.querySelector('.intro-top-bar');
      chapterEyebrowEl = overlayEl.querySelector('.intro-chapter-eyebrow');
      locationStampEl = overlayEl.querySelector('.intro-location-stamp');
      titleCardEl = overlayEl.querySelector('.intro-title-card');
      if (titleCardEl) titleCardEl.style.transition = 'none';
      progressFillEl = overlayEl.querySelector('.intro-timeline-fill');
      skipBtnEl = overlayEl.querySelector('.intro-skip-btn');
      subWrapEl = overlayEl.querySelector('.intro-subtitle-wrap');
      subSpeakerEl = overlayEl.querySelector('.intro-subtitle-speaker');
      subTextEl = overlayEl.querySelector('.intro-subtitle-text');
      if (subWrapEl) subWrapEl.classList.add('is-empty');

      captureRestartBtnEl = overlayEl.querySelector('#btn-capture-restart');
      if (!captureRestartBtnEl) {
        captureRestartBtnEl = document.createElement('button');
        captureRestartBtnEl.type = 'button';
        captureRestartBtnEl.id = 'btn-capture-restart';
        captureRestartBtnEl.className = 'capture-restart-cta';
        captureRestartBtnEl.setAttribute('aria-label', 'Chơi Lại Từ Đầu');
        captureRestartBtnEl.textContent = 'Chơi Lại Từ Đầu';
        overlayEl.appendChild(captureRestartBtnEl);
      }
    }

    if (!alarmBannerEl) {
      alarmBannerEl = document.getElementById('intro-alarm-banner');
      if (!alarmBannerEl) {
        alarmBannerEl = document.createElement('div');
        alarmBannerEl.id = 'intro-alarm-banner';
        alarmBannerEl.className = 'intro-alarm-banner';
        alarmBannerEl.setAttribute('role', 'status');
        alarmBannerEl.innerHTML = `
          <div class="intro-alarm-eyebrow">MÕ BÁO ĐỘNG · NHÀ NGANG</div>
          <div class="intro-alarm-body">Tuần đinh đã tới đầu ngõ — mau ẩn mình.</div>
        `;
        document.body.appendChild(alarmBannerEl);
      }
    }

    if (!domAbort) {
      domAbort = new AbortController();
      const { signal } = domAbort;
      const onSkipTrigger = (e) => {
        if (phase !== 'playing' && phase !== 'extort_playing') return;
        e.preventDefault();
        e.stopPropagation();
        if (phase === 'extort_playing') {
          finishExtortSequence();
        } else {
          skipToAwakening();
        }
      };
      if (skipBtnEl) {
        skipBtnEl.addEventListener('click', onSkipTrigger, { signal });
        skipBtnEl.addEventListener('touchend', onSkipTrigger, { passive: false, signal });
      }
      const onCaptureRestartTrigger = (e) => {
        if (phase !== 'capture_ended') return;
        e.preventDefault();
        e.stopPropagation();
        confirmCaptureRestart();
      };
      if (captureRestartBtnEl) {
        captureRestartBtnEl.addEventListener('click', onCaptureRestartTrigger, { signal });
        captureRestartBtnEl.addEventListener('touchend', onCaptureRestartTrigger, {
          passive: false,
          signal,
        });
      }
      if (overlayEl) {
        const onSoftFailTap = (e) => {
          if (phase !== 'capture_playing' || !captureSoftFailMode || captureElapsed < 0.65) return;
          e.preventDefault();
          e.stopPropagation();
          skipToAwakening();
        };
        overlayEl.addEventListener('click', onSoftFailTap, { signal });
        overlayEl.addEventListener('touchend', onSoftFailTap, { passive: false, signal });
      }
      window.addEventListener(
        'keydown',
        (e) => {
          if (phase === 'playing') {
            if (e.code === 'Space' || e.code === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              skipToAwakening();
            }
          } else if (phase === 'extort_playing') {
            if (e.code === 'Space' || e.code === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              finishExtortSequence();
            }
          } else if (phase === 'capture_playing' && captureSoftFailMode) {
            if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              skipToAwakening();
            }
          } else if (phase === 'capture_ended') {
            if (e.code === 'Enter' || e.code === 'Space') {
              e.preventDefault();
              e.stopPropagation();
              confirmCaptureRestart();
            }
          }
        },
        { capture: true, signal }
      );
    }
  }

  function setEyelidClosure(amount01, bloodGlow01 = 0) {
    currentEyelidAmount = Math.max(0, Math.min(1, amount01));
    bloodPulseAmount = Math.max(0, Math.min(1, bloodGlow01));
    if (!eyelidTopEl || !eyelidBotEl) return;
    const c = currentEyelidAmount;
    const topPct = (c - 1.0) * 106.0;
    const botPct = (1.0 - c) * 106.0;
    eyelidTopEl.style.transform = `translate3d(0, ${topPct.toFixed(2)}%, 0)`;
    eyelidBotEl.style.transform = `translate3d(0, ${botPct.toFixed(2)}%, 0)`;
    const op = c <= 0.002 ? '0' : '1';
    eyelidTopEl.style.opacity = op;
    eyelidBotEl.style.opacity = op;
  }

  /**
   * Lightweight 640x360 2D Film & Anatomical Optical Layer (runs ONLY during active cutscenes; 0ms in gameplay):
   * - 24fps 35mm nitrate projector flicker, vertical emulsion hairlines & subtle sepia edge vignette
   * - Cold night raindrops beading & streaking down the lens during exterior Shots 1-3
   * - Curved anatomical wet-eyelid contour with tear-film amber highlight & subsurface crimson blood pulse
   */
  function renderCinemaFilmLayer(tSec, dt) {
    if (!filmCtx || !filmCanvasEl) return;
    const w = filmCanvasEl.width;
    const h = filmCanvasEl.height;
    filmCtx.clearRect(0, 0, w, h);

    if (phase === 'playing' || phase === 'capture_playing' || phase === 'extort_playing') {
      // Warm sepia-amber edge vignette burn
      const edgeGrad = filmCtx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        h * 0.28,
        w * 0.5,
        h * 0.5,
        w * 0.62
      );
      edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
      edgeGrad.addColorStop(0.74, 'rgba(18, 10, 5, 0.14)');
      edgeGrad.addColorStop(1, 'rgba(6, 3, 2, 0.32)');
      filmCtx.fillStyle = edgeGrad;
      filmCtx.fillRect(0, 0, w, h);

    }

    // 2. Cold Night Rain Streaks on Camera Lens (active in exterior rain shots)
    if (lensRainAmount > 0.01) {
      filmCtx.save();
      filmCtx.lineCap = 'round';
      for (let i = 0; i < LENS_DROP_COUNT; i++) {
        const d = lensDrops[i];
        d.y = (d.y + dt * d.speed) % 1.12;
        const px = (d.x + Math.sin(tSec * 0.7 + i) * 0.008) * w;
        const py = (d.y - 0.06) * h;
        const streakH = d.len * h;
        const a = d.alpha * lensRainAmount;

        const lg = filmCtx.createLinearGradient(px, py - streakH, px, py + d.r);
        lg.addColorStop(0, 'rgba(195, 214, 232, 0)');
        lg.addColorStop(0.75, `rgba(202, 220, 238, ${(a * 0.65).toFixed(3)})`);
        lg.addColorStop(1, `rgba(236, 244, 255, ${a.toFixed(3)})`);
        filmCtx.strokeStyle = lg;
        filmCtx.lineWidth = d.r;
        filmCtx.beginPath();
        filmCtx.moveTo(px + streakH * 0.09, py - streakH);
        filmCtx.lineTo(px, py);
        filmCtx.stroke();

        // Tiny bright refraction bead at bottom tip of raindrop
        filmCtx.fillStyle = `rgba(240, 247, 255, ${(a * 1.15).toFixed(3)})`;
        filmCtx.beginPath();
        filmCtx.arc(px, py, d.r * 0.68, 0, Math.PI * 2);
        filmCtx.fill();
      }
      filmCtx.restore();
    }

    // 2B. Visceral Crimson Blood Splatter on 35mm Lens when Chí Phèo slashes his cheek (`extort_playing`)
    if (lensBloodAmount > 0.01) {
      filmCtx.save();
      const bAmt = Math.max(0, Math.min(1, lensBloodAmount));
      const dripPx = lensBloodDripProgress * 22.0;
      for (let i = 0; i < LENS_BLOOD_DROPS.length; i++) {
        const bd = LENS_BLOOD_DROPS[i];
        const bx = bd.x * w;
        const by = bd.y * h + dripPx * (0.65 + (i % 3) * 0.22);
        const alpha = bd.a * bAmt;

        const rg = filmCtx.createRadialGradient(bx, by, 1.0, bx, by, bd.r);
        rg.addColorStop(0, `rgba(148, 12, 10, ${(alpha * 0.95).toFixed(3)})`);
        rg.addColorStop(0.62, `rgba(105, 7, 7, ${(alpha * 0.78).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(65, 3, 3, 0)');
        filmCtx.fillStyle = rg;
        filmCtx.beginPath();
        filmCtx.arc(bx, by, bd.r, 0, Math.PI * 2);
        filmCtx.fill();

        // Downward blood trickle tail
        const streakLen = bd.drip * (0.35 + lensBloodDripProgress * 0.85);
        const sg = filmCtx.createLinearGradient(bx, by, bx, by + streakLen);
        sg.addColorStop(0, `rgba(128, 9, 9, ${(alpha * 0.74).toFixed(3)})`);
        sg.addColorStop(1, 'rgba(92, 5, 5, 0)');
        filmCtx.strokeStyle = sg;
        filmCtx.lineWidth = Math.max(1.6, bd.r * 0.24);
        filmCtx.lineCap = 'round';
        filmCtx.beginPath();
        filmCtx.moveTo(bx, by);
        filmCtx.lineTo(bx + Math.sin(i * 1.7) * 1.8, by + streakLen);
        filmCtx.stroke();
      }
      filmCtx.restore();
    }

    // 3. Curved Anatomical Wet-Eyelid Aperture & Subsurface Blood Pulse
    if (currentEyelidAmount > 0.005 || bloodPulseAmount > 0.01) {
      const c = currentEyelidAmount;
      // Eye slit half-opening height (curved almond aperture rather than flat straight bars)
      const openFrac = Math.pow(Math.max(0, 1.0 - c), 1.18);
      const halfOpenY = openFrac * (h * 0.62);
      const cy = h * 0.5;

      if (c > 0.015) {
        filmCtx.save();
        // Soft tear-film / wet eyelash diffraction rim around the curved eye opening
        const tearAlpha = Math.sin(Math.min(1, c) * Math.PI) * 0.34;
        if (tearAlpha > 0.015 && c < 0.97) {
          filmCtx.strokeStyle = `rgba(232, 172, 98, ${tearAlpha.toFixed(3)})`;
          filmCtx.lineWidth = 5.5;
          filmCtx.beginPath();
          filmCtx.moveTo(-20, cy);
          filmCtx.quadraticCurveTo(w * 0.5, cy - halfOpenY * 1.25, w + 20, cy);
          filmCtx.quadraticCurveTo(w * 0.5, cy + halfOpenY * 1.25, -20, cy);
          filmCtx.stroke();
        }

        // Upper curved anatomical lid mask (darkens corners anatomically first!)
        filmCtx.fillStyle = '#030202';
        filmCtx.beginPath();
        filmCtx.moveTo(-20, -10);
        filmCtx.lineTo(w + 20, -10);
        filmCtx.lineTo(w + 20, cy + 4);
        filmCtx.quadraticCurveTo(w * 0.5, cy - halfOpenY * 1.32, -20, cy + 4);
        filmCtx.closePath();
        filmCtx.fill();

        // Lower curved anatomical lid mask
        filmCtx.beginPath();
        filmCtx.moveTo(-20, h + 10);
        filmCtx.lineTo(w + 20, h + 10);
        filmCtx.lineTo(w + 20, cy - 4);
        filmCtx.quadraticCurveTo(w * 0.5, cy + halfOpenY * 1.32, -20, cy - 4);
        filmCtx.closePath();
        filmCtx.fill();
        filmCtx.restore();
      }

      // Subsurface dark-crimson blood rush through closed/squinting eyelids during Datura poison & awakening heartbeat
      if (bloodPulseAmount > 0.01) {
        const bg = filmCtx.createRadialGradient(w * 0.5, cy, h * 0.06, w * 0.5, cy, w * 0.58);
        bg.addColorStop(0, `rgba(92, 12, 8, ${(bloodPulseAmount * 0.16).toFixed(3)})`);
        bg.addColorStop(0.65, `rgba(115, 14, 10, ${(bloodPulseAmount * 0.34).toFixed(3)})`);
        bg.addColorStop(1, `rgba(48, 4, 3, ${(bloodPulseAmount * 0.52).toFixed(3)})`);
        filmCtx.fillStyle = bg;
        filmCtx.fillRect(0, 0, w, h);
      }
    }
  }

  function clearCinemaFilmLayer() {
    if (filmCtx && filmCanvasEl) {
      filmCtx.clearRect(0, 0, filmCanvasEl.width, filmCanvasEl.height);
    }
    if (titleCardEl) {
      titleCardEl.classList.remove('is-visible');
      titleCardEl.style.opacity = '0';
    }
    if (locationStampEl) {
      locationStampEl.textContent = captureSoftFailMode
        ? 'Đang tỉnh lại tại Lò Gạch Cũ… (Bấm Space / Nhấp chuột để dậy ngay)'
        : '';
    }
    if (progressFillEl) progressFillEl.style.transform = 'scaleX(0)';
  }

  function hideSubtitle() {
    if (!subWrapEl) return;
    subWrapEl.classList.remove('is-visible');
    subWrapEl.classList.add('is-empty');
    subWrapEl.style.opacity = '0';
    if (subSpeakerEl) subSpeakerEl.textContent = '';
    if (subTextEl) subTextEl.textContent = '';
  }

  function getVoiceTotalSec(lineId, speakerId, text) {
    const timing = voice?.getLineTiming?.(lineId, { speakerId, text });
    if (!timing) return 0;
    const dur = Number.isFinite(timing.durationSec) ? timing.durationSec : 0;
    const pauseSec = Number.isFinite(timing.pauseAfterMs) ? timing.pauseAfterMs / 1000 : 0;
    return Math.max(0, dur + pauseSec);
  }

  function buildSyncedPrologueTimeline() {
    const durations = SUBTITLE_CUE_LIST.map((cue, idx) => {
      const baseDur = Math.max(1.5, cue.end - cue.start);
      const voiceTotal = getVoiceTotalSec(`narrator-intro-${idx + 1}`, 'narrator', cue.text);
      return Math.max(baseDur, voiceTotal);
    });

    const c0Start = 0.35;
    const c0End = c0Start + durations[0];
    const c1Start = c0End + 0.20;
    const c1End = c1Start + durations[1];
    const s1End = Math.max(9.6, c1End + 0.15);

    const c2Start = s1End + 0.25;
    const c2End = c2Start + durations[2];
    const s2End = Math.max(s1End + 7.2, c2End + 0.25);

    const c3Start = s2End + 0.25;
    const c3End = c3Start + durations[3];
    const s3End = Math.max(s2End + 7.0, c3End + 0.25);

    const c4Start = s3End + 0.15;
    const c4End = c4Start + durations[4];
    const s4End = Math.max(s3End + 5.6, c4End + 0.25);

    const c5Start = s4End + 0.05;
    const c5End = c5Start + durations[5];
    const totalDuration = Math.max(s4End + 2.8, c5End + 0.25);

    const starts = [c0Start, c1Start, c2Start, c3Start, c4Start, c5Start];
    const ends = [c0End, c1End, c2End, c3End, c4End, c5End];
    prologueCues = SUBTITLE_CUE_LIST.map((cue, idx) => ({
      ...cue,
      start: starts[idx],
      end: ends[idx],
      lineId: `narrator-intro-${idx + 1}`,
    }));
    prologueShots = { s1End, s2End, s3End, s4End, totalDuration };
  }

  function extendPrologueFromCue(cueIdx, extraSec) {
    if (!Number.isFinite(extraSec) || extraSec <= 0.001) return;
    if (cueIdx < 0 || cueIdx >= prologueCues.length) return;
    prologueCues[cueIdx].end += extraSec;
    for (let j = cueIdx + 1; j < prologueCues.length; j++) {
      prologueCues[j].start += extraSec;
      prologueCues[j].end += extraSec;
    }
    if (cueIdx <= 1) prologueShots.s1End += extraSec;
    if (cueIdx <= 2) prologueShots.s2End += extraSec;
    if (cueIdx <= 3) prologueShots.s3End += extraSec;
    if (cueIdx <= 4) prologueShots.s4End += extraSec;
    prologueShots.totalDuration += extraSec;
  }

  function buildSyncedExtortTimeline(targetNpcId) {
    const base = buildExtortSubtitles(targetNpcId);
    const durs = base.map((cue, idx) => {
      const baseDur = Math.max(idx === 2 ? 2.15 : 1.94, (cue.end || 2.0) - (cue.start || 0.08));
      const voiceTotal = cue.lineId
        ? getVoiceTotalSec(cue.lineId, cue.speakerId || 'chi-pheo', cue.text || '')
        : 0;
      return Math.max(baseDur, voiceTotal);
    });
    const b0Start = 0.08;
    const b0End = b0Start + durs[0];
    extortBeat1End = Math.max(2.10, b0End + 0.08);
    const b1Start = extortBeat1End + 0.02;
    const b1End = b1Start + durs[1];
    extortBeat2End = Math.max(extortBeat1End + 2.05, b1End + 0.07);
    const b2Start = extortBeat2End + 0.03;
    const b2End = b2Start + durs[2];
    extortTotalDuration = Math.max(extortBeat2End + 2.30, b2End + 0.12);
    extortCues = [
      { ...base[0], start: b0Start, end: extortBeat1End - 0.06 },
      { ...base[1], start: b1Start, end: extortBeat2End - 0.06 },
      { ...base[2], start: b2Start, end: extortTotalDuration - 0.09 },
    ];
  }

  function extendExtortFromCue(cueIdx, extraSec) {
    if (!Number.isFinite(extraSec) || extraSec <= 0.001 || extortCues.length < 3) return;
    if (cueIdx < 0 || cueIdx >= extortCues.length) return;
    extortCues[cueIdx].end += extraSec;
    for (let j = cueIdx + 1; j < extortCues.length; j++) {
      extortCues[j].start += extraSec;
      extortCues[j].end += extraSec;
    }
    if (cueIdx === 0) extortBeat1End += extraSec;
    if (cueIdx <= 1) extortBeat2End += extraSec;
    extortTotalDuration += extraSec;
  }

  function clearActiveBeatVoice() {
    voiceBeatToken += 1;
    activeBeatVoice = null;
  }

  function triggerSyncedBeatVoice({ mode, cueIdx, lineId, speakerId, text }) {
    if (!voice?.speakLine) return;
    voiceBeatToken += 1;
    const token = voiceBeatToken;
    const maxHold = mode === 'capture' ? (captureSoftFailMode ? 1.25 : 3.2) : 6.0;
    const tracker = { token, mode, cueIdx, pending: true, holdCapRemaining: maxHold };
    activeBeatVoice = tracker;
    Promise.resolve(
      voice.speakLine(lineId, {
        speakerId,
        text,
        priority: 2,
        includePause: true,
      })
    )
      .then((handle) => {
        if (token !== voiceBeatToken) return;
        if (!handle || !handle.played) {
          tracker.pending = false;
          return;
        }
        const handleTotal =
          (Number.isFinite(handle.durationSec) ? handle.durationSec : 0) +
          (Number.isFinite(handle.pauseAfterMs) ? handle.pauseAfterMs / 1000 : 0);
        if (handleTotal > 0) {
          if (mode === 'prologue' && prologueCues[cueIdx]) {
            const plannedDur = prologueCues[cueIdx].end - prologueCues[cueIdx].start;
            if (handleTotal > plannedDur + 0.05) {
              extendPrologueFromCue(cueIdx, handleTotal - plannedDur);
            }
          } else if (mode === 'extort' && extortCues[cueIdx]) {
            const plannedDur = extortCues[cueIdx].end - extortCues[cueIdx].start;
            if (handleTotal > plannedDur + 0.05) {
              extendExtortFromCue(cueIdx, handleTotal - plannedDur);
            }
          }
        }
        if (handle.finished && typeof handle.finished.then === 'function') {
          handle.finished.then(() => {
            if (token === voiceBeatToken) {
              tracker.pending = false;
            }
          });
        } else {
          tracker.pending = false;
        }
      })
      .catch(() => {
        if (token === voiceBeatToken) {
          tracker.pending = false;
        }
      });
  }

  function syncSubtitleAt(tSec, cueList = prologueCues) {
    if (!subWrapEl || !subSpeakerEl || !subTextEl) return;
    let foundIdx = -1;
    let activeCue = null;
    for (let i = 0; i < cueList.length; i++) {
      const cue = cueList[i];
      if (tSec >= cue.start && tSec <= cue.end) {
        foundIdx = i;
        activeCue = cue;
        break;
      }
    }

    if (foundIdx !== lastCueIdx) {
      lastCueIdx = foundIdx;
      if (foundIdx < 0 || !activeCue) {
        hideSubtitle();
        return;
      }
      subSpeakerEl.textContent = activeCue.speaker || '';
      subTextEl.textContent = activeCue.text || '';
      if (locationStampEl && activeCue.location) {
        locationStampEl.textContent = activeCue.location;
      }
      subWrapEl.classList.remove('is-empty');
      subWrapEl.classList.add('is-visible');
      if (cueList === prologueCues) {
        triggerSyncedBeatVoice({
          mode: 'prologue',
          cueIdx: foundIdx,
          lineId: activeCue.lineId || `narrator-intro-${foundIdx + 1}`,
          speakerId: 'narrator',
          text: activeCue.text,
        });
      } else if (phase === 'extort_playing' && activeCue.lineId) {
        triggerSyncedBeatVoice({
          mode: 'extort',
          cueIdx: foundIdx,
          lineId: activeCue.lineId,
          speakerId: activeCue.speakerId || 'chi-pheo',
          text: activeCue.text,
        });
      } else if (phase === 'capture_playing' && activeCue.lineId) {
        triggerSyncedBeatVoice({
          mode: 'capture',
          cueIdx: foundIdx,
          lineId: activeCue.lineId,
          speakerId: activeCue.speakerId || 'narrator',
          text: activeCue.text,
        });
      }
    }

    // Smooth cinema dissolve envelope on each subtitle plate (0.38s fade-in, 0.38s fade-out)
    if (activeCue) {
      const fadeIn = smooth01((tSec - activeCue.start) / 0.38);
      const fadeOut = smooth01((activeCue.end - tSec) / 0.38);
      const env = Math.min(fadeIn, fadeOut);
      subWrapEl.style.opacity = env.toFixed(3);
      subWrapEl.style.transform = `translate3d(-50%, ${((1 - fadeIn) * 6).toFixed(1)}px, 0)`;
    }
  }

  function aimCameraWithRoll(camX, camY, camZ, lookX, lookY, lookZ, rollRad = 0, fov = 56) {
    if (!camera) return;
    _camPos.set(camX, camY, camZ);
    _lookTarget.set(lookX, lookY, lookZ);
    camera.position.copy(_camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(_lookTarget);
    camera.userData.focusDistance = _camPos.distanceTo(_lookTarget);
    camera.rotation.order = 'YXZ';
    if (Math.abs(rollRad) > 0.0001) {
      camera.rotation.z = rollRad;
    }
    if (Math.abs(camera.fov - fov) > 0.04) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  function resolveWakePose() {
    if (pendingAwakenPoseOverride) {
      return { ...pendingAwakenPoseOverride };
    }
    const npc = resolveNpc();
    const data = npc?.getPrologueSceneData?.() || npc?.getCaptureSceneData?.();
    return data?.kilnWakePose ? { ...data.kilnWakePose } : { ...fallbackWakePose };
  }

  function isPointWallClear(registry, x, z, floorY, radius = 0.34) {
    if (!registry) return true;
    if (typeof registry.isPointClear === 'function' && !registry.isPointClear(x, z)) {
      return false;
    }
    if (typeof registry.resolveCapsuleHorizontal === 'function') {
      const res = registry.resolveCapsuleHorizontal(x, z, floorY, 1.55, radius, {
        skipSoftActors: true,
      });
      if (res && Math.hypot(res.x - x, res.z - z) > 0.06) {
        return false;
      }
    }
    return true;
  }

  function solveCaptureStaging({ x, footY, z, watchmanX, watchmanZ, registry } = {}) {
    const rawX = Number.isFinite(x) ? x : camera ? camera.position.x : 0;
    const rawZ = Number.isFinite(z) ? z : camera ? camera.position.z : 0;
    const rawTerrY = getTerrainElevation(rawX, rawZ);
    const rawFootY = Number.isFinite(footY)
      ? footY
      : registry?.getSurfaceElevation
        ? registry.getSurfaceElevation(rawX, rawZ, rawTerrY)
        : rawTerrY;

    let stageX = rawX;
    let stageZ = rawZ;
    if (typeof registry?.resolveCapsuleHorizontal === 'function') {
      const nudged = registry.resolveCapsuleHorizontal(rawX, rawZ, rawFootY, 1.7, 0.62, {
        skipSoftActors: true,
      });
      if (nudged && Number.isFinite(nudged.x) && Number.isFinite(nudged.z)) {
        stageX = nudged.x;
        stageZ = nudged.z;
      }
    }

    const stageTerrY = getTerrainElevation(stageX, stageZ);
    const stageFloorY =
      typeof registry?.getSurfaceElevation === 'function'
        ? registry.getSurfaceElevation(stageX, stageZ, stageTerrY, rawFootY + 0.65)
        : rawFootY;

    const wx = Number.isFinite(watchmanX) ? watchmanX : stageX;
    const wz = Number.isFinite(watchmanZ) ? watchmanZ : stageZ - 1.2;
    const dWx = wx - stageX;
    const dWz = wz - stageZ;
    const beat1Yaw = Math.hypot(dWx, dWz) > 0.04 ? Math.atan2(dWx, dWz) : 0;

    const preferredStageYaw = beat1Yaw + Math.PI;
    const candidateRadii = [2.04, 1.68, 1.34];
    const obliqueOffsets = [0.34, -0.34];

    let bestScore = -1e9;
    let bestStageYaw = preferredStageYaw;
    let bestCamAzimuth = preferredStageYaw + 0.34;
    let bestDistStart = 1.92;
    let bestDistEnd = 1.40;

    for (let i = 0; i < 12; i++) {
      const candStageYaw = preferredStageYaw + (i * Math.PI * 2) / 12;
      const backX = stageX - Math.sin(candStageYaw) * 0.52;
      const backZ = stageZ - Math.cos(candStageYaw) * 0.52;
      const backClear = isPointWallClear(registry, backX, backZ, stageFloorY, 0.32);

      for (let o = 0; o < obliqueOffsets.length; o++) {
        const camAz = candStageYaw + obliqueOffsets[o];
        const sinAz = Math.sin(camAz);
        const cosAz = Math.cos(camAz);
        let maxClearRadius = 0;

        for (let rIdx = 0; rIdx < candidateRadii.length; rIdx++) {
          const r = candidateRadii[rIdx];
          const cx = stageX + sinAz * r;
          const cz = stageZ + cosAz * r;
          const clearPt = isPointWallClear(registry, cx, cz, stageFloorY, 0.30);
          const hasLos =
            typeof registry?.hasLineOfSight === 'function'
              ? registry.hasLineOfSight(
                  stageX,
                  stageFloorY + 0.92,
                  stageZ,
                  cx,
                  stageFloorY + 0.76,
                  cz
                )
              : true;
          if (clearPt && hasLos) {
            maxClearRadius = r;
            break;
          }
        }

        if (maxClearRadius <= 0) continue;
        const alignBonus = Math.cos(candStageYaw - preferredStageYaw) * 0.35;
        const score = maxClearRadius * 2.0 + (backClear ? 0.75 : 0.0) + alignBonus;
        if (score > bestScore) {
          bestScore = score;
          bestStageYaw = candStageYaw;
          bestCamAzimuth = camAz;
          bestDistStart = Math.min(2.02, maxClearRadius);
          bestDistEnd = Math.max(1.18, maxClearRadius * 0.71);
        }
      }
    }

    return {
      stageX,
      stageFloorY,
      stageZ,
      beat1Yaw,
      solvedStageYaw: bestStageYaw,
      camWorldAzimuth: bestCamAzimuth,
      camDistStart: bestDistStart,
      camDistEnd: bestDistEnd,
    };
  }

  function beginAwakening(durationSec = 4.6) {
    ensureDomMounted();
    clearActiveBeatVoice();
    setClueGlintsHidden(false);
    const npc = resolveNpc();
    npc?.setCutsceneMode?.(false);
    npc?.setCaptureCutsceneMode?.(false);

    audio?.stopPrologueMusic?.(1.3);
    audio?.playDrunkenTinnitus?.(Math.min(4.4, durationSec));
    if (!firedAwakenGasp) {
      firedAwakenGasp = true;
      audio?.playAwakenGasp?.();
    }

    phase = 'awakening';
    awakenElapsed = 0;
    awakenDuration = Math.max(1.2, durationSec);
    lensRainAmount = 0;
    lastCueIdx = -2;

    hideSubtitle();
    if (titleCardEl) titleCardEl.classList.remove('is-visible');
    if (chapterEyebrowEl) chapterEyebrowEl.textContent = PROLOGUE_EYEBROW;
    if (topBarEl) topBarEl.style.display = 'none';
    if (overlayEl) {
      overlayEl.classList.add('is-active', 'is-awakening');
      overlayEl.classList.remove('is-blackout', 'is-capture', 'is-capture-ended');
    }
    setEyelidClosure(1.0, 0.55);
    onSetDread?.(0.92);

    const pose = resolveWakePose();
    pendingAwakenPoseOverride = null;
    onAwakenInKiln?.(pose);
  }

  function finishAwakening() {
    phase = 'idle';
    awakenElapsed = 0;
    lensRainAmount = 0;
    resolveNpc()?.setCaptureCutsceneMode?.(false);
    if (camera) {
      camera.rotation.z = 0;
      camera.fov = 65;
      camera.updateProjectionMatrix();
    }
    onSetDread?.(0.0);
    setEyelidClosure(0.0, 0.0);
    clearCinemaFilmLayer();
    hideSubtitle();
    if (chapterEyebrowEl) chapterEyebrowEl.textContent = PROLOGUE_EYEBROW;
    if (topBarEl) topBarEl.style.display = '';
    if (overlayEl) {
      overlayEl.classList.remove(
        'is-active',
        'is-awakening',
        'is-blackout',
        'is-capture',
        'is-capture-ended'
      );
    }
    onComplete?.();
  }

  function play() {
    ensureDomMounted();
    clearActiveBeatVoice();
    prologuePlayGen += 1;
    const playGen = prologuePlayGen;
    buildSyncedPrologueTimeline();
    if (typeof voice?.loadManifest === 'function') {
      Promise.race([
        voice.loadManifest().catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]).then((loaded) => {
        if (!loaded || phase !== 'playing' || playGen !== prologuePlayGen) return;
        // Re-sync remaining beats with exact manifest durations once manifest is primed
        const curIdx = Math.max(0, lastCueIdx);
        for (let i = curIdx; i < prologueCues.length; i++) {
          const baseDur = Math.max(1.5, SUBTITLE_CUE_LIST[i].end - SUBTITLE_CUE_LIST[i].start);
          const voiceTotal = getVoiceTotalSec(`narrator-intro-${i + 1}`, 'narrator', SUBTITLE_CUE_LIST[i].text);
          const targetDur = Math.max(baseDur, voiceTotal);
          const currentDur = prologueCues[i].end - prologueCues[i].start;
          if (targetDur > currentDur + 0.05) {
            extendPrologueFromCue(i, targetDur - currentDur);
          }
        }
      });
    }
    phase = 'playing';
    elapsed = 0;
    awakenElapsed = 0;
    captureElapsed = 0;
    pendingRestartCallback = null;

    nextFootstepAt = 0.72;
    firedShot2Thunder = false;
    firedWineGulp = false;
    firedCupDrop = false;
    firedCollapseImpact = false;
    firedShot4Lightning = false;
    firedShot5BlackoutAudio = false;
    firedSecondHeartbeat = false;
    firedAwakenGasp = false;
    lensRainAmount = 0.85;
    lastCueIdx = -2;

    const npc = resolveNpc();
    npc?.setCaptureCutsceneMode?.(false);
    npc?.setCutsceneMode?.(true);
    setClueGlintsHidden(true);

    if (chapterEyebrowEl) chapterEyebrowEl.textContent = PROLOGUE_EYEBROW;
    if (locationStampEl) locationStampEl.textContent = 'CỔNG LÀNG VŨ ĐẠI · ĐÊM MƯA PHÙN THÁNG MƯỜI';
    if (topBarEl) topBarEl.style.display = '';
    if (overlayEl) {
      overlayEl.classList.remove('is-awakening', 'is-blackout', 'is-capture', 'is-capture-ended');
      overlayEl.classList.add('is-active');
    }
    setEyelidClosure(1.0, 0.0);
    onSetDread?.(0.22);
    audio?.startPrologueMusic?.();
    update(0.001);
  }

  function playCaptureSequence({
    x,
    y,
    footY,
    z,
    watchmanX,
    watchmanZ,
    registry,
    softFail = false,
    softFailMessage = '',
    wakePose = null,
    onRestartConfirmed,
  } = {}) {
    ensureDomMounted();
    audio?.stopPrologueMusic?.(0.2);
    if (alarmBannerTimer) {
      clearTimeout(alarmBannerTimer);
      alarmBannerTimer = 0;
    }
    alarmBannerEl?.classList.remove('is-visible');
    if (titleCardEl) titleCardEl.classList.remove('is-visible');

    if (camera) {
      camera.getWorldDirection(_camForward);
      capStartLookX = camera.position.x + _camForward.x * 1.4;
      capStartLookY = camera.position.y + _camForward.y * 1.4;
      capStartLookZ = camera.position.z + _camForward.z * 1.4;
    }

    const solved = solveCaptureStaging({ x, footY, z, watchmanX, watchmanZ, registry });
    capStageX = solved.stageX;
    capStageFloorY = solved.stageFloorY;
    capStageZ = solved.stageZ;
    capBeat1Yaw = solved.beat1Yaw;
    capSolvedYaw = solved.solvedStageYaw;
    capCamWorldAzimuth = solved.camWorldAzimuth;
    capCamDistStart = solved.camDistStart;
    capCamDistEnd = solved.camDistEnd;
    capStartEyeY =
      Number.isFinite(y) && y > capStageFloorY + 0.55
        ? Math.min(capStageFloorY + 1.66, y)
        : capStageFloorY + 1.52;

    phase = 'capture_playing';
    captureElapsed = 0;
    captureSoftFailMode = Boolean(softFail);
    lensRainAmount = 0.45;
    captureCues = CAPTURE_SUBTITLE_CUE_LIST.map(cue =>
      cue.outcome && softFailMessage ? { ...cue, text: softFailMessage } : cue);
    customSoftFailCue = softFailMessage
      ? [
          {
            start: 0.08,
            end: TOTAL_SOFT_FAIL_DURATION - 0.08,
            lineId: 'narrator-soft-fail-1',
            speakerId: 'narrator',
            speaker: 'VỤT GẬY TRE · QUẲNG VỀ LÒ GẠCH CŨ (-6 GIỜ)',
            text: String(softFailMessage),
          },
        ]
      : null;
    pendingAwakenPoseOverride = wakePose
      ? { ...wakePose }
      : captureSoftFailMode
        ? { ...kilnSafeWakePose }
        : null;
    lastCueIdx = -2;
    pendingRestartCallback = typeof onRestartConfirmed === 'function' ? onRestartConfirmed : null;
    firedBeat1Smash = false;
    firedBeat2Jab = false;
    firedBeat2CangueLock = false;
    firedAwakenGasp = false;

    const npc = resolveNpc();
    npc?.setCutsceneMode?.(false);
    npc?.setCaptureCutsceneMode?.(true);

    hideSubtitle();
    if (chapterEyebrowEl) {
      chapterEyebrowEl.textContent = captureSoftFailMode ? SOFT_FAIL_EYEBROW : CAPTURE_EYEBROW;
    }
    if (locationStampEl) {
      locationStampEl.textContent = captureSoftFailMode
        ? 'Đang tỉnh lại tại Lò Gạch Cũ… (Bấm Space / Nhấp chuột để dậy ngay)'
        : '';
    }
    if (topBarEl) topBarEl.style.display = '';
    if (overlayEl) {
      overlayEl.classList.remove('is-awakening', 'is-blackout', 'is-capture-ended');
      overlayEl.classList.add('is-active', 'is-capture');
    }
    setEyelidClosure(0.08, 0.15);
    onSetDread?.(0.72);
    update(0.001);
  }

  function confirmCaptureRestart() {
    if (phase !== 'capture_ended' && phase !== 'capture_playing') return false;
    const npc = resolveNpc();
    npc?.setCaptureCutsceneMode?.(false);
    if (overlayEl) {
      overlayEl.classList.remove('is-capture', 'is-capture-ended');
    }
    if (chapterEyebrowEl) chapterEyebrowEl.textContent = PROLOGUE_EYEBROW;
    const cb = pendingRestartCallback;
    pendingRestartCallback = null;
    cb?.();
    beginAwakening(2.6);
    return true;
  }

  function skipToAwakening() {
    if (phase === 'extort_playing') {
      clearActiveBeatVoice();
      voice?.stop?.();
      finishExtortSequence();
      return;
    }
    if (phase === 'capture_playing' && captureSoftFailMode && captureElapsed >= 0.65) {
      clearActiveBeatVoice();
      voice?.stop?.();
      captureElapsed = TOTAL_SOFT_FAIL_DURATION;
      update(0.016);
      return;
    }
    if (phase === 'idle' || phase === 'capture_playing' || phase === 'capture_ended') return;
    clearActiveBeatVoice();
    voice?.stop?.();
    if (phase === 'awakening') {
      finishAwakening();
      return;
    }
    beginAwakening(1.95);
  }

  function solveExtortStaging({ npcX, npcZ, playerX, playerZ, registry } = {}) {
    const baseTerrY = getTerrainElevation(npcX, npcZ);
    const floorY =
      typeof registry?.getSurfaceElevation === 'function'
        ? registry.getSurfaceElevation(npcX, npcZ, baseTerrY)
        : baseTerrY;

    // Preferred direction from witness toward player's current approach
    const dx = (Number.isFinite(playerX) ? playerX : npcX) - npcX;
    const dz = (Number.isFinite(playerZ) ? playerZ : npcZ + 1.4) - npcZ;
    const prefFromNpcYaw = Math.hypot(dx, dz) > 0.08 ? Math.atan2(dx, dz) : 0;

    let bestScore = -1e9;
    let bestChiX = npcX + Math.sin(prefFromNpcYaw) * 1.28;
    let bestChiZ = npcZ + Math.cos(prefFromNpcYaw) * 1.28;
    let bestSide = 1;
    let bestCamDist = 1.95;

    for (let i = 0; i < 12; i++) {
      const dirYaw = prefFromNpcYaw + (i * Math.PI * 2) / 12;
      const candChiX = npcX + Math.sin(dirYaw) * 1.28;
      const candChiZ = npcZ + Math.cos(dirYaw) * 1.28;
      const chiClear = isPointWallClear(registry, candChiX, candChiZ, floorY, 0.32);
      if (!chiClear && i > 0) continue;

      const midX = (npcX + candChiX) * 0.5;
      const midZ = (npcZ + candChiZ) * 0.5;
      const axisYaw = Math.atan2(npcX - candChiX, npcZ - candChiZ);

      for (const side of [1, -1]) {
        const camAz = axisYaw + side * 1.12;
        for (const dist of [2.05, 1.72, 1.44]) {
          const cx = midX + Math.sin(camAz) * dist;
          const cz = midZ + Math.cos(camAz) * dist;
          const camClear = isPointWallClear(registry, cx, cz, floorY, 0.28);
          const losMid =
            typeof registry?.hasLineOfSight === 'function'
              ? registry.hasLineOfSight(midX, floorY + 1.25, midZ, cx, floorY + 1.18, cz)
              : true;
          if (!camClear || !losMid) continue;
          const alignBonus = Math.cos(dirYaw - prefFromNpcYaw) * 0.45;
          const score = dist * 2.0 + (chiClear ? 1.0 : 0.0) + alignBonus;
          if (score > bestScore) {
            bestScore = score;
            bestChiX = candChiX;
            bestChiZ = candChiZ;
            bestSide = side;
            bestCamDist = dist;
          }
          break;
        }
      }
    }

    return {
      npcX,
      npcZ,
      chiX: bestChiX,
      chiZ: bestChiZ,
      floorY,
      axisYaw: Math.atan2(npcX - bestChiX, npcZ - bestChiZ),
      camSideSign: bestSide,
      camDist2: bestCamDist,
    };
  }

  function playExtortSequence({ targetNpcId = 'npc-tu-lang', registry, onCompleteExtort } = {}) {
    ensureDomMounted();
    audio?.stopPrologueMusic?.(0.15);
    if (alarmBannerTimer) {
      clearTimeout(alarmBannerTimer);
      alarmBannerTimer = 0;
    }
    alarmBannerEl?.classList.remove('is-visible');
    if (titleCardEl) {
      titleCardEl.classList.remove('is-visible');
      titleCardEl.style.opacity = '0';
    }

    const cleanId = String(targetNpcId || 'npc-tu-lang').replace(/^eco:/, '');
    const npc = resolveNpc();
    npc?.setCutsceneMode?.(false);
    npc?.setCaptureCutsceneMode?.(false);
    npc?.setExtortCutsceneMode?.(true, cleanId);
    setClueGlintsHidden(true);

    const extData = npc?.getExtortSceneData?.();
    const targetHolder = extData?.targetNpcState?.holder;
    const baseNpcX = targetHolder ? targetHolder.position.x : cleanId === 'npc-doi-tao' ? -7.2 : 23.2;
    const baseNpcZ = targetHolder ? targetHolder.position.z : cleanId === 'npc-doi-tao' ? -41.5 : -56.2;
    const playerX = camera ? camera.position.x : baseNpcX;
    const playerZ = camera ? camera.position.z : baseNpcZ + 1.5;

    const solved = solveExtortStaging({
      npcX: baseNpcX,
      npcZ: baseNpcZ,
      playerX,
      playerZ,
      registry,
    });

    extortTargetNpcId = cleanId;
    extortNpcX = solved.npcX;
    extortNpcZ = solved.npcZ;
    extortChiX = solved.chiX;
    extortChiZ = solved.chiZ;
    extortFloorY = solved.floorY;
    extortAxisYaw = solved.axisYaw;
    extortCamSideSign = solved.camSideSign;
    extortCamDist2 = solved.camDist2;
    clearActiveBeatVoice();
    buildSyncedExtortTimeline(cleanId);
    if (typeof voice?.loadManifest === 'function') {
      Promise.race([
        voice.loadManifest().catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]).then((loaded) => {
        if (!loaded || phase !== 'extort_playing' || extortCues.length < 3) return;
        for (let idx = 0; idx < extortCues.length; idx++) {
          const cue = extortCues[idx];
          if (!cue?.lineId) continue;
          const voiceTotal = getVoiceTotalSec(cue.lineId, cue.speakerId || 'chi-pheo', cue.text || '');
          const plannedDur = cue.end - cue.start;
          if (voiceTotal > plannedDur + 0.05) {
            extendExtortFromCue(idx, voiceTotal - plannedDur);
          }
        }
      });
    }
    extortOnComplete = typeof onCompleteExtort === 'function' ? onCompleteExtort : null;

    phase = 'extort_playing';
    extortElapsed = 0;
    lastCueIdx = -2;
    lensRainAmount = 0.55;
    lensBloodAmount = 0;
    lensBloodDripProgress = 0;
    firedExtortSmash = false;
    firedExtortSlash = false;
    firedExtortCoins = false;

    hideSubtitle();
    if (chapterEyebrowEl) chapterEyebrowEl.textContent = EXTORT_EYEBROW;
    if (locationStampEl) locationStampEl.textContent = extortCues[0]?.location || '';
    if (skipBtnEl) skipBtnEl.textContent = 'Bỏ qua';
    if (topBarEl) topBarEl.style.display = '';
    if (overlayEl) {
      overlayEl.classList.remove('is-awakening', 'is-blackout', 'is-capture', 'is-capture-ended');
      overlayEl.classList.add('is-active');
    }
    setEyelidClosure(0.0, 0.0);
    onSetDread?.(0.45);
    update(0.001);
  }

  function finishExtortSequence() {
    if (phase !== 'extort_playing') return false;
    phase = 'idle';
    clearActiveBeatVoice();
    voice?.stop?.();
    setClueGlintsHidden(false);
    lensRainAmount = 0;
    lensBloodAmount = 0;
    lensBloodDripProgress = 0;

    const npc = resolveNpc();
    npc?.setExtortCutsceneMode?.(false);

    if (camera) {
      const standDist = 1.65;
      const backX = extortNpcX - Math.sin(extortAxisYaw) * standDist;
      const backZ = extortNpcZ - Math.cos(extortAxisYaw) * standDist;
      camera.fov = 65;
      camera.updateProjectionMatrix();
      camera.position.set(backX, extortFloorY + 1.68, backZ);
      camera.up.set(0, 1, 0);
      camera.lookAt(extortNpcX, extortFloorY + 1.48, extortNpcZ);
      camera.rotation.order = 'YXZ';
      camera.rotation.z = 0;
    }

    onSetDread?.(0.0);
    setEyelidClosure(0.0, 0.0);
    clearCinemaFilmLayer();
    hideSubtitle();
    if (skipBtnEl) skipBtnEl.textContent = 'Bỏ qua mở đầu';
    if (chapterEyebrowEl) chapterEyebrowEl.textContent = PROLOGUE_EYEBROW;
    if (topBarEl) topBarEl.style.display = '';
    if (overlayEl) {
      overlayEl.classList.remove(
        'is-active',
        'is-awakening',
        'is-blackout',
        'is-capture',
        'is-capture-ended'
      );
    }

    const cb = extortOnComplete;
    extortOnComplete = null;
    cb?.();
    return true;
  }

  function update(dt) {
    const safeDt = Math.min(0.1, Math.max(0.0, Number(dt) || 0.016));

    if (alarmDreadRemaining > 0 && phase === 'idle') {
      alarmDreadRemaining = Math.max(0, alarmDreadRemaining - safeDt);
      const u = alarmDreadRemaining / 3.2;
      onSetDread?.(0.46 * u * u);
    }

    if (phase === 'idle' || phase === 'capture_ended') return;

    if (phase === 'extort_playing') {
      setClueGlintsHidden(true);
      extortElapsed += safeDt;
      if (
        activeBeatVoice &&
        activeBeatVoice.mode === 'extort' &&
        activeBeatVoice.pending &&
        activeBeatVoice.holdCapRemaining > 0 &&
        !voice?.isMuted?.() &&
        extortCues[activeBeatVoice.cueIdx] &&
        extortElapsed >= extortCues[activeBeatVoice.cueIdx].end - 0.06
      ) {
        extendExtortFromCue(activeBeatVoice.cueIdx, safeDt);
        activeBeatVoice.holdCapRemaining = Math.max(0, activeBeatVoice.holdCapRemaining - safeDt);
      }
      if (extortElapsed >= extortTotalDuration) {
        finishExtortSequence();
        return;
      }

      if (progressFillEl) {
        const pct = Math.max(0, Math.min(1, extortElapsed / Math.max(0.1, extortTotalDuration)));
        progressFillEl.style.transform = `scaleX(${pct.toFixed(4)})`;
      }
      syncSubtitleAt(extortElapsed, extortCues);

      const npc = resolveNpc();
      const extData = npc?.getExtortSceneData?.();
      const stageGroup = extData?.stageGroup;
      const keyLightAnchor = extData?.keyLightAnchor;
      const chiActor = extData?.chiPheoActor;
      const targetState = extData?.targetNpcState;
      const setProps = extData?.setExtortPropsState;

      // Anchor stageGroup at Chí Phèo's feet facing straight toward the witness along `extortAxisYaw`
      if (stageGroup) {
        stageGroup.position.set(extortChiX, extortFloorY, extortChiZ);
        stageGroup.rotation.set(0, extortAxisYaw, 0);
      }
      if (keyLightAnchor) {
        keyLightAnchor.position.set(extortCamSideSign * 0.45, 1.58, 0.66);
      }

      const sinAx = Math.sin(extortAxisYaw);
      const cosAx = Math.cos(extortAxisYaw);
      const midX = (extortChiX + extortNpcX) * 0.5;
      const midZ = (extortChiZ + extortNpcZ) * 0.5;
      const t = extortElapsed;
      const slashAt = extortBeat1End + 0.28;
      const coinsAt = extortBeat2End + 0.13;

      if (!firedExtortSmash && t >= 0.12) {
        firedExtortSmash = true;
        audio?.playCeramicShardThrowImpact?.();
        audio?.playPoisonWineGulp?.();
      }
      if (!firedExtortSlash && t >= slashAt) {
        firedExtortSlash = true;
        audio?.playSlashFaceRip?.();
        audio?.playHeartbeat?.(1.18);
        atmosphere?.triggerLightningStrike?.();
      }
      if (!firedExtortCoins && t >= coinsAt) {
        firedExtortCoins = true;
        audio?.playVillagerPanicGasp?.();
        audio?.playSilverCoinsToss?.();
      }

      // Step target witness skeletal mixer cleanly without drift
      if (targetState?.mixer) {
        extData?.restoreTargetGestureQuats?.();
        targetState.mixer.update(safeDt * 0.92);
      }

      const isTuLang = extortTargetNpcId === 'npc-tu-lang';

      if (t < extortBeat1End) {
        // ===================================================================
        // BEAT 1 (0.00s .. extortBeat1End): Đập Vỡ Vò Sành & Lảo Đảo Chửi Đổng Chỉ Mặt!
        // ===================================================================
        const beat1Span = Math.max(0.5, extortBeat1End);
        const u = smooth01(t / beat1Span);
        const lunge = u * 0.20;
        const cx = extortChiX + sinAx * lunge;
        const cz = extortChiZ + cosAx * lunge;
        chiActor?.setHeadDrop?.(-0.14 + Math.sin(t * 9.0) * 0.05);
        chiActor?.setPose?.(
          cx,
          cz,
          extortAxisYaw,
          'walk',
          Math.sin(t * 6.5) * 0.075,
          0,
          0.08,
          extortFloorY
        );
        chiActor?.updateMixer?.(safeDt, 1.05);
        setProps?.({
          shardVisible: true,
          slashPhase: smooth01(Math.max(0, (t - 0.5) / Math.max(0.5, beat1Span - 0.6))) * 0.35,
          slashed: false,
          lootToss01: -1,
        });

        if (targetState?.holder) {
          const flinchBack = smooth01(Math.max(0, (t - 0.6) / Math.max(0.5, beat1Span - 0.7))) * 0.10;
          targetState.holder.position.set(
            extortNpcX + sinAx * flinchBack,
            extortFloorY,
            extortNpcZ + cosAx * flinchBack
          );
          targetState.holder.rotation.set(-0.04 * u, extortAxisYaw + Math.PI, 0, 'YXZ');
        }

        // Over-the-shoulder handheld 35mm push-in from behind Chí Phèo's shard arm toward the witness
        const rig = sampleHandheldRig(t + 5.0, 0.032, 0.028, 5.2);
        const camAz = extortAxisYaw + Math.PI - extortCamSideSign * 0.52;
        const camR = lerp(1.52, 1.22, u);
        const camX = cx + Math.sin(camAz) * camR + rig.x;
        const camZ = cz + Math.cos(camAz) * camR;
        const camY = extortFloorY + lerp(1.42, 1.50, u) + rig.y;
        aimCameraWithRoll(
          camX,
          camY,
          camZ,
          extortNpcX,
          extortFloorY + 1.44,
          extortNpcZ,
          rig.roll,
          lerp(54, 49, u)
        );
        onSetDread?.(0.45 + u * 0.15);
      } else if (t < extortBeat2End) {
        // ===================================================================
        // BEAT 2 (extortBeat1End .. extortBeat2End): Vung Mảnh Sành Rạch Mặt Ăn Vạ — Máu Văng Ống Kính!
        // ===================================================================
        const localT = t - extortBeat1End;
        const beat2Span = Math.max(0.5, extortBeat2End - extortBeat1End);
        const slashWindow = Math.max(0, Math.min(1, (localT - 0.08) / 0.58));
        const hasSlashed = t >= slashAt;
        const impactJolt =
          hasSlashed ? Math.exp(-(t - slashAt) * 6.5) * Math.sin((t - slashAt) * 36.0) : 0;

        const cx = extortChiX + sinAx * 0.20;
        const cz = extortChiZ + cosAx * 0.20;
        // Turn Chí Phèo slightly toward the 35mm side-front lens so his scarred face & ceramic slash read clearly!
        const dramaticChiYaw = extortAxisYaw + extortCamSideSign * 0.42;
        const headThrow = hasSlashed ? -0.18 + impactJolt * 0.14 : 0.10;
        chiActor?.setHeadDrop?.(headThrow);
        chiActor?.setPose?.(
          cx,
          cz,
          dramaticChiYaw,
          'idle',
          impactJolt * 0.14 - (hasSlashed ? 0.08 * extortCamSideSign : 0),
          0,
          hasSlashed ? -0.06 : 0.09,
          extortFloorY
        );
        chiActor?.updateMixer?.(safeDt, 0.65);
        setProps?.({
          shardVisible: true,
          slashPhase: 0.35 + slashWindow * 0.65,
          slashed: hasSlashed,
          lootToss01: -1,
        });

        if (targetState?.holder) {
          const horrorStep = hasSlashed ? smooth01((t - slashAt) / 0.8) * 0.14 : 0;
          targetState.holder.position.set(
            extortNpcX + sinAx * (0.10 + horrorStep),
            extortFloorY,
            extortNpcZ + cosAx * (0.10 + horrorStep)
          );
          targetState.holder.rotation.set(
            hasSlashed ? -0.08 : -0.04,
            extortAxisYaw + Math.PI + Math.sin(t * 22.0) * (hasSlashed ? 0.035 : 0),
            0,
            'YXZ'
          );
        }

        if (hasSlashed) {
          lensBloodAmount = Math.min(1.0, 0.96);
          lensBloodDripProgress = smooth01((t - slashAt) / 1.75);
          setEyelidClosure(Math.max(0, Math.exp(-(t - slashAt) * 8.0) * 0.22), 0.55 * Math.exp(-(t - slashAt) * 2.4));
        }

        const rig = sampleHandheldRig(t + 14.0, 0.028, 0.026, 0);
        const camAz = extortAxisYaw + extortCamSideSign * 1.15;
        const camR = lerp(extortCamDist2 * 0.88, extortCamDist2 * 0.76, smooth01(localT / beat2Span));
        const camX = midX + Math.sin(camAz) * camR + rig.x;
        const camZ = midZ + Math.cos(camAz) * camR;
        const camY = extortFloorY + 1.24 + impactJolt * 0.045 + rig.y;

        aimCameraWithRoll(
          camX,
          camY,
          camZ,
          lerp(cx, midX, 0.36),
          extortFloorY + 1.44,
          lerp(cz, midZ, 0.36),
          rig.roll + impactJolt * 0.11,
          lerp(46, 42, smooth01(localT / beat2Span))
        );
        onSetDread?.(hasSlashed ? 0.78 : 0.55);
      } else {
        // ===================================================================
        // BEAT 3 (extortBeat2End .. extortTotalDuration): Quỳ Sụp Lạy / Quăng 2 Hào Bạc & Bầu Rượu Khai Thật!
        // ===================================================================
        const localT = t - extortBeat2End;
        const beat3Span = Math.max(0.5, extortTotalDuration - extortBeat2End);
        const u = smooth01(localT / beat3Span);
        const tossU = smooth01(Math.max(0, (localT - 0.07) / 0.88));

        lensBloodAmount = lerp(0.92, 0.42, u);
        lensBloodDripProgress = Math.min(1.4, 0.95 + u * 0.45);
        const endFadeStart = extortTotalDuration - 0.40;
        const endFade = t > endFadeStart ? smooth01((t - endFadeStart) / 0.38) * 0.85 : 0;
        setEyelidClosure(endFade, 0.08);

        const cx = extortChiX + sinAx * 0.22;
        const cz = extortChiZ + cosAx * 0.22;
        chiActor?.setHeadDrop?.(0.08);
        chiActor?.setPose?.(
          cx,
          cz,
          extortAxisYaw + extortCamSideSign * 0.18,
          'idle',
          Math.sin(t * 2.8) * 0.04,
          0,
          0.05,
          extortFloorY
        );
        chiActor?.updateMixer?.(safeDt, 0.55);
        setProps?.({
          shardVisible: true,
          slashPhase: 1.0,
          slashed: true,
          lootToss01: tossU,
        });

        if (targetState?.holder) {
          const tremble = Math.sin(t * 28.0) * 0.032;
          if (isTuLang) {
            // Tự Lãng drops down onto his knees bowing frantically!
            const kneelDrop = smooth01(localT / 0.65) * -0.44;
            const bowNod = 0.26 + Math.sin(t * 11.0) * 0.09;
            targetState.holder.position.set(
              extortNpcX + sinAx * 0.16,
              extortFloorY + kneelDrop,
              extortNpcZ + cosAx * 0.16
            );
            targetState.holder.rotation.set(bowNod, extortAxisYaw + Math.PI + tremble, 0, 'YXZ');
          } else {
            // Đội Tảo / witness staggers back pale-faced & trembling
            const backOff = 0.22 + smooth01(localT / 0.7) * 0.16;
            targetState.holder.position.set(
              extortNpcX + sinAx * backOff,
              extortFloorY,
              extortNpcZ + cosAx * backOff
            );
            targetState.holder.rotation.set(-0.07, extortAxisYaw + Math.PI + tremble, 0, 'YXZ');
          }
        }

        stageGroup?.updateMatrixWorld?.(true);

        // Low-angle 35mm cinema framing capturing the tossed wine gourd & 2 silver coins + kneeling witness + full Chí Phèo head!
        const rig = sampleHandheldRig(t + 25.0, 0.02, 0.015, 0);
        const camAz = extortAxisYaw + extortCamSideSign * 1.04;
        const camR = lerp(extortCamDist2 * 1.06, extortCamDist2 * 0.96, u);
        const camX = midX + Math.sin(camAz) * camR + rig.x;
        const camZ = midZ + Math.cos(camAz) * camR;
        const camY = extortFloorY + lerp(1.12, 1.02, u) + rig.y;
        const focusY = extortFloorY + (isTuLang ? lerp(1.18, 1.04, u) : 1.18);

        aimCameraWithRoll(
          camX,
          camY,
          camZ,
          lerp(midX, extortNpcX, 0.35),
          focusY,
          lerp(midZ, extortNpcZ, 0.35),
          rig.roll,
          52
        );
        onSetDread?.(0.32);
      }

      stageGroup?.updateMatrixWorld?.(true);
      renderCinemaFilmLayer(extortElapsed, safeDt);
      return;
    }

    if (phase === 'capture_playing') {
      const capVoiceHold =
        activeBeatVoice &&
        activeBeatVoice.mode === 'capture' &&
        activeBeatVoice.pending &&
        activeBeatVoice.holdCapRemaining > 0 &&
        !voice?.isMuted?.();
      const capActiveList = captureSoftFailMode
        ? customSoftFailCue || SOFT_FAIL_SUBTITLE_CUE_LIST
        : captureCues;
      const capActiveCue = capVoiceHold ? capActiveList[activeBeatVoice.cueIdx] : null;
      if (capActiveCue && captureElapsed >= capActiveCue.end - 0.14) {
        activeBeatVoice.holdCapRemaining = Math.max(0, activeBeatVoice.holdCapRemaining - safeDt);
      } else {
        captureElapsed += safeDt;
      }
      const npc = resolveNpc();
      const capData = npc?.getCaptureSceneData?.();
      const stageGroup = capData?.stageGroup;
      const keyLightAnchor = capData?.keyLightAnchor;
      const strikerActor = capData?.strikerActor;
      const flankGuardActor = capData?.flankGuardActor;
      const chiActor = capData?.chiPheoActor;
      const setCangueState = capData?.setCangueState;

      if (captureSoftFailMode && progressFillEl) {
        const sfPct = Math.max(0.05, Math.min(1.0, captureElapsed / Math.max(0.5, TOTAL_SOFT_FAIL_DURATION)));
        progressFillEl.style.transform = `scaleX(${sfPct.toFixed(4)})`;
      }

      if (captureSoftFailMode && captureElapsed >= TOTAL_SOFT_FAIL_DURATION) {
        clearActiveBeatVoice();
        setEyelidClosure(1.0, 0.65);
        hideSubtitle();
        npc?.setCaptureCutsceneMode?.(false);
        if (overlayEl) {
          overlayEl.classList.remove('is-capture', 'is-capture-ended');
        }
        if (chapterEyebrowEl) chapterEyebrowEl.textContent = PROLOGUE_EYEBROW;
        const cb = pendingRestartCallback;
        pendingRestartCallback = null;
        captureSoftFailMode = false;
        customSoftFailCue = null;
        if (!pendingAwakenPoseOverride) {
          pendingAwakenPoseOverride = { ...kilnSafeWakePose };
        }
        cb?.();
        beginAwakening(1.1);
        return;
      }

      if (captureElapsed >= TOTAL_CAPTURE_DURATION) {
        setEyelidClosure(1.0, 0.45);
        renderCinemaFilmLayer(captureElapsed, safeDt);
        hideSubtitle();
        npc?.setCaptureCutsceneMode?.(false);
        const pose = resolveWakePose();
        if (camera) {
          camera.fov = 56;
          camera.updateProjectionMatrix();
          camera.position.set(pose.x, pose.y + 1.02, pose.z);
          camera.rotation.order = 'YXZ';
          camera.rotation.set(pose.pitch, pose.yaw, 0);
        }
        onSetDread?.(0.92);
        phase = 'capture_ended';
        if (overlayEl) {
          overlayEl.classList.add('is-active', 'is-capture', 'is-blackout', 'is-capture-ended');
        }
        captureRestartBtnEl?.focus?.({ preventScroll: true });
        return;
      }

      if (captureSoftFailMode) {
        syncSubtitleAt(captureElapsed, customSoftFailCue || SOFT_FAIL_SUBTITLE_CUE_LIST);
      } else if (captureElapsed < 5.82) {
        syncSubtitleAt(captureElapsed, captureCues);
      } else if (lastCueIdx !== -1) {
        lastCueIdx = -1;
        hideSubtitle();
      }

      if (captureSoftFailMode || captureElapsed < 2.2) {
        const t = captureElapsed;
        const sin1 = Math.sin(capBeat1Yaw);
        const cos1 = Math.cos(capBeat1Yaw);

        if (chiActor?.holder) chiActor.holder.visible = false;
        if (flankGuardActor?.holder) flankGuardActor.holder.visible = false;
        setCangueState?.({ visible: false, open01: 1.0, headDrop: 0 });

        if (stageGroup) {
          stageGroup.position.set(capStageX, capStageFloorY, capStageZ);
          stageGroup.rotation.set(0, capBeat1Yaw, 0);
        }
        capData?.hideOverlappingBystanders?.(capStageX, capStageZ);
        if (keyLightAnchor) {
          keyLightAnchor.position.set(0.36, 1.58, 0.44);
        }
        if (strikerActor?.holder) {
          const lungeU = smooth01(t / 0.92);
          strikerActor.holder.visible = true;
          strikerActor.holder.position.set(0, 0, lerp(1.28, 0.98, lungeU));
          strikerActor.holder.rotation.set(0, Math.PI, 0);
          const swingPhase =
            t < 0.92
              ? Math.pow(Math.max(0, Math.min(1, (t - 0.1) / 0.82)), 1.65)
              : Math.max(0.55, 1.0 - smooth01((t - 0.92) / 0.75) * 0.45);
          strikerActor.setStrikeSwing?.(swingPhase, 'overhead');
          strikerActor.updateMixer?.(safeDt, 1.35);
        }
        stageGroup?.updateMatrixWorld?.(true);

        if (!firedBeat1Smash && t >= 0.92) {
          firedBeat1Smash = true;
          audio?.playCaptureClubThud?.();
          audio?.playDrunkenTinnitus?.(3.2);
          audio?.playHeartbeat?.(1.15);
          atmosphere?.triggerLightningStrike?.();
          onSetDread?.(1.12);
        }

        const strikerFaceX = capStageX + sin1 * 1.06;
        const strikerFaceZ = capStageZ + cos1 * 1.06;
        if (t < 0.92) {
          const whipU = smooth01(t / 0.28);
          const anticipateRoll = -smooth01(Math.max(0, (t - 0.55) / 0.37)) * 0.06;
          aimCameraWithRoll(
            capStageX,
            capStartEyeY,
            capStageZ,
            lerp(capStartLookX, strikerFaceX, whipU),
            lerp(capStartLookY, capStageFloorY + 1.46, whipU),
            lerp(capStartLookZ, strikerFaceZ, whipU),
            anticipateRoll,
            56
          );
          setEyelidClosure(0.08 + smooth01(Math.max(0, (t - 0.72) / 0.2)) * 0.14, 0.12);
          onSetDread?.(0.72 + whipU * 0.18);
        } else {
          const kRaw = Math.min(1, (t - 0.92) / 1.28);
          const fastFall = 1.0 - Math.pow(1.0 - kRaw, 2.5);
          const shudder = Math.exp(-kRaw * 5.2) * Math.sin(kRaw * 34.0) * 0.11;
          const sideX = cos1 * -0.18 * fastFall - sin1 * 0.16 * fastFall;
          const sideZ = -sin1 * -0.18 * fastFall - cos1 * 0.16 * fastFall;
          const camY = lerp(capStartEyeY, capStageFloorY + 0.28, fastFall);
          aimCameraWithRoll(
            capStageX + sideX,
            camY,
            capStageZ + sideZ,
            strikerFaceX,
            lerp(capStageFloorY + 1.42, capStageFloorY + 0.42, fastFall),
            strikerFaceZ,
            -0.46 * fastFall + shudder,
            lerp(56, 67, fastFall)
          );
          const slamLid =
            t < 1.16
              ? 0.22 + smooth01((t - 0.92) / 0.24) * 0.46
              : lerp(0.68, 0.97, smooth01((t - 1.16) / 1.02));
          setEyelidClosure(slamLid, Math.exp(-kRaw * 2.5) * 0.75);
        }
      } else {
        const t = captureElapsed;
        const beat2Span = Math.max(0.001, 5.85 - 2.2);
        const beat2U = smooth01((t - 2.2) / beat2Span);

        if (!firedBeat2Jab && t >= 2.75) {
          firedBeat2Jab = true;
          audio?.playCaptureClubThud?.();
        }
        if (!firedBeat2CangueLock && t >= 3.8) {
          firedBeat2CangueLock = true;
          audio?.playCangueNeckLock?.();
          audio?.playHeartbeat?.(1.05);
        }
        onSetDread?.(0.22);

        const jabWindow =
          t >= 2.62 && t <= 3.22 ? Math.max(0, Math.min(1, (t - 2.62) / 0.6)) : 0;
        const jabFlinch = jabWindow > 0 ? Math.sin(jabWindow * Math.PI) : 0;
        const lockDrop = t >= 3.68 ? smooth01((t - 3.68) / 0.26) : 0;
        const lockShake =
          t >= 3.8 ? Math.exp(-(t - 3.8) * 7.5) * Math.sin((t - 3.8) * 38.0) : 0;

        if (stageGroup) {
          stageGroup.position.set(capStageX, capStageFloorY, capStageZ);
          stageGroup.rotation.set(0, capSolvedYaw, 0);
        }
        capData?.hideOverlappingBystanders?.(capStageX, capStageZ);
        if (keyLightAnchor) {
          keyLightAnchor.position.set(0.28, 1.44, 0.92);
        }

        const chiYExtra = -0.5 - lockDrop * 0.03;
        const chiPitch = 0.11 + jabFlinch * 0.04 + lockDrop * 0.03;
        const chiRoll = -jabFlinch * 0.07 + lockShake * 0.03;
        const headDrop = lockDrop * 0.06 + jabFlinch * 0.03;
        chiActor?.setHeadDrop?.(headDrop);
        chiActor?.setPose?.(
          capStageX,
          capStageZ,
          capSolvedYaw,
          'kneel',
          chiRoll,
          chiYExtra,
          chiPitch,
          capStageFloorY
        );
        chiActor?.updateMixer?.(safeDt, 0.44);

        if (strikerActor?.holder) {
          strikerActor.holder.visible = true;
          strikerActor.holder.position.set(0.54, 0, -0.34);
          strikerActor.holder.rotation.set(0, -0.76, 0);
          strikerActor.setStrikeSwing?.(jabWindow, 'jab');
          strikerActor.updateMixer?.(safeDt, 0.88);
        }
        if (flankGuardActor?.holder) {
          const stepIn = smooth01((t - 2.85) / 0.85) * 0.08;
          flankGuardActor.holder.visible = true;
          flankGuardActor.position?.set?.(-0.54 + stepIn * 0.5, 0, -0.34 + stepIn);
          flankGuardActor.holder.position.set(-0.54 + stepIn * 0.5, 0, -0.34 + stepIn);
          flankGuardActor.holder.rotation.set(0, 0.76, 0);
          flankGuardActor.updateMixer?.(safeDt, 0.86);
        }

        stageGroup?.updateMatrixWorld?.(true);

        let neckLocalX = -1.34 * Math.sin(chiRoll);
        let neckLocalY = chiYExtra + 1.34 * Math.cos(chiRoll) * Math.cos(chiPitch);
        let neckLocalZ = 1.34 * Math.cos(chiRoll) * Math.sin(chiPitch) + 0.025;
        if (chiActor?.neckBone && chiActor.holder && stageGroup) {
          chiActor.holder.updateMatrixWorld(true);
          _neckWorld.setFromMatrixPosition(chiActor.neckBone.matrixWorld);
          _neckWorld.y -= 0.065;
          _neckLocal.copy(_neckWorld);
          stageGroup.worldToLocal(_neckLocal);
          neckLocalX = _neckLocal.x;
          neckLocalY = _neckLocal.y;
          neckLocalZ = _neckLocal.z;
        }

        if (t < 2.95) {
          setCangueState?.({
            visible: false,
            open01: 1.0,
            headDrop,
            neckX: neckLocalX,
            neckY: neckLocalY,
            neckZ: neckLocalZ,
          });
        } else {
          const clampProgress = Math.max(0, Math.min(1, (t - 2.95) / 0.85));
          const open01 = Math.pow(1.0 - clampProgress, 1.45);
          setCangueState?.({
            visible: true,
            open01,
            tiltPitch: 0.13 + lockDrop * 0.04 + lockShake * 0.03,
            headDrop,
            neckX: neckLocalX,
            neckY: neckLocalY,
            neckZ: neckLocalZ,
            yaw: 0,
          });
        }
        stageGroup?.updateMatrixWorld?.(true);

        const camDist = lerp(capCamDistStart, capCamDistEnd, beat2U);
        const camX = capStageX + Math.sin(capCamWorldAzimuth) * camDist;
        const camZ = capStageZ + Math.cos(capCamWorldAzimuth) * camDist;
        const camY =
          capStageFloorY +
          lerp(0.64, 0.74, beat2U) -
          jabFlinch * 0.025 +
          lockShake * 0.028;

        const focusForwardX = capStageX + Math.sin(capSolvedYaw) * (neckLocalZ * 0.85);
        const focusForwardZ = capStageZ + Math.cos(capSolvedYaw) * (neckLocalZ * 0.85);
        const focusY = capStageFloorY + Math.max(0.76, neckLocalY + 0.02);
        const camRoll =
          Math.sin(t * 2.2) * 0.02 + jabFlinch * 0.055 - lockShake * 0.085;

        aimCameraWithRoll(
          camX,
          camY,
          camZ,
          focusForwardX,
          focusY,
          focusForwardZ,
          camRoll,
          lerp(50, 45, beat2U)
        );

        let lid = 0.1;
        if (t < 2.85) {
          lid = lerp(0.97, 0.1, smooth01((t - 2.2) / 0.65));
        } else if (t >= 5.85) {
          lid = lerp(0.1, 1.0, smooth01((t - 5.85) / 0.7));
          if (t >= 6.45 && overlayEl) overlayEl.classList.add('is-blackout');
        }
        setEyelidClosure(lid, Math.abs(lockShake) * 0.5);
      }
      renderCinemaFilmLayer(captureElapsed, safeDt);
      return;
    }

    if (phase === 'awakening') {
      awakenElapsed += safeDt;
      const u = Math.min(1.0, awakenElapsed / awakenDuration);

      // Authentic 3-blink groggy awakening beside Lý Cường's corpse inside Nhà Ngang:
      // Groggy slit -> reflex blink shut -> wider squint -> second quick blink -> clear focus pull!
      let lid = 0.0;
      if (u < 0.18) {
        lid = 1.0 - smooth01(u / 0.18) * 0.54; // Open halfway to 0.46
      } else if (u < 0.30) {
        lid = 0.46 + smooth01((u - 0.18) / 0.12) * 0.42; // Involuntary reflex squeeze back to 0.88
      } else if (u < 0.50) {
        lid = 0.88 - smooth01((u - 0.30) / 0.20) * 0.70; // Groggy open to 0.18
      } else if (u < 0.59) {
        lid = 0.18 + smooth01((u - 0.50) / 0.09) * 0.38; // Quick wet blink to 0.56
      } else if (u < 0.78) {
        lid = 0.56 * (1.0 - smooth01((u - 0.59) / 0.19)); // Clear wide open -> 0.0
      } else {
        lid = 0.0;
      }

      const decay = Math.pow(1.0 - u, 1.55);
      const heartPulse = Math.pow(Math.max(0, Math.sin(awakenElapsed * 5.2)), 4.0) * decay * 0.55;
      setEyelidClosure(lid, heartPulse);
      onSetDread?.(0.92 * decay);

      // Subtle groggy head-lift & lens focus-pull onto Lý Cường's corpse without altering final player physics yaw!
      if (camera) {
        const rollSway =
          (Math.sin(awakenElapsed * 2.85) * 0.09 + Math.cos(awakenElapsed * 1.4) * 0.04) *
          decay *
          decay;
        camera.rotation.z = rollSway;
        const focusPullFov = lerp(57.5, 65.0, smoother01(u));
        if (Math.abs(camera.fov - focusPullFov) > 0.05) {
          camera.fov = focusPullFov;
          camera.updateProjectionMatrix();
        }
      }

      renderCinemaFilmLayer(TOTAL_CUTSCENE_DURATION + awakenElapsed, safeDt);

      if (u >= 1.0) {
        finishAwakening();
      }
      return;
    }

    // =========================================================================
    // phase === 'playing' — 5-Shot 1938/1941 Đông Dương 35mm Cinema Sequence
    // Dynamically synced to Vietnamese narrator voice durations + natural pauses
    // =========================================================================
    elapsed += safeDt;
    if (
      activeBeatVoice &&
      activeBeatVoice.mode === 'prologue' &&
      activeBeatVoice.pending &&
      activeBeatVoice.holdCapRemaining > 0 &&
      !voice?.isMuted?.() &&
      prologueCues[activeBeatVoice.cueIdx] &&
      elapsed >= prologueCues[activeBeatVoice.cueIdx].end - 0.06
    ) {
      extendPrologueFromCue(activeBeatVoice.cueIdx, safeDt);
      activeBeatVoice.holdCapRemaining = Math.max(0, activeBeatVoice.holdCapRemaining - safeDt);
    }

    if (elapsed >= prologueShots.totalDuration) {
      beginAwakening(4.6);
      return;
    }

    if (progressFillEl) {
      const pct = Math.max(0, Math.min(1, elapsed / Math.max(0.1, prologueShots.totalDuration)));
      progressFillEl.style.transform = `scaleX(${pct.toFixed(4)})`;
    }

    // Show calligraphed 1938 Đông Dương Cinema Title Card ("VŨ ĐẠI KỲ ÁN · ĐÊM CANH TƯ") deterministically during Shot 1
    if (titleCardEl) {
      const cardEnd = Math.min(5.15, (prologueCues[0]?.end || 4.95) + 0.2);
      const showCard = elapsed >= 0.75 && elapsed <= cardEnd;
      titleCardEl.classList.toggle('is-visible', showCard);
      if (showCard) {
        const fadeIn = smooth01((elapsed - 0.75) / 0.85);
        const fadeOut = smooth01((cardEnd - elapsed) / 0.95);
        const cardAlpha = Math.min(fadeIn, fadeOut);
        const cardScale = lerp(0.97, 1.035, smooth01((elapsed - 0.75) / Math.max(0.5, cardEnd - 0.75)));
        titleCardEl.style.opacity = cardAlpha.toFixed(3);
        titleCardEl.style.transform = `translate3d(-50%, -50%, 0) scale(${cardScale.toFixed(4)})`;
      } else {
        titleCardEl.style.opacity = '0';
      }
    }

    syncSubtitleAt(elapsed, prologueCues);
    const npc = resolveNpc();
    const sceneData = npc?.getPrologueSceneData?.();
    const chiActor = sceneData?.chiPheoActor;
    const shadowActor = sceneData?.shadowCulpritActor;

    const { s1End, s2End, s3End, s4End, totalDuration } = prologueShots;

    // Trigger staggered barefoot wet-brick/mud footsteps synced with Chí Phèo's gait across Shots 1-3
    if (elapsed < s3End - 1.0 && elapsed >= nextFootstepAt) {
      const onBrick = elapsed < s2End;
      audio?.playPrologueStep?.(onBrick, elapsed > s2End + 0.2 ? 0.85 : 0.65);
      nextFootstepAt = elapsed + (elapsed > s2End + 0.2 ? 0.68 : 0.82);
    }

    if (elapsed < s1End) {
      // =======================================================================
      // SHOT 1 (0.0s .. s1End): Cổng Làng Cây Đa Đêm Mưa Phùn
      // Low-angle 35mm handheld tracking shot behind scarred Chí Phèo staggering home
      // =======================================================================
      lensRainAmount = 0.88;
      const shotDur = Math.max(1.0, s1End);
      const u = smoother01(elapsed / shotDur);
      const openFade = elapsed < 1.35 ? 1.0 - smooth01(elapsed / 1.35) : 0.0;
      const cutClose = elapsed > shotDur - 0.45 ? smooth01((elapsed - (shotDur - 0.45)) / 0.45) * 0.92 : 0.0;
      setEyelidClosure(Math.max(openFade, cutClose), 0.0);

      const gaitBob = Math.sin(elapsed * 3.85);
      const chiX = lerp(15.58, 13.32, u) + Math.sin(elapsed * 1.95) * 0.13;
      const chiZ = lerp(60.45, 55.15, u);
      const chiYaw = Math.atan2(13.32 - 15.58, 55.15 - 60.45) + Math.sin(elapsed * 1.75) * 0.085;
      chiActor?.setHeadDrop?.(0.14 + Math.sin(elapsed * 1.6) * 0.05);
      chiActor?.setPose?.(chiX, chiZ, chiYaw, 'walk', gaitBob * 0.06);
      chiActor?.updateMixer?.(safeDt, 0.78);
      shadowActor?.setPose?.(0, 0, 0, false);

      const rig = sampleHandheldRig(elapsed, 0.026, 0.016, 3.85);
      const camX = lerp(15.92, 15.06, u) + rig.x;
      const camZ = lerp(63.65, 59.72, u);
      const camY = getTerrainElevation(camX, camZ) + lerp(1.30, 1.56, u) + rig.y;
      const gateBaseY = getTerrainElevation(14.76, 57.2);
      aimCameraWithRoll(
        camX,
        camY,
        camZ,
        lerp(15.35, 14.32, u),
        gateBaseY + lerp(1.98, 2.32, u),
        lerp(56.8, 53.5, u),
        rig.roll,
        lerp(55, 51, u)
      );
      // Keep the actor sharp even while the framing includes the arch beyond him.
      camera.userData.focusDistance = Math.hypot(camX - chiX, camZ - chiZ);
      onSetDread?.(0.18 + u * 0.08);
    } else if (elapsed < s2End) {
      // =======================================================================
      // SHOT 2 (s1End .. s2End): Cổng Tam Quan Dinh Cơ Bá Kiến
      // Chí pauses mid-stagger & cranes his scarred head up in bitter hatred under thunder
      // =======================================================================
      lensRainAmount = 0.92;
      const localT = elapsed - s1End;
      const shotDur = Math.max(1.0, s2End - s1End);
      const frac = localT / shotDur;
      const u = smoother01(frac);
      const openFade = localT < 0.48 ? (1.0 - smooth01(localT / 0.48)) * 0.92 : 0.0;
      const cutClose = localT > shotDur - 0.48 ? smooth01((localT - (shotDur - 0.48)) / 0.48) * 0.94 : 0.0;
      setEyelidClosure(Math.max(openFade, cutClose), 0.0);

      if (!firedShot2Thunder && frac >= 0.30) {
        firedShot2Thunder = true;
        audio?.playThunderRumble?.();
      }

      // Lurching pause mid-shot to glare bitterly at Bá Kiến's Tam Quan gate
      const glareHold =
        frac > 0.33 && frac < 0.64 ? Math.sin(((frac - 0.33) / 0.31) * Math.PI) : 0;
      // The feet stay planted during the look up at the gate.
      const paused = frac >= 0.40 && frac <= 0.57;
      const step = frac < 0.40 ? frac / 0.40 : Math.max(0, (frac - 0.57) / 0.43);
      const walkProgress = frac < 0.40 ? 0.48 * smooth01(step) : 0.48 + 0.52 * smooth01(step);
      const stride = 4 * step * (1 - step);
      const chiX = lerp(-17.8, -22.35, walkProgress) + Math.sin(elapsed * 2.35) * 0.11 * stride;
      const chiZ = lerp(-12.2, -9.25, walkProgress);
      const glareYaw = Math.atan2(-25.5 - chiX, -17.5 - chiZ);
      chiActor?.setHeadDrop?.(lerp(0.08, -0.22, glareHold));
      chiActor?.setPose?.(
        chiX,
        chiZ,
        lerp(Math.atan2(-4.55, 2.95), glareYaw, glareHold),
        paused ? 'idle' : 'walk',
        Math.sin(elapsed * 4.9) * 0.028 * stride
      );
      chiActor?.updateMixer?.(safeDt, paused ? 0.68 : 0.25 + stride * 0.85);
      shadowActor?.setPose?.(0, 0, 0, false);

      const rig = sampleHandheldRig(elapsed + 11.0, 0.028, 0.022, 3.4);
      const camX = lerp(-15.55, -19.85, u) + rig.x;
      const camZ = lerp(-8.35, -6.18, u);
      const camY = getTerrainElevation(camX, camZ) + lerp(1.88, 1.62, u) + rig.y;
      const targetY = getTerrainElevation(-25.5, -17.5) + lerp(1.95, 2.22, glareHold);
      aimCameraWithRoll(
        camX,
        camY,
        camZ,
        lerp(-24.1, -28.3, u),
        targetY,
        lerp(-16.1, -19.3, u),
        rig.roll + Math.sin(elapsed * 1.55) * 0.024,
        lerp(53, 47.5, u)
      );
      camera.userData.focusDistance = lerp(Math.hypot(camX - chiX, camZ - chiZ),
        camera.userData.focusDistance, glareHold);
      onSetDread?.(0.28 + u * 0.14);
    } else if (elapsed < s3End) {
      // =======================================================================
      // SHOT 3 (s2End .. s3End): Lối Mòn Vườn Chuối Dẫn Vào Nhà Ngang (-52.4, -13.6)
      // Chí staggers through the wet banana grove toward the lit Nhà Ngang doorway,
      // tilts his head back drinking the Datura-laced wine & drops the ceramic cup!
      // =======================================================================
      lensRainAmount = 0.78;
      const localT = elapsed - s2End;
      const shotDur = Math.max(1.0, s3End - s2End);
      const frac = localT / shotDur;
      const u = smoother01(frac);
      const openFade = localT < 0.48 ? (1.0 - smooth01(localT / 0.48)) * 0.94 : 0.0;
      const poisonBlink =
        frac > 0.76 ? Math.pow(Math.max(0, Math.sin((localT - shotDur * 0.76) * 3.6)), 2.0) * 0.52 : 0.0;
      const cutClose = localT > shotDur - 0.48 ? smooth01((localT - (shotDur - 0.48)) / 0.48) * 0.96 : 0.0;
      setEyelidClosure(Math.max(openFade, poisonBlink, cutClose), frac > 0.74 ? 0.28 : 0.0);

      if (!firedWineGulp && frac >= 0.48) {
        firedWineGulp = true;
        audio?.playPoisonWineGulp?.();
      }
      if (!firedCupDrop && frac >= 0.86) {
        firedCupDrop = true;
        audio?.playCeramicCupDrop?.();
        audio?.playDrunkenTinnitus?.(3.8);
      }

      // Open banana-garden path leading directly toward Nhà Ngang front threshold (-51.62, -15.28)
      const drinkTilt =
        frac >= 0.44 && frac <= 0.74 ? Math.sin(((frac - 0.44) / 0.30) * Math.PI) : 0;
      const clutchDrop = frac > 0.74 ? smooth01((frac - 0.74) / 0.23) * 0.42 : 0;

      const chiX = lerp(-49.55, -51.42, u) + Math.sin(elapsed * 3.1) * 0.16;
      const chiZ = lerp(-19.15, -15.62, u);
      const toDoorYaw = Math.atan2(NHA_NGANG_CX - chiX, NHA_NGANG_CZ - chiZ);
      chiActor?.setHeadDrop?.(-drinkTilt * 0.42 + clutchDrop);
      chiActor?.setPose?.(
        chiX,
        chiZ,
        toDoorYaw,
        drinkTilt > 0.55 ? 'idle' : 'walk',
        Math.sin(elapsed * 3.25) * (0.075 + clutchDrop * 0.25),
        -clutchDrop * 0.22,
        clutchDrop * 0.28
      );
      chiActor?.updateMixer?.(safeDt, drinkTilt > 0.55 ? 0.38 : 0.72);
      shadowActor?.setPose?.(0, 0, 0, false);

      const poisonVertigo = frac > 0.66 ? smooth01((frac - 0.66) / 0.34) : 0;
      const rig = sampleHandheldRig(
        elapsed + 23.0,
        0.032 + poisonVertigo * 0.045,
        0.025 + poisonVertigo * 0.065,
        3.6
      );
      const camX = lerp(-48.25, -50.28, u) + rig.x;
      const camZ = lerp(-21.35, -17.48, u);
      const camY =
        getTerrainElevation(camX, camZ) + lerp(1.58, 1.38, u) - poisonVertigo * 0.18 + rig.y;
      const doorFloorY = getTerrainElevation(NHA_NGANG_CX, NHA_NGANG_CZ) + 0.21;

      aimCameraWithRoll(
        camX,
        camY,
        camZ,
        lerp(-51.6, NHA_NGANG_CX, u),
        doorFloorY + lerp(1.42, 1.18, u),
        lerp(-15.3, NHA_NGANG_CZ, u),
        rig.roll + poisonVertigo * 0.11,
        lerp(52, 62, poisonVertigo)
      );
      onSetDread?.(0.38 + poisonVertigo * 0.54);
    } else if (elapsed < s4End) {
      // =======================================================================
      // SHOT 4 (s3End .. s4End): Góc Nhìn Thứ Nhất Gục Ngã Trên Nền Gạch Nhà Ngang!
      // Chí Phèo collapses inside Nhà Ngang right beside Lý Cường's corpse while
      // the cloaked culprit (`shadowActor`) darts out past the doorway under lightning!
      // =======================================================================
      const localT = elapsed - s3End;
      const shotDur = Math.max(1.0, s4End - s3End);
      lensRainAmount = Math.max(0, 0.78 * (1.0 - smooth01(localT / 0.7)));
      const u = smooth01(localT / shotDur);

      // Hide 3rd-person Chí Phèo double now that we are inside his 1st-person poisoned eyes!
      if (chiActor?.holder) chiActor.holder.visible = false;

      if (!firedCollapseImpact && localT >= 0.52) {
        firedCollapseImpact = true;
        audio?.playHeavyBreathing?.(0.9);
        audio?.playHeartbeat?.(1.08);
      }
      if (!firedShot4Lightning && localT >= Math.min(1.1, shotDur * 0.17)) {
        firedShot4Lightning = true;
        atmosphere?.triggerLightningStrike?.();
        audio?.playThunderRumble?.();
        audio?.playHeartbeat?.(1.18);
      }

      // Cloaked culprit flees right past the open Nhà Ngang doorway into the banana garden!
      const doorWorldX = NHA_NGANG_CX + Math.sin(NHA_NGANG_ROT) * 1.95;
      const doorWorldZ = NHA_NGANG_CZ + Math.cos(NHA_NGANG_ROT) * 1.95;
      const culpritEnd = Math.max(2.0, shotDur - 1.25);
      if (localT >= 0.35 && localT <= culpritEnd) {
        const su = smooth01((localT - 0.35) / Math.max(0.5, culpritEnd - 0.35));
        const sx = lerp(doorWorldX - 0.35, doorWorldX + 2.85, su);
        const sz = lerp(doorWorldZ + 0.15, doorWorldZ - 2.35, su);
        const sYaw = Math.atan2(2.85 - -0.35, -2.35 - 0.15);
        shadowActor?.setPose?.(sx, sz, sYaw, true);
        shadowActor?.updateMixer?.(safeDt, 1.52);
      } else {
        shadowActor?.setPose?.(0, 0, 0, false);
      }

      const wakePose = resolveWakePose();
      const fallU = 1.0 - Math.pow(1.0 - Math.min(1, localT / 1.15), 2.4);
      const floorImpact =
        localT > 0.5 ? Math.exp(-(localT - 0.5) * 4.8) * Math.sin((localT - 0.5) * 28.0) * 0.08 : 0;

      const eyeY = wakePose.y + lerp(1.36, 0.34, fallU);
      // Gaze pans groggily from the fleeing culprit at the doorway down to Lý Cường's corpse (-52.15, -13.45)
      const corpsePan = smooth01(Math.max(0, (localT - 1.55) / Math.max(1.2, shotDur - 2.8)));
      const lookX = lerp(doorWorldX + 0.65, -52.15, corpsePan);
      const lookY = wakePose.y + lerp(1.12, 0.32, corpsePan);
      const lookZ = lerp(doorWorldZ - 0.45, -13.45, corpsePan);
      const collapsedRoll = -0.34 * fallU + floorImpact + Math.sin(elapsed * 2.1) * 0.045;

      aimCameraWithRoll(
        wakePose.x,
        eyeY,
        wakePose.z,
        lookX,
        lookY,
        lookZ,
        collapsedRoll,
        lerp(60, 68, fallU)
      );

      // Spasming poisoned eyelids struggling to stay open before blacking out
      const closeStart = Math.max(2.2, shotDur - 1.65);
      let lid = 0.25;
      if (localT < 0.45) {
        lid = (1.0 - smooth01(localT / 0.45)) * 0.92;
      } else if (localT < closeStart * 0.56) {
        lid = 0.24 + Math.pow(Math.max(0, Math.sin((localT - 0.45) * 2.8)), 2.0) * 0.46;
      } else if (localT < closeStart) {
        lid = 0.34 + Math.pow(Math.max(0, Math.sin((localT - closeStart * 0.56) * 2.2)), 2.0) * 0.44;
      } else {
        lid = lerp(0.42, 1.0, smooth01((localT - closeStart) / Math.max(0.5, shotDur - closeStart)));
      }
      const pulse = 0.35 + Math.pow(Math.max(0, Math.sin(elapsed * 4.8)), 3.0) * 0.55;
      setEyelidClosure(lid, pulse);
      onSetDread?.(0.88 + u * 0.16);
    } else {
      // =======================================================================
      // SHOT 5 (s4End .. totalDuration): Deep Blackout + Dual Chest Heartbeat + Pre-Warm Nhà Ngang
      // =======================================================================
      const localT = elapsed - s4End;
      const shotDur = Math.max(1.0, totalDuration - s4End);
      lensRainAmount = 0;
      const pulse = 0.25 + Math.pow(Math.max(0, Math.sin(elapsed * 5.1)), 4.0) * 0.65;
      setEyelidClosure(1.0, pulse);
      if (overlayEl) overlayEl.classList.add('is-blackout');
      npc?.setCutsceneMode?.(false);

      if (!firedShot5BlackoutAudio) {
        firedShot5BlackoutAudio = true;
        audio?.stopPrologueMusic?.(1.5);
        audio?.playHeartbeat?.(1.12);
      }
      if (!firedSecondHeartbeat && localT >= Math.min(1.35, shotDur * 0.48)) {
        firedSecondHeartbeat = true;
        audio?.playHeartbeat?.(1.22);
      }

      const pose = resolveWakePose();
      if (camera) {
        camera.position.set(pose.x, pose.y + 0.96, pose.z);
        camera.rotation.order = 'YXZ';
        camera.rotation.set(pose.pitch, pose.yaw, 0);
      }
      onSetDread?.(0.94);
    }

    renderCinemaFilmLayer(elapsed, safeDt);
  }

  function triggerMoAlarmSequence() {
    ensureDomMounted();
    audio?.playBambooMoAlarm?.({ x: -46.5, y: 1.65, z: -14.2 });
    audio?.playHeartbeat?.(0.95);
    resolveNpc()?.triggerKilnWatchmanAlert?.();
    alarmDreadRemaining = 3.2;
    onSetDread?.(0.46);

    if (alarmBannerEl) {
      alarmBannerEl.classList.remove('is-visible');
      void alarmBannerEl.offsetWidth;
      alarmBannerEl.classList.add('is-visible');
      if (alarmBannerTimer) clearTimeout(alarmBannerTimer);
      alarmBannerTimer = setTimeout(() => {
        alarmBannerEl?.classList.remove('is-visible');
        alarmBannerTimer = 0;
      }, 4800);
    }
  }

  function dispose() {
    phase = 'idle';
    clearActiveBeatVoice();
    setClueGlintsHidden(false);
    extortOnComplete = null;
    pendingRestartCallback = null;
    audio?.stopPrologueMusic?.(0.1);
    voice?.stop?.();
    const npc = resolveNpc();
    npc?.setCutsceneMode?.(false);
    npc?.setCaptureCutsceneMode?.(false);
    npc?.setExtortCutsceneMode?.(false);
    if (alarmBannerTimer) {
      clearTimeout(alarmBannerTimer);
      alarmBannerTimer = 0;
    }
    if (domAbort) {
      domAbort.abort();
      domAbort = null;
    }
    overlayEl?.remove();
    alarmBannerEl?.remove();
    overlayEl = null;
    filmCanvasEl = null;
    filmCtx = null;
    alarmBannerEl = null;
    captureRestartBtnEl = null;
    chapterEyebrowEl = null;
    locationStampEl = null;
    titleCardEl = null;
    progressFillEl = null;
  }

  function abortToIdle() {
    phase = 'idle';
    clearActiveBeatVoice();
    setClueGlintsHidden(false);
    awakenElapsed = 0;
    captureElapsed = 0;
    extortElapsed = 0;
    lensRainAmount = 0;
    lensBloodAmount = 0;
    lensBloodDripProgress = 0;
    extortOnComplete = null;
    pendingRestartCallback = null;
    audio?.stopPrologueMusic?.(0.15);
    voice?.stop?.();
    const npc = resolveNpc();
    npc?.setCutsceneMode?.(false);
    npc?.setCaptureCutsceneMode?.(false);
    npc?.setExtortCutsceneMode?.(false);
    if (camera) {
      camera.rotation.z = 0;
    }
    onSetDread?.(0.0);
    setEyelidClosure(0.0, 0.0);
    clearCinemaFilmLayer();
    hideSubtitle();
    if (chapterEyebrowEl) chapterEyebrowEl.textContent = PROLOGUE_EYEBROW;
    if (topBarEl) topBarEl.style.display = '';
    if (overlayEl) {
      overlayEl.classList.remove(
        'is-active',
        'is-awakening',
        'is-blackout',
        'is-capture',
        'is-capture-ended'
      );
    }
  }

  return {
    play,
    skipToAwakening,
    abortToIdle,
    playCaptureSequence,
    startCaptureCutscene: playCaptureSequence,
    playExtortSequence,
    finishExtortSequence,
    confirmCaptureRestart,
    isSoftFailCapture: () => captureSoftFailMode,
    update,
    isPlaying: () => phase === 'playing',
    isAwakening: () => phase === 'awakening',
    isExtortActive: () => phase === 'extort_playing',
    isExtortPlaying: () => phase === 'extort_playing',
    isCaptureActive: () => phase === 'capture_playing' || phase === 'capture_ended',
    isCapturePlaying: () => phase === 'capture_playing',
    isCaptureEnded: () => phase === 'capture_ended',
    getCaptureElapsed: () => captureElapsed,
    triggerMoAlarmSequence,
    dispose,
  };
}
