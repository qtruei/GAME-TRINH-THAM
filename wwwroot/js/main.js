import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import {
  PLAYER_CONFIG,
  ZONES,
  hydrateFromMvcManifest,
  getTerrainElevation,
} from './config/villageConfig.js';
import { PERF_LOD_CONFIG } from './config/villageArtConfig.js';
import { WorldRegistry } from './gameplay/worldRegistry.js';
import {
  PlayerCapsuleController,
  updateBuoyantBoats,
} from './gameplay/hybridPhysics.js';
import { createMobileControls } from './gameplay/mobileControls.js';
import { createIntroCutsceneDirector } from './gameplay/introCutsceneDirector.js';
import { createStealthPursuitSystem } from './gameplay/stealthPursuitSystem.js';
import * as MysteryModule from './gameplay/mysteryDeductionSystem.js';
import { VillageAssetManager } from './infrastructure/assetLoader.js';
import {
  TRANSLUCENT_FX_LAYER,
  fogUniforms,
  windUniforms,
  waterUniforms,
  bindVolumetricFogToScene,
  createScreenSpaceVolumetricFogMaterial,
  buildVietnameseEnvironmentMap,
  createVietnameseMaterials,
  upgradeMaterialsWithScannedPBR,
} from './world/proceduralMaterials.js';
import { buildTerrainAndWater } from './world/terrainAndWater.js';
import { buildVietnameseArchitecture } from './world/vietnameseArchitecture.js';
import { buildVillageEcosystem } from './world/ecosystemBuilder.js';
import {
  applyRoadAndPondOverrides,
  applySavedEntitiesAfterBuild,
  deconflictWorldOverlaps,
} from './world/villageLayoutLoader.js';
import {
  createAtmosphereAndEffects,
  createPlayerLanternRig,
} from './world/atmosphereEffects.js';
import { createFilmicPatinaMaterial } from './world/shaders/filmicPostShader.js';
import { createVillageAudio } from './audio/villageAudio.js';
import {
  getForensicPlateDataUrl,
  getSuspectPortraitDataUrl,
} from './ui/forensicSketchPlates.js';

async function initLangVuDai() {
  const canvas = document.getElementById('village-canvas');
  const hud = document.getElementById('hud');
  const startOverlay = document.getElementById('start-overlay');
  const errorBanner = document.getElementById('error-banner');
  const loadingBlock = document.getElementById('loading-block');
  const loadingLabel = document.getElementById('loading-label');
  const loadingPercent = document.getElementById('loading-percent');
  const loadingBar = document.getElementById('loading-bar');
  const btnEnter = document.getElementById('btn-enter');

  const zoneCodeEl = document.getElementById('zone-code');
  const zoneNameEl = document.getElementById('zone-name');
  const zoneDescEl = document.getElementById('zone-desc');
  const compassEl = document.getElementById('compass-heading');
  const radarEl = document.getElementById('clue-radar');
  const clueCounterEl = document.getElementById('clue-counter');

  const pillLantern = document.getElementById('pill-lantern');
  const pillAudio = document.getElementById('pill-audio');
  const pillQuality = document.getElementById('pill-quality');

  const reticleEl = document.getElementById('reticle');
  const interactPromptEl = document.getElementById('interact-prompt');
  const interactLabelEl = document.getElementById('interact-label');

  const inspectorPanel = document.getElementById('inspector-panel');
  const inspectorTag = document.getElementById('inspector-tag');
  const inspectorTitle = document.getElementById('inspector-title');
  const inspectorTabsEl = document.getElementById('inspector-tabs');
  const inspectorBody = document.getElementById('inspector-body');
  const inspectorLockNotice = document.getElementById('inspector-lock-notice');
  const inspectorActionsEl = document.getElementById('inspector-actions');
  const inspectorCheckpointToast = document.getElementById('inspector-checkpoint-toast');
  const inspectorFooterEl = inspectorPanel?.querySelector('.inspector-footer') || null;
  const defaultInspectorFooterHtml = inspectorFooterEl ? inspectorFooterEl.innerHTML : '';

  let inspectorDossierMain = inspectorPanel?.querySelector('.inspector-dossier-main') || null;
  if (!inspectorDossierMain && inspectorPanel) {
    inspectorDossierMain = document.createElement('div');
    inspectorDossierMain.className = 'inspector-dossier-main';
    while (inspectorPanel.firstChild) {
      inspectorDossierMain.appendChild(inspectorPanel.firstChild);
    }
    inspectorPanel.appendChild(inspectorDossierMain);
  }

  let inspectorSpecimenFrame = document.getElementById('inspector-specimen-frame');
  let inspectorSpecimenImg = document.getElementById('inspector-specimen-img');
  let inspectorSpecimenCaption = document.getElementById('inspector-specimen-caption');
  if (!inspectorSpecimenFrame && inspectorPanel) {
    inspectorSpecimenFrame = document.createElement('div');
    inspectorSpecimenFrame.id = 'inspector-specimen-frame';
    inspectorSpecimenFrame.className = 'inspector-specimen-frame hidden';
    inspectorSpecimenFrame.setAttribute('role', 'button');
    inspectorSpecimenFrame.setAttribute('tabindex', '0');
    inspectorSpecimenFrame.setAttribute('aria-label', 'Phóng cận cảnh tiêu bản ký họa pháp y');
    inspectorSpecimenImg = document.createElement('img');
    inspectorSpecimenImg.id = 'inspector-specimen-img';
    inspectorSpecimenImg.className = 'inspector-specimen-img';
    inspectorSpecimenImg.alt = 'Tiêu bản ký họa pháp y 1938';
    inspectorSpecimenCaption = document.createElement('span');
    inspectorSpecimenCaption.id = 'inspector-specimen-caption';
    inspectorSpecimenCaption.className = 'inspector-specimen-caption';
    inspectorSpecimenFrame.append(inspectorSpecimenImg, inspectorSpecimenCaption);
    const toggleZoom = (ev) => {
      ev?.stopPropagation?.();
      const zoomed = inspectorSpecimenFrame.classList.toggle('is-zoomed');
      inspectorPanel.classList.toggle('is-specimen-zoomed', zoomed);
    };
    inspectorSpecimenFrame.addEventListener('click', toggleZoom);
    inspectorSpecimenFrame.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        toggleZoom(ev);
      }
    });
    inspectorPanel.insertBefore(inspectorSpecimenFrame, inspectorPanel.firstChild);
  }

  const notebookModal = document.getElementById('notebook-modal');
  const notebookStatusBar = document.getElementById('notebook-status-bar');
  const tabBtnEvidence = document.getElementById('tab-btn-evidence');
  const tabBtnDeduction = document.getElementById('tab-btn-deduction');
  const notebookList = document.getElementById('notebook-list');
  const notebookDeductionBoard = document.getElementById('notebook-deduction-board');
  const mapModal = document.getElementById('map-modal');
  const mapTacticalHintEl = document.getElementById('map-tactical-hint') || mapModal?.querySelector('.modal-hint') || null;
  const zoneGrid = document.getElementById('zone-grid');
  const btnPauseMenu = document.getElementById('btn-pause-menu');
  const btnCloseInspector = document.getElementById('btn-close-inspector');

  const stealthHudBar = document.getElementById('stealth-hud-bar');
  const survivalWatchPill = document.getElementById('survival-watch-pill');
  const stealthAlertPill = document.getElementById('stealth-alert-pill');
  const bananaStealthBadge = document.getElementById('banana-stealth-badge');
  const meterSobrietyEl = document.getElementById('meter-sobriety');
  const sobrietyLabelEl = document.getElementById('sobriety-label');
  const sobrietyFillEl = document.getElementById('sobriety-fill');
  const meterSuspicionEl = document.getElementById('meter-suspicion');
  const suspicionLabelEl = document.getElementById('suspicion-label');
  const suspicionFillEl = document.getElementById('suspicion-fill');
  const staminaLabelEl = document.getElementById('stamina-label');
  const staminaTrack = document.getElementById('stamina-track');
  const staminaFill = document.getElementById('stamina-fill');
  const shardHintPill = document.getElementById('shard-hint-pill');
  const btnBeltWine = document.getElementById('btn-belt-wine');
  const beltWineCountEl = document.getElementById('belt-wine-count');
  const beltBaitCountEl = document.getElementById('belt-bait-count');
  const btnBeltFeign = document.getElementById('btn-belt-feign');
  const beltCoinCountEl = document.getElementById('belt-coin-count');

  const brickWallModal = document.getElementById('brick-wall-modal');
  const brickWallSobrietyBanner = document.getElementById('brick-wall-sobriety-banner');
  const brickWallSuspectsStrip = document.getElementById('brick-wall-suspects-strip');
  const brickWallIndictmentBox = document.getElementById('brick-wall-indictment-box');
  const brickWallPinnedSummary = document.getElementById('brick-wall-pinned-summary');
  const brickWallGatesSummary = document.getElementById('brick-wall-gates-summary');
  const brickWallTwineSvg = document.getElementById('brick-wall-twine-svg');
  const brickWallCardsGrid = document.getElementById('brick-wall-cards-grid');
  const brickWallGatesGrid = document.getElementById('brick-wall-gates-grid');
  const btnCloseBrickWall = document.getElementById('btn-close-brick-wall');
  const btnWallEatChao = document.getElementById('btn-wall-eat-chao');
  const btnWallDrinkWine = document.getElementById('btn-wall-drink-wine');

  const trialModal = document.getElementById('trial-modal');
  const trialEyebrowEl = document.getElementById('trial-eyebrow');
  const trialHeadingEl = document.getElementById('trial-heading');
  const trialCredibilityEl = document.getElementById('trial-credibility');
  const trialSpeakerSealEl = document.getElementById('trial-speaker-seal');
  const trialSpeakerNameEl = document.getElementById('trial-speaker-name');
  const trialSpeakerRoleEl = document.getElementById('trial-speaker-role');
  const trialTestimonyQuoteEl = document.getElementById('trial-testimony-quote');
  const trialPromptHintEl = document.getElementById('trial-prompt-hint');
  const trialFeedbackBannerEl = document.getElementById('trial-feedback-banner');
  const trialProvocationBoxEl = document.getElementById('trial-provocation-box');
  const trialEvidenceBoxEl = document.getElementById('trial-evidence-box');
  const trialEvidenceGridEl = document.getElementById('trial-evidence-grid');
  const btnTrialPresent = document.getElementById('btn-trial-present');
  const trialFinaleBoxEl = document.getElementById('trial-finale-box');

  const victoryModal = document.getElementById('victory-modal');
  const victoryEndingBadgeEl = document.getElementById('victory-ending-badge');
  const victoryEyebrowEl = document.getElementById('victory-eyebrow');
  const victoryHeadingEl = document.getElementById('victory-heading');
  const victoryBodyEl = document.getElementById('victory-body');
  const victoryStatsGridEl = document.getElementById('victory-stats-grid');
  const btnVictoryContinue = document.getElementById('btn-victory-continue');
  const btnVictoryReplay = document.getElementById('btn-victory-replay');

  let npcWhisperStrip = document.getElementById('npc-whisper-strip');
  if (!npcWhisperStrip && typeof document !== 'undefined') {
    npcWhisperStrip = document.createElement('div');
    npcWhisperStrip.id = 'npc-whisper-strip';
    npcWhisperStrip.className = 'npc-whisper-strip';
    npcWhisperStrip.dataset.tone = 'neutral';
    npcWhisperStrip.setAttribute('aria-live', 'polite');
    (hud || document.body).appendChild(npcWhisperStrip);
  }
  const whisperCooldownMap = new Map();
  const soundAlarmCooldownMap = new Map();
  let whisperHideTimerSec = 0;
  let activeWhisperPriority = 0;
  let lastWhisperRecord = null;
  let latestSimTimeSec = 0;
  const WHISPER_TONE_PRIORITY = { danger: 3, fear: 2, ally: 2, neutral: 1 };
  const inspectorOpenedAtPos = new THREE.Vector3();
  let pendingMoAlarmOnInspectorClose = false;
  let suppressUnlockPauseForInspector = false;
  let activeInspectorClueRef = null;
  let activeInspectorTabCount = 0;
  let lastInteractShown = false;
  let lastInteractLabel = '';

  function releasePointerLockForInspector() {
    if (controls.isLocked || (typeof document !== 'undefined' && document.pointerLockElement === canvas)) {
      suppressUnlockPauseForInspector = true;
      controls.unlock();
    }
  }

  function isInspectorOpen() {
    return Boolean(inspectorPanel && !inspectorPanel.classList.contains('hidden'));
  }

  function isIntroAlarmBannerVisible() {
    const el = document.getElementById('intro-alarm-banner');
    return Boolean(el && (el.classList.contains('is-visible') || el.classList.contains('is-active')));
  }

  function dismissMoAlarmBannerImmediate() {
    const el = document.getElementById('intro-alarm-banner');
    if (el) {
      el.classList.remove('is-visible', 'is-active');
    }
  }

  function hideInteractPromptImmediate() {
    lastInteractShown = false;
    lastInteractLabel = '';
    reticleEl?.classList.remove('active');
    interactPromptEl?.classList.add('hidden');
  }

  function hideNpcWhisperImmediate() {
    whisperHideTimerSec = 0;
    activeWhisperPriority = 0;
    if (npcWhisperStrip) {
      npcWhisperStrip.classList.remove('is-visible');
      npcWhisperStrip.classList.add('hidden');
    }
  }

  function clearNpcBrainCooldowns() {
    whisperCooldownMap.clear();
    soundAlarmCooldownMap.clear();
    hideNpcWhisperImmediate();
  }

  function showNpcWhisper(text, tone = 'neutral', cooldownKey = '', cooldownSec = 7.5) {
    if (!text) return false;
    const safeTone = WHISPER_TONE_PRIORITY[tone] ? tone : 'neutral';
    const pri = WHISPER_TONE_PRIORITY[safeTone];
    if (cooldownKey) {
      const nextOk = whisperCooldownMap.get(cooldownKey) || 0;
      if (latestSimTimeSec < nextOk) return false;
      whisperCooldownMap.set(
        cooldownKey,
        latestSimTimeSec + Math.max(0.5, Number(cooldownSec) || 7.5)
      );
    }
    if (whisperHideTimerSec > 1.1 && pri < activeWhisperPriority) {
      return false;
    }
    lastWhisperRecord = {
      text: String(text),
      tone: safeTone,
      key: cooldownKey || '',
      at: +latestSimTimeSec.toFixed(2),
    };
    if (isInspectorOpen() || isIntroAlarmBannerVisible()) {
      hideNpcWhisperImmediate();
      return false;
    }
    activeWhisperPriority = pri;
    whisperHideTimerSec = 3.5;
    if (npcWhisperStrip) {
      npcWhisperStrip.classList.remove('hidden');
      if (npcWhisperStrip.dataset.tone !== safeTone) {
        npcWhisperStrip.dataset.tone = safeTone;
      }
      if (npcWhisperStrip.textContent !== text) {
        npcWhisperStrip.textContent = text;
      }
      if (!npcWhisperStrip.classList.contains('is-visible')) {
        npcWhisperStrip.classList.add('is-visible');
      }
    }
    return true;
  }

  // Session lifecycle controller: aborts 100% of DOM/window listeners and timers when leaving/re-entering the map
  const sessionAbort = new AbortController();
  const { signal: sessionSignal } = sessionAbort;
  let rafId = 0;
  let pbrTimerId = 0;
  let isSessionDisposed = false;

  // Create audio engine & coarse-pointer mobile controller upfront so early start-overlay taps
  // unlock iOS Safari WebAudio synchronously and mount the Mandatory Landscape Gate at t = 0ms!
  const audio = createVillageAudio();

  // Bind UI Entry Listeners IMMEDIATELY so early clicks before async world build never get lost!
  let isWorldReady = false;
  let isBackgroundStreamComplete = false;
  let queuedEntryAction = null;
  let enterFirstPersonImpl = null;
  let startPrologueReplayImpl = null;
  let triggerInteractionImpl = null;
  let toggleLanternImpl = null;
  let toggleAudioImpl = null;
  let toggleQualityImpl = null;
  let toggleNotebookImpl = null;
  let toggleMapModalImpl = null;
  let openPauseOverlayImpl = null;
  let requestJumpImpl = null;
  let toggleCrouchImpl = null;
  let throwShardImpl = null;

  const mobileControls = createMobileControls({
    canvas,
    onInteract: () => triggerInteractionImpl?.(),
    onToggleCrouch: () => toggleCrouchImpl?.(),
    onJump: () => requestJumpImpl?.(),
    onToggleLantern: () => toggleLanternImpl?.(),
    onThrowShard: () => throwShardImpl?.(),
    onOpenMap: () => {
      if (isWorldReady && toggleMapModalImpl) toggleMapModalImpl();
    },
    onOpenClues: () => {
      if (isWorldReady && toggleNotebookImpl) toggleNotebookImpl();
    },
    onOpenMenu: () => {
      if (isWorldReady && openPauseOverlayImpl) openPauseOverlayImpl();
    },
    onToggleAudio: () => toggleAudioImpl?.(),
    onToggleQuality: () => toggleQualityImpl?.(),
    onUserGesture: () => {
      audio.unlockFromGesture?.();
    },
  });

  function onStartEntryGesture( tryLandscape = true ) {
    audio.unlockFromGesture?.();
    if (tryLandscape && mobileControls?.isTouchActive?.()) {
      mobileControls.tryLockLandscapeFullscreen?.();
    }
  }

  function exitBootOverlayMode(useContinueLabel = true) {
    startOverlay?.classList.remove('is-boot-mode', 'is-boot-ready');
    loadingBlock?.classList.add('hidden');
    if (btnEnter) {
      btnEnter.textContent = useContinueLabel ? 'Tiếp tục chơi' : 'Vào Game';
      btnEnter.classList.remove('hidden');
    }
  }

  if (startOverlay?.classList.contains('is-boot-mode')) {
    startOverlay.classList.remove('is-boot-ready');
    loadingBlock?.classList.remove('hidden');
    btnEnter?.classList.add('hidden');
  }

  btnEnter?.addEventListener('click', () => {
    onStartEntryGesture(true);
    if (isWorldReady && enterFirstPersonImpl) {
      exitBootOverlayMode(true);
      enterFirstPersonImpl();
    } else {
      queuedEntryAction = 'fps';
      if (loadingLabel) loadingLabel.textContent = 'Đang mở cổng Làng Vũ Đại, vui lòng chờ giây lát...';
    }
  }, { signal: sessionSignal });

  document.getElementById('btn-replay-intro')?.addEventListener('click', () => {
    onStartEntryGesture(true);
    if (isWorldReady && startPrologueReplayImpl) {
      startPrologueReplayImpl();
    } else {
      queuedEntryAction = 'replay-intro';
      loadingLabel.textContent = 'Đang dựng cảnh Mở đầu Tháng Mười 1941 — Đêm Chí Phèo Trở Về...';
    }
  }, { signal: sessionSignal });

  let renderer;
  try {
    // Disable redundant default-backbuffer MSAA (`antialias: false`) because EffectComposer owns
    // the single HalfFloat 4x MSAA scene target in cinematic mode (saves ~25-35 MB backbuffer VRAM!).
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    errorBanner.textContent = `Không thể khởi tạo WebGL2 trên trình duyệt này: ${err.message}`;
    errorBanner.classList.remove('hidden');
    return;
  }

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.matrixAutoUpdate = false;
  scene.updateMatrix();
  scene.environment = buildVietnameseEnvironmentMap(renderer);
  scene.environmentIntensity = 0.85;

  const camera = new THREE.PerspectiveCamera(
    PLAYER_CONFIG.baseFov,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.16,
    680
  );
  scene.add(camera);

  const coarsePointerMq =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(hover: none) and (pointer: coarse)')
      : null;
  const isMobileTouchGpu = () =>
    Boolean(mobileControls?.isTouchActive?.() || coarsePointerMq?.matches);

  // Hardware-probe R11F_G11F_B10F (32-bit packed float HDR, -50% bandwidth vs 64-bit RGBA16F)
  // with automatic RGBA16F fallback on older iOS WebKit devices lacking EXT_color_buffer_float.
  function probePackedR11G11B10HdrSupport() {
    if (PERF_LOD_CONFIG.r11g11b10Hdr === false) return false;
    if (!renderer.extensions.has('EXT_color_buffer_float')) return false;
    renderer.extensions.get('EXT_color_buffer_float');
    const gl = renderer.getContext();
    let rtSingle = null;
    let rtMsaa = null;
    try {
      while (gl.getError() !== gl.NO_ERROR) {
        // drain prior GL error flag
      }
      const probeSamples = isMobileTouchGpu() ? 2 : 4;
      rtSingle = new THREE.WebGLRenderTarget(4, 4, {
        format: THREE.RGBFormat,
        type: THREE.HalfFloatType,
        internalFormat: 'R11F_G11F_B10F',
        depthBuffer: false,
        stencilBuffer: false,
        samples: 0,
      });
      renderer.setRenderTarget(rtSingle);
      const okSingle =
        gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE &&
        gl.getError() === gl.NO_ERROR;

      rtMsaa = new THREE.WebGLRenderTarget(4, 4, {
        format: THREE.RGBFormat,
        type: THREE.HalfFloatType,
        internalFormat: 'R11F_G11F_B10F',
        depthBuffer: true,
        stencilBuffer: false,
        samples: probeSamples,
      });
      renderer.properties.get(rtMsaa).__useRenderToTexture = false;
      renderer.setRenderTarget(rtMsaa);
      const okMsaa =
        gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE &&
        gl.getError() === gl.NO_ERROR;

      renderer.setRenderTarget(null);
      return okSingle && okMsaa;
    } catch {
      renderer.setRenderTarget(null);
      return false;
    } finally {
      rtSingle?.dispose?.();
      rtMsaa?.dispose?.();
    }
  }

  const usePackedR11G11B10 = probePackedR11G11B10HdrSupport();
  const hdrColorFormatOpts = usePackedR11G11B10
    ? {
        format: THREE.RGBFormat,
        type: THREE.HalfFloatType,
        internalFormat: 'R11F_G11F_B10F',
      }
    : {
        format: THREE.RGBAFormat,
        type: THREE.HalfFloatType,
      };

  // Hardware-probe DEPTH_COMPONENT24 DepthTexture + shared-attachment Layer-1 translucent FBO
  // (zero feedback loop, zero private __webglFramebuffer blit hacks, automatic forward-fog fallback)
  function probeScreenSpaceDepthFogSupport() {
    if (PERF_LOD_CONFIG.screenSpaceFogPass === false) return false;
    const gl = renderer.getContext();
    let probeMsaa = null;
    let probeFog = null;
    let probeTrans = null;
    try {
      while (gl.getError() !== gl.NO_ERROR) {
        // drain prior GL error flag
      }
      const dTex = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
      dTex.format = THREE.DepthFormat;
      probeMsaa = new THREE.WebGLRenderTarget(4, 4, {
        ...hdrColorFormatOpts,
        depthBuffer: true,
        stencilBuffer: false,
        resolveDepthBuffer: true,
        depthTexture: dTex,
        samples: isMobileTouchGpu() ? 2 : 4,
      });
      renderer.properties.get(probeMsaa).__useRenderToTexture = false;
      renderer.setRenderTarget(probeMsaa);
      renderer.clear(true, true, false);
      const okMsaa =
        gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE &&
        gl.getError() === gl.NO_ERROR;

      probeFog = new THREE.WebGLRenderTarget(4, 4, {
        ...hdrColorFormatOpts,
        depthBuffer: false,
        stencilBuffer: false,
        samples: 0,
      });
      renderer.setRenderTarget(probeFog);
      const okFog =
        gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE &&
        gl.getError() === gl.NO_ERROR;

      const transDepthStub = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
      transDepthStub.format = THREE.DepthFormat;
      probeTrans = new THREE.WebGLRenderTarget(4, 4, {
        ...hdrColorFormatOpts,
        depthBuffer: true,
        stencilBuffer: false,
        depthTexture: transDepthStub,
        samples: 0,
      });
      const colorGl = renderer.properties.get(probeFog.texture).__webglTexture;
      const depthGl = renderer.properties.get(probeMsaa.depthTexture).__webglTexture;
      if (!colorGl || !depthGl) {
        renderer.setRenderTarget(null);
        return false;
      }
      renderer.setRenderTargetTextures(probeTrans, colorGl, depthGl);
      renderer.setRenderTarget(probeTrans);
      const okTrans =
        gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE &&
        gl.getError() === gl.NO_ERROR;

      renderer.setRenderTarget(null);
      return okMsaa && okFog && okTrans;
    } catch {
      renderer.setRenderTarget(null);
      return false;
    } finally {
      if (probeTrans) {
        try {
          renderer.setRenderTargetTextures(probeTrans, undefined, undefined);
        } catch {}
        probeTrans.dispose();
      }
      probeFog?.dispose?.();
      probeMsaa?.depthTexture?.dispose?.();
      probeMsaa?.dispose?.();
    }
  }

  let screenSpaceFogActive = probeScreenSpaceDepthFogSupport();
  if (!screenSpaceFogActive) {
    camera.layers.enable(TRANSLUCENT_FX_LAYER);
  }

  let composer = null;
  let bloomPass = null;
  let patinaPass = null;
  let msaaSceneRt = null;
  let sceneDepthTex = null;
  let translucentTarget = null;
  let ssFogMat = null;
  let ssFogQuad = null;
  let boundTransColorGlTex = null;
  let boundTransDepthGlTex = null;
  let boundTransW = 0;
  let boundTransH = 0;
  let highQualityPost = false;
  let manualQualityChosen = false;
  let currentEffectiveDpr = 1;
  let dynamicResScale = 1.0;

  function ensureTranslucentSharedBindings(targetColorRt) {
    if (!translucentTarget || !msaaSceneRt || !targetColorRt) return;
    const targetW = Math.max(1, targetColorRt.width);
    const targetH = Math.max(1, targetColorRt.height);
    if (msaaSceneRt.width !== targetW || msaaSceneRt.height !== targetH) {
      renderer.setRenderTargetTextures(translucentTarget, undefined, undefined);
      boundTransColorGlTex = null;
      boundTransDepthGlTex = null;
      msaaSceneRt.setSize(targetW, targetH);
      renderer.properties.get(msaaSceneRt).__useRenderToTexture = false;
    }
    if (translucentTarget.width !== targetW || translucentTarget.height !== targetH) {
      // Detach external WebGLTexture handles BEFORE setSize()'s internal dispose() so shared textures are never deleted!
      renderer.setRenderTargetTextures(translucentTarget, undefined, undefined);
      boundTransColorGlTex = null;
      boundTransDepthGlTex = null;
      translucentTarget.setSize(targetW, targetH);
    }
    renderer.initRenderTarget(msaaSceneRt);
    renderer.initRenderTarget(targetColorRt);
    const colorGlTex = renderer.properties.get(targetColorRt.texture).__webglTexture;
    const depthGlTex = renderer.properties.get(msaaSceneRt.depthTexture).__webglTexture;
    if (!colorGlTex || !depthGlTex) return;
    translucentTarget.depthTexture.image.width = targetW;
    translucentTarget.depthTexture.image.height = targetH;
    if (
      boundTransColorGlTex !== colorGlTex ||
      boundTransDepthGlTex !== depthGlTex ||
      boundTransW !== targetW ||
      boundTransH !== targetH
    ) {
      boundTransColorGlTex = colorGlTex;
      boundTransDepthGlTex = depthGlTex;
      boundTransW = targetW;
      boundTransH = targetH;
      renderer.setRenderTargetTextures(translucentTarget, colorGlTex, depthGlTex);
    }
  }

  class SceneFogAndTranslucentPass extends Pass {
    constructor() {
      super();
      this.needsSwap = false;
    }

    render(activeRenderer, _writeBuffer, readBuffer) {
      const prevAutoClear = activeRenderer.autoClear;
      const prevMask = camera.layers.mask;
      try {
        activeRenderer.autoClear = false;
        if (
          !this.renderToScreen &&
          readBuffer &&
          (msaaSceneRt.width !== readBuffer.width || msaaSceneRt.height !== readBuffer.height)
        ) {
          if (translucentTarget && (boundTransColorGlTex || boundTransDepthGlTex)) {
            activeRenderer.setRenderTargetTextures(translucentTarget, undefined, undefined);
            boundTransColorGlTex = null;
            boundTransDepthGlTex = null;
          }
          msaaSceneRt.setSize(readBuffer.width, readBuffer.height);
        }
        camera.layers.set(0);
        if (msaaSceneRt.samples > 0) {
          activeRenderer.properties.get(msaaSceneRt).__useRenderToTexture = false;
        }
        activeRenderer.setRenderTarget(msaaSceneRt);
        activeRenderer.clear(true, true, false);
        activeRenderer.render(scene, camera);

        fogUniforms.uFogCameraPos.value.copy(camera.position);
        fogUniforms.uFogProjInv.value.copy(camera.projectionMatrixInverse);
        fogUniforms.uFogCamWorld.value.copy(camera.matrixWorld);
        ssFogMat.uniforms.tDiffuse.value = msaaSceneRt.texture;
        ssFogMat.uniforms.tDepth.value = msaaSceneRt.depthTexture;

        activeRenderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
        ssFogQuad.render(activeRenderer);

        if (!this.renderToScreen && translucentTarget) {
          ensureTranslucentSharedBindings(readBuffer);
          camera.layers.set(TRANSLUCENT_FX_LAYER);
          activeRenderer.setRenderTarget(translucentTarget);
          activeRenderer.render(scene, camera);
        }
      } finally {
        camera.layers.mask = prevMask;
        activeRenderer.autoClear = prevAutoClear;
      }
    }
  }

  function applyRenderResolution() {
    const cssW = Math.max(1, window.innerWidth);
    const cssH = Math.max(1, window.innerHeight);
    const mobileGpu = isMobileTouchGpu();
    const dprCap = highQualityPost && composer ? 1.25 : 1.0;
    // Calibrated pixel ceilings: eliminates 2400x1350 supersample on 1080p@150% PCs (locking 144-180Hz)
    // and keeps Retina phones/tablets at crisp 260-310 PPI inside mobile TBDR memory budgets.
    const maxPixels = mobileGpu
      ? highQualityPost
        ? 1250000
        : 920000
      : highQualityPost
        ? 2350000
        : 2100000;
    const pixelSafeCap = Math.sqrt(maxPixels / Math.max(1, cssW * cssH));
    const baseDpr = Math.min(window.devicePixelRatio || 1, dprCap, pixelSafeCap);
    const activeScale = PERF_LOD_CONFIG.dynamicResScaler !== false ? dynamicResScale : 1.0;
    const dpr = Math.max(0.5, +(baseDpr * activeScale).toFixed(3));
    currentEffectiveDpr = dpr;
    let rtW = Math.max(1, Math.floor(cssW * dpr));
    let rtH = Math.max(1, Math.floor(cssH * dpr));

    camera.aspect = cssW / cssH;
    camera.updateProjectionMatrix();

    renderer.setPixelRatio(dpr);
    renderer.setSize(cssW, cssH);

    if (composer) {
      const targetSamples = highQualityPost ? (mobileGpu ? 2 : 4) : 0;
      if (translucentTarget && (boundTransColorGlTex || boundTransDepthGlTex)) {
        renderer.setRenderTargetTextures(translucentTarget, undefined, undefined);
        boundTransColorGlTex = null;
        boundTransDepthGlTex = null;
      }

      if (screenSpaceFogActive && msaaSceneRt) {
        if (composer.renderTarget2.samples !== 0) {
          composer.renderTarget2.dispose();
          composer.renderTarget2.samples = 0;
        }
      } else if (composer.renderTarget2.samples !== targetSamples) {
        composer.renderTarget2.dispose();
        composer.renderTarget2.samples = targetSamples;
      }

      // Size composer FIRST so composer.renderTarget2's exact Math.floor dimensions are authoritative
      composer.setPixelRatio(dpr);
      composer.setSize(cssW, cssH);
      rtW = Math.max(1, composer.renderTarget2.width);
      rtH = Math.max(1, composer.renderTarget2.height);

      if (screenSpaceFogActive && msaaSceneRt) {
        if (msaaSceneRt.samples !== targetSamples) {
          msaaSceneRt.dispose();
          msaaSceneRt.samples = targetSamples;
        }
        renderer.properties.get(msaaSceneRt).__useRenderToTexture = false;
        if (msaaSceneRt.width !== rtW || msaaSceneRt.height !== rtH) {
          msaaSceneRt.setSize(rtW, rtH);
        }
      }

      // `renderTarget1` (`writeBuffer`) stays 1x1 (`samples: 0`) because all passes keep `needsSwap = false`
      if (composer.renderTarget1.width > 1 || composer.renderTarget1.samples !== 0) {
        composer.renderTarget1.dispose();
        composer.renderTarget1.samples = 0;
        composer.renderTarget1.setSize(1, 1);
      }
      if (bloomPass) {
        bloomPass.setSize(Math.max(2, rtW >> 1), Math.max(2, rtH >> 1));
      }
    }
    if (patinaPass) {
      patinaPass.uniforms.uTexelSize.value.set(1 / rtW, 1 / rtH);
      patinaPass.uniforms.uExposure.value = renderer.toneMappingExposure;
      patinaPass.uniforms.uQualityTier.value = highQualityPost ? 1.0 : 0.0;
    }
  }

  try {
    const initialSamples = isMobileTouchGpu() ? 2 : 4;
    if (screenSpaceFogActive) {
      sceneDepthTex = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
      sceneDepthTex.format = THREE.DepthFormat;
      msaaSceneRt = new THREE.WebGLRenderTarget(1, 1, {
        ...hdrColorFormatOpts,
        depthBuffer: true,
        stencilBuffer: false,
        resolveDepthBuffer: true,
        depthTexture: sceneDepthTex,
        samples: initialSamples,
      });
      renderer.properties.get(msaaSceneRt).__useRenderToTexture = false;

      const transDepthStub = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
      transDepthStub.format = THREE.DepthFormat;
      translucentTarget = new THREE.WebGLRenderTarget(1, 1, {
        ...hdrColorFormatOpts,
        depthBuffer: true,
        stencilBuffer: false,
        depthTexture: transDepthStub,
        samples: 0,
      });

      ssFogMat = createScreenSpaceVolumetricFogMaterial();
      ssFogQuad = new FullScreenQuad(ssFogMat);

      const postColorRt = new THREE.WebGLRenderTarget(1, 1, {
        ...hdrColorFormatOpts,
        depthBuffer: false,
        stencilBuffer: false,
        samples: 0,
      });
      composer = new EffectComposer(renderer, postColorRt);
      composer.renderTarget1.samples = 0;
      composer.renderTarget1.depthBuffer = false;
      composer.addPass(new SceneFogAndTranslucentPass());
    } else {
      const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
        ...hdrColorFormatOpts,
        samples: initialSamples,
      });
      composer = new EffectComposer(renderer, renderTarget);
      composer.renderTarget1.samples = 0;
      composer.addPass(new RenderPass(scene, camera));
    }

    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(1, 1),
      0.18,
      0.48,
      0.86
    );
    if (usePackedR11G11B10) {
      const bloomRts = [
        bloomPass.renderTargetBright,
        ...(bloomPass.renderTargetsHorizontal || []),
        ...(bloomPass.renderTargetsVertical || []),
      ];
      for (const brt of bloomRts) {
        if (!brt) continue;
        brt.depthBuffer = false;
        brt.stencilBuffer = false;
        brt.texture.format = THREE.RGBFormat;
        brt.texture.type = THREE.HalfFloatType;
        brt.texture.internalFormat = 'R11F_G11F_B10F';
      }
    }
    if (bloomPass.materialHighPassFilter?.fragmentShader) {
      bloomPass.materialHighPassFilter.fragmentShader =
        bloomPass.materialHighPassFilter.fragmentShader.replace(
          'vec4 texel = texture2D( tDiffuse, vUv );',
          'vec4 texel = texture2D( tDiffuse, vUv );\n\t\ttexel.r = (texel.r >= 0.0 && texel.r < 24.0) ? texel.r : 0.0;\n\t\ttexel.g = (texel.g >= 0.0 && texel.g < 24.0) ? texel.g : 0.0;\n\t\ttexel.b = (texel.b >= 0.0 && texel.b < 24.0) ? texel.b : 0.0;'
        );
    }
    composer.addPass(bloomPass);

    patinaPass = new ShaderPass(createFilmicPatinaMaterial());
    patinaPass.needsSwap = false;
    composer.addPass(patinaPass);
    highQualityPost = true;
  } catch (postErr) {
    console.warn('[PostProcessing] Falling back to standard WebGL rendering:', postErr);
    screenSpaceFogActive = false;
    camera.layers.enable(TRANSLUCENT_FX_LAYER);
    highQualityPost = false;
    if (pillQuality) pillQuality.innerHTML = `Đồ họa: Tiêu chuẩn <kbd>G</kbd>`;
  }

  applyRenderResolution();

  let highestLoadingPct = 0;
  function setLoadingProgress(pct, message) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (clamped > highestLoadingPct) highestLoadingPct = clamped;
    if (loadingPercent) loadingPercent.textContent = `${highestLoadingPct}%`;
    if (loadingBar) loadingBar.style.width = `${highestLoadingPct}%`;
    if (message && loadingLabel && !queuedEntryAction) {
      loadingLabel.textContent = message;
    }
  }
  const yieldToPaint = () => new Promise((r) => setTimeout(r, 0));

  setLoadingProgress(3, 'Đang nạp cấu hình bản đồ làng Bắc Bộ...');

  // 1. Load World Manifest (tries backend API first, seamlessly falls back to local static JSON /data/village-manifest.json!)
  let mvcManifest = null;
  let initialState = { discoveredClueIds: [] };
  let savedMapLayout = null;
  let isStandaloneStaticMode = false;

  const [manifestRes, stateRes, layoutRes] = await Promise.all([
    fetch('/api/world/manifest').catch(() => null),
    fetch('/api/world/investigation').catch(() => null),
    fetch('/api/world/layout').catch(() => null),
  ]);

  if (manifestRes && manifestRes.ok) {
    mvcManifest = await manifestRes.json();
    if (stateRes && stateRes.ok) {
      initialState = await stateRes.json();
    }
    if (layoutRes && layoutRes.ok) {
      savedMapLayout = await layoutRes.json();
    }
  } else {
    isStandaloneStaticMode = true;
    try {
      const localSaved = localStorage.getItem('lang_vu_dai_saved_layout_v1');
      if (localSaved) {
        const parsedLocal = JSON.parse(localSaved);
        if (parsedLocal && parsedLocal.version >= 2) savedMapLayout = parsedLocal;
        else localStorage.removeItem('lang_vu_dai_saved_layout_v1');
      }
    } catch {}
    const localRes = await fetch('/data/village-manifest.json');
    if (!localRes.ok) {
      throw new Error(`Không thể tải cấu hình cảnh cục bộ (/data/village-manifest.json: HTTP ${localRes.status})`);
    }
    mvcManifest = await localRes.json();
  }

  hydrateFromMvcManifest(mvcManifest);

  // Hydrate zone grid dynamically when running standalone static HTML (`wwwroot/index.html`)
  if (zoneGrid && zoneGrid.children.length === 0 && ZONES.length > 0) {
    for (const z of ZONES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'zone-tile';
      btn.dataset.zoneId = z.id;
      btn.innerHTML = `<div class="zone-tile-code">${z.code}</div><div class="zone-tile-title">${z.name}</div><div class="zone-tile-desc">${z.desc}</div>`;
      zoneGrid.appendChild(btn);
    }
  }
  applyRoadAndPondOverrides(savedMapLayout);

  setLoadingProgress(7, 'Đang dựng địa hình Làng Vũ Đại & sông Châu Giang...');
  await yieldToPaint();

  // Build World Systems
  const registry = new WorldRegistry();
  const assetManager = new VillageAssetManager(renderer);
  const mats = createVietnameseMaterials();

  const terrainSystem = await buildTerrainAndWater(scene, mats, assetManager, registry);
  // Stream core terrain & architectural KTX2 PBR scans concurrently in P0 priority lane during Stage-1 build!
  const ktxPromise = terrainSystem.startTerrainKtxStream?.() || Promise.resolve();
  const pbrPromise = upgradeMaterialsWithScannedPBR(mats, renderer, scene, assetManager);

  setLoadingProgress(10, 'Đang nạp quần thể kiến trúc cổ truyền Bắc Bộ...');
  await yieldToPaint();

  const archSystem = await buildVietnameseArchitecture(
    scene,
    mats,
    registry,
    assetManager,
    (archDone, archTotal) => {
      const pct = 10 + Math.round((archDone / Math.max(1, archTotal)) * 32);
      setLoadingProgress(
        pct,
        `Đang nạp đường làng, cổng gỗ, tường gạch & nhà cổ (${archDone}/${archTotal})...`
      );
    }
  );
  setLoadingProgress(45, 'Đang đồng bộ bề mặt gạch cổ, vôi rêu & đá xanh KTX2...');
  await yieldToPaint();
  await Promise.allSettled([ktxPromise, pbrPromise]);
  if (isSessionDisposed) return;
  setLoadingProgress(48, 'Đang nạp hệ sinh thái, Lò Gạch Cũ & nhân vật Tháng Mười 1941...');

  const atmosphere = createAtmosphereAndEffects(scene, registry, audio);
  atmosphere.setScreenSpaceFogEnabled?.(screenSpaceFogActive);
  const lantern = createPlayerLanternRig(camera, mats, assetManager);
  lantern.setEnabled(true);
  if (pillLantern) pillLantern.innerHTML = `Đèn dầu: Khêu sáng <kbd>F</kbd>`;

  function applyQualityTier(enableHigh, isManual = false) {
    if (isManual) {
      manualQualityChosen = true;
      dynamicResScale = 1.0;
    }
    highQualityPost = Boolean(enableHigh && composer && bloomPass);
    if (bloomPass) bloomPass.enabled = highQualityPost;
    if (patinaPass) patinaPass.uniforms.uQualityTier.value = highQualityPost ? 1.0 : 0.0;
    atmosphere.setQualityTier(highQualityPost ? 'cinematic' : 'light');
    lantern.setShadowEnabled(highQualityPost);
    applyRenderResolution();
    if (pillQuality) {
      pillQuality.innerHTML = `Đồ họa: ${
        highQualityPost ? 'Điện ảnh Kinh dị' : 'Nhẹ 60FPS'
      } <kbd>G</kbd>`;
    }
  }
  applyQualityTier(highQualityPost, false);
  const playerPhysics = new PlayerCapsuleController(registry, audio);

  // PointerLock + Universal Mouse-Drag Fallback so entering NEVER fails in any browser or IDE webview!
  // Guard against browser cursor-recenter warp spikes in capture phase before PointerLockControls processes them.
  document.addEventListener(
    'mousemove',
    (e) => {
      if (
        document.pointerLockElement === canvas &&
        (Math.abs(e.movementX) > 280 || Math.abs(e.movementY) > 280)
      ) {
        e.stopImmediatePropagation();
      }
    },
    { capture: true, signal: sessionSignal }
  );
  const controls = new PointerLockControls(camera, canvas);
  const discoveredClues = new Set(initialState.discoveredClueIds || []);
  let ecoSystem = null;

  let isExploringVillage = false;
  let hadPointerLock = false;
  let isDraggingLook = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let pendingDragDX = 0;
  let pendingDragDY = 0;
  const dragEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  let hasPlayedStoryPrologue = false;
  let hasTriggeredKilnMoAlarm = false;
  let isInCutsceneCameraControl = false;
  let suppressAwakenTeleport = false;
  let cutsceneDread = 0;
  let clueProximityDread = 0;
  let chaseAlertDread = 0;
  let wasLanternDousedByWater = false;
  let softBumpCooldownSec = 0;
  let latestLocomotionMode = 'dry';
  let prevCutsceneLodX = 99999;
  let prevCutsceneLodZ = 99999;
  const _cutsceneLodDir = new THREE.Vector3();

  function syncAllWorldLodAtCamera() {
    camera.getWorldDirection(_cutsceneLodDir);
    terrainSystem.updateDistanceLOD(
      camera.position.x,
      camera.position.z,
      camera.position.y,
      _cutsceneLodDir.x,
      _cutsceneLodDir.z
    );
    archSystem.updateDistanceLOD(
      camera.position.x,
      camera.position.z,
      camera.position.y,
      _cutsceneLodDir.x,
      _cutsceneLodDir.z
    );
    ecoSystem?.updateDistanceLOD?.(
      camera.position.x,
      camera.position.z,
      camera.position.y,
      _cutsceneLodDir.x,
      _cutsceneLodDir.z
    );
    prevCutsceneLodX = camera.position.x;
    prevCutsceneLodZ = camera.position.z;
  }

  function safeRequestPointerLock() {
    if (isMobileTouchGpu()) return;
    try {
      if (document.pointerLockElement === canvas) return;
      let lockPromise;
      try {
        lockPromise = canvas.requestPointerLock?.({ unadjustedMovement: true });
      } catch {
        lockPromise = canvas.requestPointerLock?.();
      }
      if (lockPromise && typeof lockPromise.catch === 'function') {
        lockPromise.catch(() => {
          try {
            const retry = canvas.requestPointerLock?.();
            if (retry && typeof retry.catch === 'function') retry.catch(() => {});
          } catch {
            // Silently allow click-drag + WASD fallback when Pointer Lock is blocked or on Esc cooldown
          }
        });
      }
    } catch {
      // Fallback to click-drag camera + WASD movement
    }
  }

  let introDirector = null;
  let stealthSystem = null;

  function triggerNpcSoundAlarm(
    sx,
    sz,
    radius,
    priority,
    whisperText = '',
    tone = 'danger',
    cooldownKey = '',
    cooldownSec = 8.0
  ) {
    if (cooldownKey) {
      const nextAlarmOk = soundAlarmCooldownMap.get(cooldownKey) || 0;
      if (latestSimTimeSec < nextAlarmOk) return false;
      soundAlarmCooldownMap.set(
        cooldownKey,
        latestSimTimeSec + Math.max(0.5, Number(cooldownSec) || 8.0)
      );
    }
    stealthSystem?.notifySoundEvent?.(sx, sz, radius, priority);
    if (whisperText) {
      showNpcWhisper(
        whisperText,
        tone || 'danger',
        cooldownKey ? `alarm:${cooldownKey}` : '',
        cooldownSec
      );
    }
    return true;
  }

  function isVictoryDrumEntry(entry) {
    if (!entry) return false;
    if (entry.isVictoryDrum) return true;
    const idStr = String(entry.id || '');
    return Boolean(entry.localOnly && /drum|trong|victory/i.test(idStr));
  }

  function isNonStoryLocalEntry(entry) {
    if (!entry) return true;
    if (isVictoryDrumEntry(entry) || entry.localOnly) return true;
    const idStr = String(entry.id || '');
    return /kiln-crime-wall|kiln-chao-hanh|kiln-straw-bed|wine-jar-refill|rice-bait-bowl|confrontation-ba-kien/i.test(
      idStr
    );
  }

  function getTotalStoryClues() {
    let count = 0;
    for (let i = 0; i < registry.clues.length; i++) {
      if (!isNonStoryLocalEntry(registry.clues[i])) {
        count++;
      }
    }
    if (count > 0) return count;
    const manifestClues = Array.isArray(mvcManifest?.clues) ? mvcManifest.clues.length : 0;
    return manifestClues > 0 ? manifestClues : 15;
  }

  function getFoundStoryClueCount() {
    let canonCount = 0;
    for (const id of discoveredClues) {
      if (CANONICAL_CLUE_BY_ID.has(id)) canonCount++;
    }
    if (registry.clues.length === 0) return canonCount || discoveredClues.size;
    let count = 0;
    for (let i = 0; i < registry.clues.length; i++) {
      const c = registry.clues[i];
      if (!isNonStoryLocalEntry(c) && discoveredClues.has(c.id)) {
        count++;
      }
    }
    return Math.max(count, canonCount);
  }

  function isVictoryOpen() {
    return Boolean(victoryModal && !victoryModal.classList.contains('hidden'));
  }

  function isTrialOpen() {
    return Boolean(trialModal && !trialModal.classList.contains('hidden'));
  }

  function isBrickWallOpen() {
    return Boolean(brickWallModal && !brickWallModal.classList.contains('hidden'));
  }

  // =========================================================================
  // VŨ ĐẠI KỲ ÁN: ĐÊM CANH TƯ (72-HOUR SURVIVAL, 15 CLUES, 1938 CHARCOAL SKETCHES,
  // 3-TIER OIL LAMP, SOFT-FAIL EXTRACTION, 4 BRICK-WALL GATES & 4-ROUND SHOWDOWN)
  // =========================================================================
  const KILN_SAFEHOUSE_CENTER = { x: -61.56, z: -7.30 };
  const KILN_SAFEHOUSE_POSE = { x: -61.85, z: -7.55, yaw: 0.92, pitch: -0.08, crouch: true };
  const NHA_NGANG_WAKE_POSE = { x: -52.6, z: -13.8, yaw: 0.78, pitch: -0.14, crouch: true };
  const KILN_WALL_FOCUS_TARGET = { x: -62.55, yOffset: 1.44, z: -8.25 };

  const CANONICAL_15_CLUES = [
    {
      id: 'clue-vet-dao-nguc',
      title: '[M1] Vết Dao Bầu Cắm Ngực Lý Cường Không Máu Bắn Tia',
      zone: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
      sketchType: 'knife_no_spray',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Lưỡi dao bầu cắm ngập giữa ngực áo Lý Cường nhưng quanh mép vải và vách ván Nhà Ngang tuyệt nhiên không có một giọt máu bắn tia động mạch — tim nạn nhân đã ngừng đập trước khi nhát dao găm xuống.',
    },
    {
      id: 'clue-vet-mau-ao-chi',
      title: '[M2] Vết Máu Quệt Ngang Trên Áo Chí Phèo & Chén Rượu Cà Độc Dược',
      zone: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
      sketchType: 'blood_wipe_cup',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Vạt áo nâu rách của Chí Phèo chỉ dính một vệt máu đen đông đặc quệt ngang từ sống dao chùi vào; sát chiếu là chén rượu đế cặn hoa Cà độc dược khiến Chí ngủ mê không biết trời đất.',
    },
    {
      id: 'clue-sac-mat-tu-thi',
      title: '[M3] Sắc Mặt Tử Thi: Môi & Mười Đầu Ngón Tay Tím Ngắt',
      zone: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
      sketchType: 'cyanotic_hand',
      isMicro: true,
      isStolenTangible: false,
      summary:
        'Khêu sáng đèn dầu soi sát mặt Lý Cường: vành môi và mười đầu móng tay tím bầm sắc chàm sẫm, đồng tử giãn cứng — triệu chứng liệt hô hấp cấp do độc chất thần kinh cực mạnh.',
    },
    {
      id: 'clue-de-giay-kho',
      title: '[M4] Đế Giày Vải Lý Cường Khô Ráo Trước Mưa Canh Ba',
      zone: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
      sketchType: 'dry_cloth_shoe',
      isMicro: true,
      isStolenTangible: false,
      summary:
        'Soi sát đế đôi giày vải khâu chỉ gai của Lý Cường: lớp chỉ trắng tinh khô cong không vương một hạt bùn ướt, chứng tỏ nạn nhân bước vào Nhà Ngang từ trước trận mưa cuối Canh Ba.',
    },
    {
      id: 'clue-vet-hoen-tu-thi',
      title: '[M5] Vết Hoen Tử Thi Đóng Cứng Ở Lưng (Livor Mortis)',
      zone: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
      sketchType: 'livor_back',
      isMicro: true,
      isStolenTangible: false,
      summary:
        'Thi thể bị đặt nằm úp sấp trên nền đất, nhưng dưới ánh đèn sáng rực các mảng hoen tử thi tím sẫm lại đóng cứng dọc hai bả vai và sống lưng (ấn ngón tay không trắng) — Lý Cường đã chết nằm ngửa từ Canh Một (trên 6 tiếng trước)!',
    },
    {
      id: 'clue-tu-the-co-cung',
      title: '[M6] Khớp Tay Co Cứng (Rigor Mortis) & Vệt Bụi Kéo Lê Từ Phản Gỗ',
      zone: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
      sketchType: 'rigor_drag',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Hai cổ tay tử thi đã co cứng toàn phần theo tư thế nằm trên mặt phẳng, kèm hai vệt gót chân cày xước lớp bụi tro từ chiếc phản gỗ lim ra giữa nền đất để dựng hiện trường giả.',
    },
    {
      id: 'clue-dan-cho-ba-kien',
      title: '[M7] Đàn Chó Dữ Vườn Bá Kiến Khỏe Mạnh Không Sủa Đêm Án Mạng',
      zone: 'Khu IV - Vườn Chuối & Chuồng Chó Bá Kiến',
      sketchType: 'silent_hounds',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Đàn chó mực nhà Bá Kiến vẫn tinh anh hung dữ, không hề trúng bả mà suốt đêm án mạng lại im phăng phắc — hung thủ ra vào Nhà Ngang phải là người sống ngay trong đại gia đình họ Bá!',
    },
    {
      id: 'clue-ba-la-ngon-bep',
      title: '[M8] Bã Lá Ngón Trong Đống Tro Bếp Mới Đổ & Chìa Khóa Đồng',
      zone: 'Khu IV - Hàng Rào Bếp Sau Bá Kiến',
      sketchType: 'gelsemium_ash_key',
      isMicro: false,
      isStolenTangible: true,
      grantsBrassKey: true,
      summary:
        'Bới đống tro bếp còn âm ấm sát rào sau Dinh Bá Kiến, bạn vơ được nắm bã lá ngón rừng nấu nhừ trộn bã thuốc bắc cùng chiếc chìa khóa đồng thau nhỏ đánh rơi trong lúc vội phi tang.',
    },
    {
      id: 'clue-chi-to-hoa-hien',
      title: '[M9] Sợi Chỉ Máu Mắc Đinh Sắt Chân Phản Gỗ',
      zone: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
      sketchType: 'silk_thread_nail',
      isMicro: true,
      isStolenTangible: true,
      summary:
        'Mắc vào mấu đinh sắt chân phản gỗ nơi kéo xác Lý Cường là một sợi chỉ tơ mảnh dính bết máu khô đen — cần nhỏ rượu trắng rửa sạch máu để lộ sắc lụa thật sự.',
    },
    {
      id: 'clue-khay-thuoc-phien',
      title: '[M10] Tẩu & Hộp Sái Thuốc Phiện Cụ Bá Pha Nhựa Anh Túc Đặc',
      zone: 'Khu IV - Gian Chính Nhà Bá Kiến',
      sketchType: 'opium_pipe_tray',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Trên sập gụ gian chính, hộp sái thuốc phiện của Cụ Bá Kiến bị ai đó trộn thêm nhựa anh túc sống nồng gắt làm lão tiên chỉ ngủ li bì mất hẳn cảm giác canh giờ đêm qua.',
    },
    {
      id: 'clue-guoc-moc-ba-ba',
      title: '[M12] Đôi Guốc Mộc Ngoài Hiên Buồng Bà Ba Kẹt Lá Chuối Mục',
      zone: 'Khu IV - Tả Vu Buồng Bà Ba',
      sketchType: 'wooden_clogs_leaf',
      isMicro: true,
      isStolenTangible: true,
      summary:
        'Dưới gót đôi guốc mộc sơn son đặt ngay bậc hiên buồng Bà Ba còn kẹt chặt mảnh lá chuối khô mục lẫn đất sét ướt mưa vườn sau — thứ chỉ có quanh lối mòn Nhà Ngang!',
    },
    {
      id: 'clue-ao-lua-so-no-buong',
      title: '[M13] Áo Lụa Hoa Hiên Rách Gấu Đáy Rương & Cuốn Sổ Nợ Gốc Dưới Hũ Gạo',
      zone: 'Khu IV - Tả Vu Buồng Bà Ba',
      sketchType: 'silk_robe_rice_jar',
      isMicro: false,
      isStolenTangible: true,
      requiresBrassKey: true,
      grantsOriginalLedger: true,
      summary:
        'Mở rương gỗ lim và vục sâu đáy hũ gạo sành trong buồng Bà Ba: tấm áo lụa tơ tằm màu hoa hiên bị rách tước đúng đường chỉ gấu, bọc chặt Cuốn Sổ Nợ Gốc ghi khoản tiền biển thủ khổng lồ mà Lý Cường vừa phát giác!',
    },
    {
      id: 'clue-don-thuoc-lang-ky',
      title: '[Đối Chứng] Gói Thuốc Bổ Thận Gốc Lành Tính Tại Tiệm Thầy Lang Ký',
      zone: 'Khu VI - Hiệu Thuốc Phố Chợ',
      sketchType: 'herbal_packet',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Thang thuốc bổ thận Thầy Lang Ký bốc cho Lý Cường toàn vị thục địa, kỷ tử, đỗ trọng lành tính — chứng minh lá ngón kịch độc đã bị bỏ thêm vào ấm sắc ngay trong bếp nhà Bá Kiến.',
    },
    {
      id: 'clue-dong-bac-tu-lang',
      title: '[Lời Nhắn Ma] Hai Hào Bạc Trắng Mới Tinh & Bầu Rượu Của Tự Lãng',
      zone: 'Khu X - Miếu Thổ Thần Cổ',
      sketchType: 'silver_dimes_gourd',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Hai đồng hào bạc Đông Dương bóng loáng thơm mùi phấn sáp buồng khuê mà bóng người trùm khăn kín mặt đã trả cho Tự Lãng để nhử Chí Phèo mò tới Nhà Ngang uống rượu tối qua.',
    },
    {
      id: 'clue-dau-chan-doi-tao',
      title: '[Bẫy Nghi Phạm] Dấu Chân Đàn Ông Lạ Dẫm Cỏ Ướt Ngoài Tường Rào Vườn Chuối',
      zone: 'Khu IV - Ngoài Tường Vườn Chuối',
      sketchType: 'mud_footprints_wall',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Dấu giày đàn ông rình mò ngoài bờ rào bùn ướt của gia đinh Đội Tảo đến do thám chuyện mua lại nợ, nhưng dừng hẳn ngoài tường gạch và không hề vượt qua đàn chó dữ.',
    },
    {
      id: 'clue-goi-ba-lao-hac',
      title: '[Bẫy Nghi Phạm] Gói Bả Chó Thạch Tín Giấu Dưới Chõng Tre Nhà Lão Hạc',
      zone: 'Khu IX - Nhà Lão Hạc',
      sketchType: 'arsenic_dog_bait',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Gói bả chó thạch tín xám dưới chõng tre Lão Hạc — thạch tín gây nôn máu dữ dội, trái ngược cái chết nằm ngửa êm ru môi tím ngắt vì Lá ngón của Lý Cường.',
    },
    {
      id: 'clue-sach-duoc-ong-giao',
      title: '[Bẫy Nghi Phạm] Bản Thảo Độc Thảo Hán Nôm & Đơn Chuộc Vườn Bị Xé Nhà Ông Giáo',
      zone: 'Khu VIII - Nhà Ông Giáo Thứ',
      sketchType: 'scholar_poison_scroll',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Sách Hán Nôm mở mục Lá ngón đặt cạnh đơn chuộc vườn bị Lý Cường xé rách, nhưng đàn chó săn nhà Bá Kiến đã sủa vang đuổi Ông Giáo ngay ngoài cổng sau.',
    },
    {
      id: 'clue-vet-keo-ben-do',
      title: '[Bẫy Nghi Phạm] Vệt Kéo Hòm Gỗ Nặng & Mái Chèo Bết Nhựa Đỏ Tại Bến Đò Chính',
      zone: 'Khu I - Bến Đò Châu Giang',
      sketchType: 'ferry_blood_oar',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Rãnh kéo hòm rượu lậu lúc mưa Canh Ba cùng mái chèo bết nhựa vỏ sú xảm thuyền của Lão Lái Đò — xuất hiện sau khi Lý Cường đã chết từ Canh Một.',
    },
    {
      id: 'clue-vo-dao-hau-cung',
      title: '[Bẫy Nghi Phạm] Giá Gỗ Tế Đình Mất Cắp Dao Bầu & Sổ Hương Hỏa Tẩy Xóa',
      zone: 'Khu V - Đại Đình Vũ Đại',
      sketchType: 'temple_missing_knife',
      isMicro: false,
      isStolenTangible: false,
      summary:
        'Giá gỗ hậu cung Đình Làng mất đúng con dao bầu mổ lợn do con ở Tả Vu mượn từ chiều — dao chỉ dùng đâm vào xác chết đã ngừng tim để dựng hiện trường giả.',
    },
  ];
  const CANONICAL_CLUE_BY_ID = new Map(CANONICAL_15_CLUES.map((c) => [c.id, c]));
  const STOLEN_TANGIBLE_IDS = new Set(
    CANONICAL_15_CLUES.filter((c) => c.isStolenTangible).map((c) => c.id)
  );
  const MICRO_CLUE_IDS = new Set(
    CANONICAL_15_CLUES.filter((c) => c.isMicro).map((c) => c.id)
  );

  const EXPERIMENT_UI_CATALOG = {
    wash_silk_thread: {
      id: 'wash_silk_thread',
      clueId: 'clue-chi-to-hoa-hien',
      buttonLabel: 'Nhỏ rượu trắng rửa lớp máu trên sợi chỉ',
      doneLabel: '✓ Đã rửa rượu lộ sợi chỉ tơ màu hoa hiên',
    },
  };

  function getCharcoalSketchSvg(clueId, sketchType = '') {
    const key = CANONICAL_CLUE_BY_ID.has(clueId) ? clueId : sketchType || clueId;
    const bg =
      '<line x1="6" y1="68" x2="114" y2="67" stroke="#5b4834" stroke-width="0.7" stroke-dasharray="3 2"/>';
    switch (key) {
      case 'clue-vet-dao-nguc':
      case 'knife_no_spray':
      case 'knife_chest_no_spatter':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<path d="M26 62 C36 46 84 46 94 62" stroke="#221a14" stroke-width="2.1"/><path d="M57 12 L63 14 L61 48 L56 48 Z" fill="#2b221b" stroke="#18120d" stroke-width="1.6"/><rect x="55" y="6" width="9" height="8" fill="#523722" stroke="#1b140e" stroke-width="1.4"/><ellipse cx="59" cy="50" rx="8" ry="3" stroke="#7c2318" stroke-width="1.8"/><text x="12" y="22" fill="#5c2118" font-size="8" font-family="serif">không tia máu</text></svg>`;
      case 'clue-vet-mau-ao-chi':
      case 'blood_wipe_cup':
      case 'blood_smear_datura_cup':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<path d="M18 22 L42 16 L54 32 L46 58 L20 56 Z" stroke="#231b15" stroke-width="1.9" fill="rgba(72,54,38,0.14)"/><path d="M24 38 C33 35 42 39 49 37" stroke="#852217" stroke-width="3.6" stroke-linecap="round"/><ellipse cx="83" cy="48" rx="14" ry="8" stroke="#231b15" stroke-width="1.8"/><path d="M72 44 C78 52 88 52 94 44" stroke="#231b15" stroke-width="1.5"/><path d="M84 34 C82 28 88 24 85 18" stroke="#4f3e2e" stroke-width="1.3" stroke-dasharray="2 2"/></svg>`;
      case 'clue-sac-mat-tu-thi':
      case 'cyanotic_hand':
      case 'cyanotic_lips_fingers':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<path d="M42 62 L40 38 M48 36 L48 18 M56 35 L57 14 M64 36 L66 17 M71 40 L76 25 M40 38 C45 33 68 34 74 43 L72 62" stroke="#261f2b" stroke-width="2" stroke-linecap="round"/><circle cx="48" cy="18" r="2.3" fill="#3a2948"/><circle cx="57" cy="14" r="2.3" fill="#3a2948"/><circle cx="66" cy="17" r="2.3" fill="#3a2948"/><circle cx="76" cy="25" r="2.1" fill="#3a2948"/></svg>`;
      case 'clue-de-giay-kho':
      case 'dry_cloth_shoe':
      case 'dry_shoe_soles':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<path d="M22 47 C22 35 46 32 76 34 C93 35 98 43 94 52 C88 58 30 58 22 47 Z" stroke="#211912" stroke-width="2" fill="rgba(235,222,195,0.45)"/><path d="M30 46 L86 46" stroke="#52402e" stroke-width="1.2" stroke-dasharray="3 3"/><line x1="96" y1="14" x2="90" y2="26" stroke="#4a5862" stroke-width="1.2"/><line x1="104" y1="16" x2="98" y2="28" stroke="#4a5862" stroke-width="1.2"/></svg>`;
      case 'clue-vet-hoen-tu-thi':
      case 'livor_back':
      case 'livor_mortis_back':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<path d="M32 60 C34 30 44 20 60 20 C76 20 86 30 88 60" stroke="#221913" stroke-width="2"/><line x1="60" y1="22" x2="60" y2="58" stroke="#3a2c22" stroke-width="1.3" stroke-dasharray="2 2"/><ellipse cx="48" cy="36" rx="9" ry="6" fill="rgba(74,34,48,0.42)" stroke="#4c2231" stroke-width="1.2"/><ellipse cx="72" cy="36" rx="9" ry="6" fill="rgba(74,34,48,0.42)" stroke="#4c2231" stroke-width="1.2"/></svg>`;
      case 'clue-tu-the-co-cung':
      case 'rigor_drag':
      case 'rigor_drag_dust':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<rect x="14" y="18" width="34" height="16" stroke="#2a1f17" stroke-width="1.8"/><path d="M48 30 C64 38 78 46 98 54 M44 36 C60 44 74 52 94 60" stroke="#4f3d2b" stroke-width="1.8" stroke-dasharray="4 2"/><path d="M74 26 L88 22 L92 36" stroke="#1e1610" stroke-width="2.3" stroke-linecap="round"/></svg>`;
      case 'clue-dan-cho-ba-kien':
      case 'silent_hounds':
      case 'silent_guard_dogs':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<path d="M26 56 C28 42 44 40 54 46 L64 36 L67 28 L72 34 L79 36 L75 43 L68 45 L66 56 Z" fill="rgba(36,28,22,0.78)" stroke="#1a140f" stroke-width="1.6"/><line x1="86" y1="36" x2="96" y2="44" stroke="#7c2318" stroke-width="1.8"/><line x1="96" y1="36" x2="86" y2="44" stroke="#7c2318" stroke-width="1.8"/></svg>`;
      case 'clue-ba-la-ngon-bep':
      case 'gelsemium_ash_key':
      case 'gelsemium_ash_brass_key':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<path d="M18 58 C32 38 56 38 70 58 Z" fill="rgba(54,44,36,0.38)" stroke="#2a2019" stroke-width="1.8"/><path d="M38 36 C44 24 54 24 52 36 C46 38 40 38 38 36 Z" stroke="#2d3b22" stroke-width="1.7" fill="rgba(58,76,40,0.32)"/><circle cx="84" cy="34" r="6" stroke="#8a621c" stroke-width="2"/><line x1="90" y1="34" x2="106" y2="34" stroke="#8a621c" stroke-width="2"/><line x1="101" y1="34" x2="101" y2="41" stroke="#8a621c" stroke-width="2"/></svg>`;
      case 'clue-chi-to-hoa-hien':
      case 'silk_thread_nail':
      case 'bloody_silk_iron_nail':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<rect x="22" y="14" width="16" height="48" fill="rgba(76,52,32,0.28)" stroke="#261c14" stroke-width="1.8"/><path d="M38 34 L56 30" stroke="#1d1713" stroke-width="2.6" stroke-linecap="round"/><path d="M51 31 C60 44 74 26 86 42 C92 50 98 44 103 48" stroke="#bd3b1e" stroke-width="2.4" stroke-linecap="round"/></svg>`;
      case 'clue-khay-thuoc-phien':
      case 'opium_pipe_tray':
      case 'opium_pipe_poppy_resin':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<rect x="20" y="48" width="80" height="10" stroke="#241b14" stroke-width="1.8"/><line x1="18" y1="36" x2="98" y2="26" stroke="#2b1e15" stroke-width="3.2" stroke-linecap="round"/><circle cx="76" cy="29" r="4.5" fill="#3b281b" stroke="#1a120c" stroke-width="1.4"/><path d="M48 48 L52 39 L58 39 L62 48 Z" stroke="#7d5920" stroke-width="1.5"/><path d="M55 34 C53 30 57 30 55 26" stroke="#8a4b22" stroke-width="1.4"/></svg>`;
      case 'clue-guoc-moc-ba-ba':
      case 'wooden_clogs_leaf':
      case 'wooden_clogs_banana_leaf':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<path d="M22 46 L68 46 L66 56 L56 56 L54 50 L34 50 L32 56 L22 56 Z" fill="rgba(96,52,32,0.32)" stroke="#231912" stroke-width="1.8"/><path d="M34 46 C40 34 52 34 58 46" stroke="#231912" stroke-width="2"/><path d="M62 54 C74 48 88 50 94 58 C82 60 70 59 62 54 Z" fill="rgba(66,84,42,0.42)" stroke="#2e3b1e" stroke-width="1.5"/></svg>`;
      case 'clue-ao-lua-so-no-buong':
      case 'silk_robe_rice_jar':
      case 'torn_silk_rice_jar_ledger':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<path d="M18 22 L34 18 L46 28 L42 56 L20 56 Z" fill="rgba(186,66,36,0.24)" stroke="#6e2414" stroke-width="1.7"/><ellipse cx="78" cy="24" rx="12" ry="4" stroke="#231a13" stroke-width="1.7"/><path d="M66 24 C60 38 62 54 78 58 C94 54 96 38 90 24" stroke="#231a13" stroke-width="1.9" fill="rgba(86,62,40,0.22)"/><rect x="71" y="34" width="15" height="19" fill="#1e1713" stroke="#c79b4b" stroke-width="1.2"/></svg>`;
      case 'clue-don-thuoc-lang-ky':
      case 'herbal_packet':
      case 'herbal_prescription_packet':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<polygon points="60,14 92,38 60,60 28,38" fill="rgba(232,216,182,0.55)" stroke="#261c14" stroke-width="1.8"/><line x1="28" y1="38" x2="92" y2="38" stroke="#5b3e24" stroke-width="1.5"/><line x1="60" y1="14" x2="60" y2="60" stroke="#5b3e24" stroke-width="1.5"/></svg>`;
      case 'clue-dong-bac-tu-lang':
      case 'silver_dimes_gourd':
      case 'two_silver_coins_wine_gourd':
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<path d="M36 18 C32 24 34 30 30 36 C22 44 26 58 38 58 C50 58 54 44 46 36 C42 30 44 24 40 18 Z" stroke="#241b14" stroke-width="1.9" fill="rgba(112,80,44,0.25)"/><circle cx="74" cy="44" r="9" fill="rgba(220,224,226,0.65)" stroke="#2a2a2a" stroke-width="1.7"/><circle cx="92" cy="48" r="9" fill="rgba(220,224,226,0.65)" stroke="#2a2a2a" stroke-width="1.7"/></svg>`;
      case 'clue-dau-chan-doi-tao':
      case 'mud_footprints_wall':
      default:
        return `<svg viewBox="0 0 120 76" fill="none">${bg}<line x1="16" y1="18" x2="104" y2="18" stroke="#3c2b1e" stroke-width="2.2" stroke-dasharray="6 3"/><ellipse cx="44" cy="40" rx="8" ry="14" transform="rotate(-14 44 40)" stroke="#231a13" stroke-width="2" fill="rgba(54,42,30,0.34)"/><ellipse cx="74" cy="46" rx="8" ry="14" transform="rotate(10 74 46)" stroke="#231a13" stroke-width="2" fill="rgba(54,42,30,0.34)"/></svg>`;
    }
  }

  const FALLBACK_ENDINGS = {
    'ending-1-true': {
      id: 'ending-1-true',
      badge: 'KẾT CỤC 1 / 3 · CHÂN TRUYỀN NAM CAO (TRUE ENDING)',
      eyebrow: 'BI KỊCH LƯƠNG THIỆN · SÂN GẠCH DINH CƠ BÁ KIẾN 1941',
      title: 'AI CHO TAO LƯƠNG THIỆN? — NGỌN LỬA ĐỐT SỔ NỢ MÁU',
      body:
        'Dưới ánh đuốc rừng rực giữa sân gạch Dinh Cơ họ Bá, bốn mắt xích pháp y căng dây gai đỏ từ Lò Gạch Cũ cùng cú lỡ lời về đôi bàn chân lạnh ngắt nước mưa lúc trống Canh Tư đã khóa chặt Bà Ba Bá Kiến. Chính đám tuần đinh sững sờ hạ gậy tre trước sự thật không thể chối cãi.\n\nCụ Bá Kiến tái mặt nhưng lập tức đổi giọng vuốt râu, chìa cuốn Sổ Nợ Gốc định chiêu dụ Chí Phèo làm tay đao phủ cai quản nửa làng. Chí Phèo nhìn sâu vào đôi mắt cáo già ấy, ném thẳng cuốn sổ nợ máu vào chậu lửa sân gạch rồi lặng lẽ bước về phía rặng chuối nơi nồi cháo hành nóng của Thị Nở đang bốc khói giữa sương khuya.',
    },
    'ending-2-secret': {
      id: 'ending-2-secret',
      badge: 'KẾT CỤC 2 / 3 · KẾT CỤC ẨN (SECRET ENDING)',
      eyebrow: 'LIÊN MINH BÓNG TỐI · BẾN SÔNG CHÂU GIANG TRƯỚC BÌNH MINH',
      title: 'TỐNG TIỀN BẰNG SỔ NỢ GỐC — CON ĐÒ ĐƯA THỊ NỞ RỜI VŨ ĐẠI',
      body:
        'Giữ chặt trong vạt áo Cuốn Sổ Nợ Gốc lôi từ đáy hũ gạo buồng Bà Ba cùng trọn bộ 4 mắt xích chí mạng của nhà họ Bá, Chí Phèo không thèm chờ lòng công đạo giả hiệu của chốn cường hào. Cuộc mặc cả ngầm khép lại trước lúc tàn Canh Năm: Cụ Bá Kiến phải cắn răng xuất bạc trắng, đốt sạch văn tự vườn Lão Hạc và cam kết không một bóng tuần đinh nào dám bén mảng ra bờ sông.\n\nTrước khi tiếng gà gáy đầu tiên rộ lên bên kia bãi bồi, Chí Phèo đẩy mũi đò nan rẽ màn sương bạc sông Châu Giang, đưa Thị Nở trốn khỏi cái Lò Gạch Cũ và bóng tối Làng Vũ Đại mãi mãi.',
    },
    'ending-3-bad': {
      id: 'ending-3-bad',
      badge: 'KẾT CỤC 3 / 3 · KẾT CỤC XẤU (BAD ENDING)',
      eyebrow: 'OAN HỒN LÒ GẠCH · GÔNG GỖ LIM XỬ TRẢM 1941',
      title: 'HẾT 72 GIỜ SINH TỒN — CHIẾC GÔNG GỖ LIM SẬP XUỐNG',
      body:
        'Quỹ thời gian 72 giờ đã cạn kiệt hoặc chuỗi lập luận đứt gãy trước mặt lão cáo già Bá Kiến. Không còn đường lùi, tiếng trống ngũ liên và tiếng mõ tre dồn dập khép chặt mọi ngả vườn chuối.\n\n"Bắt lấy thằng giết người giải lên huyện!" — Gậy tre tuần đinh quật sập xuống vai Chí Phèo. Chiếc gông gỗ lim lạnh buốt khóa chặt lấy cổ, khép lại giấc mộng lương thiện vừa le lói bên bức tường gạch than củi dưới đáy Lò Gạch Cũ.',
    },
  };
  FALLBACK_ENDINGS['ending-4-bad'] = FALLBACK_ENDINGS['ending-3-bad'];

  const mysteryCtrl =
    typeof MysteryModule.createMysteryDeductionController === 'function'
      ? MysteryModule.createMysteryDeductionController({
          onDrumUnlockChanged: (unlocked, solvedCount) => {
            stealthSystem?.setDrumUnlockedByDeduction?.(Boolean(unlocked), solvedCount);
          },
        })
      : null;

  if (mysteryCtrl && discoveredClues.size > 0) {
    for (const cid of discoveredClues) {
      mysteryCtrl.discoverClue?.(cid);
    }
  }

  const witnessNotesMap = new Map();
  const gateDraftSelections = new Map();
  const gateFeedbackMap = new Map();
  let activeNotebookTab = 'evidence';
  let activeInspectorClueId = null;
  let activeInspectorTabIdx = 0;
  let selectedTrialEvidenceId = '';
  let pendingCheckpointWakePose = null;
  let captureFullResetBtnEl = null;
  let currentLanternMode = 2; // 2 = 'bright' (7.5m), 1 = 'shrouded' (2.4m), 0 = 'off'
  let prevDryLanternMode = 2;
  let activeCaptureIsSoftFail = false;
  let softFailAutoWakeTimer = 0;
  let dogBaitCalmRemainSec = 0;
  let wheezeSoundAccumSec = 0;
  let brickWallGlideRemainSec = 0;
  const _brickWallLookTarget = new THREE.Vector3();

  // Fallback local survival state synced 1:1 with mysteryCtrl.getState().survival when present
  const localSurvivalFallback = {
    hoursRemaining: 72.0,
    dayNumber: 1,
    watchName: 'Canh Tư',
    isDeepCurfew: true,
    sobriety: 74,
    suspicion: 18,
    wineSips: 2,
    dogBaits: 2,
    silverCoins: 0,
    carriedTangibles: new Set(),
    pinnedClueIds: new Set(),
    thiNoTaskToday: null,
    chaoHanhAvailableToday: true,
    hasEatenChaoHanh: false,
    hasOriginalLedger: false,
  };

  function getSobrietyZoneKey(sob) {
    const v = Number(sob) || 0;
    if (v < 26) return 'withdrawal';
    if (v <= 65) return 'golden';
    if (v <= 85) return 'drunk';
    return 'blackout';
  }

  function getSobrietyZoneShortLabel(zoneKey) {
    switch (zoneKey) {
      case 'withdrawal':
        return 'Vật rượu';
      case 'golden':
        return 'Vùng Vàng';
      case 'drunk':
        return 'Say';
      default:
        return 'Gục say';
    }
  }

  function isPlayerInsideKilnSafeHouse(x = camera.position.x, z = camera.position.z) {
    const dx = x - KILN_SAFEHOUSE_CENTER.x;
    const dz = z - KILN_SAFEHOUSE_CENTER.z;
    return dx * dx + dz * dz <= 6.8 * 6.8;
  }

  function isPlayerInsideBaKienCompound(x = camera.position.x, z = camera.position.z) {
    if (typeof stealthSystem?.isInsideBaKienCompound === 'function') {
      return Boolean(stealthSystem.isInsideBaKienCompound(x, z));
    }
    if (typeof registry?.isInsideBaKienCompound === 'function') {
      return Boolean(registry.isInsideBaKienCompound(x, z));
    }
    if (isPlayerInsideKilnSafeHouse(x, z)) return false;
    return x >= -56.6 && x <= -24.2 && z >= -38.8 && z <= -10.2;
  }

  function isPlayerInBananaBushZone(x = camera.position.x, z = camera.position.z) {
    const ui = stealthSystem?.getUiState?.();
    if (typeof ui?.inBananaCover === 'boolean') return ui.inBananaCover;
    if (typeof ui?.isHiddenInBanana === 'boolean') return ui.isHiddenInBanana;
    return (
      Boolean(playerPhysics.isCrouched) &&
      currentLanternMode <= 1 &&
      x >= -58.8 &&
      x <= -41.5 &&
      z >= -23.5 &&
      z <= -8.0 &&
      !isPlayerInsideKilnSafeHouse(x, z)
    );
  }

  function fireMoAlarmWithUiGuard() {
    pendingMoAlarmOnInspectorClose = false;
    inspectorPanel?.classList.add('hidden');
    activeInspectorClueId = null;
    hideNpcWhisperImmediate();
    introDirector?.triggerMoAlarmSequence?.();
  }

  function closeInspectorPanel(flushPendingAlarm = true, relockFromUserGesture = false) {
    const wasOpen = isInspectorOpen();
    inspectorPanel?.classList.add('hidden');
    inspectorPanel?.classList.remove('has-specimen', 'is-specimen-zoomed');
    inspectorSpecimenFrame?.classList.remove('is-zoomed');
    hud?.classList.remove('is-inspector-open');
    activeInspectorClueId = null;
    activeInspectorClueRef = null;
    activeInspectorTabCount = 0;
    suppressUnlockPauseForInspector = false;
    if (flushPendingAlarm && pendingMoAlarmOnInspectorClose) {
      pendingMoAlarmOnInspectorClose = false;
      fireMoAlarmWithUiGuard();
    } else if (!flushPendingAlarm) {
      pendingMoAlarmOnInspectorClose = false;
    }
    if (
      wasOpen &&
      relockFromUserGesture &&
      isExploringVillage &&
      startOverlay.classList.contains('hidden') &&
      notebookModal.classList.contains('hidden') &&
      mapModal.classList.contains('hidden') &&
      !isBrickWallOpen() &&
      !isTrialOpen() &&
      !isVictoryOpen()
    ) {
      safeRequestPointerLock();
    }
  }

  function toIdArray(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val.slice();
    if (val instanceof Set) return [...val];
    if (typeof val === 'object') return Object.keys(val).filter((k) => Boolean(val[k]));
    return [];
  }

  function getMysteryStateSnapshot() {
    const raw =
      mysteryCtrl?.getStateSnapshot?.() ||
      mysteryCtrl?.getState?.() ||
      {};
    const rawSurv = raw.survival || raw || {};
    const disc = toIdArray(raw.discoveredClueIds ?? raw.discoveredClues);
    if (mysteryCtrl && (Array.isArray(raw.discoveredClueIds) || raw.discoveredClueIds instanceof Set)) {
      discoveredClues.clear();
      for (const id of disc) discoveredClues.add(id);
    } else {
      for (const id of disc) discoveredClues.add(id);
    }
    const exps = new Set(toIdArray(raw.completedExperiments ?? raw.experiments));
    const solved = new Set(toIdArray(raw.solvedGates ?? raw.solvedActIds));
    const hypGates = new Set(toIdArray(raw.hypothesisGates));
    const bustedNpcs = new Set(toIdArray(raw.bustedNpcIds));

    const carriedArr = toIdArray(
      rawSurv.carriedTangibles ?? raw.carriedTangibles ?? localSurvivalFallback.carriedTangibles
    );
    const pinnedArr = toIdArray(
      rawSurv.pinnedClueIds ?? raw.pinnedClueIds ?? localSurvivalFallback.pinnedClueIds
    );
    const carriedSet = new Set(carriedArr);
    const pinnedSet = new Set(pinnedArr);

    const hoursRemaining = Number.isFinite(rawSurv.hoursRemaining)
      ? Math.max(0, Number(rawSurv.hoursRemaining))
      : localSurvivalFallback.hoursRemaining;
    const elapsedH = Math.max(0, 72 - hoursRemaining);
    const dayNumber = Number.isFinite(rawSurv.dayNumber)
      ? rawSurv.dayNumber
      : Math.min(3, Math.floor(elapsedH / 24) + 1);
    const watchNames = ['Canh Tư', 'Canh Năm', 'Ban Ngày', 'Chập Tối', 'Canh Một', 'Canh Hai', 'Canh Ba'];
    const watchName =
      rawSurv.watchName ||
      watchNames[Math.floor((elapsedH / 3.2) % watchNames.length)] ||
      'Canh Tư';
    const isDeepCurfew =
      typeof rawSurv.isDeepCurfew === 'boolean'
        ? rawSurv.isDeepCurfew
        : /Canh Hai|Canh Ba|Canh Tư|Canh Năm/.test(watchName);

    const sobriety = Number.isFinite(rawSurv.sobriety)
      ? Math.max(0, Math.min(100, Number(rawSurv.sobriety)))
      : localSurvivalFallback.sobriety;
    const sobrietyZone = rawSurv.sobrietyZone || rawSurv.zone || getSobrietyZoneKey(sobriety);
    const suspicion = Number.isFinite(rawSurv.suspicion)
      ? Math.max(0, Math.min(100, Number(rawSurv.suspicion)))
      : localSurvivalFallback.suspicion;
    const staminaPct = Math.max(
      0,
      Math.min(100, Math.round((Number.isFinite(playerPhysics.stamina) ? playerPhysics.stamina : 1) * 100))
    );

    const invRaw = rawSurv.inventory || raw.inventory || {};
    const inventory = {
      wineSips: Number.isFinite(invRaw.wineSips) ? invRaw.wineSips : localSurvivalFallback.wineSips,
      dogBaits: Number.isFinite(invRaw.dogBaits) ? invRaw.dogBaits : localSurvivalFallback.dogBaits,
      silverCoins: Number.isFinite(invRaw.silverCoins)
        ? invRaw.silverCoins
        : localSurvivalFallback.silverCoins,
    };

    const hasChaoHanh = Boolean(
      raw.hasEatenChaoHanh ??
        rawSurv.hasEatenChaoHanh ??
        localSurvivalFallback.hasEatenChaoHanh ??
        (sobriety >= 26 && sobriety <= 65)
    );
    const hasBrassKey = Boolean(
      raw.hasBrassKey ??
        rawSurv.hasBrassKey ??
        discoveredClues.has('clue-ba-la-ngon-bep') ??
        pinnedSet.has('clue-ba-la-ngon-bep')
    );
    const hasOriginalLedger = Boolean(
      raw.hasOriginalLedger ??
        rawSurv.hasOriginalLedger ??
        localSurvivalFallback.hasOriginalLedger ??
        discoveredClues.has('clue-ao-lua-so-no-buong') ??
        pinnedSet.has('clue-ao-lua-so-no-buong')
    );
    const chaoHanhAvailableToday =
      typeof rawSurv.chaoHanhAvailableToday === 'boolean'
        ? rawSurv.chaoHanhAvailableToday
        : localSurvivalFallback.chaoHanhAvailableToday;
    const thiNoTaskToday =
      rawSurv.thiNoTaskToday !== undefined
        ? rawSurv.thiNoTaskToday
        : localSurvivalFallback.thiNoTaskToday;

    return {
      raw,
      discoveredClueIds: [...discoveredClues],
      completedExperiments: [...exps],
      completedExperimentsSet: exps,
      solvedGates: [...solved],
      solvedGatesSet: solved,
      hypothesisGates: [...hypGates],
      hypothesisGatesSet: hypGates,
      gateHypotheses: raw.gateHypotheses || {},
      bustedNpcIds: [...bustedNpcs],
      bustedNpcIdsSet: bustedNpcs,
      suspectStamps: raw.suspectStamps || {},
      accusedSuspectId: raw.accusedSuspectId || '',
      indictment: raw.indictment || {
        culprit: '',
        weapon: '',
        tod: '',
        motive: '',
        isComplete: false,
        isExactTruth: false,
      },
      drumUnlocked: Boolean(
        raw.drumUnlocked ??
          (solved.size + hypGates.size >= 2 || Boolean(raw.accusedSuspectId))
      ),
      carriedTangibles: [...carriedSet],
      carriedTangiblesSet: carriedSet,
      pinnedClueIds: [...pinnedSet],
      pinnedClueIdsSet: pinnedSet,
      hasEatenChaoHanh: hasChaoHanh,
      hasBrassKey,
      hasOriginalLedger,
      hasCheckpoint: pinnedSet.size > 0 || solved.size > 0,
      checkpointLabel: `Căn Cứ Lò Gạch Cũ · Còn ${hoursRemaining.toFixed(0)}h`,
      checkpointPose: KILN_SAFEHOUSE_POSE,
      survival: {
        hoursRemaining,
        dayNumber,
        watchName,
        isDeepCurfew,
        sobriety,
        sobrietyZone,
        isGoldenZone: sobriety >= 26 && sobriety <= 65,
        suspicion,
        stamina: staminaPct,
        lanternMode: currentLanternMode,
        inventory,
        carriedTangibles: [...carriedSet],
        pinnedClueIds: [...pinnedSet],
        thiNoTaskToday,
        chaoHanhAvailableToday,
      },
      trial: raw.trial || raw.trialState || null,
    };
  }

  function sync3dKilnCrimeWall() {
    const st = getMysteryStateSnapshot();
    archSystem?.syncKilnCrimeWall?.(st.pinnedClueIds, st.solvedGates);
  }

  function normalizeClueZoneLabel(rawZone, zoneCode, zoneName) {
    let label = String(rawZone || '').trim();
    if (!label) {
      const zc = String(zoneCode || '').trim();
      const zn = String(zoneName || '').trim();
      if (zc && zn) {
        const zcLow = zc.toLowerCase();
        label = zn.toLowerCase().startsWith(zcLow) ? zn : `${zc} — ${zn}`;
      } else {
        label = zn || zc;
      }
    }
    return label
      .replace(/^(Khu\s+[IVX0-9]+)\s*[—–-]\s*\1\s*[—–-]\s*/i, '$1 — ')
      .replace(/^(Khu\s+[IVX0-9]+)\s+-\s+/i, '$1 — ');
  }

  function lookupClueRecord(clueId) {
    const canon = CANONICAL_CLUE_BY_ID.get(clueId) || null;
    const regClue = registry.clues.find((c) => c.id === clueId) || null;
    const manClue = Array.isArray(mvcManifest?.clues)
      ? mvcManifest.clues.find((c) => c.id === clueId) || null
      : null;
    const metaMap = MysteryModule.MYSTERY_CLUE_META;
    const meta =
      metaMap instanceof Map
        ? metaMap.get(clueId)
        : Array.isArray(metaMap)
          ? metaMap.find((m) => m.id === clueId || m.clueId === clueId)
          : metaMap?.[clueId] || null;
    const metaZone = normalizeClueZoneLabel(
      meta?.zone,
      meta?.zoneCode,
      meta?.zoneName || canon?.zone || ''
    );
    const fallbackZone = normalizeClueZoneLabel(
      canon?.zone || manClue?.zone || regClue?.zone || '',
      '',
      ''
    );
    return {
      id: clueId,
      title: meta?.title || canon?.title || regClue?.title || manClue?.title || clueId,
      zone: metaZone || fallbackZone || 'Hồ sơ hiện trường Làng Vũ Đại',
      body:
        meta?.summary ||
        canon?.summary ||
        regClue?.body ||
        manClue?.summary ||
        manClue?.description ||
        '',
      sketchType: meta?.sketchType || canon?.sketchType || clueId,
      isMicro: Boolean(meta?.isMicro ?? canon?.isMicro ?? MICRO_CLUE_IDS.has(clueId)),
      isStolenTangible: Boolean(
        meta?.isStolenTangible ?? canon?.isStolenTangible ?? STOLEN_TANGIBLE_IDS.has(clueId)
      ),
      requiresBrassKey: Boolean(meta?.requiresBrassKey ?? canon?.requiresBrassKey),
      meta,
      regClue,
      manClue,
    };
  }

  function getClueForensicTabs(clueId, fallbackBody = '') {
    const rec = lookupClueRecord(clueId);
    const meta = rec.meta;
    const st = getMysteryStateSnapshot();
    const rawTabs =
      (typeof mysteryCtrl?.getClueTabs === 'function' && mysteryCtrl.getClueTabs(clueId)) ||
      meta?.tabs ||
      meta?.forensicTabs ||
      null;

    if (Array.isArray(rawTabs) && rawTabs.length > 0) {
      return rawTabs.map((t, idx) => ({
        label: t.label || t.title || (idx === 0 ? 'Quan sát' : idx === 1 ? 'Pháp y' : 'Suy đoán'),
        body:
          typeof t.getDynamicText === 'function'
            ? t.getDynamicText(st)
            : t.afterExperimentText &&
                t.experimentId &&
                st.completedExperimentsSet.has(t.experimentId)
              ? t.afterExperimentText
              : t.text || t.body || t.content || fallbackBody || rec.body,
      }));
    }

    const baseText = fallbackBody || rec.body || 'Vật chứng thu thập tại hiện trường đêm Canh Tư.';
    const expResultText = [];
    if (clueId === 'clue-chi-to-hoa-hien' && st.completedExperimentsSet.has('wash_silk_thread')) {
      expResultText.push(
        'Sau khi nhỏ rượu trắng gột lớp máu đen đông đặc, sợi chỉ lộ rõ ánh tơ tằm Hà Đông nhuộm màu hoa hiên đỏ cam — trùng khớp tấm áo lụa rách gấu giấu dưới rương buồng Bà Ba!'
      );
    }

    return [
      { label: 'Quan sát', body: baseText },
      {
        label: 'Pháp y',
        body:
          expResultText.length > 0
            ? expResultText.join(' ')
            : meta?.forensicNote ||
              meta?.forensic ||
              `Đối chiếu dấu vết vật lý tại ${rec.zone}: chú ý thời điểm mưa Canh Ba – Canh Tư, vết hoen tử thi ở lưng và độc tính lá ngón.`,
      },
      {
        label: 'Tường Lò Gạch',
        body:
          meta?.deductionNote ||
          meta?.deduction ||
          (rec.isStolenTangible
            ? '⚠️ Đây là TANG VẬT CẦM TAY giấu trong vạt áo! Phải mang ngay về căn cứ Lò Gạch Cũ ghim lên Bức Tường Gạch để không bị Tuần Đinh tịch thu.'
            : 'Ký ức hiện trường đã khắc vào đầu Chí Phèo — hãy về Lò Gạch Cũ phác than củi lên Bức Tường Gạch khi Độ Rượu ở Vùng Vàng (26–65).'),
      },
    ];
  }

  function syncDeductionDrumUnlock() {
    const st = getMysteryStateSnapshot();
    stealthSystem?.setDrumUnlockedByDeduction?.(
      st.solvedGates.length >= 4,
      st.solvedGates.length
    );
    sync3dKilnCrimeWall();
  }

  function getCurrentPlayerWakePose() {
    return {
      x: +camera.position.x.toFixed(2),
      y: +playerPhysics.footY.toFixed(2),
      z: +camera.position.z.toFixed(2),
      yaw: +camera.rotation.y.toFixed(3),
      pitch: +camera.rotation.x.toFixed(3),
      crouch: Boolean(playerPhysics.isCrouched),
    };
  }

  async function syncCluesToBackend(clueIds, resetFirst = false) {
    if (isStandaloneStaticMode) return;
    try {
      if (resetFirst) {
        await fetch('/api/world/investigation/reset', { method: 'POST' }).catch(() => null);
      }
      for (const cid of clueIds) {
        await fetch('/api/world/clues/discover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clueId: cid }),
        }).catch(() => null);
      }
    } catch {}
  }

  function checkCanInspectClue(clueId) {
    if (mysteryCtrl && typeof mysteryCtrl.canInspectClue === 'function') {
      const res = mysteryCtrl.canInspectClue(clueId, { lanternMode: currentLanternMode });
      if (typeof res === 'boolean') {
        return { allowed: res, reason: res ? '' : 'Chưa đủ điều kiện khám xét vật chứng này.' };
      }
      if (res && typeof res === 'object') {
        const allowed = Boolean(res.allowed ?? res.ok ?? res.canInspect ?? true);
        return {
          allowed,
          reason:
            res.reason ||
            res.message ||
            res.monologue ||
            (allowed ? '' : 'Chưa đủ điều kiện khám xét vật chứng này.'),
        };
      }
    }
    const st = getMysteryStateSnapshot();
    const rec = lookupClueRecord(clueId);
    const sob = st.survival.sobriety;
    if (rec.isMicro) {
      if (currentLanternMode < 2) {
        return {
          allowed: false,
          reason:
            'Tối om thế này không nhìn rõ vết nhỏ li ti — nhấn [F] khêu sáng đèn dầu lên nấc Sáng Rực (7.5m)!',
        };
      }
      if (sob < 26) {
        return {
          allowed: false,
          reason:
            'Tay Chí Phèo run bần bật vì vã rượu (Độ Rượu < 26) — nhấn [1] nhấp một ngụm rượu cho đầm tay vào Vùng Vàng (26–65)!',
        };
      }
      if (sob > 85) {
        return {
          allowed: false,
          reason:
            'Mắt hoa quay cuồng vì quá chén — hãy lết về Lò Gạch Cũ húp Bát Cháo Hành để hạ cơn say!',
        };
      }
    }
    if ((rec.requiresBrassKey || clueId === 'clue-ao-lua-so-no-buong') && !st.hasBrassKey && !st.survival.isGoldenZone) {
      return {
        allowed: false,
        reason:
          'Rương gỗ lim buồng Bà Ba khóa chặt bằng ổ khóa đồng! Hãy bới đống tro bếp sau Dinh Bá Kiến tìm Chìa Khóa Đồng (hoặc giữ Độ Rượu đúng Vùng Vàng 26–65 để đầm tay cạy khóa tốn 0.5h).',
      };
    }
    return { allowed: true, reason: '' };
  }

  function executeMysteryExperiment(experimentId) {
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.runExperiment === 'function') {
      res = mysteryCtrl.runExperiment(experimentId);
    }
    audio.playPaperRustle();
    syncDeductionDrumUnlock();
    updateCompassAndRadar();
    const msg =
      res?.message ||
      res?.summary ||
      res?.resultText ||
      EXPERIMENT_UI_CATALOG[experimentId]?.doneLabel ||
      'Đã hoàn tất thí nghiệm pháp y dân gian!';
    if (activeInspectorClueId) {
      const rec = lookupClueRecord(activeInspectorClueId);
      openForensicClueInspector(rec, true, '');
      if (inspectorCheckpointToast) {
        inspectorCheckpointToast.textContent = `🔬 ${msg}`;
        inspectorCheckpointToast.classList.remove('hidden');
      }
    }
    if (notebookModal && !notebookModal.classList.contains('hidden')) {
      renderNotebook();
    }
    if (!isInspectorOpen()) {
      showNpcWhisper(msg, 'ally', `exp:${experimentId}`, 1.0);
    }
    return res || { ok: true, experimentId, message: msg };
  }

  function resetAllDoorsToClosed() {
    for (let i = 0; i < registry.doors.length; i++) {
      const d = registry.doors[i];
      if (!d) continue;
      d.isOpen = false;
      const closed1 = d.closedRotY ?? 0;
      d.targetRotY = closed1;
      d.currentRotY = closed1;
      d.angVel = 0;
      if (d.pivot) {
        d.pivot.rotation.y = closed1;
        if (d.pivot.matrixAutoUpdate === false) d.pivot.updateMatrix();
      }
      if (d.pivot2) {
        const closed2 = d.closedRotY2 ?? 0;
        d.currentRotY2 = closed2;
        d.angVel2 = 0;
        d.pivot2.rotation.y = closed2;
        if (d.pivot2.matrixAutoUpdate === false) d.pivot2.updateMatrix();
      }
      if (d.collider) {
        d.collider.enabled = true;
      }
    }
    lantern.requestShadowRefresh?.();
  }

  function normalizeLanternMode(modeOrBool) {
    if (typeof modeOrBool === 'boolean') return modeOrBool ? 2 : 0;
    if (modeOrBool === 'bright') return 2;
    if (modeOrBool === 'shrouded') return 1;
    if (modeOrBool === 'off') return 0;
    const n = Number(modeOrBool);
    if (n >= 2) return 2;
    if (n === 1) return 1;
    return 0;
  }

  function getLanternModeLabel(mode) {
    if (mode === 2) return 'Khêu sáng (7.5m)';
    if (mode === 1) return 'Che vạt áo (2.4m)';
    return 'Thổi tắt';
  }

  function setLanternModeWithUi(modeOrBool, isManual = false, customReason = '') {
    if (isManual) {
      wasLanternDousedByWater = false;
    }
    const nextMode = normalizeLanternMode(modeOrBool);
    currentLanternMode = nextMode;
    if (nextMode > 0) prevDryLanternMode = nextMode;
    if (typeof lantern.setMode === 'function') {
      lantern.setMode(nextMode);
    } else {
      lantern.setEnabled(nextMode > 0);
    }
    mysteryCtrl?.setLanternMode?.(nextMode);
    if (pillLantern) {
      const label = customReason || getLanternModeLabel(nextMode);
      pillLantern.innerHTML = `Đèn dầu: ${label} <kbd>F</kbd>`;
    }
    return nextMode;
  }

  function setLanternEnabledWithUi(val, isManual = false, customReason = '') {
    const mode = typeof val === 'number' ? val : val ? prevDryLanternMode || 2 : 0;
    return setLanternModeWithUi(mode, isManual, customReason) > 0;
  }

  // Dirty-checked 72h Survival + Stealth HUD state (zero redundant DOM writes when unchanged)
  let prevStealthAlert = '';
  let prevStealthAlertText = '';
  let prevStaminaPct = -1;
  let prevStaminaExhausted = null;
  let prevShardCdTenths = -1;
  let prevWatchText = '';
  let prevWatchUrgent = null;
  let prevBananaHidden = null;
  let prevSobrietyInt = -1;
  let prevSobrietyZone = '';
  let prevSuspicionInt = -1;
  let prevWineCount = -1;
  let prevBaitCount = -1;
  let prevCoinCount = -1;

  function syncStealthHudDirty(uiState) {
    const ui = uiState || stealthSystem?.getUiState?.() || {};
    const st = getMysteryStateSnapshot();
    const surv = st.survival;
    const alertLevel = ui.alertLevel || 'calm';
    chaseAlertDread =
      alertLevel === 'chase'
        ? 0.58
        : alertLevel === 'suspicious'
          ? 0.24 * Math.max(0.35, Number(ui.maxSuspicion) || 0.5)
          : 0;

    // 1. 72-Hour Countdown & Night Watch Pill
    const hrsStr = surv.hoursRemaining.toFixed(1);
    const watchTxt = `⏳ Còn ${hrsStr}h · Đêm ${surv.dayNumber} · ${surv.watchName}`;
    const isUrgent = surv.hoursRemaining <= 16 || surv.suspicion >= 75;
    if (survivalWatchPill) {
      if (watchTxt !== prevWatchText) {
        prevWatchText = watchTxt;
        survivalWatchPill.textContent = watchTxt;
      }
      if (isUrgent !== prevWatchUrgent) {
        prevWatchUrgent = isUrgent;
        survivalWatchPill.classList.toggle('is-urgent', isUrgent);
      }
    }

    // 2. Banana-Bush Concealment Badge
    const inBanana = isPlayerInBananaBushZone();
    if (bananaStealthBadge && inBanana !== prevBananaHidden) {
      prevBananaHidden = inBanana;
      bananaStealthBadge.classList.toggle('hidden', !inBanana);
    }

    // 3. Stealth Alert Pill (reflecting 3-tier lamp & dog-bait calm)
    let alertText =
      currentLanternMode === 2
        ? 'Đèn khêu sáng · Soi vi mô (Dễ lộ)'
        : currentLanternMode === 1
          ? 'Che vạt áo · Ánh đèn thấp'
          : 'Đèn tắt · Ẩn mình trong sương';
    if (inBanana) {
      alertText = 'Tàu chuối che khuất 80% tầm mắt';
    } else if (dogBaitCalmRemainSec > 0) {
      alertText = `Chó đang ăn cơm nguội (${Math.ceil(dogBaitCalmRemainSec)}s)`;
    } else if (wasLanternDousedByWater && latestLocomotionMode === 'swim') {
      alertText = 'Đang bơi · Đèn tắt tránh tuần đinh';
    }
    if (alertLevel === 'chase') {
      alertText =
        currentLanternMode > 0
          ? 'BỊ TRUY ĐUỔI — TẮT ĐÈN [F] / NẤP CHUỐI!'
          : 'BỊ TRUY ĐUỔI — VỀ LÒ GẠCH / LẶN SÔNG!';
    } else if (alertLevel === 'suspicious') {
      alertText = 'Tuần đinh nghi ngờ — Cúi [C] hoặc Giả say [X]!';
    }

    if (stealthAlertPill) {
      if (alertLevel !== prevStealthAlert) {
        prevStealthAlert = alertLevel;
        stealthAlertPill.dataset.alert = alertLevel;
      }
      if (alertText !== prevStealthAlertText) {
        prevStealthAlertText = alertText;
        stealthAlertPill.textContent = alertText;
      }
    }

    // 4. Sobriety Gauge (0..100 with 26..65 Golden Zone)
    const sobInt = Math.max(0, Math.min(100, Math.round(surv.sobriety)));
    const sobZone = surv.sobrietyZone || getSobrietyZoneKey(sobInt);
    if (sobInt !== prevSobrietyInt || sobZone !== prevSobrietyZone) {
      prevSobrietyInt = sobInt;
      prevSobrietyZone = sobZone;
      if (meterSobrietyEl) meterSobrietyEl.dataset.zone = sobZone;
      if (sobrietyLabelEl) {
        sobrietyLabelEl.textContent = `${sobInt} · ${getSobrietyZoneShortLabel(sobZone)}`;
      }
      if (sobrietyFillEl) {
        sobrietyFillEl.style.width = `${sobInt}%`;
      }
    }

    // 5. Suspicion Gauge (0..100)
    const suspInt = Math.max(0, Math.min(100, Math.round(surv.suspicion)));
    if (suspInt !== prevSuspicionInt) {
      prevSuspicionInt = suspInt;
      if (meterSuspicionEl) {
        meterSuspicionEl.classList.toggle('is-high-suspicion', suspInt >= 60);
      }
      if (suspicionLabelEl) suspicionLabelEl.textContent = `${suspInt}%`;
      if (suspicionFillEl) suspicionFillEl.style.width = `${suspInt}%`;
    }

    // 6. Stamina Gauge (0..100, wheezing below 20%)
    const rawStamina = Number.isFinite(playerPhysics.stamina)
      ? playerPhysics.stamina
      : Number.isFinite(ui.stamina)
        ? ui.stamina
        : 1.0;
    const staminaPct = Math.max(0, Math.min(100, Math.round(rawStamina * 100)));
    const exhausted = Boolean(playerPhysics.isExhausted || staminaPct < 20);
    if (staminaPct !== prevStaminaPct) {
      prevStaminaPct = staminaPct;
      if (staminaFill) staminaFill.style.width = `${staminaPct}%`;
      if (staminaLabelEl) {
        staminaLabelEl.textContent = staminaPct < 20 ? `${staminaPct}% · Khò khè` : `${staminaPct}%`;
      }
    }
    if (exhausted !== prevStaminaExhausted) {
      prevStaminaExhausted = exhausted;
      staminaTrack?.classList.toggle('is-exhausted', exhausted);
      staminaFill?.classList.toggle('is-exhausted', exhausted);
    }

    // 7. Tactile Belt Counts (Wine [1], Dog Rice-Bait [R], Silver Coins)
    const wCount = Math.max(0, Math.round(surv.inventory.wineSips));
    const bCount = Math.max(0, Math.round(surv.inventory.dogBaits));
    const cCount = Math.max(0, Math.round(surv.inventory.silverCoins));
    if (wCount !== prevWineCount) {
      prevWineCount = wCount;
      if (beltWineCountEl) beltWineCountEl.textContent = String(wCount);
      btnBeltWine?.classList.toggle('is-empty', wCount <= 0);
    }
    const cdRatio = Math.max(0, Math.min(1, Number(ui.shardCooldown) || 0));
    const cdTenths = Math.round(cdRatio * 45);
    if (bCount !== prevBaitCount || cdTenths !== prevShardCdTenths) {
      prevBaitCount = bCount;
      prevShardCdTenths = cdTenths;
      if (beltBaitCountEl) beltBaitCountEl.textContent = String(bCount);
      if (shardHintPill) {
        shardHintPill.classList.toggle('is-cooldown', cdTenths > 0);
        shardHintPill.classList.toggle('is-empty', bCount <= 0 && cdTenths > 0);
      }
      mobileControls?.setShardCooldown?.(cdRatio);
    }
    if (cCount !== prevCoinCount) {
      prevCoinCount = cCount;
      if (beltCoinCountEl) beltCoinCountEl.textContent = String(cCount);
    }
  }

  function syncClueProgressUi(overrideCount = null, overrideTotal = null) {
    const total = overrideTotal ?? getTotalStoryClues();
    const found = overrideCount ?? getFoundStoryClueCount();
    if (clueCounterEl) clueCounterEl.textContent = `${found} / ${total}`;
    stealthSystem?.setClueProgress?.(found, total);
    syncDeductionDrumUnlock();
  }

  function openEndingVictoryModal(endingId = 'ending-1-true', customPayload = null) {
    const ctrlPayload =
      customPayload ||
      (typeof mysteryCtrl?.getEndingPayload === 'function'
        ? mysteryCtrl.getEndingPayload(endingId)
        : null);
    const resolvedId = ctrlPayload?.id || ctrlPayload?.endingId || endingId || 'ending-1-true';
    const fb = FALLBACK_ENDINGS[resolvedId] || FALLBACK_ENDINGS['ending-1-true'];
    const st = getMysteryStateSnapshot();

    if (victoryEndingBadgeEl) {
      victoryEndingBadgeEl.dataset.ending = resolvedId;
      victoryEndingBadgeEl.textContent = ctrlPayload?.badge || ctrlPayload?.label || fb.badge;
    }
    if (victoryEyebrowEl) {
      victoryEyebrowEl.textContent = ctrlPayload?.eyebrow || ctrlPayload?.subtitle || fb.eyebrow;
    }
    if (victoryHeadingEl) {
      victoryHeadingEl.textContent = ctrlPayload?.title || ctrlPayload?.heading || fb.title;
    }
    if (victoryBodyEl) {
      const rawBody =
        ctrlPayload?.paragraphs ||
        ctrlPayload?.epilogue ||
        ctrlPayload?.body ||
        ctrlPayload?.description ||
        fb.body;
      victoryBodyEl.innerHTML = '';
      const paras = Array.isArray(rawBody) ? rawBody : String(rawBody).split(/\n{2,}/);
      for (const pTxt of paras) {
        if (!pTxt || !String(pTxt).trim()) continue;
        const p = document.createElement('p');
        p.style.marginTop = victoryBodyEl.children.length > 0 ? '10px' : '0';
        p.textContent = String(pTxt).trim();
        victoryBodyEl.appendChild(p);
      }
    }
    if (victoryStatsGridEl) {
      const totalStory = getTotalStoryClues();
      const cred =
        Number.isFinite(ctrlPayload?.stats?.credibilityRemaining)
          ? ctrlPayload.stats.credibilityRemaining
          : Number.isFinite(ctrlPayload?.credibility)
            ? ctrlPayload.credibility
            : Number.isFinite(st.trial?.credibility)
              ? st.trial.credibility
              : resolvedId === 'ending-4-bad'
                ? 0
                : 3;
      const stats = [
        { label: 'Mắt Xích Tường Gạch', val: `${st.solvedGates.length} / 4 Mắt xích` },
        { label: 'Giấy Than Đã Ghim', val: `${st.pinnedClueIds.length} / ${totalStory}` },
        { label: 'Thời Gian Còn Lại', val: `${st.survival.hoursRemaining.toFixed(1)}h / 72h` },
        { label: 'Độ Nghi Ngờ Cuối', val: `${Math.round(st.survival.suspicion)}% · ${cred}/3 Uy Tín` },
      ];
      victoryStatsGridEl.innerHTML = '';
      for (const s of stats) {
        const tile = document.createElement('div');
        tile.className = 'victory-stat-tile';
        tile.innerHTML = `<div class="victory-stat-label">${s.label}</div><div class="victory-stat-val">${s.val}</div>`;
        victoryStatsGridEl.appendChild(tile);
      }
    }

    trialModal?.classList.add('hidden');
    openVictoryModal();
  }

  function openVictoryModal() {
    if (isVictoryOpen()) return;
    isExploringVillage = false;
    isDraggingLook = false;
    hadPointerLock = false;
    keys.forward = keys.backward = keys.left = keys.right = keys.sprint = keys.crouch = false;
    mobileControls?.setVisible?.(false);
    if (controls.isLocked) controls.unlock();
    hideNpcWhisperImmediate();
    trialModal?.classList.add('hidden');
    closeInspectorPanel(false);
    notebookModal?.classList.add('hidden');
    brickWallModal?.classList.add('hidden');
    mapModal?.classList.add('hidden');
    startOverlay?.classList.add('hidden');
    victoryModal?.classList.remove('hidden');
  }

  // 4-Round Bá Kiến Courtyard Showdown Renderer & Controller Bridge
  let lastTrialFeedback = null;

  function getNormalizedTrialRounds() {
    const rawRounds = MysteryModule.MYSTERY_TRIAL_ROUNDS;
    if (Array.isArray(rawRounds) && rawRounds.length > 0) return rawRounds;
    return [
      {
        round: 1,
        speaker: 'Trương Tuần',
        role: 'Đội trưởng Tuần đinh Làng Vũ Đại',
        seal: 'TUẦN',
        quote:
          'Thưa Cụ Tiên chỉ! Bọn tôi bắt quả tang thằng Chí Phèo nằm mê mệt ngay trong Nhà Ngang cuối vườn chuối, con dao bầu đâm ngực cậu Lý Cường còn quệt đầy máu lên vạt áo nó!',
        hint: 'Đập vật chứng Mắt xích 1 chứng minh nhát dao bầu trên ngực Lý Cường không hề bắn tia máu và Lý Cường chết do trúng độc thần kinh!',
        acceptedClueIds: ['clue-vet-dao-nguc', 'clue-vet-mau-ao-chi', 'clue-sac-mat-tu-thi'],
      },
      {
        round: 2,
        speaker: 'Kỳ Mục Hương Thôn',
        role: 'Hội đồng Kỳ mục chứng giám',
        seal: 'LÀNG',
        quote:
          'Nhưng tiếng la thất thanh ở Nhà Ngang vang lên lúc đầu Canh Tư sau trận mưa rào — lúc ấy ngoài thằng Chí say rượu nằm đó thì còn ai vào đây nữa?!',
        hint: 'Đập vật chứng Mắt xích 2 chứng minh Lý Cường đã chết nằm ngửa trên phản gỗ từ Canh Một trước cơn mưa!',
        acceptedClueIds: ['clue-vet-hoen-tu-thi', 'clue-de-giay-kho', 'clue-tu-the-co-cung'],
      },
      {
        round: 3,
        speaker: 'Bà Ba Bá Kiến',
        role: 'Vợ ba trẻ trong Dinh Cơ họ Bá',
        seal: 'KHUÊ',
        quote:
          'Thằng Chí điên ngậm máu phun người! Đêm qua có kẻ ngoài rào Đội Tảo lẻn vào vườn chuối hại anh Lý Cường, chứ chén thuốc bổ thận của Thầy Lang Ký sắc trong bếp sạch như nước mưa!',
        hint: 'Đập vật chứng Mắt xích 3 khóa chặt đàn chó dữ không sủa người nhà, bã lá ngón trong tro bếp và sợi chỉ tơ màu hoa hiên mắc chân phản gỗ!',
        acceptedClueIds: [
          'clue-chi-to-hoa-hien',
          'clue-ba-la-ngon-bep',
          'clue-dan-cho-ba-kien',
          'clue-don-thuoc-lang-ky',
        ],
      },
      {
        round: 4,
        speaker: 'Cụ Bá Kiến',
        role: 'Tiên chỉ Làng Vũ Đại',
        seal: 'BÁ',
        requiresProvocation: true,
        quote:
          'Láo toét! Suốt đêm qua con Ba nằm bóp chân hầu tẩu thuốc phiện ngay cạnh sập gụ gian chính của tao không rời nửa bước — lấy đâu ra chuyện nó mò xuống Nhà Ngang cuối vườn chuối!',
        hint: 'Cụ Bá đang lấy sập thuốc phiện che cho Bà Ba! Hãy KHÍCH TƯỚNG xóc thẳng vào sự lú lẫn hơi thuốc phiện để lão buột miệng lộ chi tiết lúc trống Canh Tư!',
        provocations: [
          {
            id: 'provoke-beg',
            text: 'Lạy Cụ Tiên chỉ thương tình xét lại kẻo oan cho con...',
            correct: false,
          },
          {
            id: 'provoke-cold-feet-opium',
            text: 'Cụ Bá hút phải sái thuốc phiện pha đặc ngủ mê như chết — đến lúc trống Canh Tư vợ trẻ đi dầm mưa về trèo lên sập còn chẳng biết nữa là!',
            correct: true,
          },
          {
            id: 'provoke-reckless',
            text: 'Ông mà bênh vợ ba thì tôi đốt cả cái dinh cơ này ngay bây giờ!',
            correct: false,
          },
        ],
        provokedQuote:
          'Ngủ mê cái đầu mày! Rõ ràng lúc điểm trống Canh Tư tao còn giật mình quát vì đôi bàn chân con Ba LẠNH NGẮT NHƯ ĐÁ NƯỚC MƯA chạm vào ống chân tao trên sập gụ đây này!',
        provokedHint:
          'Cụ Bá hớ miệng rồi! Ở yên trong buồng ấm làm sao lúc trống Canh Tư bàn chân lại lạnh ngắt nước mưa?! Hãy đập đôi guốc mộc kẹt lá chuối ướt, hộp sái thuốc phiện hoặc áo lụa rách & Sổ Nợ Gốc!',
        acceptedClueIds: [
          'clue-guoc-moc-ba-ba',
          'clue-ao-lua-so-no-buong',
          'clue-khay-thuoc-phien',
        ],
      },
    ];
  }

  function renderTrialModal() {
    if (!trialModal) return;
    const st = getMysteryStateSnapshot();
    const t = st.trial || {};
    const rounds = getNormalizedTrialRounds();
    const totalRounds = Number(t.totalRounds) || rounds.length || 4;
    const roundIdx = Math.max(
      0,
      Math.min(
        rounds.length - 1,
        Number.isFinite(t.roundIndex)
          ? t.roundIndex
          : Number.isFinite(t.currentRound)
            ? t.currentRound - 1
            : 0
      )
    );
    const activeRound = t.roundData || t.currentRoundData || rounds[roundIdx] || rounds[0];
    const cred = Number.isFinite(t.credibility) ? t.credibility : 3;
    const maxCred = Number.isFinite(t.maxCredibility) ? t.maxCredibility : 3;

    if (trialHeadingEl) {
      const awaitingChoice = Boolean(t.awaitingFinaleChoice || t.phase === 'finale_choice');
      trialHeadingEl.textContent = awaitingChoice
        ? 'Định Đoạt Cuốn Sổ Nợ Gốc Giữa Sân Dinh Cơ Bá Kiến'
        : activeRound?.title ||
          `Hiệp ${roundIdx + 1} / ${totalRounds} — Đối Chất Dưới Ánh Đuốc Sân Bá Kiến`;
    }
    if (trialCredibilityEl) {
      let flamesHtml = '';
      for (let f = 0; f < maxCred; f++) {
        flamesHtml += `<span class="trial-flame ${f < cred ? '' : 'is-spent'}"></span>`;
      }
      trialCredibilityEl.innerHTML = `${flamesHtml} <span>${cred}/${maxCred} Uy Tín</span>`;
    }

    const needProvoke = Boolean(
      (t.phase === 'provocation' ||
        t.awaitingProvocation ||
        (activeRound?.requiresProvocation && !t.provocationSolved && t.phase !== 'evidence')) &&
        !(
          t.awaitingFinaleChoice ||
          t.phase === 'finale_choice' ||
          t.phase === 'wrong_accusation_rebuttal'
        )
    );
    const isWrongAccusationRebuttal = t.phase === 'wrong_accusation_rebuttal';
    const awaitingFinale = Boolean(
      t.awaitingFinaleChoice || t.phase === 'finale_choice' || isWrongAccusationRebuttal
    );

    if (isWrongAccusationRebuttal && trialHeadingEl) {
      trialHeadingEl.textContent =
        t.roundTitle || 'Bản Cáo Trạng Sai Lệch Bị Bẻ Gãy Ngay Giữa Sân Dinh!';
    }

    if (trialSpeakerSealEl) {
      trialSpeakerSealEl.textContent =
        activeRound?.seal ||
        String(t.speaker || activeRound?.speaker || 'ĐÌNH')
          .trim()
          .slice(0, 4)
          .toUpperCase();
    }
    if (trialSpeakerNameEl) {
      trialSpeakerNameEl.textContent =
        t.speaker || activeRound?.speaker || 'Hội Đồng Kỳ Mục Đại Đình';
    }
    if (trialSpeakerRoleEl) {
      trialSpeakerRoleEl.textContent =
        t.speakerRole ||
        activeRound?.speakerRole ||
        activeRound?.role ||
        'Đại Phiên Tòa Đêm Sương 1941';
    }
    if (trialTestimonyQuoteEl) {
      const quoteTxt = isWrongAccusationRebuttal
        ? t.testimony || 'Cáo trạng của mày đầy mâu thuẫn trước mặt cả hội đồng kỳ mục!'
        : awaitingFinale
          ? 'Cụ Bá Kiến tái xám mặt nhìn Bà Ba gục khóc bên đôi guốc mộc dính lá chuối ướt, rồi hạ giọng khàn đặc chìa tay về phía cuốn Sổ Nợ Gốc trong tay Chí Phèo: "Anh Chí... Đưa cuốn sổ ấy lại cho ông, năm mẫu ruộng bãi bồi cùng bạc trắng ông giao cả cho mày!"'
          : t.testimony ||
            (!needProvoke &&
            (activeRound?.slippedTestimony || activeRound?.provokedQuote) &&
            (t.round4Provoked || t.provocationSolved || t.slipRevealed)
              ? activeRound.slippedTestimony || activeRound.provokedQuote
              : t.quote || activeRound?.testimony || activeRound?.quote || '');
      const cleanQuote = String(quoteTxt).replace(/^["“]+|["”]+$/g, '');
      trialTestimonyQuoteEl.textContent = `“${cleanQuote}”`;
    }
    if (trialPromptHintEl) {
      trialPromptHintEl.textContent = isWrongAccusationRebuttal
        ? t.feedbackText || t.hint || ''
        : awaitingFinale
          ? 'Trọn vẹn 4 Mắt xích pháp y đã lật tẩy chân tướng đêm Canh Tư. Bạn sẽ đốt Sổ Nợ Máu giữ lấy lương thiện, hay dùng Sổ Nợ Gốc tống tiền ngược đưa Thị Nở trốn khỏi Vũ Đại?'
          : !needProvoke && activeRound?.provokedHint && (t.provocationSolved || t.slipRevealed)
            ? activeRound.provokedHint
            : t.hint || t.prompt || activeRound?.prompt || activeRound?.hint || '';
    }

    if (trialFeedbackBannerEl) {
      if (lastTrialFeedback && lastTrialFeedback.text) {
        trialFeedbackBannerEl.textContent = lastTrialFeedback.text;
        trialFeedbackBannerEl.classList.toggle('is-breakthrough', Boolean(lastTrialFeedback.ok));
        trialFeedbackBannerEl.classList.remove('hidden');
      } else {
        trialFeedbackBannerEl.classList.add('hidden');
      }
    }

    // Phase A: Round-4 "Chửi & Khích Tướng" 3-Choice Provocation
    if (trialProvocationBoxEl) {
      if (needProvoke) {
        const provOptions =
          activeRound?.provocations ||
          activeRound?.provocationChoices ||
          t.provocationChoices ||
          [];
        trialProvocationBoxEl.innerHTML = `<div class="trial-section-label">Chọn đòn Chửi &amp; Khích Tướng xóc thẳng vào tự ái Cụ Bá Kiến:</div>`;
        const list = document.createElement('div');
        list.className = 'trial-provocation-list';
        provOptions.forEach((opt, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'trial-provoke-btn';
          const optId = opt.id ?? opt.choiceId ?? idx;
          btn.dataset.provokeId = String(optId);
          btn.textContent = `“${opt.text || opt.label}”`;
          btn.addEventListener('click', () => {
            audio.playPaperRustle();
            handleTrialProvocationSubmit(optId);
          });
          list.appendChild(btn);
        });
        trialProvocationBoxEl.appendChild(list);
        trialProvocationBoxEl.classList.remove('hidden');
      } else {
        trialProvocationBoxEl.classList.add('hidden');
      }
    }

    // Phase B: Discovered Evidence Picker & "Đập Bằng Chứng Phản Bác!"
    if (trialEvidenceBoxEl) {
      if (!needProvoke && !awaitingFinale) {
        trialEvidenceBoxEl.classList.remove('hidden');
        if (trialEvidenceGridEl) {
          trialEvidenceGridEl.innerHTML = '';
          const discIds = st.discoveredClueIds;
          if (!selectedTrialEvidenceId || !discoveredClues.has(selectedTrialEvidenceId)) {
            selectedTrialEvidenceId = discIds[0] || '';
          }
          for (const cid of discIds) {
            const rec = lookupClueRecord(cid);
            const card = document.createElement('button');
            card.type = 'button';
            card.className = `trial-clue-option ${selectedTrialEvidenceId === cid ? 'is-selected' : ''}`;
            card.dataset.trialClueId = cid;
            card.innerHTML = `
              <div class="trial-clue-option-title">${rec.title}</div>
              <div class="trial-clue-option-zone">${rec.zone}</div>
            `;
            card.addEventListener('click', () => {
              selectedTrialEvidenceId = cid;
              renderTrialModal();
            });
            trialEvidenceGridEl.appendChild(card);
          }
        }
      } else {
        trialEvidenceBoxEl.classList.add('hidden');
      }
    }

    // Round-5 Finale Choice Box (or Wrong-Accusation Rebuttal Verdict Button!)
    if (trialFinaleBoxEl) {
      if (isWrongAccusationRebuttal) {
        const wrongChoice = (t.finaleChoices && t.finaleChoices[0]) || {
          id: 'accept_wrong_verdict',
          label: '⚖️ Đón Nhận Hệ Quả Của Bản Cáo Trạng Sai Lệch (Mở Kết Cục Án Oan)',
          description: 'Lời buộc tội thiếu căn cứ pháp y đã bị Cụ Bá Kiến và Bà Ba phản đòn chí mạng.',
        };
        trialFinaleBoxEl.innerHTML = `
          <div class="trial-section-label">Hệ quả của việc kết tội oan / mang giả thuyết sai ra đối chất:</div>
          <div class="trial-finale-choices">
            <button id="btn-finale-wrong-verdict" type="button" class="trial-finale-choice-btn">
              <div class="trial-finale-choice-title">${wrongChoice.label}</div>
              <div class="trial-finale-choice-desc">${wrongChoice.description}</div>
            </button>
          </div>
        `;
        trialFinaleBoxEl
          .querySelector('#btn-finale-wrong-verdict')
          ?.addEventListener('click', () => handleTrialFinaleChoice('accept_wrong_verdict'));
        trialFinaleBoxEl.classList.remove('hidden');
      } else if (awaitingFinale) {
        trialFinaleBoxEl.innerHTML = `
          <div class="trial-section-label">Chọn định mệnh cuối cùng của Chí Phèo trước chậu lửa Sân Đại Đình:</div>
          <div class="trial-finale-choices">
            <button id="btn-finale-burn-ledger" type="button" class="trial-finale-choice-btn">
              <div class="trial-finale-choice-title">🔥 Đốt Cuốn Sổ Nợ Máu Giữa Sân Đình</div>
              <div class="trial-finale-choice-desc">Từ chối làm tay sai mới cho Bá Kiến, ném thẳng cuốn sổ nợ máu vào chậu lửa giải thoát nửa làng nghèo rồi trở về bên ngọn đèn Thị Nở.</div>
            </button>
            <button id="btn-finale-shadow-pact" type="button" class="trial-finale-choice-btn is-shadow-pact">
              <div class="trial-finale-choice-title">🛶 Giữ Sổ Nợ Ép Bá Kiến Giao Kèo Ngầm</div>
              <div class="trial-finale-choice-desc">Dùng cuốn Sổ Nợ Gốc khóa miệng họ Bá, ép xóa sạch văn tự vườn Lão Hạc &amp; Ông Giáo rồi cùng Thị Nở chèo thuyền rời Vũ Đại trong sương.</div>
            </button>
          </div>
        `;
        trialFinaleBoxEl
          .querySelector('#btn-finale-burn-ledger')
          ?.addEventListener('click', () => handleTrialFinaleChoice('burn_ledger'));
        trialFinaleBoxEl
          .querySelector('#btn-finale-shadow-pact')
          ?.addEventListener('click', () => handleTrialFinaleChoice('blackmail_bargain'));
        trialFinaleBoxEl.classList.remove('hidden');
      } else {
        trialFinaleBoxEl.classList.add('hidden');
      }
    }
  }

  function handleTrialProvocationSubmit(choiceId) {
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.submitTrialProvocation === 'function') {
      res = mysteryCtrl.submitTrialProvocation(choiceId);
    }
    const ok = Boolean(res?.correct ?? res?.provocationSolved ?? res?.ok);
    const ts = res?.trialState;
    const tsMsg =
      ts?.feedbackText
        ? ts.feedbackSpeaker
          ? `${ts.feedbackSpeaker}: ${ts.feedbackText}`
          : ts.feedbackText
        : '';
    lastTrialFeedback = {
      ok,
      text:
        tsMsg ||
        res?.message ||
        res?.feedback ||
        res?.reason ||
        (ok
          ? 'Đòn khích tướng trúng phóc! Cụ Bá Kiến nổi tự ái đã buột miệng khai ra đôi bàn chân Bà Ba lạnh cóng nước mưa!'
          : 'Cụ Bá Kiến nhếch mép khinh khỉnh gạt phắt đi — Uy tín trước sân đình bị sứt mẻ!'),
    };
    const endingId = res?.endingId || res?.ending?.id || ts?.endingId || null;
    if (
      endingId ||
      res?.ended ||
      res?.trialFailed ||
      (Number.isFinite(ts?.credibility) && ts.credibility <= 0)
    ) {
      openEndingVictoryModal(endingId || 'ending-3-bad', res?.ending || ts?.ending || null);
      return res;
    }
    renderTrialModal();
    return res;
  }

  function handleTrialEvidenceSubmit(clueId) {
    const chosenId = clueId || selectedTrialEvidenceId;
    if (!chosenId) return { ok: false, message: 'Chưa chọn vật chứng để trình trước sân đình.' };
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.submitTrialEvidence === 'function') {
      res = mysteryCtrl.submitTrialEvidence(chosenId);
    }
    const ok = Boolean(res?.correct ?? res?.accepted ?? res?.ok);
    const ts = res?.trialState;
    const tsMsg =
      ts?.feedbackText
        ? ts.feedbackSpeaker
          ? `${ts.feedbackSpeaker}: ${ts.feedbackText}`
          : ts.feedbackText
        : '';
    lastTrialFeedback = {
      ok,
      text:
        tsMsg ||
        res?.message ||
        res?.feedback ||
        res?.reason ||
        (ok
          ? 'Bằng chứng pháp y đanh thép đập tan lời ngụy biện trước tiếng ồ kinh ngạc của cả sân đình!'
          : 'Vật chứng này không bẻ gãy được câu khai hiện tại — đám hương hào xì xào nghi hoặc!'),
    };
    const endingId = res?.endingId || res?.ending?.id || ts?.endingId || null;
    if (endingId) {
      openEndingVictoryModal(endingId, res?.ending || ts?.ending || null);
      return res;
    }
    if (res?.ended || res?.trialFailed || (Number.isFinite(ts?.credibility) && ts.credibility <= 0)) {
      openEndingVictoryModal('ending-3-bad', res?.ending || ts?.ending || null);
      return res;
    }
    renderTrialModal();
    return res;
  }

  function handleTrialFinaleChoice(choiceKey) {
    const normalizedChoice = /secret|shadow|bargain|pact|2/i.test(String(choiceKey || ''))
      ? 'blackmail_bargain'
      : choiceKey;
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.chooseFinalePath === 'function') {
      res = mysteryCtrl.chooseFinalePath(normalizedChoice);
    }
    const fallbackEnding =
      normalizedChoice === 'blackmail_bargain' ||
      normalizedChoice === 'secret' ||
      normalizedChoice === 'ending-2-secret'
        ? 'ending-2-secret'
        : 'ending-1-true';
    const endingId = res?.endingId || res?.ending?.id || res?.id || fallbackEnding;
    openEndingVictoryModal(endingId, res?.ending || res || null);
    return res || { ok: true, endingId };
  }

  btnTrialPresent?.addEventListener(
    'click',
    () => {
      audio.unlockFromGesture?.();
      audio.ensureStarted();
      audio.playPaperRustle();
      handleTrialEvidenceSubmit(selectedTrialEvidenceId);
    },
    { signal: sessionSignal }
  );

  function openTrialModal() {
    isExploringVillage = false;
    isDraggingLook = false;
    hadPointerLock = false;
    keys.forward = keys.backward = keys.left = keys.right = keys.sprint = keys.crouch = false;
    mobileControls?.setVisible?.(false);
    if (controls.isLocked) controls.unlock();
    hideNpcWhisperImmediate();
    closeInspectorPanel(false);
    notebookModal?.classList.add('hidden');
    brickWallModal?.classList.add('hidden');
    mapModal?.classList.add('hidden');
    startOverlay?.classList.add('hidden');
    victoryModal?.classList.add('hidden');
    renderTrialModal();
    trialModal?.classList.remove('hidden');
  }

  function launchCourtroomOrEarlyEnding() {
    lastTrialFeedback = null;
    let startRes = null;
    if (mysteryCtrl && typeof mysteryCtrl.startTrial === 'function') {
      startRes = mysteryCtrl.startTrial();
    }
    if (startRes && startRes.ok === false && startRes.reason) {
      return startRes;
    }
    if (startRes?.isWrongAccusation) {
      openTrialModal();
      return startRes;
    }
    const immediateEndingId = startRes?.endingId || startRes?.ending?.id || null;
    if (
      immediateEndingId === 'ending-3-bad' ||
      immediateEndingId === 'ending-4-bad' ||
      startRes?.earlyBadEnding
    ) {
      openEndingVictoryModal('ending-3-bad', startRes?.ending || null);
      return startRes || { ok: false, endingId: 'ending-3-bad' };
    }
    if (immediateEndingId) {
      openEndingVictoryModal(immediateEndingId, startRes?.ending || null);
      return startRes;
    }
    openTrialModal();
    return startRes || { ok: true, trialOpen: true };
  }

  function abortPrologueForExternalMode() {
    if (!introDirector) return;
    const active =
      isInCutsceneCameraControl ||
      Boolean(introDirector.isPlaying?.()) ||
      Boolean(introDirector.isAwakening?.()) ||
      Boolean(introDirector.isCaptureActive?.());
    if (!active) return;
    isInCutsceneCameraControl = false;
    cutsceneDread = 0;
    suppressAwakenTeleport = true;
    try {
      if (typeof introDirector.abortToIdle === 'function') {
        introDirector.abortToIdle();
      } else {
        if (introDirector.isPlaying?.()) {
          introDirector.skipToAwakening?.();
        }
        if (introDirector.isAwakening?.()) {
          introDirector.skipToAwakening?.();
        }
      }
      ecoSystem?.npcSystem?.setCutsceneMode?.(false);
      ecoSystem?.npcSystem?.setCaptureCutsceneMode?.(false);
      audio.stopPrologueMusic?.(0.2);
      const ov = document.getElementById('intro-cutscene-overlay');
      if (ov) {
        ov.classList.remove(
          'is-active',
          'is-awakening',
          'is-blackout',
          'is-capture',
          'is-capture-ended'
        );
      }
    } finally {
      suppressAwakenTeleport = false;
    }
    camera.rotation.order = 'YXZ';
    camera.rotation.z = 0;
  }

  introDirector = createIntroCutsceneDirector({
    scene,
    camera,
    atmosphere,
    audio,
    npcSystem: () => ecoSystem?.npcSystem || registry?.npcSystem || null,
    onSetDread: (v) => {
      cutsceneDread = Math.max(0, Math.min(1.25, Number(v) || 0));
    },
    onAwakenInKiln: (pose) => {
      isInCutsceneCameraControl = false;
      if (suppressAwakenTeleport) return;

      const cpPose = pendingCheckpointWakePose;
      pendingCheckpointWakePose = null;
      const usePose = cpPose || pose;

      const wakeX = Number.isFinite(usePose?.x) ? usePose.x : NHA_NGANG_WAKE_POSE.x;
      const wakeZ = Number.isFinite(usePose?.z) ? usePose.z : NHA_NGANG_WAKE_POSE.z;
      const wakeFloorY = Number.isFinite(usePose?.y)
        ? usePose.y
        : registry.getSurfaceElevation(wakeX, wakeZ, getTerrainElevation(wakeX, wakeZ));
      const wakeYaw = Number.isFinite(usePose?.yaw) ? usePose.yaw : NHA_NGANG_WAKE_POSE.yaw;
      const wakePitch = Number.isFinite(usePose?.pitch) ? usePose.pitch : NHA_NGANG_WAKE_POSE.pitch;
      const wakeCrouch = cpPose ? Boolean(cpPose.crouch ?? true) : true;
      const wakeEyeH = wakeCrouch ? PLAYER_CONFIG.crouchEyeHeight : PLAYER_CONFIG.standEyeHeight;

      isExploringVillage = true;
      wasLanternDousedByWater = false;
      const targetWakeLamp = cpPose ? 1 : getMysteryStateSnapshot().survival.lanternMode ?? 2;
      setLanternModeWithUi(targetWakeLamp, true);
      lantern.rig.visible = true;
      trialModal?.classList.add('hidden');
      victoryModal?.classList.add('hidden');
      startOverlay.classList.add('hidden');
      notebookModal.classList.add('hidden');
      brickWallModal?.classList.add('hidden');
      mapModal.classList.add('hidden');
      hud.classList.remove('hidden');
      reticleEl.classList.remove('hidden');

      camera.fov = PLAYER_CONFIG.baseFov;
      camera.updateProjectionMatrix();
      camera.position.set(wakeX, wakeFloorY + wakeEyeH, wakeZ);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(wakePitch, wakeYaw, 0);

      playerPhysics.syncFromCamera(camera);
      playerPhysics.setCrouched?.(wakeCrouch);
      playerPhysics.crouchToggled = wakeCrouch;
      playerPhysics.isCrouched = wakeCrouch;
      playerPhysics.eyeOffset = wakeEyeH;
      playerPhysics.vx = 0;
      playerPhysics.vz = 0;

      syncAllWorldLodAtCamera();
      lantern.requestShadowRefresh?.();
      stealthSystem?.resetAll?.(false);
      updateCompassAndRadar();
      mobileControls?.setVisible?.(true);
    },
    onComplete: () => {
      isInCutsceneCameraControl = false;
      cutsceneDread = 0;
      if (!suppressAwakenTeleport && isExploringVillage) {
        camera.rotation.order = 'YXZ';
        if (Math.abs(camera.rotation.z) > 1e-4) {
          camera.rotation.z = 0;
        }
      }
    },
  });

  function syncCaptureRestartButtons(hasCheckpoint, cpLabel) {
    const ov = document.getElementById('intro-cutscene-overlay');
    const primaryBtn = document.getElementById('btn-capture-restart');
    if (ov && !captureFullResetBtnEl) {
      captureFullResetBtnEl = ov.querySelector('#btn-capture-full-reset');
      if (!captureFullResetBtnEl) {
        captureFullResetBtnEl = document.createElement('button');
        captureFullResetBtnEl.type = 'button';
        captureFullResetBtnEl.id = 'btn-capture-full-reset';
        captureFullResetBtnEl.className = 'hidden';
        captureFullResetBtnEl.textContent = 'Chơi Lại Đêm Định Mệnh Từ Đầu';
        ov.appendChild(captureFullResetBtnEl);
        captureFullResetBtnEl.addEventListener(
          'click',
          (e) => {
            if (!introDirector?.isCaptureEnded?.()) return;
            e.preventDefault();
            e.stopPropagation();
            audio.unlockFromGesture?.();
            audio.ensureStarted();
            mysteryCtrl?.resetAll?.();
            mysteryCtrl?.reset?.(true);
            discoveredClues.clear();
            witnessNotesMap.clear();
            gateDraftSelections.clear();
            gateFeedbackMap.clear();
            pendingCheckpointWakePose = null;
            captureFullResetBtnEl?.classList.add('hidden');
            introDirector?.confirmCaptureRestart?.();
          },
          { signal: sessionSignal }
        );
      }
    }
    if (primaryBtn) {
      const label = hasCheckpoint
        ? `Tỉnh Lại Tại Mốc Lưu (${cpLabel || 'Mốc Hồi Tỉnh'})`
        : 'Chơi Lại Đêm Định Mệnh Từ Đầu';
      primaryBtn.textContent = label;
      primaryBtn.setAttribute('aria-label', label);
    }
    if (captureFullResetBtnEl) {
      captureFullResetBtnEl.classList.toggle('hidden', !hasCheckpoint);
    }
  }

  function fallbackApplySoftFail(reason = 'captured') {
    const nextSusp = Math.min(100, localSurvivalFallback.suspicion + 25);
    const nextHours = Math.max(0, +(localSurvivalFallback.hoursRemaining - 6).toFixed(2));
    if (nextSusp >= 100 || nextHours <= 0) {
      localSurvivalFallback.suspicion = nextSusp;
      localSurvivalFallback.hoursRemaining = nextHours;
      return {
        trueGameOver: true,
        endingId: 'ending-3-bad',
        reason,
        confiscatedIds: [],
        hoursRemaining: nextHours,
        suspicion: nextSusp,
      };
    }
    const confiscated = [...localSurvivalFallback.carriedTangibles];
    for (const cid of confiscated) {
      localSurvivalFallback.carriedTangibles.delete(cid);
      if (!localSurvivalFallback.pinnedClueIds.has(cid)) {
        discoveredClues.delete(cid);
      }
    }
    localSurvivalFallback.hoursRemaining = nextHours;
    localSurvivalFallback.suspicion = nextSusp;
    localSurvivalFallback.sobriety = 32;
    return {
      trueGameOver: false,
      reason,
      confiscatedIds: confiscated,
      hoursRemaining: nextHours,
      suspicion: nextSusp,
      spawnPose: KILN_SAFEHOUSE_POSE,
    };
  }

  function applyAndPlaySoftFail(reason = 'captured', captureEvent = null, precomputedFailRes = null) {
    if (introDirector?.isCaptureActive?.() || isVictoryOpen() || isTrialOpen()) {
      return precomputedFailRes || { skipped: true };
    }
    if (softFailAutoWakeTimer) {
      clearTimeout(softFailAutoWakeTimer);
      softFailAutoWakeTimer = 0;
    }

    const failRes =
      precomputedFailRes ||
      (typeof mysteryCtrl?.applySoftFail === 'function' && mysteryCtrl.applySoftFail(reason)) ||
      fallbackApplySoftFail(reason);

    const isTrueOver = Boolean(failRes?.trueGameOver);
    activeCaptureIsSoftFail = !isTrueOver;

    if (!isTrueOver) {
      const confiscated = toIdArray(failRes?.confiscatedIds);
      for (const cid of confiscated) {
        localSurvivalFallback.carriedTangibles.delete(cid);
        if (!getMysteryStateSnapshot().pinnedClueIdsSet.has(cid)) {
          discoveredClues.delete(cid);
        }
      }
      playerPhysics.stamina = 0.5;
      playerPhysics.isExhausted = false;
      pendingCheckpointWakePose = failRes?.spawnPose || KILN_SAFEHOUSE_POSE;
      sync3dKilnCrimeWall();
      syncClueProgressUi();
      syncCluesToBackend([...discoveredClues], true);
    } else {
      pendingCheckpointWakePose = null;
    }

    isInCutsceneCameraControl = true;
    isExploringVillage = false;
    isDraggingLook = false;
    hadPointerLock = false;
    keys.forward = keys.backward = keys.left = keys.right = keys.sprint = keys.crouch = false;
    activeCandidate = null;
    if (controls.isLocked) controls.unlock();
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    lantern.rig.visible = false;
    trialModal?.classList.add('hidden');
    victoryModal?.classList.add('hidden');
    startOverlay.classList.add('hidden');
    notebookModal.classList.add('hidden');
    brickWallModal?.classList.add('hidden');
    mapModal.classList.add('hidden');
    hud.classList.add('hidden');
    closeInspectorPanel(false);
    hideInteractPromptImmediate();
    mobileControls?.setVisible?.(false);
    prevCutsceneLodX = 99999;
    prevCutsceneLodZ = 99999;

    const confiscatedCnt = toIdArray(failRes?.confiscatedIds).length;
    const softWakeLabel =
      confiscatedCnt > 0
        ? `Tỉnh Lại Ở Lò Gạch Cũ (-6 Giờ · Bị Tịch Thu ${confiscatedCnt} Tang Vật Chưa Ghim)`
        : `Tỉnh Lại Ở Lò Gạch Cũ (-6 Giờ · Còn ${(failRes?.hoursRemaining ?? 66).toFixed(0)}h)`;

    const finishWakeOrReset = () => {
      if (softFailAutoWakeTimer) {
        clearTimeout(softFailAutoWakeTimer);
        softFailAutoWakeTimer = 0;
      }
      audio.unlockFromGesture?.();
      audio.ensureStarted();
      captureFullResetBtnEl?.classList.add('hidden');
      resetAllDoorsToClosed();
      if (!isTrueOver) {
        pendingCheckpointWakePose = failRes?.spawnPose || KILN_SAFEHOUSE_POSE;
        playerPhysics.stamina = 0.5;
        playerPhysics.isExhausted = false;
        stealthSystem?.resetAll?.(false);
        updateCompassAndRadar();
        syncStealthHudDirty();
      } else {
        pendingCheckpointWakePose = null;
        if (!isStandaloneStaticMode) {
          fetch('/api/world/investigation/reset', { method: 'POST' }).catch(() => null);
        }
        mysteryCtrl?.resetAll?.();
        mysteryCtrl?.reset?.(true);
        localSurvivalFallback.hoursRemaining = 72.0;
        localSurvivalFallback.sobriety = 74;
        localSurvivalFallback.suspicion = 18;
        localSurvivalFallback.wineSips = 2;
        localSurvivalFallback.dogBaits = 2;
        localSurvivalFallback.silverCoins = 0;
        localSurvivalFallback.carriedTangibles.clear();
        localSurvivalFallback.pinnedClueIds.clear();
        discoveredClues.clear();
        witnessNotesMap.clear();
        gateDraftSelections.clear();
        gateFeedbackMap.clear();
        sync3dKilnCrimeWall();
        syncClueProgressUi(0, getTotalStoryClues());
        stealthSystem?.resetAll?.(true);
        updateCompassAndRadar();
      }
      safeRequestPointerLock();
    };

    const launchFn =
      introDirector?.startCaptureCutscene || introDirector?.playCaptureSequence;
    launchFn?.call(introDirector, {
      ...(captureEvent || {}),
      registry,
      softFail: !isTrueOver,
      softFailMode: !isTrueOver,
      softFailMessage: failRes?.message || softWakeLabel,
      wakePose: failRes?.spawnPose || KILN_SAFEHOUSE_POSE,
      reason,
      confiscatedIds: toIdArray(failRes?.confiscatedIds),
      hoursRemaining: failRes?.hoursRemaining,
      onRestartConfirmed: finishWakeOrReset,
    });

    syncCaptureRestartButtons(!isTrueOver, softWakeLabel);
    syncAllWorldLodAtCamera();

    // If soft-fail Beat 1 finishes into capture_ended instead of auto-waking inside introDirector, auto-wake smoothly!
    if (!isTrueOver) {
      softFailAutoWakeTimer = setTimeout(() => {
        softFailAutoWakeTimer = 0;
        if (activeCaptureIsSoftFail && introDirector?.isCaptureEnded?.()) {
          introDirector?.confirmCaptureRestart?.();
        }
      }, 3200);
    }
    return failRes;
  }

  function handleWatchmanCaptured(captureEvent) {
    return applyAndPlaySoftFail('captured', captureEvent);
  }

  stealthSystem = createStealthPursuitSystem({
    scene,
    camera,
    registry,
    npcSystem: () => ecoSystem?.npcSystem || registry?.npcSystem || null,
    ecoSystem: () => ecoSystem || null,
    audio,
    atmosphere,
    getLanternMode: () => currentLanternMode,
    setLanternMode: (m) => setLanternModeWithUi(m, false),
    getLanternOn: () => currentLanternMode > 0,
    setLanternOn: (on) => setLanternModeWithUi(on ? prevDryLanternMode || 2 : 0, false),
    onStateChange: (uiState) => {
      syncStealthHudDirty(uiState);
    },
    onCaptured: (captureEvent) => {
      handleWatchmanCaptured(captureEvent);
    },
    onVictoryReady: () => {
      updateCompassAndRadar();
      const st = getMysteryStateSnapshot();
      const readyForShowdown = st.solvedGates.length >= 4;
      showSimpleInspector(
        readyForShowdown
          ? 'ĐÃ CĂNG ĐỦ 4 MẮT XÍCH DÂY GAI ĐỎ · TIẾN VỀ SÂN DINH CƠ BÁ KIẾN!'
          : 'CẢNH BÁO ĐỐI CHẤT SỚM KHI CHƯA ĐỦ 4 MẮT XÍCH TƯỜNG LÒ GẠCH!',
        readyForShowdown
          ? 'Đối Chất 4 Hiệp Dưới Ánh Đuốc Sân Gạch Dinh Cơ Bá Kiến'
          : `Mới căng dây ${st.solvedGates.length}/4 Mắt xích — Ra mặt đối chất sớm sẽ bị gông gỗ lim xử trảm!`,
        readyForShowdown
          ? 'Trọn vẹn 4 Mắt xích pháp y đã ghim chặt trên vách Lò Gạch Cũ. Hãy tiến thẳng tới Cổng Tam Quan Dinh Cơ Bá Kiến (-25.5, -18.2) để vạch mặt hung thủ trước khi hết 72 Giờ!'
          : 'Bạn phải mang đủ chứng cứ về Lò Gạch Cũ, giữ Độ Rượu trong Vùng Vàng (26–65) và căng đủ 4 Mắt xích dây gai đỏ trước khi bước vào sân gạch đối chất với Cụ Bá Kiến!'
      );
    },
    onVictoryTriggered: () => {
      launchCourtroomOrEarlyEnding();
    },
  });

  async function restartHardcoreFromBeginning(replayPrologue = false) {
    if (softFailAutoWakeTimer) {
      clearTimeout(softFailAutoWakeTimer);
      softFailAutoWakeTimer = 0;
    }
    trialModal?.classList.add('hidden');
    victoryModal?.classList.add('hidden');
    brickWallModal?.classList.add('hidden');
    closeInspectorPanel(false);
    dismissMoAlarmBannerImmediate();
    if (!isStandaloneStaticMode) {
      await fetch('/api/world/investigation/reset', { method: 'POST' }).catch(() => null);
    }
    mysteryCtrl?.resetAll?.();
    mysteryCtrl?.reset?.(true);
    localSurvivalFallback.hoursRemaining = 72.0;
    localSurvivalFallback.dayNumber = 1;
    localSurvivalFallback.watchName = 'Canh Tư';
    localSurvivalFallback.sobriety = 74;
    localSurvivalFallback.suspicion = 18;
    localSurvivalFallback.wineSips = 2;
    localSurvivalFallback.dogBaits = 2;
    localSurvivalFallback.silverCoins = 0;
    localSurvivalFallback.carriedTangibles.clear();
    localSurvivalFallback.pinnedClueIds.clear();
    localSurvivalFallback.thiNoTaskToday = null;
    localSurvivalFallback.chaoHanhAvailableToday = true;
    localSurvivalFallback.hasEatenChaoHanh = false;
    localSurvivalFallback.hasOriginalLedger = false;
    discoveredClues.clear();
    witnessNotesMap.clear();
    gateDraftSelections.clear();
    gateFeedbackMap.clear();
    pendingCheckpointWakePose = null;
    hasTriggeredKilnMoAlarm = false;
    wasLanternDousedByWater = false;
    chaseAlertDread = 0;
    dogBaitCalmRemainSec = 0;
    playerPhysics.stamina = 1.0;
    playerPhysics.isExhausted = false;
    clearNpcBrainCooldowns();
    resetAllDoorsToClosed();
    sync3dKilnCrimeWall();
    syncClueProgressUi(0, getTotalStoryClues());
    stealthSystem?.resetAll?.(true);

    if (replayPrologue) {
      startStoryPrologue(true);
      return true;
    }

    const prologueData = ecoSystem?.npcSystem?.getPrologueSceneData?.();
    const kp = prologueData?.nhaNgangWakePose || prologueData?.kilnWakePose || NHA_NGANG_WAKE_POSE;
    const wx = Number.isFinite(kp?.x) ? kp.x : NHA_NGANG_WAKE_POSE.x;
    const wz = Number.isFinite(kp?.z) ? kp.z : NHA_NGANG_WAKE_POSE.z;
    const wy = Number.isFinite(kp?.y)
      ? kp.y
      : registry.getSurfaceElevation(wx, wz, getTerrainElevation(wx, wz));
    const wyaw = Number.isFinite(kp?.yaw) ? kp.yaw : NHA_NGANG_WAKE_POSE.yaw;
    const wpitch = Number.isFinite(kp?.pitch) ? kp.pitch : NHA_NGANG_WAKE_POSE.pitch;

    setLanternModeWithUi(2, true);
    camera.position.set(wx, wy + PLAYER_CONFIG.crouchEyeHeight, wz);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(wpitch, wyaw, 0);
    playerPhysics.syncFromCamera(camera);
    playerPhysics.crouchToggled = true;
    playerPhysics.isCrouched = true;
    playerPhysics.eyeOffset = PLAYER_CONFIG.crouchEyeHeight;
    playerPhysics.vx = 0;
    playerPhysics.vz = 0;
    syncAllWorldLodAtCamera();
    lantern.requestShadowRefresh?.();
    updateCompassAndRadar();
    syncStealthHudDirty();
    enterFirstPerson();
    return true;
  }

  btnVictoryContinue?.addEventListener(
    'click',
    () => {
      audio.unlockFromGesture?.();
      audio.ensureStarted();
      victoryModal?.classList.add('hidden');
      enterFirstPerson();
    },
    { signal: sessionSignal }
  );
  btnVictoryReplay?.addEventListener(
    'click',
    () => {
      audio.unlockFromGesture?.();
      audio.ensureStarted();
      restartHardcoreFromBeginning(true);
    },
    { signal: sessionSignal }
  );

  function startStoryPrologue(isReplay = false) {
    exitBootOverlayMode(true);
    if (isReplay) {
      hasTriggeredKilnMoAlarm = false;
      clearNpcBrainCooldowns();
    } else {
      hideNpcWhisperImmediate();
    }
    hasPlayedStoryPrologue = true;
    isInCutsceneCameraControl = true;
    isExploringVillage = false;
    isDraggingLook = false;
    hadPointerLock = false;
    keys.forward = keys.backward = keys.left = keys.right = keys.sprint = keys.crouch = false;
    activeCandidate = null;
    if (controls.isLocked) controls.unlock();
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    lantern.rig.visible = false;
    trialModal?.classList.add('hidden');
    victoryModal?.classList.add('hidden');
    startOverlay.classList.add('hidden');
    notebookModal.classList.add('hidden');
    brickWallModal?.classList.add('hidden');
    mapModal.classList.add('hidden');
    hud.classList.add('hidden');
    closeInspectorPanel(false);
    hideInteractPromptImmediate();
    mobileControls?.setVisible?.(false);
    prevCutsceneLodX = 99999;
    prevCutsceneLodZ = 99999;
    introDirector.play();
    syncAllWorldLodAtCamera();
  }

  function enterFirstPerson() {
    exitBootOverlayMode(true);
    abortPrologueForExternalMode();
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    isExploringVillage = true;
    lantern.rig.visible = true;
    trialModal?.classList.add('hidden');
    victoryModal?.classList.add('hidden');
    startOverlay.classList.add('hidden');
    notebookModal.classList.add('hidden');
    brickWallModal?.classList.add('hidden');
    mapModal.classList.add('hidden');
    hud.classList.remove('hidden');
    reticleEl.classList.remove('hidden');
    camera.fov = PLAYER_CONFIG.baseFov;
    camera.updateProjectionMatrix();
    camera.rotation.order = 'YXZ';
    camera.rotation.z = 0;
    playerPhysics.syncFromCamera(camera);
    mobileControls?.setVisible?.(true);
    safeRequestPointerLock();
  }

  function enterStoryOrResume() {
    if (!hasPlayedStoryPrologue) {
      startStoryPrologue(false);
    } else {
      enterFirstPerson();
    }
  }

  function openPauseOverlay() {
    exitBootOverlayMode(hasPlayedStoryPrologue);
    abortPrologueForExternalMode();
    isExploringVillage = false;
    isDraggingLook = false;
    mobileControls?.setVisible?.(false);
    if (controls.isLocked) controls.unlock();
    startOverlay.classList.remove('hidden');
  }

  enterFirstPersonImpl = enterStoryOrResume;
  startPrologueReplayImpl = () => startStoryPrologue(true);
  openPauseOverlayImpl = () => {
    if (startOverlay.classList.contains('hidden')) openPauseOverlay();
    else enterStoryOrResume();
  };

  function cycleLanternModeAction() {
    if (playerPhysics.locomotionMode === 'swim') {
      setLanternModeWithUi(0, false, 'Tắt (Đang bơi)');
      return 0;
    }
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    wasLanternDousedByWater = false;
    const nextMode =
      typeof lantern.cycleMode === 'function'
        ? normalizeLanternMode(lantern.cycleMode())
        : currentLanternMode === 2
          ? 1
          : currentLanternMode === 1
            ? 0
            : 2;
    setLanternModeWithUi(nextMode, true);
    syncStealthHudDirty();
    return nextMode;
  }

  function toggleLanternAction() {
    return cycleLanternModeAction();
  }
  function toggleAudioAction() {
    audio.unlockFromGesture?.();
    const muted = audio.toggleMute();
    if (pillAudio) pillAudio.innerHTML = `Âm thanh: ${muted ? 'Tắt' : 'Bật'} <kbd>N</kbd>`;
    return !muted;
  }
  function toggleQualityAction() {
    if (!composer || !bloomPass) return highQualityPost;
    applyQualityTier(!highQualityPost, true);
    return highQualityPost;
  }

  toggleLanternImpl = toggleLanternAction;
  toggleAudioImpl = toggleAudioAction;
  toggleQualityImpl = toggleQualityAction;
  requestJumpImpl = () => {
    if (isExploringVillage) {
      audio.unlockFromGesture?.();
      audio.ensureStarted();
      playerPhysics.requestJump();
    }
  };
  toggleCrouchImpl = () => {
    if (!isExploringVillage) return;
    if (typeof playerPhysics.toggleCrouch === 'function') {
      playerPhysics.toggleCrouch();
    } else {
      playerPhysics.crouchToggled = !playerPhysics.crouchToggled;
    }
  };

  function drinkWineAction(freeSip = false) {
    if (isVictoryOpen() || isTrialOpen() || introDirector?.isCaptureActive?.()) {
      return { ok: false, reason: 'blocked' };
    }
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    audio.playPaperRustle();
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.drinkWineSip === 'function') {
      res = mysteryCtrl.drinkWineSip({ freeSip: Boolean(freeSip || isPlayerInsideKilnSafeHouse()) });
    } else {
      const freeHere = Boolean(freeSip || isPlayerInsideKilnSafeHouse());
      if (!freeHere && localSurvivalFallback.wineSips <= 0) {
        res = {
          ok: false,
          sobriety: localSurvivalFallback.sobriety,
          zone: getSobrietyZoneKey(localSurvivalFallback.sobriety),
          triggeredBlackout: false,
          message: 'Bầu rượu bên hông đã cạn sạch — hãy về Lò Gạch Cũ hoặc ghé Miếu Cổ Tự Lãng kiếm thêm rượu!',
        };
      } else {
        if (!freeHere) localSurvivalFallback.wineSips = Math.max(0, localSurvivalFallback.wineSips - 1);
        localSurvivalFallback.sobriety = Math.min(100, localSurvivalFallback.sobriety + 24);
        const z = getSobrietyZoneKey(localSurvivalFallback.sobriety);
        res = {
          ok: true,
          sobriety: localSurvivalFallback.sobriety,
          zone: z,
          triggeredBlackout: localSurvivalFallback.sobriety >= 86,
          message:
            localSurvivalFallback.sobriety >= 86
              ? 'Quá chén gục ngã! Hơi men sặc lên óc làm Chí Phèo đổ vật xuống đất...'
              : `🍶 Nhấp ngụm rượu đế — Độ Rượu lên ${Math.round(localSurvivalFallback.sobriety)} (${getSobrietyZoneShortLabel(z)})!`,
        };
      }
    }
    syncStealthHudDirty();
    if (isBrickWallOpen()) renderBrickWallModal();
    if (!notebookModal.classList.contains('hidden')) renderNotebook();

    const stNow = getMysteryStateSnapshot();
    const msg =
      res?.message ||
      (res?.ok === false
        ? 'Bầu rượu đã cạn!'
        : `🍶 Nhấp ngụm rượu đế — Độ Rượu: ${Math.round(stNow.survival.sobriety)} (${getSobrietyZoneShortLabel(stNow.survival.sobrietyZone)})`);

    if (res?.triggeredBlackout || stNow.survival.sobriety >= 86) {
      applyAndPlaySoftFail('blackout', null, res?.softFailResult || null);
      return { ...(res || {}), triggeredBlackout: true };
    }
    if (isInspectorOpen() && inspectorCheckpointToast) {
      inspectorCheckpointToast.textContent = msg;
      inspectorCheckpointToast.classList.remove('hidden');
    } else if (!isBrickWallOpen()) {
      showNpcWhisper(msg, res?.ok === false ? 'fear' : 'ally', 'act:wine', 0.6);
    }
    return res || { ok: true, sobriety: stNow.survival.sobriety, message: msg };
  }

  function eatChaoHanhAction() {
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    audio.playPaperRustle();
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.eatChaoHanhAtKiln === 'function') {
      res = mysteryCtrl.eatChaoHanhAtKiln();
    } else {
      localSurvivalFallback.sobriety = 45;
      localSurvivalFallback.chaoHanhAvailableToday = false;
      localSurvivalFallback.hasEatenChaoHanh = true;
      res = {
        ok: true,
        sobriety: 45,
        message:
          '🥣 Hơi cháo hành nóng hổi của Thị Nở thấm tới đâu tỉnh người tới đó — hồi 100% Thể Lực & đưa Độ Rượu về đúng 45 (Tâm Vùng Vàng)!',
      };
    }
    if (res?.ok !== false) {
      playerPhysics.stamina = 1.0;
      playerPhysics.isExhausted = false;
      lantern.setTremorIntensity?.(0);
    }
    syncStealthHudDirty();
    updateCompassAndRadar();
    if (isBrickWallOpen()) renderBrickWallModal();
    if (!notebookModal.classList.contains('hidden')) renderNotebook();
    const msg =
      res?.message ||
      '🥣 Đã ăn Bát Cháo Hành nóng — hồi 100% Thể Lực & Độ Rượu về đúng 45 (Vùng Vàng Sáng Trí)!';
    if (isInspectorOpen() && inspectorCheckpointToast) {
      inspectorCheckpointToast.textContent = msg;
      inspectorCheckpointToast.classList.remove('hidden');
    } else if (!isBrickWallOpen()) {
      showNpcWhisper(msg, 'ally', 'act:chao', 0.6);
    }
    return res || { ok: true, message: msg };
  }

  function triggerThrowDogBaitAction() {
    if (
      !isExploringVillage ||
      isVictoryOpen() ||
      isTrialOpen() ||
      isBrickWallOpen() ||
      introDirector?.isCaptureActive?.()
    ) {
      return false;
    }
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    const st = getMysteryStateSnapshot();
    const baits = st.survival.inventory.dogBaits;
    camera.getWorldDirection(forwardVec);
    const baitX = camera.position.x + forwardVec.x * 3.4;
    const baitZ = camera.position.z + forwardVec.z * 3.4;

    if (baits > 0) {
      let consumed = false;
      if (typeof mysteryCtrl?.consumeDogBait === 'function') {
        const cRes = mysteryCtrl.consumeDogBait();
        consumed = cRes !== false && cRes?.ok !== false;
      } else if (typeof mysteryCtrl?.useDogBait === 'function') {
        const cRes = mysteryCtrl.useDogBait();
        consumed = cRes !== false && cRes?.ok !== false;
      } else {
        localSurvivalFallback.dogBaits = Math.max(0, localSurvivalFallback.dogBaits - 1);
        consumed = true;
      }
      if (consumed) {
        dogBaitCalmRemainSec = 24.0;
        const threwViaStealth =
          stealthSystem?.throwDogBait?.(baitX, baitZ, 24.0) ??
          stealthSystem?.throwDistractionShard?.();
        ecoSystem?.distractNearbyDogsWithBait?.(baitX, baitZ, 24.0);
        ecoSystem?.throwDogBait?.(baitX, baitZ, 24.0);
        syncStealthHudDirty();
        showNpcWhisper(
          '🍙 Ném nắm cơm nguội ra bụi cỏ — đàn chó dữ chúi mũi ăn im thin thít suốt 24 giây!',
          'ally',
          'act:bait',
          0.5
        );
        return Boolean(threwViaStealth ?? true);
      }
    }

    const shardOk = Boolean(stealthSystem?.throwDistractionShard?.());
    if (shardOk) {
      showNpcWhisper(
        'Hết cơm nguội dụ chó — ném mảnh sành gốm đánh lạc hướng tuần đinh!',
        'neutral',
        'act:shard',
        0.8
      );
    }
    syncStealthHudDirty();
    return shardOk;
  }

  function triggerThrowShardAction() {
    return triggerThrowDogBaitAction();
  }

  function triggerFeignDrunkAction() {
    if (
      !isExploringVillage ||
      isVictoryOpen() ||
      isTrialOpen() ||
      isBrickWallOpen() ||
      introDirector?.isCaptureActive?.()
    ) {
      return { ok: false, reason: 'blocked' };
    }
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    const insideCompound = isPlayerInsideBaKienCompound(camera.position.x, camera.position.z);
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.performFeignDrunk === 'function') {
      res = mysteryCtrl.performFeignDrunk(insideCompound);
    } else {
      const st = getMysteryStateSnapshot();
      if (insideCompound) {
        res = {
          ok: false,
          message:
            '⚠️ Đang đột nhập bên trong tường rào Dinh Cơ Bá Kiến — giả say ở đây bị gậy tre quật ngay!',
        };
      } else if (st.survival.suspicion >= 60) {
        res = {
          ok: false,
          message:
            '⚠️ Độ Nghi Ngờ đã quá 60% — tuần đinh đang lùng đích danh Chí Phèo, không lừa được nữa!',
        };
      } else if (st.survival.sobriety < 40 && st.survival.inventory.wineSips <= 0) {
        res = {
          ok: false,
          message: 'Người tỉnh queo không có hơi men (Độ Rượu < 40) — cần nhấp 1 ngụm rượu [1] mới giả say được!',
        };
      } else {
        if (st.survival.sobriety < 40) {
          localSurvivalFallback.wineSips = Math.max(0, localSurvivalFallback.wineSips - 1);
          localSurvivalFallback.sobriety = Math.min(82, localSurvivalFallback.sobriety + 22);
        }
        res = {
          ok: true,
          message:
            '🤥 Chí Phèo lăn kềnh ra vệ đường lè nhè hát nhảm — đám tuần đinh nhổ nước bọt chửi "Đồ rách việc!" rồi quay lưng bỏ đi!',
        };
      }
    }
    if (res?.ok !== false) {
      stealthSystem?.performFeignDrunk?.(insideCompound);
      stealthSystem?.calmNearbyWatchmenByFeignDrunk?.(camera.position.x, camera.position.z);
    }
    syncStealthHudDirty();
    const msg =
      res?.message ||
      (res?.ok
        ? '🤥 Giả say lăn vệ đường thành công — tuần đinh mất cảnh giác bỏ đi!'
        : 'Không thể giả say ở vị trí hiện tại!');
    showNpcWhisper(msg, res?.ok ? 'ally' : 'fear', 'act:feign', 0.6);
    return res;
  }

  function executeSlashFaceExtort(targetNpcId = 'npc-doi-tao', { playCutscene = false } = {}) {
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    audio.playPaperRustle();
    const cleanTargetId = String(targetNpcId || 'npc-doi-tao').replace(/^eco:/, '');
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.performSlashFaceExtort === 'function') {
      res = mysteryCtrl.performSlashFaceExtort(cleanTargetId);
    } else {
      const st = getMysteryStateSnapshot();
      if (st.survival.sobriety < 66) {
        if (st.survival.inventory.wineSips > 0) {
          localSurvivalFallback.wineSips = Math.max(0, localSurvivalFallback.wineSips - 1);
        }
        localSurvivalFallback.sobriety = Math.min(84, Math.max(68, localSurvivalFallback.sobriety + 24));
      }
      localSurvivalFallback.suspicion = Math.min(100, localSurvivalFallback.suspicion + 18);
      localSurvivalFallback.wineSips += 1;
      localSurvivalFallback.silverCoins += 2;
      res = {
        ok: true,
        message:
          cleanTargetId === 'npc-tu-lang'
            ? '🔪 Chí Phèo trợn mắt đập mảnh sành rạch mặt ăn vạ trước Miếu Cổ! Tự Lãng xanh mặt quỳ lạy dúi 2 hào bạc + 1 bầu rượu và khai toạc bóng người đàn bà thơm mùi phấn sáp thuê nhử Chí tới Nhà Ngang!'
            : '🔪 Chí Phèo vung mảnh sành rạch mặt la làng giữa sân gia trang! Đội Tảo tái mặt vội quăng 2 hào bạc trắng + 1 bầu rượu đuổi khéo và lộ chuyện đàn em rình mua Sổ Nợ Gốc!',
      };
    }

    let unlockedClueId = '';
    if (res?.ok !== false) {
      playerPhysics.stamina = Math.max(0.08, playerPhysics.stamina - 0.22);
      stealthSystem?.notifySoundEvent?.(camera.position.x, camera.position.z, 16.0, 2);
      if (cleanTargetId === 'npc-tu-lang') {
        unlockedClueId = 'clue-dong-bac-tu-lang';
        discoveredClues.add(unlockedClueId);
        mysteryCtrl?.discoverClue?.(unlockedClueId, getCurrentPlayerWakePose());
      } else if (cleanTargetId === 'npc-doi-tao') {
        unlockedClueId = 'clue-dau-chan-doi-tao';
        discoveredClues.add(unlockedClueId);
        mysteryCtrl?.discoverClue?.(unlockedClueId, getCurrentPlayerWakePose());
      }
      syncClueProgressUi();
      updateCompassAndRadar();
    }
    syncStealthHudDirty();

    const hitSuspicionCap =
      Boolean(res?.trueGameOver) || getMysteryStateSnapshot().survival.suspicion >= 100;

    if (playCutscene && typeof introDirector?.playExtortSequence === 'function') {
      isInCutsceneCameraControl = true;
      isExploringVillage = false;
      isDraggingLook = false;
      hadPointerLock = false;
      keys.forward = keys.backward = keys.left = keys.right = keys.sprint = keys.crouch = false;
      activeCandidate = null;
      releasePointerLockForInspector();
      lantern.rig.visible = false;
      trialModal?.classList.add('hidden');
      victoryModal?.classList.add('hidden');
      startOverlay.classList.add('hidden');
      notebookModal.classList.add('hidden');
      brickWallModal?.classList.add('hidden');
      mapModal.classList.add('hidden');
      hud.classList.add('hidden');
      closeInspectorPanel(false);
      hideInteractPromptImmediate();
      mobileControls?.setVisible?.(false);
      prevCutsceneLodX = 99999;
      prevCutsceneLodZ = 99999;

      introDirector.playExtortSequence({
        targetNpcId: cleanTargetId,
        registry,
        onCompleteExtort: () => {
          if (hitSuspicionCap) {
            applyAndPlaySoftFail('suspicion_max');
            return;
          }
          isInCutsceneCameraControl = false;
          isExploringVillage = true;
          lantern.rig.visible = true;
          hud.classList.remove('hidden');
          reticleEl.classList.remove('hidden');
          playerPhysics.syncFromCamera(camera);
          syncAllWorldLodAtCamera();
          syncStealthHudDirty();

          const toastMsg =
            res?.message ||
            res?.confession ||
            'Đã rạch mặt ăn vạ thành công (+2 Hào bạc, +1 Bầu rượu)!';
          const clueRec = unlockedClueId ? lookupClueRecord(unlockedClueId) : null;
          if (clueRec) {
            openForensicClueInspector(clueRec, false, toastMsg);
          }
        },
      });
      syncAllWorldLodAtCamera();
      return res;
    }

    if (hitSuspicionCap) {
      applyAndPlaySoftFail('suspicion_max');
      return res;
    }
    if (isInspectorOpen() && inspectorCheckpointToast) {
      inspectorCheckpointToast.textContent =
        res?.message || res?.reason || 'Đã ăn vạ trấn lột thành công!';
      inspectorCheckpointToast.classList.remove('hidden');
    }
    return res;
  }

  function stashAllToKilnWall() {
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.stashCluesToKilnWall === 'function') {
      res = mysteryCtrl.stashCluesToKilnWall();
    } else {
      for (const cid of discoveredClues) {
        localSurvivalFallback.pinnedClueIds.add(cid);
      }
      localSurvivalFallback.carriedTangibles.clear();
      res = {
        ok: true,
        pinnedClueIds: [...localSurvivalFallback.pinnedClueIds],
      };
    }
    sync3dKilnCrimeWall();
    syncClueProgressUi();
    updateCompassAndRadar();
    syncStealthHudDirty();
    return res || { ok: true, pinnedClueIds: getMysteryStateSnapshot().pinnedClueIds };
  }

  function assignThiNoTaskAction(taskKey) {
    audio.playPaperRustle();
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.assignThiNoTask === 'function') {
      res = mysteryCtrl.assignThiNoTask(taskKey);
    } else {
      localSurvivalFallback.thiNoTaskToday = taskKey;
      res = {
        ok: true,
        taskKey,
        message:
          taskKey === 'scout_kitchen_ash'
            ? '🤝 Thị Nở gật đầu: sẽ lén ra rào bếp sau Dinh Bá Kiến bới đống tro mang về khi Chí ngủ dậy!'
            : '🤝 Thị Nở gật đầu: sẽ vét nồi cơm nguội & xương ống đem tới Lò Gạch khi Chí ngủ dậy!',
      };
    }
    if (isInspectorOpen() && inspectorCheckpointToast) {
      inspectorCheckpointToast.textContent = res?.message || 'Đã giao việc cho Thị Nở!';
      inspectorCheckpointToast.classList.remove('hidden');
    }
    return res;
  }

  function restAtKilnAction(hours = 6) {
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    audio.playPaperRustle();
    stashAllToKilnWall();
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.restAtKiln === 'function') {
      res = mysteryCtrl.restAtKiln(hours);
    } else {
      const nextH = Math.max(0, +(localSurvivalFallback.hoursRemaining - hours).toFixed(2));
      localSurvivalFallback.hoursRemaining = nextH;
      localSurvivalFallback.chaoHanhAvailableToday = true;
      localSurvivalFallback.sobriety = Math.max(12, localSurvivalFallback.sobriety - 14);
      let taskNote = '';
      if (localSurvivalFallback.thiNoTaskToday === 'fetch_dog_bait') {
        localSurvivalFallback.dogBaits += 3;
        taskNote = ' Thị Nở đã mang tới +3 nắm cơm nguội dụ chó!';
      } else if (localSurvivalFallback.thiNoTaskToday === 'scout_kitchen_ash') {
        discoveredClues.add('clue-ba-la-ngon-bep');
        localSurvivalFallback.pinnedClueIds.add('clue-ba-la-ngon-bep');
        taskNote = ' Thị Nở bới tro bếp nhặt được Bã Lá Ngón & Chìa Khóa Đồng!';
      }
      localSurvivalFallback.thiNoTaskToday = null;
      res = {
        ok: nextH > 0,
        trueGameOver: nextH <= 0,
        endingId: nextH <= 0 ? 'ending-3-bad' : null,
        hoursRemaining: nextH,
        message: `🛏️ Ngả lưng trên ổ rơm Lò Gạch qua ${hours} tiếng — nồi Cháo Hành mới đã sôi, còn ${nextH.toFixed(1)}h!${taskNote}`,
      };
    }
    playerPhysics.stamina = 1.0;
    playerPhysics.isExhausted = false;
    sync3dKilnCrimeWall();
    syncClueProgressUi();
    updateCompassAndRadar();
    syncStealthHudDirty();
    if (res?.trueGameOver || res?.endingId === 'ending-3-bad' || getMysteryStateSnapshot().survival.hoursRemaining <= 0) {
      closeInspectorPanel(false);
      openEndingVictoryModal('ending-3-bad', res?.ending || null);
      return res;
    }
    if (isInspectorOpen() && inspectorCheckpointToast) {
      inspectorCheckpointToast.textContent =
        res?.message || `🛏️ Đã nghỉ +${hours}h trên ổ rơm Lò Gạch — Thị Nở vừa nấu nồi Cháo Hành mới!`;
      inspectorCheckpointToast.classList.remove('hidden');
    }
    return res;
  }

  throwShardImpl = triggerThrowDogBaitAction;
  btnBeltWine?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      drinkWineAction(false);
    },
    { signal: sessionSignal }
  );
  shardHintPill?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      triggerThrowDogBaitAction();
    },
    { signal: sessionSignal }
  );
  btnBeltFeign?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      triggerFeignDrunkAction();
    },
    { signal: sessionSignal }
  );

  function setInitialSpawnAtZone(zone) {
    if (!zone) return;
    const baseTerrainY = getTerrainElevation(zone.spawn.x, zone.spawn.z);
    const groundY = registry.getSurfaceElevation(zone.spawn.x, zone.spawn.z, baseTerrainY);
    camera.position.set(zone.spawn.x, groundY + PLAYER_CONFIG.standEyeHeight, zone.spawn.z);
    camera.lookAt(zone.lookAt);
    playerPhysics.crouchToggled = false;
    playerPhysics.isCrouched = false;
    playerPhysics.eyeOffset = PLAYER_CONFIG.standEyeHeight;
    playerPhysics.syncFromCamera(camera);
    zoneCodeEl.textContent = zone.code;
    zoneNameEl.textContent = zone.name;
    zoneDescEl.textContent = zone.desc;
  }

  const _initLookDir = new THREE.Vector3();
  setInitialSpawnAtZone(ZONES[0]);
  camera.getWorldDirection(_initLookDir);
  terrainSystem.updateDistanceLOD(
    camera.position.x,
    camera.position.z,
    camera.position.y,
    _initLookDir.x,
    _initLookDir.z
  );
  archSystem.updateDistanceLOD(
    camera.position.x,
    camera.position.z,
    camera.position.y,
    _initLookDir.x,
    _initLookDir.z
  );

  const seenWarmTex = new WeakSet();
  const warmedGeos = new WeakSet();
  const warmedShaderSigs = new Set();
  const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap', 'emissiveMap'];
  const yieldToNextRaf = () =>
    new Promise((resolve) => {
      if (typeof requestAnimationFrame === 'function' && document.visibilityState === 'visible') {
        requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 4);
      }
    });

  // Dedicated 64x64 HalfFloat offscreen pre-warm target & matching light-signature scene:
  // Compiles both exact `composer.readBuffer` (NoToneMapping HDR + volumetric fog) AND `SpotLight`
  // shadow-depth (`MeshDepthMaterial` for Mesh/InstancedMesh/SkinnedMesh/alphaTest) programs in
  // tiny 2-signature micro-batches (<25ms/tick) without ever touching the live player camera or canvas!
  const warmRt = new THREE.WebGLRenderTarget(64, 64, {
    ...hdrColorFormatOpts,
    samples: 0,
  });
  const warmCam = new THREE.PerspectiveCamera(95, 1.0, 0.16, 680);
  warmCam.layers.enableAll();
  warmCam.position.set(0, 1.6, 0);
  warmCam.lookAt(0, 1.4, -4);

  const warmScene = new THREE.Scene();
  warmScene.fog = scene.fog;
  warmScene.environment = scene.environment;
  warmScene.environmentIntensity = scene.environmentIntensity;
  warmScene.add(new THREE.HemisphereLight(0x3b5570, 0x080b10, 0.24));
  const warmDirLight = new THREE.DirectionalLight(0x8dbbe0, 0.62);
  warmDirLight.position.set(40, 33, -81);
  warmDirLight.castShadow = false;
  warmScene.add(warmDirLight);
  warmScene.add(warmDirLight.target);
  for (let p = 0; p < 4; p++) {
    const wpl = new THREE.PointLight(0xff9b38, 0.35, 18.0, 1.55);
    wpl.position.set((p - 1.5) * 1.5, 1.8, -3.0);
    wpl.castShadow = false;
    warmScene.add(wpl);
  }
  const warmSpot = new THREE.SpotLight(0xffb158, 2.5, 32, Math.PI * 0.40, 0.58, 1.18);
  warmSpot.position.set(0, 1.65, -0.2);
  if (lantern.cookieTex) warmSpot.map = lantern.cookieTex;
  warmSpot.castShadow = true;
  warmSpot.shadow.mapSize.set(64, 64);
  warmSpot.shadow.camera.near = 0.22;
  warmSpot.shadow.camera.far = 18.5;
  warmSpot.shadow.autoUpdate = false;
  warmSpot.target.position.set(0, 1.2, -6.0);
  warmScene.add(warmSpot);
  warmScene.add(warmSpot.target);

  const warmBatchGroup = new THREE.Group();
  warmBatchGroup.position.set(0, 1.2, -3.2);
  warmScene.add(warmBatchGroup);

  function buildMeshShaderSig(obj, mat) {
    const geo = obj.geometry;
    const kind = obj.isInstancedMesh
      ? obj.instanceColor
        ? 'IC'
        : 'I'
      : obj.isSkinnedMesh
        ? `SK${obj.skeleton?.bones?.length || 0}`
        : obj.isPoints
          ? 'PT'
          : obj.isSprite
            ? 'SP'
            : obj.isLine
              ? 'LN'
              : 'M';
    const colItems = geo?.attributes?.color ? geo.attributes.color.itemSize : 0;
    const hasUv1 = geo?.attributes?.uv1 ? 1 : 0;
    const hasTan = geo?.attributes?.tangent ? 1 : 0;
    const morphLen = geo?.morphAttributes?.position ? geo.morphAttributes.position.length : 0;
    return `${mat.uuid}|${kind}|${obj.receiveShadow ? 1 : 0}|${colItems}|${hasUv1}|${hasTan}|${morphLen}`;
  }

  function createWarmProxy(obj) {
    if (obj.isSkinnedMesh) {
      const sk = new THREE.SkinnedMesh(obj.geometry, obj.material);
      if (obj.skeleton) {
        obj.skeleton.update?.();
        sk.bind(obj.skeleton, obj.bindMatrix);
      }
      sk.castShadow = true;
      sk.receiveShadow = Boolean(obj.receiveShadow);
      sk.frustumCulled = false;
      if (obj.customDepthMaterial) sk.customDepthMaterial = obj.customDepthMaterial;
      return sk;
    }
    if (obj.isInstancedMesh) {
      const im = new THREE.InstancedMesh(obj.geometry, obj.material, 1);
      im.instanceMatrix = obj.instanceMatrix;
      if (obj.instanceColor) im.instanceColor = obj.instanceColor;
      im.count = Math.min(1, Math.max(1, obj.count || 1));
      im.castShadow = true;
      im.receiveShadow = Boolean(obj.receiveShadow);
      im.frustumCulled = false;
      if (obj.customDepthMaterial) im.customDepthMaterial = obj.customDepthMaterial;
      return im;
    }
    if (obj.isPoints) {
      const pt = new THREE.Points(obj.geometry, obj.material);
      pt.frustumCulled = false;
      return pt;
    }
    if (obj.isSprite) {
      const sp = new THREE.Sprite(obj.material);
      sp.frustumCulled = false;
      return sp;
    }
    if (obj.isLine) {
      const ln = new obj.constructor(obj.geometry, obj.material);
      ln.frustumCulled = false;
      return ln;
    }
    if (obj.isMesh) {
      const m = new THREE.Mesh(obj.geometry, obj.material);
      m.castShadow = true;
      m.receiveShadow = Boolean(obj.receiveShadow);
      m.frustumCulled = false;
      if (obj.customDepthMaterial) m.customDepthMaterial = obj.customDepthMaterial;
      return m;
    }
    return null;
  }

  async function timeSliceInitTextures(onlyVisible, isStage1) {
    const pendingTex = [];
    const visit = (obj) => {
      if (!obj.material) return;
      const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < arr.length; i++) {
        const m = arr[i];
        if (!m) continue;
        for (let s = 0; s < TEX_SLOTS.length; s++) {
          const t = m[TEX_SLOTS[s]];
          if (t && !t.userData?.isPlaceholder && !seenWarmTex.has(t)) {
            seenWarmTex.add(t);
            pendingTex.push(t);
          }
        }
      }
    };
    if (onlyVisible) scene.traverseVisible(visit);
    else scene.traverse(visit);

    const budgetMs = PERF_LOD_CONFIG.timeSlicedTexUpload !== false ? (onlyVisible ? 3.5 : 2.2) : 9999;
    let sliceStart = performance.now();
    for (let i = 0; i < pendingTex.length; i++) {
      if (isSessionDisposed) return;
      renderer.initTexture(pendingTex[i]);
      if (performance.now() - sliceStart >= budgetMs) {
        if (onlyVisible) {
          const pct = 76 + Math.round(((i + 1) / pendingTex.length) * 12);
          setLoadingProgress(pct, 'Đang nạp bề mặt KTX2 khu cổng làng...');
          await yieldToPaint();
        } else if (isStage1) {
          const pct = 85 + Math.round(((i + 1) / Math.max(1, pendingTex.length)) * 3);
          setLoadingProgress(pct, 'Đang đồng bộ kết cấu 3D toàn bản đồ Làng Vũ Đại...');
          await yieldToPaint();
        } else {
          await yieldToNextRaf();
        }
        sliceStart = performance.now();
      }
    }
  }

  const hasParallelCompileExt = renderer.extensions.has('KHR_parallel_shader_compile');
  const _warmDepthMatPool = new Map();
  let _postShadersWarmed = false;

  function getWarmDepthMaterial(srcMat) {
    const aTest = srcMat && srcMat.alphaTest > 0 ? +srcMat.alphaTest.toFixed(3) : 0;
    const mapKey = aTest > 0 && srcMat.map ? srcMat.map.uuid : 'nomap';
    const key = `${aTest}|${mapKey}`;
    let dMat = _warmDepthMatPool.get(key);
    if (!dMat) {
      dMat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        alphaTest: aTest,
        map: aTest > 0 ? srcMat.map || null : null,
      });
      _warmDepthMatPool.set(key, dMat);
    }
    return dMat;
  }

  function createShadowDepthWarmProxy(obj) {
    if (!obj.castShadow || !(obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh)) return null;
    const baseMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const depthMat = obj.customDepthMaterial || getWarmDepthMaterial(baseMat);
    if (obj.isSkinnedMesh) {
      const sk = new THREE.SkinnedMesh(obj.geometry, depthMat);
      if (obj.skeleton) sk.bind(obj.skeleton, obj.bindMatrix);
      sk.frustumCulled = false;
      return sk;
    }
    if (obj.isInstancedMesh) {
      const im = new THREE.InstancedMesh(obj.geometry, depthMat, 1);
      im.instanceMatrix = obj.instanceMatrix;
      im.count = 1;
      im.frustumCulled = false;
      return im;
    }
    const m = new THREE.Mesh(obj.geometry, depthMat);
    m.frustumCulled = false;
    return m;
  }

  // Non-blocking KHR_parallel_shader_compile barrier: kicks off driver worker-thread GLSL/HLSL/MSL compilation
  // without calling getUniforms(), then polls COMPLETION_STATUS_KHR (0x91B1) across yielded frames!
  async function compileAndPollReadyAsync(
    targetObj,
    targetCam,
    targetScene = targetObj,
    renderTargetForCompile = warmRt,
    maxWaitMs = 2400,
    usePaintYield = false
  ) {
    if (isSessionDisposed || !targetObj) return;
    let compiledMats = null;
    try {
      renderer.setRenderTarget(renderTargetForCompile);
      compiledMats = renderer.compile(targetObj, targetCam, targetScene);
      renderer.setRenderTarget(null);
    } finally {
      if (renderer.getRenderTarget() !== null) renderer.setRenderTarget(null);
    }
    if (!compiledMats || compiledMats.size === 0 || !hasParallelCompileExt) return;
    const pending = [...compiledMats];
    const t0 = performance.now();
    while (!isSessionDisposed && performance.now() - t0 < maxWaitMs) {
      let allReady = true;
      for (let i = 0; i < pending.length; i++) {
        const prog = renderer.properties.get(pending[i])?.currentProgram;
        if (prog && typeof prog.isReady === 'function' && !prog.isReady()) {
          allReady = false;
          break;
        }
      }
      if (allReady) break;
      await (usePaintYield ? yieldToPaint() : yieldToNextRaf());
    }
  }

  async function precompilePostProcessingShadersAsync() {
    if (_postShadersWarmed || isSessionDisposed || !composer) return;
    _postShadersWarmed = true;
    const postGeo = new THREE.PlaneGeometry(2, 2);
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const offscreenPostScene = new THREE.Scene();
    const postMats = [
      ssFogMat,
      bloomPass?.materialHighPassFilter,
      ...(bloomPass?.separableBlurMaterials || []),
      bloomPass?.compositeMaterial,
      bloomPass?.blendMaterial,
    ];
    for (const pm of postMats) {
      if (pm) offscreenPostScene.add(new THREE.Mesh(postGeo, pm));
    }
    if (offscreenPostScene.children.length > 0) {
      await compileAndPollReadyAsync(offscreenPostScene, postCam, offscreenPostScene, warmRt, 1800, true);
    }
    if (patinaPass?.material) {
      const screenPostScene = new THREE.Scene();
      screenPostScene.add(new THREE.Mesh(postGeo, patinaPass.material));
      await compileAndPollReadyAsync(screenPostScene, postCam, screenPostScene, null, 1800, true);
      screenPostScene.clear();
    }
    offscreenPostScene.clear();
    postGeo.dispose();
  }

  async function warmUpStage1Spawn() {
    if (isSessionDisposed) return;
    bindVolumetricFogToScene(scene);

    // Upload only textures visible around ZONES[0] so Stage-1 cold TTI stays fast & non-blocking
    await timeSliceInitTextures(true, true);
    if (isSessionDisposed) return;

    // Collect unique visible Stage-1 shader signatures and compile them asynchronously via KHR_parallel_shader_compile
    // BEFORE issuing any renderer.render() draw call (eliminates the 8.4s synchronous LINK_STATUS boot freeze!).
    const stage1ShaderJobs = [];
    scene.traverseVisible((obj) => {
      if (!obj.material) return;
      if (!(obj.isMesh || obj.isPoints || obj.isSprite || obj.isLine)) return;
      const matsArr = Array.isArray(obj.material) ? obj.material : [obj.material];
      let needsShader = false;
      for (let i = 0; i < matsArr.length; i++) {
        const m = matsArr[i];
        if (!m) continue;
        const sig = buildMeshShaderSig(obj, m);
        if (!warmedShaderSigs.has(sig)) {
          warmedShaderSigs.add(sig);
          needsShader = true;
        }
      }
      if (needsShader) {
        if (obj.geometry) warmedGeos.add(obj.geometry);
        stage1ShaderJobs.push(obj);
      }
    });

    warmScene.fog = scene.fog;
    warmScene.environment = scene.environment;
    const STAGE1_BATCH = 10;
    for (let i = 0; i < stage1ShaderJobs.length; i += STAGE1_BATCH) {
      if (isSessionDisposed) return;
      const pct = 89 + Math.min(8, Math.round((i / Math.max(1, stage1ShaderJobs.length)) * 8));
      setLoadingProgress(pct, 'Đang biên dịch bất đồng bộ shader đèn bão & sương đêm...');
      await yieldToPaint();

      warmBatchGroup.clear();
      const end = Math.min(stage1ShaderJobs.length, i + STAGE1_BATCH);
      for (let k = i; k < end; k++) {
        const proxy = createWarmProxy(stage1ShaderJobs[k]);
        if (proxy) warmBatchGroup.add(proxy);
        const depthProxy = createShadowDepthWarmProxy(stage1ShaderJobs[k]);
        if (depthProxy) warmBatchGroup.add(depthProxy);
      }
      if (warmBatchGroup.children.length > 0) {
        await compileAndPollReadyAsync(warmBatchGroup, warmCam, warmScene, warmRt, 2500, true);
        if (isSessionDisposed) return;
        warmSpot.shadow.needsUpdate = true;
        renderer.setRenderTarget(warmRt);
        renderer.clear(true, true, false);
        renderer.render(warmScene, warmCam);
        renderer.setRenderTarget(null);
        warmBatchGroup.clear();
      }
    }

    setLoadingProgress(98, 'Đang khởi tạo ống kính điện ảnh AgX & sương mù thể tích...');
    await precompilePostProcessingShadersAsync();
    if (isSessionDisposed) return;

    // 4 sub-millisecond 64x64 cardinal VBO warm sweeps around ZONES[0] (shaders already linked!)
    const savedPos = camera.position.clone();
    const savedQuat = camera.quaternion.clone();
    const savedFov = camera.fov;
    const savedMask = camera.layers.mask;
    camera.rotation.order = 'YXZ';
    const baseYaw = camera.rotation.y;
    camera.fov = 95;
    camera.updateProjectionMatrix();
    camera.layers.enableAll();

    for (let dir = 0; dir < 4; dir++) {
      if (isSessionDisposed) break;
      camera.rotation.set(0, baseYaw + dir * (Math.PI * 0.5), 0);
      lantern.update(0.05 * (dir + 1), 0.1, true);
      lantern.requestShadowRefresh?.();
      renderer.setRenderTarget(warmRt);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
    }

    camera.layers.mask = savedMask;
    camera.position.copy(savedPos);
    camera.quaternion.copy(savedQuat);
    camera.fov = savedFov;
    camera.updateProjectionMatrix();
    lantern.update(0.1, 0.0, true);
    lantern.requestShadowRefresh?.();

    setLoadingProgress(99, 'Đang mở cổng Làng Vũ Đại...');
    await yieldToPaint();
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  async function warmUpFullWorldMicroBatched(isBlockingMode = false) {
    if (isSessionDisposed) return;
    bindVolumetricFogToScene(scene);
    await timeSliceInitTextures(false, isBlockingMode);
    if (isSessionDisposed) return;

    if (isBlockingMode) {
      setLoadingProgress(89, 'Đang khởi tạo ống kính điện ảnh AgX & sương trăng...');
      await precompilePostProcessingShadersAsync();
      if (isSessionDisposed) return;
    }

    // Collect every un-warmed shader signature + un-uploaded VBO across the entire scene (even hidden LOD meshes!)
    const shaderJobs = [];
    const geoOnlyJobs = [];
    scene.traverse((obj) => {
      if (!obj.material) return;
      if (!(obj.isMesh || obj.isPoints || obj.isSprite || obj.isLine)) return;
      const matsArr = Array.isArray(obj.material) ? obj.material : [obj.material];
      let needsShader = false;
      for (let i = 0; i < matsArr.length; i++) {
        const m = matsArr[i];
        if (!m) continue;
        const sig = buildMeshShaderSig(obj, m);
        if (!warmedShaderSigs.has(sig)) {
          warmedShaderSigs.add(sig);
          needsShader = true;
        }
      }
      if (needsShader) {
        if (obj.geometry) warmedGeos.add(obj.geometry);
        shaderJobs.push(obj);
      } else if (obj.geometry && !warmedGeos.has(obj.geometry)) {
        warmedGeos.add(obj.geometry);
        geoOnlyJobs.push(obj);
      }
    });

    // Async parallel shader + shadow-depth compile batches (polls isReady() across rAF ticks -> 0ms link stalls!)
    warmScene.fog = scene.fog;
    warmScene.environment = scene.environment;
    const SHADER_BATCH_SIZE = isBlockingMode ? 8 : 4;
    for (let i = 0; i < shaderJobs.length; i += SHADER_BATCH_SIZE) {
      if (isSessionDisposed) return;
      warmBatchGroup.clear();
      const end = Math.min(shaderJobs.length, i + SHADER_BATCH_SIZE);
      for (let k = i; k < end; k++) {
        const proxy = createWarmProxy(shaderJobs[k]);
        if (proxy) warmBatchGroup.add(proxy);
        const depthProxy = createShadowDepthWarmProxy(shaderJobs[k]);
        if (depthProxy) warmBatchGroup.add(depthProxy);
      }
      if (warmBatchGroup.children.length > 0) {
        await compileAndPollReadyAsync(
          warmBatchGroup,
          warmCam,
          warmScene,
          warmRt,
          2400,
          isBlockingMode
        );
        if (isSessionDisposed) return;
        warmSpot.shadow.needsUpdate = true;
        renderer.setRenderTarget(warmRt);
        renderer.clear(true, true, false);
        renderer.render(warmScene, warmCam);
        renderer.setRenderTarget(null);
        warmBatchGroup.clear();
      }
      if (isBlockingMode) {
        const pct = Math.min(97, 89 + Math.round(((i + SHADER_BATCH_SIZE) / Math.max(1, shaderJobs.length)) * 8));
        setLoadingProgress(pct, 'Đang biên dịch shader đèn bão, sương trăng & nhân vật...');
      }
      await (isBlockingMode ? yieldToPaint() : yieldToNextRaf());
    }

    if (isBlockingMode) {
      setLoadingProgress(98, 'Đang hoàn tất khung cảnh mở đầu Tháng Mười 1941...');
    }

    // Upload remaining unique BufferGeometries (shaders already hot -> ~0.15ms per geometry, 14 per tick)
    const GEO_BATCH_SIZE = 14;
    for (let i = 0; i < geoOnlyJobs.length; i += GEO_BATCH_SIZE) {
      if (isSessionDisposed) return;
      warmBatchGroup.clear();
      const end = Math.min(geoOnlyJobs.length, i + GEO_BATCH_SIZE);
      for (let k = i; k < end; k++) {
        const proxy = createWarmProxy(geoOnlyJobs[k]);
        if (proxy) {
          proxy.castShadow = false;
          warmBatchGroup.add(proxy);
        }
      }
      if (warmBatchGroup.children.length > 0) {
        renderer.setRenderTarget(warmRt);
        renderer.render(warmScene, warmCam);
        renderer.setRenderTarget(null);
        warmBatchGroup.clear();
      }
      await (isBlockingMode ? yieldToPaint() : yieldToNextRaf());
    }
    if (isSessionDisposed) return;

    // Final 5 ultra-fast (<2ms) 64x64 verification sweeps on `scene` using offscreen `warmCam`
    // (4 cardinal ground views + 1 exact `[V]` Aerial pose with same-tick LOD restore -> +0 Pan & +0 Aerial progs!)
    warmCam.fov = 95;
    warmCam.updateProjectionMatrix();
    for (let dir = 0; dir < 4; dir++) {
      if (isSessionDisposed) return;
      const ang = dir * (Math.PI * 0.5);
      warmCam.position.copy(camera.position);
      warmCam.lookAt(
        camera.position.x + Math.sin(ang) * 12,
        camera.position.y - 0.1,
        camera.position.z + Math.cos(ang) * 12
      );
      renderer.setRenderTarget(warmRt);
      renderer.render(scene, warmCam);
      renderer.setRenderTarget(null);
      await (isBlockingMode ? yieldToPaint() : yieldToNextRaf());
    }
    if (isSessionDisposed) return;

    // Full-reveal (`camY = 999`) wide 64x64 pass to guarantee 100% VBO & program warm-up across all zones
    const liveX = camera.position.x;
    const liveY = camera.position.y;
    const liveZ = camera.position.z;
    camera.getWorldDirection(_initLookDir);

    renderer.setRenderTarget(warmRt);
    warmCam.fov = 75;
    warmCam.updateProjectionMatrix();
    warmCam.position.set(4.0, 210.0, 115.0);
    warmCam.lookAt(4.0, 0.0, -4.0);
    terrainSystem.updateDistanceLOD(4.0, -4.0, 999, 0, 0);
    archSystem.updateDistanceLOD(4.0, -4.0, 999, 0, 0);
    ecoSystem?.updateDistanceLOD?.(4.0, -4.0, 999, 0, 0);
    renderer.render(scene, warmCam);
    renderer.setRenderTarget(null);

    terrainSystem.updateDistanceLOD(liveX, liveZ, liveY, _initLookDir.x, _initLookDir.z);
    archSystem.updateDistanceLOD(liveX, liveZ, liveY, _initLookDir.x, _initLookDir.z);
    ecoSystem?.updateDistanceLOD?.(liveX, liveZ, liveY, _initLookDir.x, _initLookDir.z);

    if (isBlockingMode) {
      setLoadingProgress(99, 'Đang dựng khung hình khởi đầu...');
      if (composer) composer.render();
      else renderer.render(scene, camera);
    }
  }

  let backgroundStreamPromise = Promise.resolve();

  async function runStage2WorldStream(isBlockingMode = false) {
    const archDeferred = archSystem.startDeferredStream?.() || Promise.resolve();
    ecoSystem = buildVillageEcosystem(
      scene,
      assetManager,
      registry,
      (ecoDone, ecoTotal) => {
        if (isBlockingMode) {
          const pct = 48 + Math.round((ecoDone / Math.max(1, ecoTotal)) * 34);
          setLoadingProgress(pct, `Đang nạp cây cổ thụ, đồng lúa & nhân vật (${ecoDone}/${ecoTotal})...`);
        }
      },
      audio
    );
    await Promise.allSettled([archDeferred, ecoSystem.readyPromise]);
    if (isSessionDisposed) return;

    if (isBlockingMode) {
      setLoadingProgress(84, 'Đang đồng bộ bố cục bản đồ & lối đi...');
      await yieldToPaint();
    }
    await applySavedEntitiesAfterBuild(savedMapLayout, {
      registry,
      archSystem,
      ecoSystem,
    });
    await deconflictWorldOverlaps({ registry, ecoSystem });
    if (isSessionDisposed) return;

    await warmUpFullWorldMicroBatched(isBlockingMode);
    if (isSessionDisposed) return;

    camera.getWorldDirection(_initLookDir);
    terrainSystem.updateDistanceLOD(
      camera.position.x,
      camera.position.z,
      camera.position.y,
      _initLookDir.x,
      _initLookDir.z
    );
    archSystem.updateDistanceLOD(
      camera.position.x,
      camera.position.z,
      camera.position.y,
      _initLookDir.x,
      _initLookDir.z
    );
    ecoSystem?.updateDistanceLOD?.(
      camera.position.x,
      camera.position.z,
      camera.position.y,
      _initLookDir.x,
      _initLookDir.z
    );
    lantern.requestShadowRefresh?.();

    isBackgroundStreamComplete = true;
    setLoadingProgress(100, 'Đã sẵn sàng');
  }

  // Unified 0% -> 100% map & actor loading bar before revealing centered "Vào Game" button
  await runStage2WorldStream(true);
  if (isSessionDisposed) return;
  isWorldReady = true;
  isBackgroundStreamComplete = true;
  backgroundStreamPromise = Promise.resolve();

  // Execute any queued button click, or transition minimalist boot overlay to centered "Vào Game" CTA
  if (queuedEntryAction === 'fps') {
    exitBootOverlayMode(true);
    enterStoryOrResume();
  } else if (queuedEntryAction === 'replay-intro') {
    exitBootOverlayMode(true);
    startStoryPrologue(true);
  } else if (startOverlay?.classList.contains('is-boot-mode')) {
    setLoadingProgress(100, 'Đã sẵn sàng');
    loadingBlock?.classList.add('hidden');
    if (btnEnter) {
      btnEnter.textContent = 'Vào Game';
      btnEnter.classList.remove('hidden');
    }
    startOverlay.classList.add('is-boot-ready');
  }

  let selectedMapZoneId = null;

  function syncTacticalMapZoneSelection(preferredZone = null) {
    if (!zoneGrid) return;
    const activeWorldZone = registry.getActiveZone(camera.position.x, camera.position.z);
    const currentWorldId = activeWorldZone?.id || null;
    const focusZone =
      preferredZone ||
      ZONES.find((z) => z.id === (selectedMapZoneId || currentWorldId)) ||
      ZONES[0] ||
      null;
    if (focusZone) selectedMapZoneId = focusZone.id;

    zoneGrid.querySelectorAll('.zone-tile').forEach((tile) => {
      const tid = tile.getAttribute('data-zone-id');
      const isCurrent = Boolean(currentWorldId && tid === currentWorldId);
      const isSelected = Boolean(focusZone && tid === focusZone.id);
      tile.classList.toggle('is-current-zone', isCurrent);
      tile.classList.toggle('is-selected', isSelected);
      tile.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    });

    if (mapTacticalHintEl && focusZone) {
      const st = getMysteryStateSnapshot();
      const zonePrefix = String(focusZone.code || '').trim().toLowerCase();
      const cluesInZone = CANONICAL_15_CLUES.filter((c) =>
        lookupClueRecord(c.id).zone.toLowerCase().startsWith(zonePrefix)
      );
      const foundInZone = cluesInZone.filter(
        (c) => discoveredClues.has(c.id) || st.pinnedClueIdsSet.has(c.id)
      ).length;
      const clueNote =
        cluesInZone.length > 0
          ? ` · Đã thu thập ${foundInZone}/${cluesInZone.length} manh mối khu này`
          : ' · Khu vực cảnh giới / di chuyển';
      const hereBadge = focusZone.id === currentWorldId ? '📍 ĐANG ĐỨNG TẠI ĐÂY — ' : '🧭 ĐỊA THẾ — ';
      mapTacticalHintEl.textContent = `${hereBadge}${focusZone.code} (${focusZone.name}): ${focusZone.desc}${clueNote} (tự đi bộ / lẩn trốn tới hiện trường).`;
    }
  }

  function bindZoneGrid() {
    if (!zoneGrid) return;
    const existingTiles = zoneGrid.querySelectorAll('.zone-tile[data-zone-id]');
    if (existingTiles.length > 0) {
      existingTiles.forEach((btn) => {
        btn.addEventListener(
          'click',
          () => {
            const zId = btn.getAttribute('data-zone-id');
            const targetZone = ZONES.find((z) => z.id === zId) || ZONES[0];
            audio.unlockFromGesture?.();
            audio.ensureStarted();
            audio.playPaperRustle();
            syncTacticalMapZoneSelection(targetZone);
          },
          { signal: sessionSignal }
        );
      });
      return;
    }

    zoneGrid.innerHTML = '';
    for (const z of ZONES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'zone-tile';
      btn.dataset.zoneId = z.id;
      btn.innerHTML = `
        <div class="zone-tile-code">${z.code}</div>
        <div class="zone-tile-title">${z.name}</div>
        <div class="zone-tile-desc">${z.desc}</div>
      `;
      btn.addEventListener(
        'click',
        () => {
          audio.unlockFromGesture?.();
          audio.ensureStarted();
          audio.playPaperRustle();
          syncTacticalMapZoneSelection(z);
        },
        { signal: sessionSignal }
      );
      zoneGrid.appendChild(btn);
    }
  }
  bindZoneGrid();

  function setNotebookActiveTab(tabName) {
    activeNotebookTab = tabName === 'deduction' ? 'deduction' : 'evidence';
    const isEv = activeNotebookTab === 'evidence';
    if (tabBtnEvidence) {
      tabBtnEvidence.classList.toggle('is-active', isEv);
      tabBtnEvidence.setAttribute('aria-selected', isEv ? 'true' : 'false');
    }
    if (tabBtnDeduction) {
      tabBtnDeduction.classList.toggle('is-active', !isEv);
      tabBtnDeduction.setAttribute('aria-selected', !isEv ? 'true' : 'false');
    }
    notebookList?.classList.toggle('hidden', !isEv);
    notebookDeductionBoard?.classList.toggle('hidden', isEv);
  }

  tabBtnEvidence?.addEventListener(
    'click',
    () => {
      audio.playPaperRustle();
      setNotebookActiveTab('evidence');
    },
    { signal: sessionSignal }
  );
  tabBtnDeduction?.addEventListener(
    'click',
    () => {
      audio.playPaperRustle();
      setNotebookActiveTab('deduction');
    },
    { signal: sessionSignal }
  );

  function getNormalizedLogicGates() {
    const rawGates = MysteryModule.MYSTERY_LOGIC_GATES;
    if (Array.isArray(rawGates) && rawGates.length > 0) return rawGates;
    if (rawGates && typeof rawGates === 'object') {
      return Object.values(rawGates);
    }
    return [
      {
        id: 'gate-1',
        actLabel: 'MẮT XÍCH 1 · HIỆN TRƯỜNG GIẢ',
        title: 'Phá Vỡ Hiện Trường Giả — Nhát Dao Bầu Sau Khi Chết',
        question:
          'Ba manh mối nào tại Nhà Ngang chứng minh Lý Cường chết vì độc chất thần kinh chứ không phải bị Chí Phèo đâm dao bầu?',
        requiredClues: ['clue-vet-dao-nguc', 'clue-vet-mau-ao-chi', 'clue-sac-mat-tu-thi'],
        conclusion:
          'Kết luận Mắt xích 1: Nhát dao bầu không bắn tia máu và vết máu quệt ngang trên áo Chí chỉ là dàn dựng sau khi Lý Cường đã tắt thở vì trúng độc!',
      },
      {
        id: 'gate-2',
        actLabel: 'MẮT XÍCH 2 · MỐC TỬ VONG',
        title: 'Lật Tẩy Thời Gian Tử Vong Thật Sự — Chết Ngửa Từ Canh Một',
        question:
          'Ba manh mối pháp y nào chứng minh Lý Cường đã chết nằm ngửa trên phản gỗ từ Canh Một trước cơn mưa chứ không phải lúc Canh Tư?',
        requiredClues: ['clue-de-giay-kho', 'clue-vet-hoen-tu-thi', 'clue-tu-the-co-cung'],
        conclusion:
          'Kết luận Mắt xích 2: Đế giày vải khô cong, vết hoen tử thi đóng cứng sau lưng và khớp tay co cứng vạch trần xác bị kéo từ phản gỗ xuống đất sau hơn 6 tiếng!',
      },
      {
        id: 'gate-3',
        actLabel: 'MẮT XÍCH 3 · KẺ TRONG DINH CƠ',
        title: 'Thu Hẹp Vòng Vây — Người Đàn Bà Mặc Áo Lụa Hoa Hiên Nhà Bá Kiến',
        question:
          'Ba manh mối nào (sau khi nhỏ rượu rửa sạch sợi chỉ máu) khóa chặt hung thủ hạ độc lá ngón là người đàn bà sống ngay trong Dinh Cơ Bá Kiến?',
        requiredClues: ['clue-dan-cho-ba-kien', 'clue-ba-la-ngon-bep', 'clue-chi-to-hoa-hien'],
        requiredExperiments: ['wash_silk_thread'],
        conclusion:
          'Kết luận Mắt xích 3: Đàn chó dữ không sủa người nhà, bã lá ngón nấu trong bếp Dinh Cơ và sợi chỉ tơ màu hoa hiên mắc đinh phản gỗ chỉ thẳng vào người đàn bà nhà họ Bá!',
      },
      {
        id: 'gate-4',
        actLabel: 'MẮT XÍCH 4 · ĐẬP TAN NGOẠI PHẠM',
        title: 'Đập Tan Ngoại Phạm Phòng Thuốc Phiện Cụ Bá & Động Cơ Sổ Nợ Gốc',
        question:
          'Ba manh mối tầng sâu nào chứng minh Bà Ba đã chuốc mê Cụ Bá Kiến rồi lội vườn chuối xuống Nhà Ngang dựng hiện trường che giấu vụ biển thủ Sổ Nợ Gốc?',
        requiredClues: ['clue-khay-thuoc-phien', 'clue-guoc-moc-ba-ba', 'clue-ao-lua-so-no-buong'],
        conclusion:
          'Kết luận Mắt xích 4: Toàn bộ 4 Mắt xích đã nối liền bằng dây gai đỏ! Bà Ba pha nhựa anh túc đặc chuốc mê Cụ Bá, để lộ guốc mộc kẹt lá chuối ướt và giấu áo lụa hoa hiên rách gấu bọc Sổ Nợ Gốc dưới hũ gạo!',
      },
    ];
  }

  function checkBrickWallDeductionAllowed() {
    if (mysteryCtrl && typeof mysteryCtrl.canUseBrickWallDeduction === 'function') {
      const r = mysteryCtrl.canUseBrickWallDeduction();
      if (typeof r === 'boolean') {
        return {
          allowed: r,
          reason: r
            ? ''
            : 'Chỉ có thể căng dây nối 4 Mắt xích trên Tường Lò Gạch khi Độ Rượu nằm trong Vùng Vàng (26–65)!',
        };
      }
      if (r && typeof r === 'object') {
        const allowed = Boolean(r.allowed ?? r.ok ?? true);
        return {
          allowed,
          reason:
            r.reason ||
            r.message ||
            (allowed
              ? ''
              : 'Chỉ có thể căng dây nối 4 Mắt xích khi Độ Rượu nằm trong Vùng Vàng (26–65)!'),
        };
      }
    }
    const st = getMysteryStateSnapshot();
    const sob = st.survival.sobriety;
    if (sob < 26) {
      return {
        allowed: false,
        reason: `Tay Chí Phèo đang run bần bật vì vật rượu (Độ Rượu ${Math.round(sob)} < 26) — không thể cầm ghim căng dây! Hãy nhấn "🍶 Nhấp Rượu" hoặc "🥣 Ăn Cháo Hành" để vào Vùng Vàng (26–65).`,
      };
    }
    if (sob > 65) {
      return {
        allowed: false,
        reason: `Đầu óc quay cuồng hơi men (Độ Rượu ${Math.round(sob)} > 65), nét than củi nhảy múa không nối nổi suy luận! Hãy ăn Bát Cháo Hành Thị Nở bên bếp tro để đưa Độ Rượu về đúng 45 (Vùng Vàng).`,
      };
    }
    return { allowed: true, reason: '' };
  }

  function attemptSolveLogicGate(gateId, selectedClueIds, bypassWallLocation = false) {
    const wallCheck = checkBrickWallDeductionAllowed();
    if (!wallCheck.allowed) {
      gateFeedbackMap.set(gateId, { ok: false, text: wallCheck.reason });
      audio.playPaperRustle();
      if (isBrickWallOpen()) renderBrickWallModal();
      if (!notebookModal.classList.contains('hidden')) renderNotebook();
      return { ok: false, solved: false, lockedBySobriety: true, gateId, message: wallCheck.reason };
    }
    if (!bypassWallLocation && !isBrickWallOpen() && !isPlayerInsideKilnSafeHouse()) {
      const locMsg =
        'Phải quay về căn cứ Lò Gạch Cũ ghim giấy than củi lên Bức Tường Gạch [E] mới có thể căng dây gai đỏ nối 4 Mắt xích!';
      gateFeedbackMap.set(gateId, { ok: false, text: locMsg });
      if (!notebookModal.classList.contains('hidden')) renderNotebook();
      return { ok: false, solved: false, lockedByLocation: true, gateId, message: locMsg };
    }
    stashAllToKilnWall();
    const cleanIds = (selectedClueIds || []).filter(Boolean);
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.evaluateGateAttempt === 'function') {
      res = mysteryCtrl.evaluateGateAttempt(gateId, cleanIds);
    } else if (mysteryCtrl && typeof mysteryCtrl.solveGate === 'function') {
      res = mysteryCtrl.solveGate(gateId, cleanIds);
    }
    const solved = Boolean(res?.ok ?? res?.solved ?? res?.passed);
    const feedbackTxt =
      res?.conclusion ||
      res?.rebuttal ||
      res?.message ||
      res?.feedback ||
      (solved
        ? '✓ Sợi dây gai đỏ đã căng chặt nối 3 tờ ký họa than củi trên vách Lò Gạch!'
        : 'Ba tờ ký họa chưa khớp mắt xích pháp y hoặc sợi chỉ máu chưa được nhỏ rượu trắng rửa sạch!');
    gateFeedbackMap.set(gateId, { ok: solved, text: feedbackTxt });
    audio.playPaperRustle();
    syncDeductionDrumUnlock();
    updateCompassAndRadar();
    if (isBrickWallOpen()) renderBrickWallModal();
    if (notebookModal && !notebookModal.classList.contains('hidden')) {
      renderNotebook();
    }
    return res || { ok: solved, solved, gateId, message: feedbackTxt };
  }

  function drawBrickWallTwineSvg() {
    if (!brickWallTwineSvg) return;
    const st = getMysteryStateSnapshot();
    const gates = getNormalizedLogicGates();
    const indexMap = new Map();
    CANONICAL_15_CLUES.forEach((c, idx) => indexMap.set(c.id, idx));

    const getPinCoords = (clueId) => {
      if (brickWallCardsGrid) {
        const wrap = brickWallCardsGrid.parentElement;
        const cardEl = brickWallCardsGrid.querySelector(`[data-wall-clue-id="${clueId}"]`);
        if (wrap && cardEl) {
          const wr = wrap.getBoundingClientRect();
          const cr = cardEl.getBoundingClientRect();
          if (wr.width > 20 && wr.height > 20) {
            return {
              x: +(((cr.left + cr.width * 0.5 - wr.left) / wr.width) * 1000).toFixed(1),
              y: +(((cr.top + 10 - wr.top) / wr.height) * 600).toFixed(1),
            };
          }
        }
      }
      const idx = indexMap.get(clueId) ?? 0;
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      return {
        x: +(((col + 0.5) / 3) * 1000).toFixed(1),
        y: +(((row + 0.14) / 5) * 600).toFixed(1),
      };
    };

    const twineColors = [
      { core: '#b82518', fiber: '#f27d52' },
      { core: '#c93822', fiber: '#f69a62' },
      { core: '#a31c14', fiber: '#e86844' },
      { core: '#d44c24', fiber: '#ffb074' },
    ];
    const parts = [];
    gates.forEach((g, gIdx) => {
      const gId = g.id || g.gateId;
      const isTruth = st.solvedGatesSet.has(gId);
      const hypObj = st.gateHypotheses?.[gId] || null;
      if (!isTruth && !hypObj) return;
      const req = isTruth ? g.requiredClues || g.clueIds || [] : hypObj.picks || [];
      if (req.length < 2) return;
      const pal = isTruth
        ? twineColors[gIdx % twineColors.length]
        : { core: '#868276', fiber: '#dfd8c4' };
      const mainDash = isTruth ? '' : 'stroke-dasharray="9 6"';
      for (let i = 0; i < req.length - 1; i++) {
        const a = getPinCoords(req[i]);
        const b = getPinCoords(req[i + 1]);
        const midX = ((a.x + b.x) * 0.5).toFixed(1);
        const sagY = (Math.max(a.y, b.y) + 28 + gIdx * 7).toFixed(1);
        const shadowSagY = (Number(sagY) + 5).toFixed(1);
        parts.push(
          `<path d="M ${a.x} ${(a.y + 3).toFixed(1)} Q ${midX} ${shadowSagY} ${b.x} ${(b.y + 3).toFixed(1)}" fill="none" stroke="rgba(0,0,0,0.62)" stroke-width="5.6" stroke-linecap="round"/>`,
          `<path d="M ${a.x} ${a.y} Q ${midX} ${sagY} ${b.x} ${b.y}" fill="none" stroke="${pal.core}" stroke-width="3.2" ${mainDash} stroke-linecap="round"/>`,
          `<path d="M ${a.x} ${a.y} Q ${midX} ${sagY} ${b.x} ${b.y}" fill="none" stroke="${pal.fiber}" stroke-width="1.35" stroke-dasharray="4 4" stroke-linecap="round"/>`,
          `<circle cx="${a.x}" cy="${a.y}" r="5.2" fill="none" stroke="${pal.core}" stroke-width="2.1"/>`,
          `<circle cx="${a.x}" cy="${a.y}" r="2.6" fill="#3a120a" stroke="${pal.fiber}" stroke-width="0.9"/>`,
          `<circle cx="${b.x}" cy="${b.y}" r="5.2" fill="none" stroke="${pal.core}" stroke-width="2.1"/>`,
          `<circle cx="${b.x}" cy="${b.y}" r="2.6" fill="#3a120a" stroke="${pal.fiber}" stroke-width="0.9"/>`
        );
      }
    });
    brickWallTwineSvg.innerHTML = parts.join('');
  }

  function renderBrickWallModal() {
    if (!brickWallModal) return;
    const st = getMysteryStateSnapshot();
    const surv = st.survival;
    const wallCheck = checkBrickWallDeductionAllowed();
    const gates = getNormalizedLogicGates();

    if (brickWallSobrietyBanner) {
      brickWallSobrietyBanner.classList.toggle('is-golden', wallCheck.allowed);
      brickWallSobrietyBanner.classList.toggle('is-locked', !wallCheck.allowed);
      brickWallSobrietyBanner.textContent = wallCheck.allowed
        ? `✓ Độ Rượu ${Math.round(surv.sobriety)}/100 (VÙNG VÀNG SÁNG TRÍ 26–65) · Tay đầm, trí sáng — có thể ghim giấy than củi & căng dây gai đỏ nối 4 Mắt xích! (⏳ Còn ${surv.hoursRemaining.toFixed(1)}h)`
        : `🔒 KHÓA NỐI DÂY SUY LUẬN: ${wallCheck.reason}`;
    }

    if (btnWallEatChao) {
      btnWallEatChao.disabled = !surv.chaoHanhAvailableToday && surv.isGoldenZone;
      btnWallEatChao.textContent = surv.chaoHanhAvailableToday
        ? '🥣 Ăn Cháo Hành Thị Nở (Về Vùng Vàng 45)'
        : '🥣 Đã ăn Cháo Hành ca này (Ngủ ổ rơm để nấu mẻ mới)';
    }

    const linkedClues = new Set();
    for (const g of gates) {
      const gId = g.id || g.gateId;
      if (st.solvedGatesSet.has(gId)) {
        for (const cid of g.requiredClues || g.clueIds || []) linkedClues.add(cid);
      } else if (st.gateHypotheses?.[gId]?.picks) {
        for (const cid of st.gateHypotheses[gId].picks) linkedClues.add(cid);
      }
    }

    // 1. Render 9-Suspect Charcoal Portrait Strip & Wooden Stamps ([? Nghi vấn] / [✕ Loại trừ] / [☠ Chốt hung thủ])
    if (brickWallSuspectsStrip) {
      const suspects = mysteryCtrl?.getSuspects?.() || [];
      const clearedCnt = suspects.filter((s) => st.suspectStamps?.[s.id] === 'cleared').length;
      const accusedObj = suspects.find((s) => s.id === st.accusedSuspectId);
      brickWallSuspectsStrip.innerHTML = `
        <div class="brick-suspects-head">
          <span><strong>BẢNG 9 NGHI PHẠM LÀNG VŨ ĐẠI</strong> · Đã gạch loại trừ: ${clearedCnt} / 9 · Đang chốt buộc tội: <strong>${
            accusedObj ? accusedObj.name : 'Chưa chỉ mặt'
          }</strong></span>
          <span>Bấm con dấu gỗ dưới mỗi chân dung để đổi: <strong>? Nghi vấn → ✕ Loại trừ → ☠ Chốt hung thủ</strong></span>
        </div>
        <div class="brick-suspects-grid"></div>
      `;
      const sGrid = brickWallSuspectsStrip.querySelector('.brick-suspects-grid');
      for (const susp of suspects) {
        const stamp = st.suspectStamps?.[susp.id] || 'suspect';
        const isBusted = st.bustedNpcIdsSet.has(susp.id);
        const cardEl = document.createElement('div');
        cardEl.className = `suspect-portrait-card ${
          stamp === 'cleared' ? 'is-cleared' : stamp === 'accused' ? 'is-accused' : ''
        }`.trim();
        cardEl.dataset.suspectId = susp.id;
        const portUrl = getSuspectPortraitDataUrl(susp.id);
        const stampLbl =
          stamp === 'cleared'
            ? '✕ ĐÃ LOẠI TRỪ'
            : stamp === 'accused'
              ? '☠ CHỐT HUNG THỦ'
              : '? DIỆN NGHI VẤN';
        cardEl.innerHTML = `
          <div class="suspect-portrait-img-wrap" title="${susp.motive}">
            <img class="suspect-portrait-img" src="${portUrl}" alt="${susp.name}" />
          </div>
          <div class="suspect-portrait-name">${susp.shortName}</div>
          ${isBusted ? '<div class="suspect-busted-tag">✓ Đã bóc mẽ lời khai</div>' : ''}
          <button type="button" class="suspect-stamp-btn" data-stamp-suspect="${susp.id}">${stampLbl}</button>
        `;
        cardEl.querySelector('.suspect-stamp-btn')?.addEventListener('click', () => {
          audio.playPaperRustle();
          mysteryCtrl?.cycleSuspectStamp?.(susp.id);
          renderBrickWallModal();
        });
        sGrid?.appendChild(cardEl);
      }
    }

    // 2. Render 4-Slot Golden Idol Indictment Scroll + Direct Courtyard Confrontation Trigger
    if (brickWallIndictmentBox) {
      const opts = mysteryCtrl?.getIndictmentOptions?.() || {
        culprit: [],
        weapon: [],
        tod: [],
        motive: [],
      };
      const ind = st.indictment || {};
      const mkOpts = (arr, curVal, placeholder) =>
        `<option value="">${placeholder}</option>` +
        (arr || [])
          .map(
            (o) =>
              `<option value="${o.id}" ${curVal === o.id ? 'selected' : ''}>${o.label}</option>`
          )
          .join('');

      brickWallIndictmentBox.innerHTML = `
        <div class="indictment-scroll-title">📜 Bản Cáo Trạng Điền Khuyết (Có Thể Chốt Đúng Hoặc Chốt Liều Kết Tội Sai!)</div>
        <div class="indictment-scroll-sub">Tự lắp ghép 4 mảnh kết luận vụ án. Lưu ý: Nếu chốt sai hung thủ, sai hung khí hoặc mang Dây Đay Xám ra sân Bá Kiến, bạn sẽ dẫn tới <strong>Kết Cục Án Oan</strong> tương ứng!</div>
        <div class="indictment-sentence-grid">
          <div class="indictment-field">
            <label for="indict-sel-culprit">1. Hung thủ thực sự</label>
            <select id="indict-sel-culprit" class="indictment-select" data-indict-slot="culprit">
              ${mkOpts(opts.culprit, ind.culprit, '-- Chọn 1 trong 9 nghi phạm --')}
            </select>
          </div>
          <div class="indictment-field">
            <label for="indict-sel-weapon">2. Hung khí đoạt mạng thật</label>
            <select id="indict-sel-weapon" class="indictment-select" data-indict-slot="weapon">
              ${mkOpts(opts.weapon, ind.weapon, '-- Chọn hung khí / độc dược --')}
            </select>
          </div>
          <div class="indictment-field">
            <label for="indict-sel-tod">3. Thời điểm tử vong thật</label>
            <select id="indict-sel-tod" class="indictment-select" data-indict-slot="tod">
              ${mkOpts(opts.tod, ind.tod, '-- Chọn canh giờ tử vong --')}
            </select>
          </div>
          <div class="indictment-field">
            <label for="indict-sel-motive">4. Động cơ gây án cốt lõi</label>
            <select id="indict-sel-motive" class="indictment-select" data-indict-slot="motive">
              ${mkOpts(opts.motive, ind.motive, '-- Chọn động cơ gây án --')}
            </select>
          </div>
        </div>
        <button type="button" id="btn-indictment-confront" class="indictment-confront-btn" ${
          st.drumUnlocked ? '' : 'disabled'
        }>
          ${
            st.drumUnlocked
              ? `🥁 Cầm Cáo Trạng Ra Sân Bá Kiến Đối Chất Ngay! ${
                  ind.culpritLabel ? `(Buộc tội: ${ind.culpritLabel})` : ''
                }`
              : '🔒 Khóa ít nhất 2 Mắt xích (hoặc đóng dấu Chốt Hung Thủ) để mở Đối Chất'
          }
        </button>
      `;
      brickWallIndictmentBox.querySelectorAll('[data-indict-slot]').forEach((selEl) => {
        selEl.addEventListener('change', () => {
          audio.playPaperRustle();
          mysteryCtrl?.setIndictmentSlot?.(selEl.dataset.indictSlot, selEl.value);
          renderBrickWallModal();
        });
      });
      brickWallIndictmentBox
        .querySelector('#btn-indictment-confront')
        ?.addEventListener('click', () => {
          closeBrickWallModal();
          launchCourtroomOrEarlyEnding();
        });
    }

    const pinnedSet = st.pinnedClueIdsSet;
    const pinnedCanonCount = CANONICAL_15_CLUES.filter(
      (c) => pinnedSet.has(c.id) || discoveredClues.has(c.id)
    ).length;
    if (brickWallPinnedSummary) {
      brickWallPinnedSummary.textContent = `Đã ghim an toàn lên vách lò: ${pinnedCanonCount} / ${CANONICAL_15_CLUES.length} tờ ký họa than củi`;
    }
    if (brickWallGatesSummary) {
      const hypCnt = st.hypothesisGates?.length || 0;
      brickWallGatesSummary.textContent =
        hypCnt > 0
          ? `Dây gai đỏ: ${st.solvedGates.length}/${gates.length} · Dây đay xám (Giả thuyết nghi vấn): ${hypCnt}`
          : `Căng dây gai đỏ: ${st.solvedGates.length} / ${gates.length} Mắt xích`;
    }

    if (brickWallCardsGrid) {
      brickWallCardsGrid.innerHTML = '';
      const washedSilk = st.completedExperimentsSet.has('wash_silk_thread');
      CANONICAL_15_CLUES.forEach((canon, idx) => {
        const rec = lookupClueRecord(canon.id);
        const isPinned = pinnedSet.has(rec.id) || discoveredClues.has(rec.id);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `brick-pin-card ${isPinned ? '' : 'is-unpinned'} ${
          linkedClues.has(rec.id) ? 'is-gate-linked' : ''
        }`.trim();
        card.dataset.wallClueId = rec.id;
        const plateUrl = isPinned
          ? getForensicPlateDataUrl(rec.id, { washedSilk, highRes: false })
          : '';
        card.innerHTML = `
          <span class="brick-pin-tack" aria-hidden="true"></span>
          <div class="brick-sketch-frame">${
            isPinned
              ? `<img class="brick-sketch-img" src="${plateUrl}" alt="Tiêu bản ký họa" loading="eager" />`
              : '<svg viewBox="0 0 120 76"><text x="60" y="42" text-anchor="middle" fill="rgba(218,184,142,0.34)" font-size="11" font-family="serif">Chưa ghim ký họa #' +
                (idx + 1) +
                '</text></svg>'
          }</div>
          <div class="brick-pin-title">${
            isPinned ? rec.title : `Ô gạch trống #${idx + 1} — Chưa thu thập`
          }</div>
          <div class="brick-pin-zone">${rec.zone}</div>
        `;
        if (isPinned) {
          card.addEventListener('click', () => {
            closeBrickWallModal();
            openForensicClueInspector(rec, false, '');
          });
        }
        brickWallCardsGrid.appendChild(card);
      });
    }

    if (brickWallGatesGrid) {
      brickWallGatesGrid.innerHTML = '';
      brickWallGatesGrid.classList.toggle('is-sobriety-locked', !wallCheck.allowed);
      const pinnedOptions = CANONICAL_15_CLUES.filter(
        (c) => pinnedSet.has(c.id) || discoveredClues.has(c.id)
      ).map((c) => lookupClueRecord(c.id));

      for (const g of gates) {
        const gId = g.id || g.gateId;
        const isSolved = st.solvedGatesSet.has(gId);
        const hypObj = !isSolved ? st.gateHypotheses?.[gId] || null : null;
        const isHypothesis = Boolean(hypObj);
        const card = document.createElement('article');
        card.className = `deduction-gate-card ${isSolved ? 'is-solved' : ''} ${
          isHypothesis ? 'is-hypothesis' : ''
        }`.trim();
        card.dataset.gateId = gId;
        const actTag = g.actLabel || g.code || g.act || gId.toUpperCase();
        const gTitle = g.title || g.name || gId;
        const gQuestion = g.question || g.prompt || '';
        const statusBadge = isSolved
          ? '· ✓ DÂY GAI ĐỎ (CHÂN TƯỚNG)'
          : isHypothesis
            ? '· ⚠ DÂY ĐAY XÁM (GIẢ THUYẾT CÓ KẼ HỞ)'
            : '· CHƯA NỐI DÂY';

        card.innerHTML = `
          <div class="deduction-gate-head">
            <div>
              <div class="deduction-gate-act">${actTag} ${statusBadge}</div>
              <h3 class="deduction-gate-title">${gTitle}</h3>
            </div>
          </div>
          <p class="deduction-gate-question">${gQuestion}</p>
        `;

        if (!isSolved) {
          const savedDraft =
            (isHypothesis && hypObj?.picks) || gateDraftSelections.get(gId) || ['', '', ''];
          const slotsRow = document.createElement('div');
          slotsRow.className = 'deduction-slots-row';
          const selects = [];

          for (let sIdx = 0; sIdx < 3; sIdx++) {
            const sel = document.createElement('select');
            sel.className = 'deduction-slot-select';
            sel.disabled = !wallCheck.allowed;
            sel.setAttribute('aria-label', `Ghim tờ ký họa ${sIdx + 1} cho ${gTitle}`);
            const blankOpt = document.createElement('option');
            blankOpt.value = '';
            blankOpt.textContent = `-- Chọn tờ ký họa #${sIdx + 1} --`;
            sel.appendChild(blankOpt);

            for (const optRec of pinnedOptions) {
              const o = document.createElement('option');
              o.value = optRec.id;
              o.textContent = optRec.title;
              if (savedDraft[sIdx] === optRec.id) o.selected = true;
              sel.appendChild(o);
            }
            sel.addEventListener('change', () => {
              const cur = gateDraftSelections.get(gId) || ['', '', ''];
              cur[sIdx] = sel.value;
              gateDraftSelections.set(gId, cur);
            });
            selects.push(sel);
            slotsRow.appendChild(sel);
          }
          card.appendChild(slotsRow);

          const actRow = document.createElement('div');
          actRow.className = 'deduction-gate-actions';
          const verifyBtn = document.createElement('button');
          verifyBtn.type = 'button';
          verifyBtn.className = 'primary-btn';
          verifyBtn.dataset.solveGate = gId;
          verifyBtn.disabled = !wallCheck.allowed;
          verifyBtn.textContent = !wallCheck.allowed
            ? '🔒 Cần Độ Rượu Vùng Vàng (26–65)'
            : isHypothesis
              ? '🧶 Đổi Ký Họa & Buộc Lại Dây Kiểm Chứng'
              : '🧶 Căng Dây Nối 3 Ký Họa (Cho Phép Cả Giả Thuyết Sai)';
          verifyBtn.addEventListener('click', () => {
            const chosen = selects.map((s) => s.value);
            gateDraftSelections.set(gId, chosen);
            attemptSolveLogicGate(gId, chosen, true);
          });
          actRow.appendChild(verifyBtn);
          card.appendChild(actRow);
        }

        const fbRec = gateFeedbackMap.get(gId);
        const solvedConclusion =
          (g.conclusionTitle && g.conclusionText
            ? `${g.conclusionTitle} — ${g.conclusionText}`
            : g.conclusionText || g.conclusion || g.unlockedSummary) ||
          fbRec?.text ||
          '';
        if (isSolved && solvedConclusion) {
          const fbDiv = document.createElement('div');
          fbDiv.className = 'deduction-feedback is-conclusion';
          fbDiv.textContent = solvedConclusion;
          card.appendChild(fbDiv);
        } else if (isHypothesis && hypObj) {
          const fbDiv = document.createElement('div');
          fbDiv.className = 'deduction-feedback is-hypothesis-doubt';
          fbDiv.textContent = `⚠ ${hypObj.speaker}: ${hypObj.doubtText}`;
          card.appendChild(fbDiv);
        } else if (!isSolved && fbRec && fbRec.text) {
          const fbDiv = document.createElement('div');
          fbDiv.className = `deduction-feedback ${fbRec.ok ? 'is-conclusion' : ''}`;
          fbDiv.textContent = fbRec.text;
          card.appendChild(fbDiv);
        }
        brickWallGatesGrid.appendChild(card);
      }

      if (st.solvedGates.length >= 4) {
        const readyBanner = document.createElement('div');
        readyBanner.className = 'deduction-feedback is-conclusion';
        readyBanner.innerHTML =
          '<strong>🔥 ĐÃ KHÉP KÍN 4/4 MẮT XÍCH PHÁ ÁN!</strong> Hãy tiến ra Cổng Tam Quan Dinh Cơ Bá Kiến (hoặc nhấn nút bên dưới khi tới sân gạch) để mở màn Đối Chất 4 Hiệp!';
        brickWallGatesGrid.appendChild(readyBanner);
      }
    }

    drawBrickWallTwineSvg();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (isBrickWallOpen()) drawBrickWallTwineSvg();
      });
    }
  }

  function openBrickWallModal(withCameraGlide = true) {
    if (!brickWallModal) return false;
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    audio.playPaperRustle();
    stashAllToKilnWall();
    if (withCameraGlide && isPlayerInsideKilnSafeHouse()) {
      const gy = registry.getSurfaceElevation(
        KILN_WALL_FOCUS_TARGET.x,
        KILN_WALL_FOCUS_TARGET.z,
        getTerrainElevation(KILN_WALL_FOCUS_TARGET.x, KILN_WALL_FOCUS_TARGET.z)
      );
      _brickWallLookTarget.set(
        KILN_WALL_FOCUS_TARGET.x,
        gy + KILN_WALL_FOCUS_TARGET.yOffset,
        KILN_WALL_FOCUS_TARGET.z
      );
      brickWallGlideRemainSec = 0.34;
    }
    closeInspectorPanel(false);
    hideNpcWhisperImmediate();
    notebookModal?.classList.add('hidden');
    mapModal?.classList.add('hidden');
    startOverlay?.classList.add('hidden');
    renderBrickWallModal();
    brickWallModal.classList.remove('hidden');
    isExploringVillage = false;
    mobileControls?.setVisible?.(false);
    if (controls.isLocked) controls.unlock();
    return true;
  }

  function closeBrickWallModal() {
    if (!brickWallModal || brickWallModal.classList.contains('hidden')) return false;
    brickWallModal.classList.add('hidden');
    brickWallGlideRemainSec = 0;
    if (startOverlay.classList.contains('hidden')) {
      enterFirstPerson();
    }
    return true;
  }

  btnCloseBrickWall?.addEventListener('click', closeBrickWallModal, { signal: sessionSignal });
  btnWallEatChao?.addEventListener('click', () => eatChaoHanhAction(), { signal: sessionSignal });
  btnWallDrinkWine?.addEventListener('click', () => drinkWineAction(true), { signal: sessionSignal });

  function renderNotebook() {
    const st = getMysteryStateSnapshot();
    const surv = st.survival;
    const totalStory = getTotalStoryClues();
    const foundCount = getFoundStoryClueCount();
    const gates = getNormalizedLogicGates();

    if (tabBtnEvidence) {
      tabBtnEvidence.textContent = `Vạt Áo & Ký Ức (${foundCount} / ${totalStory})`;
    }
    if (tabBtnDeduction) {
      tabBtnDeduction.textContent = `4 Mắt Xích Tường Lò Gạch (${st.solvedGates.length} / ${gates.length})`;
    }

    if (notebookStatusBar) {
      notebookStatusBar.innerHTML = '';
      const addBadge = (text, cls = '') => {
        const span = document.createElement('span');
        span.className = `mystery-badge ${cls}`.trim();
        span.textContent = text;
        notebookStatusBar.appendChild(span);
      };
      addBadge(
        `⏳ Còn ${surv.hoursRemaining.toFixed(1)}h · Đêm ${surv.dayNumber} (${surv.watchName})`,
        surv.hoursRemaining <= 16 ? 'is-warn' : 'is-unlocked'
      );
      addBadge(
        `🍶 Độ Rượu: ${Math.round(surv.sobriety)} (${getSobrietyZoneShortLabel(surv.sobrietyZone)})`,
        surv.isGoldenZone ? 'is-unlocked' : 'is-warn'
      );
      addBadge(
        `⚠️ Tang vật giấu vạt áo: ${st.carriedTangibles.length} · Đã ghim Tường Lò Gạch: ${st.pinnedClueIds.length}`,
        st.carriedTangibles.length > 0 ? 'is-warn' : 'is-unlocked'
      );
      addBadge(
        st.hasBrassKey ? '🗝️ Đã có Chìa Khóa Đồng' : '🔒 Chưa có Chìa Khóa Đồng',
        st.hasBrassKey ? 'is-unlocked' : ''
      );

      if (surv.inventory.wineSips > 0) {
        const wineBtn = document.createElement('button');
        wineBtn.type = 'button';
        wineBtn.className = 'forensic-exp-btn';
        wineBtn.textContent = `🍶 Nhấp Rượu [1] (Còn ${surv.inventory.wineSips})`;
        wineBtn.addEventListener('click', () => drinkWineAction(false));
        notebookStatusBar.appendChild(wineBtn);
      }

      if (isPlayerInsideKilnSafeHouse()) {
        const wallBtn = document.createElement('button');
        wallBtn.type = 'button';
        wallBtn.className = 'forensic-exp-btn';
        wallBtn.textContent = '🧱 Mở Bức Tường Phá Án Lò Gạch & Ghim Tang Vật';
        wallBtn.addEventListener('click', () => openBrickWallModal(true));
        notebookStatusBar.appendChild(wallBtn);
      }

      if (st.hasOriginalLedger && st.solvedGates.length >= 4) {
        const pactBtn = document.createElement('button');
        pactBtn.type = 'button';
        pactBtn.className = 'forensic-exp-btn is-secret-pact';
        pactBtn.textContent = '🛶 Dùng Sổ Nợ Gốc Tống Tiền Ngược (Kết Cục Ẩn)';
        pactBtn.addEventListener('click', () => {
          notebookModal?.classList.add('hidden');
          handleTrialFinaleChoice('blackmail_bargain');
        });
        notebookStatusBar.appendChild(pactBtn);
      }
    }

    if (notebookList) {
      notebookList.innerHTML = '';
      const reminder = document.createElement('div');
      reminder.className = 'vat-ao-reminder-banner';
      reminder.textContent =
        st.carriedTangibles.length > 0
          ? `⚠️ BẠN ĐANG GIẤU ${st.carriedTangibles.length} TANG VẬT CẦM TAY TRONG VẠT ÁO! Nếu bị Tuần Đinh quật gậy bắt giữ lúc này, chúng sẽ bị tịch thu mất (trừ 6 Giờ). Hãy luồn qua bụi chuối về căn cứ Lò Gạch Cũ nhấn [E] ghim ngay lên Bức Tường Gạch!`
          : '🧱 Mẹo sinh tồn 72h: Các quan sát hiện trường được Chí ghi nhớ tạm trong đầu, còn tang vật trộm cầm tay phải đem về căn cứ Lò Gạch Cũ ghim giấy than củi lên Bức Tường Gạch để nối dây suy luận 4 Mắt xích!';
      notebookList.appendChild(reminder);

      const allClueEntries = [];
      const seenIds = new Set();
      for (const canon of CANONICAL_15_CLUES) {
        seenIds.add(canon.id);
        allClueEntries.push(lookupClueRecord(canon.id));
      }
      for (const c of registry.clues) {
        if (isNonStoryLocalEntry(c) || seenIds.has(c.id)) continue;
        seenIds.add(c.id);
        allClueEntries.push(lookupClueRecord(c.id));
      }

      const zoneGroups = new Map();
      allClueEntries.forEach((rec, idx) => {
        const zKey = rec.zone || 'Khu vực khảo sát Làng Vũ Đại';
        if (!zoneGroups.has(zKey)) zoneGroups.set(zKey, []);
        zoneGroups.get(zKey).push({ rec, globalIdx: idx + 1 });
      });

      for (const [zoneTitle, items] of zoneGroups.entries()) {
        const foundInZone = items.filter((it) => discoveredClues.has(it.rec.id)).length;
        const sec = document.createElement('section');
        sec.className = 'notebook-zone-group';
        sec.innerHTML = `
          <div class="notebook-zone-header">
            <div class="notebook-zone-title">${zoneTitle}</div>
            <div class="notebook-zone-count">${foundInZone} / ${items.length} manh mối</div>
          </div>
        `;
        const grid = document.createElement('div');
        grid.className = 'notebook-zone-clues';

        for (const { rec, globalIdx } of items) {
          const found = discoveredClues.has(rec.id) || st.pinnedClueIdsSet.has(rec.id);
          const art = document.createElement('article');
          art.className = `clue-entry ${found ? 'is-clickable' : 'undiscovered'}`;
          let chipsHtml = '';
          if (found) {
            const chips = [];
            if (st.pinnedClueIdsSet.has(rec.id)) {
              chips.push(`<span class="clue-chip is-pinned-safe">🧱 Đã ghim Tường Lò Gạch</span>`);
            } else if (st.carriedTangiblesSet.has(rec.id) || rec.isStolenTangible) {
              chips.push(
                `<span class="clue-chip is-carried-risk">⚠️ Giấu trong vạt áo (Chưa ghim)</span>`
              );
            } else {
              chips.push(`<span class="clue-chip">🧠 Trí nhớ tạm (Chờ phác than)</span>`);
            }
            for (const exp of Object.values(EXPERIMENT_UI_CATALOG)) {
              if (exp.clueId === rec.id) {
                const done = st.completedExperimentsSet.has(exp.id);
                chips.push(
                  `<span class="clue-chip ${done ? 'is-exp' : ''}">${
                    done ? exp.doneLabel : `Có thí nghiệm: ${exp.buttonLabel}`
                  }</span>`
                );
              }
            }
            chipsHtml = `<div class="clue-entry-meta">${chips.join('')}</div>`;
          }
          const plateHtml = found
            ? `<div class="clue-entry-plate-wrap"><img class="clue-entry-plate-img" src="${getForensicPlateDataUrl(
                rec.id,
                {
                  washedSilk: st.completedExperimentsSet.has('wash_silk_thread'),
                  highRes: false,
                }
              )}" alt="Tiêu bản ký họa" loading="lazy" /></div>`
            : '';
          art.innerHTML = `
            ${plateHtml}
            <h4>${found ? rec.title : `Manh mối #${globalIdx} — Chưa phát hiện`}</h4>
            <p>${
              found
                ? rec.body
                : rec.isMicro
                  ? 'Chi tiết vi mô: cần khêu Đèn Dầu nấc Sáng Rực [F] và giữ Độ Rượu đầm tay (>= 26) để soi rõ.'
                  : 'Khảo sát hiện trường khu vực này hoặc thẩm vấn nhân chứng để thu thập.'
            }</p>
            ${chipsHtml}
          `;
          if (found) {
            art.addEventListener('click', () => {
              notebookModal?.classList.add('hidden');
              if (startOverlay.classList.contains('hidden')) {
                isExploringVillage = true;
                hud.classList.remove('hidden');
                mobileControls?.setVisible?.(true);
              }
              openForensicClueInspector(rec, false, '');
            });
          }
          grid.appendChild(art);
        }
        sec.appendChild(grid);
        notebookList.appendChild(sec);
      }

      const witnessSec = document.createElement('section');
      witnessSec.className = 'notebook-witness-section';
      witnessSec.innerHTML = `<div class="notebook-zone-title">Lời Khai Nhân Chứng Đã Ghi Nhớ (${witnessNotesMap.size} / 13)</div>`;
      if (witnessNotesMap.size === 0) {
        const emptyP = document.createElement('p');
        emptyP.className = 'modal-hint';
        emptyP.textContent =
          'Chưa hỏi chuyện nhân chứng nào. Hãy gặp Thị Nở, Ông Giáo, Thầy Lang Ký (khi Nghi Ngờ < 60%), Tự Lãng (Miếu Cổ) và Đội Tảo (Xóm Bắc).';
        witnessSec.appendChild(emptyP);
      } else {
        const wGrid = document.createElement('div');
        wGrid.className = 'notebook-witness-grid';
        for (const note of witnessNotesMap.values()) {
          const wCard = document.createElement('div');
          wCard.className = 'witness-note-card';
          wCard.innerHTML = `
            <div class="witness-note-name">${note.speaker} · <span style="font-weight:400;font-size:0.75rem;color:var(--text-muted)">${note.role}</span></div>
            <div class="witness-note-line">“${note.line}”</div>
          `;
          wGrid.appendChild(wCard);
        }
        witnessSec.appendChild(wGrid);
      }
      notebookList.appendChild(witnessSec);
    }

    if (notebookDeductionBoard) {
      notebookDeductionBoard.innerHTML = '';
      const wallNotice = document.createElement('div');
      wallNotice.className = 'vat-ao-reminder-banner';
      wallNotice.innerHTML = isPlayerInsideKilnSafeHouse()
        ? '🧱 Bạn đang ở trong căn cứ <strong>Lò Gạch Cũ</strong>! Hãy nhấn nút <strong>"Mở Bức Tường Phá Án Lò Gạch"</strong> phía trên (hoặc nhấn <code>[E]</code> trực tiếp vào vách gạch) để ghim ký họa than củi và căng dây gai đỏ!'
        : '🧱 <strong>BẢN NHÁP TRÍ NHỚ NGOÀI HIỆN TRƯỜNG:</strong> Muốn ghim giấy than củi và căng dây gai đỏ giải khóa 4 Mắt xích, hãy quay về căn cứ <strong>Lò Gạch Cũ (-61.6, -7.3)</strong> nhấn <code>[E]</code> vào <strong>Bức Tường Phá Án Lò Gạch</strong> khi Độ Rượu nằm trong <strong>Vùng Vàng (26–65)</strong>!';
      notebookDeductionBoard.appendChild(wallNotice);

      for (const g of gates) {
        const gId = g.id || g.gateId;
        const isSolved = st.solvedGatesSet.has(gId);
        const card = document.createElement('article');
        card.className = `deduction-gate-card ${isSolved ? 'is-solved' : ''}`;
        const actTag = g.actLabel || g.code || gId.toUpperCase();
        const gTitle = g.title || g.name || gId;
        const gQuestion = g.question || g.prompt || '';
        const solvedConclusion =
          (g.conclusionTitle && g.conclusionText
            ? `${g.conclusionTitle} — ${g.conclusionText}`
            : g.conclusionText || g.conclusion || g.unlockedSummary) || '';

        card.innerHTML = `
          <div class="deduction-gate-head">
            <div>
              <div class="deduction-gate-act">${actTag} ${
                isSolved ? '· ✓ ĐÃ CĂNG DÂY TRÊN TƯỜNG LÒ GẠCH' : '· CHỜ GHIM TẠI TƯỜNG LÒ GẠCH'
              }</div>
              <h3 class="deduction-gate-title">${gTitle}</h3>
            </div>
          </div>
          <p class="deduction-gate-question">${gQuestion}</p>
          ${
            isSolved && solvedConclusion
              ? `<div class="deduction-feedback is-conclusion">${solvedConclusion}</div>`
              : ''
          }
        `;
        notebookDeductionBoard.appendChild(card);
      }
    }

    setNotebookActiveTab(activeNotebookTab);
  }

  function showSimpleInspector(tag, title, body, lockMessage = '') {
    hideNpcWhisperImmediate();
    dismissMoAlarmBannerImmediate();
    hideInteractPromptImmediate();
    inspectorOpenedAtPos.set(camera.position.x, camera.position.y, camera.position.z);
    activeInspectorClueId = null;
    activeInspectorClueRef = null;
    activeInspectorTabCount = 0;
    inspectorTag.textContent = tag;
    inspectorTitle.textContent = title;
    inspectorBody.textContent = body;
    inspectorSpecimenFrame?.classList.add('hidden');
    inspectorSpecimenFrame?.classList.remove('is-zoomed', 'is-washed-silk');
    inspectorPanel?.classList.remove('has-specimen', 'is-specimen-zoomed');
    inspectorTabsEl?.classList.add('hidden');
    if (inspectorTabsEl) inspectorTabsEl.innerHTML = '';
    if (inspectorLockNotice) {
      if (lockMessage) {
        inspectorLockNotice.textContent = lockMessage;
        inspectorLockNotice.classList.remove('hidden');
      } else {
        inspectorLockNotice.classList.add('hidden');
      }
    }
    inspectorActionsEl?.classList.add('hidden');
    if (inspectorActionsEl) inspectorActionsEl.innerHTML = '';
    inspectorCheckpointToast?.classList.add('hidden');
    if (inspectorFooterEl) {
      inspectorFooterEl.innerHTML =
        'Nhấn <kbd>Q</kbd> / <kbd>Esc</kbd> hoặc click ra ngoài để đóng · <kbd>1</kbd> nhấp rượu · <kbd>F</kbd> đèn dầu';
    }
    hud?.classList.add('is-inspector-open');
    inspectorPanel.classList.remove('hidden');
    releasePointerLockForInspector();
  }

  function showInspector(tag, title, body) {
    showSimpleInspector(tag, title, body, '');
  }

  function openForensicClueInspector(clueObj, keepCurrentTab = false, checkpointSavedLabel = '') {
    hideNpcWhisperImmediate();
    dismissMoAlarmBannerImmediate();
    hideInteractPromptImmediate();
    inspectorOpenedAtPos.set(camera.position.x, camera.position.y, camera.position.z);
    const clueId = clueObj.id;
    const rec = lookupClueRecord(clueId);
    const tabs = getClueForensicTabs(clueId, clueObj.body || rec.body);
    if (!keepCurrentTab || activeInspectorClueId !== clueId) {
      activeInspectorTabIdx = 0;
    }
    activeInspectorClueId = clueId;
    activeInspectorClueRef = clueObj;
    activeInspectorTabCount = tabs.length;

    inspectorTag.textContent = `${
      isStandaloneStaticMode ? 'HỒ SƠ PHÁP Y HIỆN TRƯỜNG' : 'HỒ SƠ PHÁP Y HIỆN TRƯỜNG (C# MVC)'
    } · ${rec.zone.toUpperCase()}`;
    inspectorTitle.textContent = clueObj.title || rec.title;
    inspectorLockNotice?.classList.add('hidden');

    const stForPlate = getMysteryStateSnapshot();
    const washedSilk = stForPlate.completedExperimentsSet.has('wash_silk_thread');
    if (inspectorSpecimenFrame && inspectorSpecimenImg) {
      if (!keepCurrentTab) {
        inspectorSpecimenFrame.classList.remove('is-zoomed');
        inspectorPanel?.classList.remove('is-specimen-zoomed');
      }
      inspectorSpecimenImg.src = getForensicPlateDataUrl(clueId, {
        washedSilk,
        highRes: true,
      });
      const isRevealedSilk = clueId === 'clue-chi-to-hoa-hien' && washedSilk;
      inspectorSpecimenFrame.classList.toggle('is-washed-silk', isRevealedSilk);
      if (inspectorSpecimenCaption) {
        inspectorSpecimenCaption.textContent = isRevealedSilk
          ? '✓ Đã rửa rượu lộ tơ Hoa Hiên · Click phóng to'
          : '🔍 Ký họa 1938 · Click phóng cận cảnh';
      }
      inspectorSpecimenFrame.classList.remove('hidden');
      inspectorPanel?.classList.add('has-specimen');
    }

    if (inspectorTabsEl && tabs.length > 1) {
      inspectorTabsEl.innerHTML = '';
      tabs.forEach((tb, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `inspector-tab-btn ${idx === activeInspectorTabIdx ? 'is-active' : ''}`;
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', idx === activeInspectorTabIdx ? 'true' : 'false');
        b.textContent = tb.label;
        b.addEventListener('click', () => {
          activeInspectorTabIdx = idx;
          openForensicClueInspector(clueObj, true, '');
        });
        inspectorTabsEl.appendChild(b);
      });
      inspectorTabsEl.classList.remove('hidden');
    } else if (inspectorTabsEl) {
      inspectorTabsEl.classList.add('hidden');
      inspectorTabsEl.innerHTML = '';
    }

    const activeTab = tabs[Math.min(activeInspectorTabIdx, tabs.length - 1)] || {
      body: clueObj.body || rec.body,
    };
    inspectorBody.textContent = activeTab.body;

    if (inspectorActionsEl) {
      inspectorActionsEl.innerHTML = '';
      const st = getMysteryStateSnapshot();
      const relevantExps = [];

      for (const exp of Object.values(EXPERIMENT_UI_CATALOG)) {
        if (exp.clueId === clueId) {
          relevantExps.push(exp);
        }
      }

      for (const exp of relevantExps) {
        const isDone = st.completedExperimentsSet.has(exp.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `forensic-exp-btn ${isDone ? 'is-done' : ''}`;
        btn.dataset.experimentId = exp.id;
        btn.disabled = isDone;
        btn.textContent = isDone ? exp.doneLabel : `🔬 ${exp.buttonLabel}`;
        if (!isDone) {
          btn.addEventListener('click', () => {
            activeInspectorTabIdx = Math.min(1, tabs.length - 1);
            executeMysteryExperiment(exp.id);
          });
        }
        inspectorActionsEl.appendChild(btn);
      }

      if (rec.isStolenTangible && !st.pinnedClueIdsSet.has(clueId) && isPlayerInsideKilnSafeHouse()) {
        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = 'forensic-exp-btn';
        pinBtn.textContent = '🧱 Ghim Ngay Tang Vật Lên Bức Tường Gạch Lò Gạch';
        pinBtn.addEventListener('click', () => openBrickWallModal(true));
        inspectorActionsEl.appendChild(pinBtn);
      }

      const canOfferSecretPact =
        st.hasOriginalLedger &&
        st.solvedGates.length >= 4 &&
        clueId === 'clue-ao-lua-so-no-buong';
      if (canOfferSecretPact) {
        const pactBtn = document.createElement('button');
        pactBtn.type = 'button';
        pactBtn.className = 'forensic-exp-btn is-secret-pact';
        pactBtn.textContent = '🛶 Dùng Sổ Nợ Gốc Tống Tiền Đưa Thị Nở Trốn Đi (Kết Cục Ẩn)';
        pactBtn.addEventListener('click', () => {
          closeInspectorPanel(false);
          handleTrialFinaleChoice('blackmail_bargain');
        });
        inspectorActionsEl.appendChild(pactBtn);
      }

      inspectorActionsEl.classList.toggle('hidden', inspectorActionsEl.children.length === 0);
    }

    if (inspectorCheckpointToast) {
      if (checkpointSavedLabel) {
        inspectorCheckpointToast.textContent = checkpointSavedLabel;
        inspectorCheckpointToast.classList.remove('hidden');
      } else if (rec.isStolenTangible && !getMysteryStateSnapshot().pinnedClueIdsSet.has(clueId)) {
        inspectorCheckpointToast.textContent =
          '⚠️ Đã giấu tang vật vào vạt áo! Hãy chạy về Lò Gạch Cũ ghim lên Tường Gạch kẻo bị Tuần Đinh tịch thu!';
        inspectorCheckpointToast.classList.remove('hidden');
      } else {
        inspectorCheckpointToast.classList.add('hidden');
      }
    }

    if (inspectorFooterEl) {
      inspectorFooterEl.innerHTML =
        tabs.length > 1
          ? 'Click chuột hoặc <kbd>←</kbd><kbd>→</kbd> chuyển mục · <kbd>Q</kbd> / <kbd>Esc</kbd> đóng · <kbd>1</kbd> rượu · <kbd>F</kbd> đèn · <kbd>Tab</kbd> Vạt Áo'
          : defaultInspectorFooterHtml ||
            'Nhấn <kbd>Q</kbd> / <kbd>Esc</kbd> đóng · <kbd>1</kbd> rượu · <kbd>F</kbd> đèn · <kbd>Tab</kbd> Vạt Áo';
    }
    hud?.classList.add('is-inspector-open');
    inspectorPanel.classList.remove('hidden');
    releasePointerLockForInspector();
  }

  function openKilnSafeHouseInspector(mode = 'straw_bed') {
    const st = getMysteryStateSnapshot();
    const surv = st.survival;
    if (mode === 'chao_hanh') {
      showSimpleInspector(
        'CĂN CỨ LÒ GẠCH CŨ · HƠI ẤM THỊ NỞ',
        'Nồi Cháo Hành Nóng Hổi Bên Bếp Tro Lò Gạch',
        'Giữa đáy lò gạch ẩm lạnh sương đêm, nồi đất cháo hành Thị Nở mang sang vẫn còn bốc khói thơm nồng mùi hành hoa. Húp một bát cháo nóng sẽ hồi phục 100% Thể Lực và kéo Độ Rượu của Chí Phèo về đúng 45 (Tâm Vùng Vàng Sáng Trí 26–65) để căng dây phá án.'
      );
    } else {
      showSimpleInspector(
        `CĂN CỨ LÒ GẠCH CŨ · QUỸ THỜI GIAN CÒN ${surv.hoursRemaining.toFixed(1)} GIỜ`,
        'Ổ Rơm Nghỉ Đêm & Giao Việc Bí Mật Cho Thị Nở',
        'Trước khi ngả lưng ngủ qua 6 tiếng trên ổ rơm (hồi đầy Thể Lực, nấu mẻ Cháo Hành mới & tự động ghim mọi tang vật trong vạt áo lên Tường Gạch), bạn có thể dặn Thị Nở đi làm giúp 1 việc mà đám tuần đinh không mảy may nghi ngờ.'
      );
    }
    if (!inspectorActionsEl) return;
    inspectorActionsEl.innerHTML = '';

    const chaoBtn = document.createElement('button');
    chaoBtn.type = 'button';
    chaoBtn.className = 'forensic-exp-btn';
    chaoBtn.textContent = '🥣 Húp Bát Cháo Hành (100% Thể Lực · Rượu Về Vùng Vàng 45)';
    chaoBtn.addEventListener('click', () => eatChaoHanhAction());
    inspectorActionsEl.appendChild(chaoBtn);

    const taskBaitBtn = document.createElement('button');
    taskBaitBtn.type = 'button';
    taskBaitBtn.className = `forensic-exp-btn ${surv.thiNoTaskToday === 'fetch_dog_bait' ? 'is-done' : ''}`;
    taskBaitBtn.textContent =
      surv.thiNoTaskToday === 'fetch_dog_bait'
        ? '✓ Đã dặn Thị Nở vét Cơm Nguội (+3 khi ngủ dậy)'
        : '🍙 Nhờ Thị Nở mang Cơm Nguội & Xương dụ chó (+3 khi ngủ dậy)';
    taskBaitBtn.addEventListener('click', () => {
      assignThiNoTaskAction('fetch_dog_bait');
      openKilnSafeHouseInspector(mode);
    });
    inspectorActionsEl.appendChild(taskBaitBtn);

    const taskAshBtn = document.createElement('button');
    taskAshBtn.type = 'button';
    taskAshBtn.className = `forensic-exp-btn ${surv.thiNoTaskToday === 'scout_kitchen_ash' ? 'is-done' : ''}`;
    taskAshBtn.textContent =
      surv.thiNoTaskToday === 'scout_kitchen_ash'
        ? '✓ Đã dặn Thị Nở bới tro bếp sau nhà Bá Kiến'
        : '🔥 Nhờ Thị Nở mò đống tro bếp sau nhà Bá Kiến tìm vật lạ';
    taskAshBtn.addEventListener('click', () => {
      assignThiNoTaskAction('scout_kitchen_ash');
      openKilnSafeHouseInspector(mode);
    });
    inspectorActionsEl.appendChild(taskAshBtn);

    const sleepBtn = document.createElement('button');
    sleepBtn.type = 'button';
    sleepBtn.className = 'forensic-exp-btn';
    sleepBtn.textContent = '🛏️ Ngủ Trên Ổ Rơm (+6 Giờ · Hồi sức & nhận đồ Thị Nở)';
    sleepBtn.addEventListener('click', () => restAtKilnAction(6));
    inspectorActionsEl.appendChild(sleepBtn);

    const wallBtn = document.createElement('button');
    wallBtn.type = 'button';
    wallBtn.className = 'forensic-exp-btn';
    wallBtn.textContent = '🧱 Mở Bức Tường Gạch Ký Họa Than Củi';
    wallBtn.addEventListener('click', () => openBrickWallModal(true));
    inspectorActionsEl.appendChild(wallBtn);

    inspectorActionsEl.classList.remove('hidden');
  }

  function openWitnessInspector(npcObj, speaker, role, line) {
    const npcId = String(npcObj?.id || '').replace(/^eco:/, '');
    const st = getMysteryStateSnapshot();
    const surv = st.survival;
    const suspectMeta = mysteryCtrl?.getSuspectById?.(npcId) || null;
    const alreadyBusted = st.bustedNpcIdsSet.has(npcId);
    let lockMsg = '';
    let bodyLine = line;

    if (npcId === 'npc-lang-ky' && surv.suspicion >= 60) {
      lockMsg = `⚠️ Độ Nghi Ngờ quá cao (${Math.round(surv.suspicion)}% >= 60%) — Thầy Lang Ký sợ vạ lây nhà Bá Kiến nên khép chặt cửa hiệu thuốc, từ chối cho xem đơn thuốc gốc!`;
      bodyLine =
        'Ấy chết, bác Chí đi ngay cho! Khắp chợ đang đồn ầm bác bị tuần đinh truy lùng chuyện cậu Lý Cường, tôi làm nghề bốc thuốc hiền lành không dám dây vào đâu!';
    } else if (suspectMeta) {
      bodyLine = alreadyBusted
        ? `${suspectMeta.bustedConfession}`
        : `${line}\n\n🤥 Lời khai có dấu hiệu che giấu: ${suspectMeta.lieStatement}`;
    }

    showSimpleInspector(
      suspectMeta
        ? `NGHI PHẠM #${suspectMeta.order}/9 · ${String(role || 'LÀNG VŨ ĐẠI').toUpperCase()}`
        : `LỜI KỂ NHÂN CHỨNG · ${String(role || 'LÀNG VŨ ĐẠI').toUpperCase()}`,
      speaker || 'Người dân Vũ Đại',
      bodyLine,
      lockMsg
    );

    if (!inspectorActionsEl) return;
    inspectorActionsEl.innerHTML = '';

    // Present Evidence ("Rút Tang Vật Bóc Mẽ Nói Dối") for all 9 Suspects!
    if (suspectMeta && !alreadyBusted && !(npcId === 'npc-lang-ky' && surv.suspicion >= 60)) {
      const togglePresentBtn = document.createElement('button');
      togglePresentBtn.type = 'button';
      togglePresentBtn.id = 'btn-open-present-evidence';
      togglePresentBtn.className = 'forensic-exp-btn';
      togglePresentBtn.textContent = `📜 Rút Tang Vật Bóc Mẽ Lời Nói Dối Của ${suspectMeta.shortName}...`;

      const drawer = document.createElement('div');
      drawer.id = 'present-evidence-drawer';
      drawer.className = 'present-evidence-drawer hidden';

      const availIds = st.discoveredClueIds;
      if (availIds.length === 0) {
        drawer.innerHTML =
          '<div style="font-size:0.77rem;color:#e8cfa2;">Bạn chưa thu thập tờ ký họa / tang vật nào trong Vạt Áo để đưa ra bóc mẽ!</div>';
      } else {
        const optsHtml = availIds
          .map((cid) => {
            const rec = lookupClueRecord(cid);
            return `<option value="${cid}">${rec.title}</option>`;
          })
          .join('');
        drawer.innerHTML = `
          <div class="present-evidence-row">
            <select id="sel-present-evidence-clue" class="present-evidence-select" aria-label="Chọn tang vật bóc mẽ">
              ${optsHtml}
            </select>
            <button type="button" id="btn-confirm-present-evidence" class="primary-btn">
              ⚡ Dí Tang Vật Bóc Mẽ!
            </button>
          </div>
        `;
        drawer.querySelector('#btn-confirm-present-evidence')?.addEventListener('click', () => {
          const chosenClue = drawer.querySelector('#sel-present-evidence-clue')?.value || '';
          audio.unlockFromGesture?.();
          audio.ensureStarted();
          audio.playPaperRustle();
          const bustRes = mysteryCtrl?.presentEvidenceToNpc?.(npcId, chosenClue);
          syncClueProgressUi();
          syncStealthHudDirty();
          updateCompassAndRadar();
          if (bustRes?.trueGameOver) {
            applyAndPlaySoftFail('suspicion_max');
            return;
          }
          if (bustRes?.busted) {
            npcObj?.onTalk?.();
            if (inspectorBody) {
              inspectorBody.textContent = bustRes.message;
            }
            if (inspectorCheckpointToast) {
              inspectorCheckpointToast.textContent = bustRes.autoCleared
                ? `✓ ĐÃ BÓC MẼ LỜI NÓI DỐI! (-4% Nghi Ngờ · Đã đóng dấu [✕ Loại trừ ${suspectMeta.shortName}] trên Tường Lò Gạch!)`
                : `✓ ĐÃ ĐÁNH TRÚNG TỬ HUYỆT CỦA ${suspectMeta.name.toUpperCase()}! (-4% Nghi Ngờ)`;
              inspectorCheckpointToast.classList.remove('hidden');
            }
            togglePresentBtn.remove();
            drawer.remove();
            inspectorActionsEl.classList.toggle('hidden', inspectorActionsEl.children.length === 0);
          } else if (inspectorCheckpointToast) {
            inspectorCheckpointToast.textContent =
              bustRes?.message || 'Tang vật không ăn nhập — bị chửi đuổi (+12% Nghi Ngờ)!';
            inspectorCheckpointToast.classList.remove('hidden');
          }
        });
      }

      togglePresentBtn.addEventListener('click', () => {
        audio.playPaperRustle();
        drawer.classList.toggle('hidden');
      });
      inspectorActionsEl.appendChild(togglePresentBtn);
      inspectorActionsEl.appendChild(drawer);
    }

    if (npcId === 'npc-lang-ky' && surv.suspicion < 60 && !discoveredClues.has('clue-don-thuoc-lang-ky')) {
      const rxBtn = document.createElement('button');
      rxBtn.type = 'button';
      rxBtn.className = 'forensic-exp-btn';
      rxBtn.textContent = '📜 Đối chiếu Sổ Đơn Thuốc Bổ Thận Gốc của Lý Cường';
      rxBtn.addEventListener('click', () => {
        discoveredClues.add('clue-don-thuoc-lang-ky');
        mysteryCtrl?.discoverClue?.('clue-don-thuoc-lang-ky', getCurrentPlayerWakePose());
        syncClueProgressUi();
        updateCompassAndRadar();
        openForensicClueInspector(lookupClueRecord('clue-don-thuoc-lang-ky'), false, '');
      });
      inspectorActionsEl.appendChild(rxBtn);
    }

    if (npcId === 'npc-tu-lang') {
      const sipBtn = document.createElement('button');
      sipBtn.type = 'button';
      sipBtn.className = 'forensic-exp-btn';
      sipBtn.textContent = '🍶 Xin Tự Lãng nhấp ké một ngụm rượu đầm tay (+24 Độ Rượu)';
      sipBtn.addEventListener('click', () => drinkWineAction(true));
      inspectorActionsEl.appendChild(sipBtn);

      if (surv.inventory.silverCoins > 0 || surv.inventory.wineSips > 0) {
        const bribeBtn = document.createElement('button');
        bribeBtn.type = 'button';
        bribeBtn.className = 'forensic-exp-btn';
        bribeBtn.textContent = '🪙 Chuốc rượu / Đút 1 hào bạc hỏi người thuê truyền lời nhắn ma';
        bribeBtn.addEventListener('click', () => {
          audio.playPaperRustle();
          if (typeof mysteryCtrl?.bribeWitness === 'function') {
            mysteryCtrl.bribeWitness('npc-tu-lang');
          } else if (localSurvivalFallback.silverCoins > 0) {
            localSurvivalFallback.silverCoins--;
          } else if (localSurvivalFallback.wineSips > 0) {
            localSurvivalFallback.wineSips--;
          }
          discoveredClues.add('clue-dong-bac-tu-lang');
          mysteryCtrl?.discoverClue?.('clue-dong-bac-tu-lang', getCurrentPlayerWakePose());
          syncClueProgressUi();
          syncStealthHudDirty();
          openForensicClueInspector(lookupClueRecord('clue-dong-bac-tu-lang'), false, '');
        });
        inspectorActionsEl.appendChild(bribeBtn);
      }

      const extortBtn = document.createElement('button');
      extortBtn.type = 'button';
      extortBtn.className = 'forensic-exp-btn';
      extortBtn.textContent =
        '🔪 Chửi đổng & Ăn vạ ép Tự Lãng khai (+2 Hào bạc, +1 Rượu · -22 Thể Lực, +18 Nghi Ngờ)';
      extortBtn.addEventListener('click', () =>
        executeSlashFaceExtort('npc-tu-lang', { playCutscene: true })
      );
      inspectorActionsEl.appendChild(extortBtn);
    }

    if (npcId === 'npc-doi-tao') {
      const extortBtn = document.createElement('button');
      extortBtn.type = 'button';
      extortBtn.className = 'forensic-exp-btn';
      extortBtn.textContent =
        '🔪 Rạch mặt ăn vạ trấn lột Đội Tảo (+2 Hào bạc, +1 Bầu rượu · -22 Thể Lực, +18 Nghi Ngờ)';
      extortBtn.addEventListener('click', () =>
        executeSlashFaceExtort('npc-doi-tao', { playCutscene: true })
      );
      inspectorActionsEl.appendChild(extortBtn);
    }

    if (npcId === 'npc-thi-no' && isPlayerInsideKilnSafeHouse()) {
      const safeBtn = document.createElement('button');
      safeBtn.type = 'button';
      safeBtn.className = 'forensic-exp-btn';
      safeBtn.textContent = '🥣 Húp Cháo Hành & Nhờ Thị Nở Đi Dò La';
      safeBtn.addEventListener('click', () => openKilnSafeHouseInspector('chao_hanh'));
      inspectorActionsEl.appendChild(safeBtn);
    }

    if (npcId === 'npc-ba-kien' && st.drumUnlocked) {
      const confrontBtn = document.createElement('button');
      confrontBtn.type = 'button';
      confrontBtn.className = 'forensic-exp-btn';
      const accObj = st.accusedSuspectId ? mysteryCtrl?.getSuspectById?.(st.accusedSuspectId) : null;
      confrontBtn.textContent = accObj
        ? `🔥 Đánh Trống Đối Chất Cụ Bá — Chỉ Mặt Buộc Tội ${accObj.name}!`
        : '🔥 Vạch Mặt Hung Thủ — Mở Đối Chất Ngay Tại Sân Bá Kiến!';
      confrontBtn.addEventListener('click', () => {
        closeInspectorPanel(false);
        launchCourtroomOrEarlyEnding();
      });
      inspectorActionsEl.appendChild(confrontBtn);
    }

    inspectorActionsEl.classList.toggle('hidden', inspectorActionsEl.children.length === 0);
  }

  const keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
    crouch: false,
  };
  let isZooming = false;
  let activeCandidate = null;

  // Pre-allocated vectors & zero-GC reusable structs for per-frame physics & interaction checks
  const _interactCamDir = new THREE.Vector3();
  const _interactToTarget = new THREE.Vector3();
  const _interactBoatPos = new THREE.Vector3();
  const _playerInputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
    crouch: false,
    zoom: false,
    analogRight: 0,
    analogForward: 0,
  };
  const _bestInteractCandidate = { type: '', item: null, label: '' };
  const _rowingBoatCandidate = {
    type: 'boat',
    item: null,
    label: 'Neo đò bước xuống (WASD chèo đò · Space nhảy rời đò)',
  };

  function findBestInteraction() {
    if (playerPhysics.rowingBoat) {
      _rowingBoatCandidate.item = playerPhysics.rowingBoat;
      return _rowingBoatCandidate;
    }

    const camPos = camera.position;
    camera.getWorldDirection(_interactCamDir);

    let hasBest = false;
    let bestScore = Infinity;

    const consider = (type, item, pos, maxDist, label) => {
      const dx = pos.x - camPos.x;
      const dz = pos.z - camPos.z;
      const horizSq = dx * dx + dz * dz;
      const maxDistSq = maxDist * maxDist;
      if (horizSq > maxDistSq) return;

      const dy = pos.y - camPos.y;
      const distSq = horizSq + dy * dy;
      if (distSq > maxDistSq || distSq < 1e-8) return;

      const dist = Math.sqrt(distSq);
      const invDist = 1 / dist;
      _interactToTarget.set(dx * invDist, dy * invDist, dz * invDist);
      const align = _interactCamDir.dot(_interactToTarget);
      if (align < 0.42 && dist > 1.85) return;

      const score = dist * (1.35 - align * 0.5);
      if (score < bestScore) {
        bestScore = score;
        hasBest = true;
        _bestInteractCandidate.type = type;
        _bestInteractCandidate.item = item;
        _bestInteractCandidate.label = label;
      }
    };

    for (let i = 0; i < registry.doors.length; i++) {
      const d = registry.doors[i];
      consider('door', d, d.pos, 3.6, d.isOpen ? d.labelClose : d.labelOpen);
    }
    for (let i = 0; i < registry.clues.length; i++) {
      const c = registry.clues[i];
      if (c.disabled) continue;
      consider('clue', c, c.pos, c.radius, c.prompt);
    }
    for (let i = 0; i < registry.npcs.length; i++) {
      const n = registry.npcs[i];
      if (n.disabled) continue;
      consider('npc', n, n.pos, n.radius, n.prompt);
    }
    for (let i = 0; i < registry.boats.length; i++) {
      const b = registry.boats[i];
      if (b.entry && b.entry.deleted) continue;
      _interactBoatPos.set(b.x, b.deckY + 0.4, b.z);
      consider(
        'boat',
        b,
        _interactBoatPos,
        3.8,
        'Cầm mái chèo lái Đò Nan dọc Sông Châu Giang'
      );
    }

    return hasBest ? _bestInteractCandidate : null;
  }

  async function triggerInteraction() {
    activeCandidate = findBestInteraction();
    if (!activeCandidate) return;
    audio.ensureStarted();

    if (activeCandidate.type === 'boat') {
      playerPhysics.toggleRowing(camera);
      activeCandidate = findBestInteraction();
      return;
    }

    if (activeCandidate.type === 'door') {
      const d = activeCandidate.item;
      // Let `registry.updateDoors(dt)` toggle `d.collider.enabled` smoothly at mid-swing (~45%) instead of frame 0!
      d.isOpen = !d.isOpen;
      lantern.requestShadowRefresh?.();
      audio.playDoorCreak(d.pos);
      stealthSystem?.notifySoundEvent?.(d.pos.x, d.pos.z, 7.5, 1);
    } else if (activeCandidate.type === 'clue') {
      const c = activeCandidate.item;
      const cid = String(c.id || '');

      // Diegetic Lò Gạch Safe House & Courtyard Confrontation & Forageable World Hotspots
      if (/crime-wall|brick-wall|tuong-pha-an|tuong-lo-gach|kiln-wall/i.test(cid) || c.isKilnCrimeWall) {
        openBrickWallModal(true);
        return;
      }
      if (/chao-hanh|kiln-chao/i.test(cid) || c.isChaoHanhPot) {
        c.onTrigger?.();
        c.onInspect?.();
        openKilnSafeHouseInspector('chao_hanh');
        return;
      }
      if (/straw-bed|o-rom|kiln-bed|kiln-rest/i.test(cid) || c.isKilnStrawBed) {
        c.onTrigger?.();
        c.onInspect?.();
        openKilnSafeHouseInspector('straw_bed');
        return;
      }
      if (/confrontation-ba-kien/i.test(cid) || c.isCourtyardConfrontation) {
        launchCourtroomOrEarlyEnding();
        return;
      }
      if (/wine-jar-refill|bau-ruou-bo/i.test(cid)) {
        audio.playPaperRustle();
        c.disabled = true;
        if (typeof mysteryCtrl?.addInventory === 'function') {
          mysteryCtrl.addInventory({ wineSips: 2 });
        } else {
          localSurvivalFallback.wineSips += 2;
        }
        syncStealthHudDirty();
        showNpcWhisper('🍶 Nhặt được vò rượu đế giấu góc bếp (+2 ngụm rượu)!', 'ally', `forage:${cid}`, 0.5);
        return;
      }
      if (/rice-bait-bowl|com-nguoi-bo/i.test(cid)) {
        audio.playPaperRustle();
        c.disabled = true;
        if (typeof mysteryCtrl?.addInventory === 'function') {
          mysteryCtrl.addInventory({ dogBaits: 2 });
        } else {
          localSurvivalFallback.dogBaits += 2;
        }
        syncStealthHudDirty();
        showNpcWhisper('🍙 Vét được hai nắm cơm nguội & xương ống (+2 mồi dụ chó)!', 'ally', `forage:${cid}`, 0.5);
        return;
      }

      if (isVictoryDrumEntry(c) || typeof c.onTrigger === 'function' || typeof c.onInspect === 'function') {
        if (typeof c.onTrigger === 'function') c.onTrigger();
        else if (typeof c.onInspect === 'function') c.onInspect();
        else stealthSystem?.triggerVictoryDrum?.();
        return;
      }

      const gateCheck = checkCanInspectClue(c.id);
      if (!gateCheck.allowed) {
        audio.playPaperRustle();
        showSimpleInspector(
          'CHƯA ĐỦ ĐIỀU KIỆN KHÁM XÉT PHÁP Y',
          c.title || lookupClueRecord(c.id).title,
          'Chí Phèo chưa thể thu thập hoặc soi rõ vật chứng này ở trạng thái hiện tại.',
          gateCheck.reason
        );
        return;
      }

      discoveredClues.add(c.id);
      const recCheck = lookupClueRecord(c.id);
      if (recCheck.isStolenTangible && !isPlayerInsideKilnSafeHouse()) {
        localSurvivalFallback.carriedTangibles.add(c.id);
      } else if (isPlayerInsideKilnSafeHouse()) {
        localSurvivalFallback.pinnedClueIds.add(c.id);
      }
      if (c.id === 'clue-ao-lua-so-no-buong') {
        localSurvivalFallback.hasOriginalLedger = true;
      }
      if (mysteryCtrl) {
        if (typeof mysteryCtrl.discoverClue === 'function') {
          mysteryCtrl.discoverClue(c.id, { lanternMode: currentLanternMode });
        } else if (typeof mysteryCtrl.onClueDiscovered === 'function') {
          mysteryCtrl.onClueDiscovered(c.id, { lanternMode: currentLanternMode });
        }
      }

      syncClueProgressUi();
      updateCompassAndRadar();
      syncStealthHudDirty();
      audio.playPaperRustle();
      if (c.id === 'clue-vet-dao-nguc' && !hasTriggeredKilnMoAlarm) {
        hasTriggeredKilnMoAlarm = true;
        pendingMoAlarmOnInspectorClose = true;
      }

      openForensicClueInspector(c, false, '');

      if (!isStandaloneStaticMode && !c.localOnly) {
        try {
          const res = await fetch('/api/world/clues/discover', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clueId: c.id }),
          });
          if (res.ok) {
            const dto = await res.json();
            syncClueProgressUi(getFoundStoryClueCount(), dto.state?.totalClues ?? getTotalStoryClues());
          }
        } catch (err) {
          console.warn('[MVC Sync] Clue sync warning:', err);
        }
      }
    } else if (activeCandidate.type === 'npc') {
      const n = activeCandidate.item;
      if (isVictoryDrumEntry(n)) {
        if (typeof n.onTalk === 'function') n.onTalk();
        else stealthSystem?.triggerVictoryDrum?.();
        return;
      }
      n.onTalk?.();
      audio.playPaperRustle();
      const mState = getMysteryStateSnapshot();
      mysteryCtrl?.recordWitnessTalk?.(n.id);
      mysteryCtrl?.onWitnessTalked?.(n.id);
      const dynamicLine =
        ecoSystem?.npcSystem?.resolveNpcDialogue?.(
          n.id,
          n,
          discoveredClues,
          stealthSystem?.getUiState?.(),
          mState
        ) || null;
      if (!isStandaloneStaticMode && !n.localOnly) {
        try {
          const res = await fetch(`/api/world/npcs/${encodeURIComponent(n.id)}/talk`, {
            method: 'POST',
          });
          if (res.ok) {
            const reply = await res.json();
            const lineToShow = dynamicLine || reply.line;
            if (!(n.id === 'npc-lang-ky' && mState.survival.suspicion >= 60)) {
              witnessNotesMap.set(n.id, {
                id: n.id,
                speaker: reply.speaker || n.speaker,
                role: reply.role || n.role,
                line: lineToShow,
              });
            }
            openWitnessInspector(n, reply.speaker || n.speaker, reply.role || n.role, lineToShow);
            return;
          }
        } catch (err) {
          console.warn('[MVC Sync] Witness sync fallback:', err);
        }
      }
      let fallbackLine = dynamicLine;
      if (!fallbackLine) {
        fallbackLine = n.lines[n.lineIdx % n.lines.length];
        n.lineIdx++;
      }
      if (!(n.id === 'npc-lang-ky' && mState.survival.suspicion >= 60)) {
        witnessNotesMap.set(n.id, {
          id: n.id,
          speaker: n.speaker,
          role: n.role,
          line: fallbackLine,
        });
      }
      openWitnessInspector(n, n.speaker, n.role, fallbackLine);
    }
  }

  function toggleNotebook() {
    if (isBrickWallOpen()) {
      closeBrickWallModal();
      return;
    }
    const willOpen = notebookModal.classList.contains('hidden');
    mapModal.classList.add('hidden');
    if (willOpen) {
      renderNotebook();
      notebookModal.classList.remove('hidden');
      isExploringVillage = false;
      mobileControls?.setVisible?.(false);
      if (controls.isLocked) controls.unlock();
    } else {
      notebookModal.classList.add('hidden');
      if (startOverlay.classList.contains('hidden')) {
        enterFirstPerson();
      }
    }
  }

  function toggleMapModal() {
    const willOpen = mapModal.classList.contains('hidden');
    notebookModal.classList.add('hidden');
    brickWallModal?.classList.add('hidden');
    if (willOpen) {
      syncTacticalMapZoneSelection(null);
      mapModal.classList.remove('hidden');
      isExploringVillage = false;
      mobileControls?.setVisible?.(false);
      if (controls.isLocked) controls.unlock();
    } else {
      mapModal.classList.add('hidden');
      if (startOverlay.classList.contains('hidden')) {
        enterFirstPerson();
      }
    }
  }

  triggerInteractionImpl = () => {
    if (isExploringVillage) triggerInteraction();
  };
  toggleNotebookImpl = toggleNotebook;
  toggleMapModalImpl = toggleMapModal;

  btnPauseMenu?.addEventListener('click', openPauseOverlay, { signal: sessionSignal });
  document.getElementById('btn-notebook')?.addEventListener('click', toggleNotebook, { signal: sessionSignal });
  document.getElementById('btn-close-notebook')?.addEventListener('click', toggleNotebook, { signal: sessionSignal });
  document.getElementById('btn-map')?.addEventListener('click', toggleMapModal, { signal: sessionSignal });
  document.getElementById('btn-close-map')?.addEventListener('click', toggleMapModal, { signal: sessionSignal });
  btnCloseInspector?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      closeInspectorPanel(true, true);
    },
    { signal: sessionSignal }
  );
  interactPromptEl?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      audio.unlockFromGesture?.();
      if (isExploringVillage) triggerInteraction();
    },
    { signal: sessionSignal }
  );
  pillLantern?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      audio.unlockFromGesture?.();
      toggleLanternAction();
    },
    { signal: sessionSignal }
  );
  pillAudio?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      toggleAudioAction();
    },
    { signal: sessionSignal }
  );
  pillQuality?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      audio.unlockFromGesture?.();
      toggleQualityAction();
    },
    { signal: sessionSignal }
  );

  controls.addEventListener('lock', () => {
    hadPointerLock = true;
    isExploringVillage = true;
    startOverlay.classList.add('hidden');
    notebookModal.classList.add('hidden');
    brickWallModal?.classList.add('hidden');
    mapModal.classList.add('hidden');
    hud.classList.remove('hidden');
  });

  controls.addEventListener('unlock', () => {
    if (suppressUnlockPauseForInspector || isInspectorOpen()) {
      suppressUnlockPauseForInspector = false;
      return;
    }
    const modalOpen =
      !notebookModal.classList.contains('hidden') ||
      !mapModal.classList.contains('hidden') ||
      isBrickWallOpen() ||
      isTrialOpen() ||
      isVictoryOpen();
    // Only open Pause Overlay if user previously had active Pointer Lock and pressed Esc!
    if (
      hadPointerLock &&
      !modalOpen &&
      !isInCutsceneCameraControl &&
      !(introDirector && (introDirector.isPlaying?.() || introDirector.isCaptureActive?.()))
    ) {
      hadPointerLock = false;
      isExploringVillage = false;
      startOverlay.classList.remove('hidden');
    }
  });

  // Click-Drag Look Fallback on #village-canvas when Pointer Lock is unavailable
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0 && isExploringVillage && !controls.isLocked) {
      if (isInspectorOpen()) {
        closeInspectorPanel(true, false);
      }
      isDraggingLook = true;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      safeRequestPointerLock();
    } else if (e.button === 2 && isExploringVillage) {
      isZooming = true;
    }
  }, { signal: sessionSignal });

  window.addEventListener('mousemove', (e) => {
    if (!isDraggingLook || controls.isLocked || !isExploringVillage) return;
    pendingDragDX += e.clientX - lastPointerX;
    pendingDragDY += e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  }, { signal: sessionSignal });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) {
      isDraggingLook = false;
      pendingDragDX = 0;
      pendingDragDY = 0;
    }
    if (e.button === 2) isZooming = false;
  }, { signal: sessionSignal });

  window.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: sessionSignal });

  window.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement?.tagName;
    const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

    if (
      !isTyping &&
      e.code === 'Enter' &&
      startOverlay &&
      !startOverlay.classList.contains('hidden') &&
      startOverlay.classList.contains('is-boot-mode') &&
      startOverlay.classList.contains('is-boot-ready') &&
      document.activeElement !== btnEnter
    ) {
      e.preventDefault();
      btnEnter?.click();
      return;
    }

    // While 3D Capture Cutscene is active, block skip during strike/cangue animation and allow Enter/Space restart once capture_ended
    if (introDirector && introDirector.isCaptureActive?.()) {
      if (introDirector.isCaptureEnded?.() && (e.code === 'Enter' || e.code === 'Space')) {
        const restartBtnEl = document.getElementById('btn-capture-restart');
        if (document.activeElement !== restartBtnEl) {
          e.preventDefault();
          audio.unlockFromGesture?.();
          audio.ensureStarted();
          introDirector.confirmCaptureRestart?.();
        }
        return;
      }
      if (e.code === 'KeyN') {
        toggleAudioAction();
        return;
      }
      if (e.code === 'KeyG') {
        toggleQualityAction();
        return;
      }
      return;
    }

    // While 3D Cinematic Prologue camera is running, allow Space/Escape skip + N/G while blocking HUD modals/movement
    if (isInCutsceneCameraControl || (introDirector && introDirector.isPlaying?.() && !isExploringVillage)) {
      if (e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        audio.unlockFromGesture?.();
        audio.ensureStarted();
        introDirector?.skipToAwakening?.();
        return;
      }
      if (e.code === 'KeyN') {
        toggleAudioAction();
        return;
      }
      if (e.code === 'KeyG') {
        toggleQualityAction();
        return;
      }
      return;
    }

    // Block gameplay keys while Victory or Courtroom Trial modal is open
    if (isVictoryOpen() || isTrialOpen()) {
      return;
    }

    if (e.code === 'Escape' && isBrickWallOpen()) {
      e.preventDefault();
      closeBrickWallModal();
      return;
    }

    if (e.code === 'Escape' && isInspectorOpen()) {
      e.preventDefault();
      closeInspectorPanel(true, true);
      return;
    }

    if (
      !isTyping &&
      isInspectorOpen() &&
      activeInspectorClueRef &&
      activeInspectorTabCount > 1 &&
      (e.code === 'ArrowRight' || e.code === 'ArrowLeft' || e.code === 'KeyT')
    ) {
      e.preventDefault();
      const delta = e.code === 'ArrowLeft' ? -1 : 1;
      activeInspectorTabIdx =
        (activeInspectorTabIdx + delta + activeInspectorTabCount) % activeInspectorTabCount;
      audio.playPaperRustle?.();
      openForensicClueInspector(activeInspectorClueRef, true, '');
      return;
    }

    if (e.code === 'Escape' && !mapModal.classList.contains('hidden')) {
      e.preventDefault();
      toggleMapModal();
      return;
    }

    if (e.code === 'Escape' && !notebookModal.classList.contains('hidden')) {
      e.preventDefault();
      toggleNotebook();
      return;
    }

    if (e.code === 'Tab') {
      e.preventDefault();
      toggleNotebook();
      return;
    }
    if (e.code === 'KeyM') {
      e.preventDefault();
      toggleMapModal();
      return;
    }
    if (e.code === 'KeyP') {
      e.preventDefault();
      if (startOverlay.classList.contains('hidden')) openPauseOverlay();
      else enterStoryOrResume();
      return;
    }

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        keys.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        keys.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        keys.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        keys.right = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        keys.sprint = true;
        break;
      case 'KeyC':
      case 'ControlLeft':
        keys.crouch = true;
        break;
      case 'Space':
        if (isExploringVillage) {
          e.preventDefault();
          audio.ensureStarted();
          playerPhysics.requestJump();
        }
        break;
      case 'KeyE':
        if (isExploringVillage) triggerInteraction();
        break;
      case 'Digit1':
      case 'Numpad1':
        if (!isTyping && !e.ctrlKey && !e.metaKey) {
          drinkWineAction(false);
        }
        break;
      case 'KeyR':
        if (!isTyping && !e.ctrlKey && !e.metaKey) {
          triggerThrowDogBaitAction();
        }
        break;
      case 'KeyX':
        if (!isTyping && !e.ctrlKey && !e.metaKey) {
          triggerFeignDrunkAction();
        }
        break;
      case 'KeyQ':
        closeInspectorPanel(true, true);
        break;
      case 'KeyF': {
        cycleLanternModeAction();
        break;
      }
      case 'KeyN': {
        toggleAudioAction();
        break;
      }
      case 'KeyG': {
        toggleQualityAction();
        break;
      }
      default:
        break;
    }
  }, { signal: sessionSignal });

  window.addEventListener('keyup', (e) => {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        keys.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        keys.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        keys.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        keys.right = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        keys.sprint = false;
        break;
      case 'KeyC':
      case 'ControlLeft':
        keys.crouch = false;
        break;
      default:
        break;
    }
  }, { signal: sessionSignal });

  window.addEventListener('resize', () => {
    applyRenderResolution();
  }, { signal: sessionSignal });

  const clock = new THREE.Clock();
  const forwardVec = new THREE.Vector3();
  const COMPASS_DIRS = ['BẮC', 'ĐÔNG BẮC', 'ĐÔNG', 'ĐÔNG NAM', 'NAM', 'TÂY NAM', 'TÂY', 'TÂY BẮC'];

  // Dirty-checked HUD state (zero redundant DOM writes when values haven't changed)
  let lastZoneId = null;
  let lastCompassText = '';
  let lastRadarText = '';
  let lodAccumSec = PERF_LOD_CONFIG.lodTickInterval;
  let cachedOnHardSurface = false;

  syncClueProgressUi();

  function updateCompassAndRadar() {
    camera.getWorldDirection(forwardVec);
    const deg = (Math.round((Math.atan2(forwardVec.x, -forwardVec.z) * 180) / Math.PI) + 360) % 360;
    const dirName = COMPASS_DIRS[Math.round(deg / 45) % 8];
    const nextCompass = `${dirName} · ${String(deg).padStart(3, '0')}°`;
    if (nextCompass !== lastCompassText) {
      lastCompassText = nextCompass;
      compassEl.textContent = nextCompass;
    }

    // Concise Scientific 1-Line Detective Objective (No-GPS, zero multi-line clutter!)
    const st = getMysteryStateSnapshot();
    let nextRadar = '';
    if (st.carriedTangibles.length > 0) {
      nextRadar = `⚠️ Mang ${st.carriedTangibles.length} tang vật — Rút về Lò Gạch ghim Tường Gạch [E]`;
    } else if (st.solvedGates.length >= 4) {
      nextRadar = '✓ Đã khép 4/4 Mắt xích — Tới Cổng Dinh Cơ Bá Kiến đối chất!';
    } else if (st.pinnedClueIds.length === 0 && st.discoveredClueIds.length === 0) {
      nextRadar = 'Mắt xích 1 (0/4): Khêu đèn [F] khám Nhà Ngang → rút về Lò Gạch';
    } else if (!st.survival.isGoldenZone) {
      nextRadar =
        st.survival.sobriety > 65
          ? `Rượu ${Math.round(st.survival.sobriety)} (Say) — Về Lò Gạch ăn Cháo Hành vào Vùng Vàng`
          : `Rượu ${Math.round(st.survival.sobriety)} (Run tay) — Nhấn [1] uống rượu vào Vùng Vàng 26–65`;
    } else {
      const badge = st.hasOriginalLedger
        ? ' · 📕 Sổ nợ gốc'
        : st.hasBrassKey
          ? ' · 🗝️ Chìa đồng'
          : ' · ✨ Vùng Vàng';
      nextRadar = `Mắt xích ${st.solvedGates.length + 1}/4 · Đã ghim ${st.pinnedClueIds.length}/${CANONICAL_15_CLUES.length} ký họa${badge}`;
    }

    if (nextRadar !== lastRadarText) {
      lastRadarText = nextRadar;
      radarEl.textContent = nextRadar;
    }
  }

  function disposeSession() {
    if (isSessionDisposed) return { alreadyDisposed: true };
    isSessionDisposed = true;
    qaPaused = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (pbrTimerId) {
      clearTimeout(pbrTimerId);
      pbrTimerId = 0;
    }
    sessionAbort.abort();
    if (controls.isLocked) controls.unlock();
    controls.dispose?.();
    introDirector?.dispose?.();
    stealthSystem?.dispose?.();
    mobileControls?.dispose?.();
    hideNpcWhisperImmediate();
    npcWhisperStrip?.remove?.();
    captureFullResetBtnEl?.remove?.();
    captureFullResetBtnEl = null;
    audio?.dispose?.();
    terrainSystem?.dispose?.();
    archSystem?.dispose?.();
    ecoSystem?.dispose?.();
    atmosphere?.dispose?.();
    lantern?.dispose?.();

    const disposedGeos = new Set();
    const disposedMats = new Set();
    const disposedTexs = new Set();
    scene.traverse((obj) => {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      if (obj.material) {
        const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of arr) {
          if (!m || disposedMats.has(m)) continue;
          disposedMats.add(m);
          for (const key of Object.keys(m)) {
            const val = m[key];
            if (val && val.isTexture && !disposedTexs.has(val)) {
              disposedTexs.add(val);
              val.dispose();
            }
          }
          m.dispose();
        }
      }
    });
    scene.environment?.dispose?.();
    scene.environment = null;
    scene.clear();

    if (translucentTarget) {
      try {
        renderer.setRenderTargetTextures(translucentTarget, undefined, undefined);
      } catch {}
      translucentTarget.depthTexture?.dispose?.();
      translucentTarget.dispose?.();
    }
    ssFogQuad?.dispose?.();
    ssFogMat?.dispose?.();
    sceneDepthTex?.dispose?.();
    msaaSceneRt?.dispose?.();
    if (composer) {
      bloomPass?.dispose?.();
      patinaPass?.dispose?.();
      patinaPass?.material?.dispose?.();
      composer.dispose?.();
    }
    for (const dMat of _warmDepthMatPool.values()) {
      dMat.dispose();
    }
    _warmDepthMatPool.clear();
    warmBatchGroup.clear();
    warmSpot.shadow?.map?.dispose?.();
    warmRt.dispose();
    warmScene.clear();
    assetManager.dispose();
    renderer.renderLists?.dispose?.();
    return {
      disposed: true,
      geometriesAfterDispose: renderer.info.memory.geometries,
      texturesAfterDispose: renderer.info.memory.textures,
    };
  }

  window.addEventListener('pagehide', disposeSession, { signal: sessionSignal });

  const RAF_RING_SIZE = 120;
  const rafDeltaRing = new Float32Array(RAF_RING_SIZE);
  const rafSortScratch = new Float32Array(RAF_RING_SIZE);
  let rafWriteIdx = 0;
  let rafSampleCount = 0;
  let lastRafNow = 0;
  let drsAccumSec = 0;
  let drsLowStreak = 0;
  let drsHighHeadroomStreak = 0;
  let interactAccumSec = 0.034;
  let lastInteractRowing = null;
  let lodStageIdx = 0;
  let lodStageAccumSec = PERF_LOD_CONFIG.lodTickInterval / 3;
  let lastModalRenderTs = 0;

  function getRealRafPercentiles() {
    if (rafSampleCount === 0) return { p50: 0, p85: 0, p90: 0, p95: 0 };
    const sub = rafSortScratch.subarray(0, rafSampleCount);
    sub.set(rafDeltaRing.subarray(0, rafSampleCount));
    sub.sort();
    const n = sub.length;
    const p50 = sub[Math.floor(n * 0.5)] || 0;
    const p85 = sub[Math.min(n - 1, Math.floor(n * 0.85))] || 0;
    const p90 = sub[Math.min(n - 1, Math.floor(n * 0.90))] || 0;
    const p95 = sub[Math.min(n - 1, Math.floor(n * 0.95))] || 0;
    return {
      p50: +p50.toFixed(2),
      p85: +p85.toFixed(2),
      p90: +p90.toFixed(2),
      p95: +p95.toFixed(2),
    };
  }

  let qaPaused = false;
  let prevMobHasCand = null;
  let prevMobPrompt = null;
  let prevMobCrouch = null;
  let prevMobLantern = null;
  let prevMobModal = null;
  let prevMobQuality = null;

  function syncMobileHudDirty(isModalOpen) {
    if (!mobileControls?.isTouchActive?.()) return;
    const hasCand = Boolean(activeCandidate);
    const promptTxt = activeCandidate?.label || '';
    const crouched = Boolean(playerPhysics.isCrouched);
    const lanternOn = Boolean(lantern.isOn?.());
    const qualLbl = highQualityPost ? 'cinematic' : 'light';
    if (
      hasCand !== prevMobHasCand ||
      promptTxt !== prevMobPrompt ||
      crouched !== prevMobCrouch ||
      lanternOn !== prevMobLantern ||
      isModalOpen !== prevMobModal ||
      qualLbl !== prevMobQuality
    ) {
      prevMobHasCand = hasCand;
      prevMobPrompt = promptTxt;
      prevMobCrouch = crouched;
      prevMobLantern = lanternOn;
      prevMobModal = isModalOpen;
      prevMobQuality = qualLbl;
      mobileControls.syncHudState({
        hasCandidate: hasCand,
        promptText: promptTxt,
        isCrouched: crouched,
        lanternOn,
        isAerial: false,
        isModalOpen,
        isEditorOpen: false,
        qualityLabel: qualLbl,
      });
    }
  }

  const _stealthPlayerState = {
    x: 0,
    y: 0,
    footY: 0,
    z: 0,
    speed: 0,
    mode: 'dry',
    isCrouched: false,
    isSprinting: false,
    stamina: 1,
    isExhausted: false,
    surfaceType: 'dirt',
    isIndoorSheltered: false,
    isPaused: true,
  };

  const _npcBrainContext = {
    playerX: 0,
    playerY: 0,
    playerFootY: 0,
    playerZ: 0,
    playerSpeed: 0,
    isCrouched: false,
    isSprinting: false,
    lanternOn: true,
    softBumpOwnerId: null,
    lightningVal: 0,
    discoveredClues,
    watchmenAgents: null,
    stealthAlertLevel: 'calm',
    registry,
    audio,
    onWhisper: showNpcWhisper,
    onSoundAlarm: triggerNpcSoundAlarm,
  };
  let latestSoftBumpOwnerId = null;

  function animate(rafTimestamp) {
    if (isSessionDisposed) return;
    rafId = requestAnimationFrame(animate);
    if (qaPaused) {
      lastRafNow = 0;
      return;
    }

    const nowTs = typeof rafTimestamp === 'number' ? rafTimestamp : performance.now();
    const anyModalVisible =
      !startOverlay.classList.contains('hidden') ||
      !mapModal.classList.contains('hidden') ||
      !notebookModal.classList.contains('hidden') ||
      isBrickWallOpen() ||
      isTrialOpen() ||
      isVictoryOpen();

    // Mandatory Mobile Landscape Blocker: pause physics/gameplay & throttle background render <= 4Hz in Portrait!
    if (mobileControls?.isPortraitBlocked?.()) {
      lastRafNow = 0;
      clock.getDelta();
      syncMobileHudDirty(anyModalVisible);
      if (nowTs - lastModalRenderTs < 260.0) return;
      lastModalRenderTs = nowTs;
      if (composer) composer.render();
      else renderer.render(scene, camera);
      return;
    }

    // Throttle background 3D rendering to ~15Hz while full-screen Pause / Map / Notebook overlays cover the viewport
    const isPrologueActive =
      isInCutsceneCameraControl ||
      Boolean(
        introDirector &&
          (introDirector.isPlaying?.() ||
            introDirector.isAwakening?.() ||
            introDirector.isExtortActive?.() ||
            introDirector.isCaptureActive?.())
      );
    const isModalCovering = !isExploringVillage && !isPrologueActive && anyModalVisible;
    if (isModalCovering) {
      lastRafNow = 0;
      syncMobileHudDirty(true);
      if (brickWallGlideRemainSec > 0) {
        const gDt = Math.min(clock.getDelta(), 0.05);
        brickWallGlideRemainSec = Math.max(0, brickWallGlideRemainSec - gDt);
        const curQ = camera.quaternion.clone();
        camera.lookAt(_brickWallLookTarget);
        const dstQ = camera.quaternion.clone();
        camera.quaternion.copy(curQ).slerp(dstQ, Math.min(1, gDt * 12));
        if (composer) composer.render();
        else renderer.render(scene, camera);
        return;
      }
      if (nowTs - lastModalRenderTs < 64.0) return;
      lastModalRenderTs = nowTs;
    }

    if (lastRafNow > 0 && !isModalCovering) {
      const gapMs = nowTs - lastRafNow;
      if (gapMs > 0.5 && gapMs < 500) {
        rafDeltaRing[rafWriteIdx] = gapMs;
        rafWriteIdx = (rafWriteIdx + 1) % RAF_RING_SIZE;
        if (rafSampleCount < RAF_RING_SIZE) rafSampleCount++;
      }
    }
    if (!isModalCovering) lastRafNow = nowTs;

    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;
    latestSimTimeSec = elapsed;

    // Rolling 2.0s hysteresis Dynamic Resolution Scaler (`0.72..1.0` with CAS sharpening) + smart auto-tier fallback
    if (
      PERF_LOD_CONFIG.dynamicResScaler !== false &&
      isBackgroundStreamComplete &&
      !isModalCovering &&
      isExploringVillage &&
      document.visibilityState === 'visible' &&
      rafSampleCount >= 60
    ) {
      drsAccumSec += dt;
      if (drsAccumSec >= 2.0) {
        drsAccumSec = 0;
        const { p50, p85, p90 } = getRealRafPercentiles();
        if (p85 > 18.0) {
          drsHighHeadroomStreak = 0;
          if (dynamicResScale > 0.72) {
            dynamicResScale = Math.max(0.72, +(dynamicResScale - 0.08).toFixed(2));
            applyRenderResolution();
          } else if (!manualQualityChosen && highQualityPost && p50 > 21.0) {
            drsLowStreak++;
            if (drsLowStreak >= 2) {
              drsLowStreak = 0;
              dynamicResScale = 1.0;
              applyQualityTier(false, false);
            }
          }
        } else {
          drsLowStreak = 0;
          if (p90 < 12.0 && dynamicResScale < 1.0) {
            drsHighHeadroomStreak++;
            if (drsHighHeadroomStreak >= 2) {
              drsHighHeadroomStreak = 0;
              dynamicResScale = Math.min(1.0, +(dynamicResScale + 0.06).toFixed(2));
              applyRenderResolution();
            }
          } else {
            drsHighHeadroomStreak = 0;
          }
        }
      }
    }

    windUniforms.uWindTime.value = elapsed;
    waterUniforms.uWaterTime.value = elapsed;
    if (patinaPass) patinaPass.uniforms.uTime.value = elapsed % 600.0;

    // Coalesce 1000Hz fallback click-drag mousemove + mobile right-zone touch drag-look into 1 quaternion update per rAF
    const touchLook = mobileControls ? mobileControls.consumeLookDelta() : null;
    const hasTouchLook =
      touchLook && (touchLook.yawDelta !== 0 || touchLook.pitchDelta !== 0);
    if (pendingDragDX !== 0 || pendingDragDY !== 0 || hasTouchLook) {
      if (!controls.isLocked && isExploringVillage) {
        dragEuler.setFromQuaternion(camera.quaternion);
        if (isDraggingLook && (pendingDragDX !== 0 || pendingDragDY !== 0)) {
          dragEuler.y -= pendingDragDX * 0.0032;
          dragEuler.x -= pendingDragDY * 0.0032;
        }
        if (hasTouchLook) {
          dragEuler.y += touchLook.yawDelta;
          dragEuler.x += touchLook.pitchDelta;
        }
        dragEuler.x = Math.max(-Math.PI * 0.47, Math.min(Math.PI * 0.47, dragEuler.x));
        dragEuler.z = 0;
        camera.quaternion.setFromEuler(dragEuler);
      }
      pendingDragDX = 0;
      pendingDragDY = 0;
    }

    let actualSpeed = 0;
    let isWadingStep = false;
    latestSoftBumpOwnerId = null;
    lodAccumSec += dt;
    const runPeriodicCheck = lodAccumSec >= PERF_LOD_CONFIG.lodTickInterval;
    if (runPeriodicCheck) lodAccumSec = 0;

    lodStageAccumSec += dt;
    const runStaggeredLod = lodStageAccumSec >= PERF_LOD_CONFIG.lodTickInterval / 3;
    if (runStaggeredLod) lodStageAccumSec = 0;

    // Runs whenever player is exploring the village — works WITH or WITHOUT PointerLock!
    if (isExploringVillage) {
      const analog = mobileControls ? mobileControls.getAnalogMove() : null;
      const hasAnalog = Boolean(analog && analog.magnitude > 0.05);
      const wantSprint =
        (keys.sprint || Boolean(hasAnalog && analog.sprinting)) && playerPhysics.stamina >= 0.2;
      _playerInputState.forward = keys.forward;
      _playerInputState.backward = keys.backward;
      _playerInputState.left = keys.left;
      _playerInputState.right = keys.right;
      _playerInputState.analogRight = hasAnalog ? analog.right : 0;
      _playerInputState.analogForward = hasAnalog ? analog.forward : 0;
      _playerInputState.sprint = wantSprint;
      _playerInputState.crouch = keys.crouch;
      _playerInputState.zoom = isZooming;

      const moveState = playerPhysics.update(dt, _playerInputState, camera);
      actualSpeed = moveState.speed;
      // Low-stamina wheezing (< 20%): acoustic alert radius so nearby dogs & watchmen hear gasping
      if (playerPhysics.stamina < 0.2) {
        wheezeSoundAccumSec += dt;
        if (wheezeSoundAccumSec >= 2.4) {
          wheezeSoundAccumSec = 0;
          stealthSystem?.notifySoundEvent?.(camera.position.x, camera.position.z, 8.5, 1);
        }
      } else {
        wheezeSoundAccumSec = 0;
      }
      if (!wantSprint && playerPhysics.stamina < 1.0) {
        const regenMul = getMysteryStateSnapshot().hasEatenChaoHanh ? 0.22 : 0.08;
        playerPhysics.stamina = Math.min(1.0, playerPhysics.stamina + (dt / 4.2) * regenMul);
        if (playerPhysics.isExhausted && playerPhysics.stamina >= 0.26) {
          playerPhysics.isExhausted = false;
        }
      }
      latestLocomotionMode = moveState.mode || 'dry';
      isWadingStep = latestLocomotionMode === 'wade';
      latestSoftBumpOwnerId = moveState.softBumpOwnerId || null;

      if (softBumpCooldownSec > 0) {
        softBumpCooldownSec = Math.max(0, softBumpCooldownSec - dt);
      }
      if (moveState.softBumpOwnerId && softBumpCooldownSec <= 0) {
        softBumpCooldownSec = 1.35;
        stealthSystem?.notifySoundEvent?.(camera.position.x, camera.position.z, 12.5, 1);
      }

      // Automatic deep-water kerosene lamp douse & dry-shore automatic re-light
      if (moveState.enteredDeepSwim || latestLocomotionMode === 'swim') {
        if (lantern.isOn?.()) {
          setLanternEnabledWithUi(false, false, 'Tắt (Ngấm nước)');
          wasLanternDousedByWater = true;
        }
        if (moveState.enteredDeepSwim) {
          stealthSystem?.notifySoundEvent?.(camera.position.x, camera.position.z, 15.5, 1);
        }
      } else if (latestLocomotionMode === 'dry' && wasLanternDousedByWater) {
        wasLanternDousedByWater = false;
        setLanternEnabledWithUi(true, false);
      }

      const targetFov = isZooming ? PLAYER_CONFIG.zoomFov : PLAYER_CONFIG.baseFov;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * (1.0 - Math.exp(-10.5 * dt));
        camera.updateProjectionMatrix();
      }

      if (runPeriodicCheck) {
        const activeZone = registry.getActiveZone(camera.position.x, camera.position.z);
        if (activeZone && activeZone.id !== lastZoneId) {
          lastZoneId = activeZone.id;
          const parts = activeZone.name.split(' — ');
          zoneCodeEl.textContent = parts[0] || 'LÀNG VŨ ĐẠI';
          zoneNameEl.textContent = parts[1] || activeZone.name;
          zoneDescEl.textContent = activeZone.desc;
        }
        updateCompassAndRadar();
      }

      interactAccumSec += dt;
      if (interactAccumSec >= 0.033 || playerPhysics.rowingBoat !== lastInteractRowing) {
        interactAccumSec = 0;
        lastInteractRowing = playerPhysics.rowingBoat;
        activeCandidate = findBestInteraction();
      }
      if (isIntroAlarmBannerVisible() && isInspectorOpen()) {
        closeInspectorPanel(false);
      }
      if (isInspectorOpen()) {
        const dInspX = camera.position.x - inspectorOpenedAtPos.x;
        const dInspZ = camera.position.z - inspectorOpenedAtPos.z;
        if (dInspX * dInspX + dInspZ * dInspZ > 9.0) {
          closeInspectorPanel(true);
        }
      }
      const inspectorOpenNow = isInspectorOpen();
      let hudHintLabel = !inspectorOpenNow && activeCandidate ? activeCandidate.label : '';
      if (!hudHintLabel && !inspectorOpenNow && !playerPhysics.isCrouched) {
        const dxK = camera.position.x - -57.57;
        const dzK = camera.position.z - -4.57;
        if (dxK * dxK + dzK * dzK < 3.45 * 3.45) {
          const dxIn = camera.position.x - -61.56;
          const dzIn = camera.position.z - -7.30;
          hudHintLabel =
            dxIn * dxIn + dzIn * dzIn < 4.9 * 4.9
              ? 'Nhấn phím [C] (hoặc nút Cúi) hạ thấp người chui qua vòm cửa Lò Gạch thoát ra ngoài'
              : 'Nhấn phím [C] cúi người chui qua vòm cửa thấp vào lòng Lò Gạch Cũ';
        }
      }
      if (hudHintLabel) {
        if (!lastInteractShown) {
          lastInteractShown = true;
          reticleEl.classList.add('active');
          interactPromptEl.classList.remove('hidden');
        }
        if (hudHintLabel !== lastInteractLabel) {
          lastInteractLabel = hudHintLabel;
          interactLabelEl.textContent = hudHintLabel;
        }
      } else if (lastInteractShown) {
        lastInteractShown = false;
        lastInteractLabel = '';
        reticleEl.classList.remove('active');
        interactPromptEl.classList.add('hidden');
      }
    } else {
      activeCandidate = null;
    }

    // Advance real-time 3D Cinematic Prologue, Capture Cutscene, ~4.5s hollow-kiln dizzy awakening & bamboo Mõ Tre alarm timers
    introDirector?.update?.(dt);
    if (
      isInCutsceneCameraControl ||
      (introDirector &&
        (introDirector.isPlaying?.() ||
          introDirector.isExtortActive?.() ||
          introDirector.isCaptureActive?.()) &&
        !isExploringVillage)
    ) {
      const dCutX = camera.position.x - prevCutsceneLodX;
      const dCutZ = camera.position.z - prevCutsceneLodZ;
      if (dCutX * dCutX + dCutZ * dCutZ > 12.25) {
        syncAllWorldLodAtCamera();
      }
    }

    const px = camera.position.x;
    const py = camera.position.y;
    const pz = camera.position.z;
    if (runStaggeredLod) {
      camera.getWorldDirection(forwardVec);
      if (lodStageIdx === 0) {
        terrainSystem.updateDistanceLOD(px, pz, py, forwardVec.x, forwardVec.z);
      } else if (lodStageIdx === 1) {
        archSystem.updateDistanceLOD(px, pz, py, forwardVec.x, forwardVec.z);
      } else {
        ecoSystem?.updateDistanceLOD?.(px, pz, py, forwardVec.x, forwardVec.z);
      }
      lodStageIdx = (lodStageIdx + 1) % 3;
    }

    if (runPeriodicCheck) {
      // O(1) spatial hash surface lookup per Shared Contract #2 ('wood' | 'brick' | 'dirt', with safe boolean fallback)
      if (typeof registry.getFootstepSurfaceType === 'function') {
        cachedOnHardSurface = registry.getFootstepSurfaceType(px, pz);
      } else {
        cachedOnHardSurface =
          !registry.isClearForFoliage(px, pz, -0.25) ||
          (px + 36.5) * (px + 36.5) + (pz + 22.5) * (pz + 22.5) < 256.0 ||
          (px - 21.2) * (px - 21.2) + (pz + 10.1) * (pz + 10.1) < 256.0;
      }

      // Update HRTF watchman patrol coordinate & crime-scene dread chromatic aberration
      for (let i = 0; i < registry.npcs.length; i++) {
        const npc = registry.npcs[i];
        if (npc.id === 'npc-truong-tuan' && !npc.disabled) {
          audio.setWatchmanPos?.(npc.pos.x, npc.pos.y, npc.pos.z);
          break;
        }
      }
      if (patinaPass) {
        let minClueSq = Infinity;
        for (let i = 0; i < registry.clues.length; i++) {
          const c = registry.clues[i];
          if (c.disabled || discoveredClues.has(c.id)) continue;
          const dx = c.pos.x - px;
          const dz = c.pos.z - pz;
          const dSq = dx * dx + dz * dz;
          if (dSq < minClueSq) minClueSq = dSq;
        }
        const targetDread = minClueSq < 256.0 ? 1.0 - Math.sqrt(minClueSq) / 16.0 : 0.0;
        clueProximityDread += (targetDread - clueProximityDread) * 0.25;
      }
    }

    if (patinaPass) {
      patinaPass.uniforms.uDread.value = Math.max(
        clueProximityDread,
        chaseAlertDread,
        Math.min(1.0, cutsceneDread)
      );
      if (patinaPass.uniforms.uDrunkAwaken) {
        patinaPass.uniforms.uDrunkAwaken.value = cutsceneDread;
      }
    }

    const doorSwingRes = registry.updateDoors(dt, px, pz);
    updateBuoyantBoats(registry.boats, playerPhysics, elapsed, dt, registry);
    terrainSystem.update(elapsed);
    archSystem.update(elapsed);

    const isStealthPaused =
      !isExploringVillage ||
      isPrologueActive ||
      anyModalVisible ||
      Boolean(mobileControls?.isPortraitBlocked?.());

    const playerIsSprintingNow = Boolean(
      !isStealthPaused &&
        _playerInputState.sprint &&
        !playerPhysics.isCrouched &&
        !playerPhysics.isExhausted &&
        actualSpeed > PLAYER_CONFIG.walkSpeed * 1.08
    );

    if (isIntroAlarmBannerVisible() && isInspectorOpen()) {
      closeInspectorPanel(false);
    }
    if (isStealthPaused || isInspectorOpen() || isIntroAlarmBannerVisible()) {
      hideNpcWhisperImmediate();
    } else if (whisperHideTimerSec > 0) {
      whisperHideTimerSec -= dt;
      if (whisperHideTimerSec <= 0) {
        hideNpcWhisperImmediate();
      }
    }

    if (dogBaitCalmRemainSec > 0 && !isStealthPaused) {
      dogBaitCalmRemainSec = Math.max(0, dogBaitCalmRemainSec - dt);
    }

    let activeSobriety = localSurvivalFallback.sobriety;
    if (!isStealthPaused) {
      const insideTrespass = isPlayerInsideBaKienCompound(px, pz);
      const hiddenInBanana = isPlayerInBananaBushZone(px, pz);
      let tickRes = null;
      if (mysteryCtrl && typeof mysteryCtrl.tickSurvival === 'function') {
        tickRes = mysteryCtrl.tickSurvival(dt, {
          isSprinting: playerIsSprintingNow,
          isInTrespassZone: insideTrespass,
          isHiddenInBanana: hiddenInBanana,
          stamina: playerPhysics.stamina,
          lanternMode: currentLanternMode,
        });
      } else {
        localSurvivalFallback.hoursRemaining = Math.max(
          0,
          localSurvivalFallback.hoursRemaining - dt / 50.0
        );
        localSurvivalFallback.sobriety = Math.max(
          0,
          localSurvivalFallback.sobriety - (1.4 / 60.0) * dt
        );
      }
      const mSnap = getMysteryStateSnapshot();
      activeSobriety = mSnap.survival.sobriety;
      if (tickRes?.blackoutResult) {
        applyAndPlaySoftFail(
          tickRes.blackoutResult.reason || 'blackout',
          null,
          tickRes.blackoutResult
        );
      } else if (tickRes?.triggeredBlackout || activeSobriety >= 86) {
        applyAndPlaySoftFail('blackout');
      } else if (tickRes?.trueGameOver || mSnap.survival.hoursRemaining <= 0) {
        openEndingVictoryModal('ending-3-bad');
      }

      const tremor01 =
        activeSobriety < 26 ? Math.min(1, (26 - activeSobriety) / 22) : 0;
      lantern.setTremorIntensity?.(tremor01);

      _npcBrainContext.playerX = px;
      _npcBrainContext.playerY = py;
      _npcBrainContext.playerFootY = playerPhysics.footY;
      _npcBrainContext.playerZ = pz;
      _npcBrainContext.playerSpeed = actualSpeed;
      _npcBrainContext.isCrouched = Boolean(playerPhysics.isCrouched);
      _npcBrainContext.isSprinting = playerIsSprintingNow;
      _npcBrainContext.lanternOn = currentLanternMode > 0;
      _npcBrainContext.lanternMode = currentLanternMode;
      _npcBrainContext.sobriety = activeSobriety;
      _npcBrainContext.suspicion = mSnap.survival.suspicion;
      _npcBrainContext.isWheezing = playerPhysics.stamina < 0.2;
      _npcBrainContext.dogBaitActive = dogBaitCalmRemainSec > 0;
      _npcBrainContext.softBumpOwnerId = latestSoftBumpOwnerId;
      _npcBrainContext.lightningVal =
        atmosphere?.getLightningIntensity?.() ?? fogUniforms.uFogLightning?.value ?? 0;
      _npcBrainContext.watchmenAgents = ecoSystem?.npcSystem?.getWatchmenAgents?.() || null;
      _npcBrainContext.stealthAlertLevel = stealthSystem?.getUiState?.()?.alertLevel || 'calm';
      _npcBrainContext.solvedGates = mSnap.solvedGatesSet;
      _npcBrainContext.mysteryState = mSnap;
    }

    if (patinaPass && patinaPass.uniforms.uDrunkAwaken && cutsceneDread <= 0.001) {
      const drunkSway =
        activeSobriety >= 66 ? Math.min(0.32, ((activeSobriety - 65) / 25) * 0.28) : 0;
      patinaPass.uniforms.uDrunkAwaken.value = drunkSway;
    }

    ecoSystem?.update?.(
      elapsed,
      dt,
      camera.position,
      isStealthPaused ? null : _npcBrainContext
    );

    _stealthPlayerState.x = px;
    _stealthPlayerState.y = py;
    _stealthPlayerState.footY = playerPhysics.footY;
    _stealthPlayerState.z = pz;
    _stealthPlayerState.speed = actualSpeed;
    _stealthPlayerState.mode = latestLocomotionMode;
    _stealthPlayerState.isCrouched = Boolean(playerPhysics.isCrouched);
    _stealthPlayerState.isSprinting = playerIsSprintingNow;
    _stealthPlayerState.stamina = Number.isFinite(playerPhysics.stamina) ? playerPhysics.stamina : 1.0;
    _stealthPlayerState.isExhausted = Boolean(playerPhysics.isExhausted);
    _stealthPlayerState.isWheezing = playerPhysics.stamina < 0.2;
    _stealthPlayerState.lanternMode = currentLanternMode;
    _stealthPlayerState.lanternOn = currentLanternMode > 0;
    _stealthPlayerState.sobriety = activeSobriety;
    _stealthPlayerState.isInsideWalledCompound = isPlayerInsideBaKienCompound(px, pz);
    _stealthPlayerState.dogBaitCalmActive = dogBaitCalmRemainSec > 0;
    _stealthPlayerState.surfaceType =
      typeof cachedOnHardSurface === 'string'
        ? cachedOnHardSurface
        : cachedOnHardSurface
          ? 'brick'
          : 'dirt';
    _stealthPlayerState.isIndoorSheltered =
      (typeof registry.getPlayerShelterFactor === 'function'
        ? registry.getPlayerShelterFactor(px, pz)
        : 0) > 0.45;
    _stealthPlayerState.isPaused = isStealthPaused;
    stealthSystem?.update?.(dt, _stealthPlayerState);
    if (!isStealthPaused) {
      syncStealthHudDirty();
    }

    atmosphere.update(elapsed, dt, camera.position);

    // Check if any door within 16m is actively swinging so lantern shadow updates at 60Hz+ during door motion
    let nearbyDoorSwinging = false;
    if (typeof doorSwingRes === 'boolean') {
      nearbyDoorSwinging = doorSwingRes;
    } else {
      for (let i = 0; i < registry.doors.length; i++) {
        const d = registry.doors[i];
        const dxD = d.pos.x - px;
        const dzD = d.pos.z - pz;
        if (dxD * dxD + dzD * dzD < 256.0 && Math.abs(d.vel || d.angVel || 0) > 0.01) {
          nearbyDoorSwinging = true;
          break;
        }
      }
    }
    syncMobileHudDirty(anyModalVisible, false);
    lantern.update(
      elapsed,
      Math.min(1.2, actualSpeed / PLAYER_CONFIG.walkSpeed),
      nearbyDoorSwinging
    );
    camera.getWorldDirection(forwardVec);
    audio.syncListener?.(camera.position, forwardVec, camera.up);
    audio.update(elapsed, dt, actualSpeed, cachedOnHardSurface, isWadingStep);

    // Always route both `cinematic` and `light` tiers through `composer.render()` so scene materials
    // never toggle `TONE_MAPPING` #defines (eliminating the 11.65s [G] shader-recompile freeze!).
    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  // Lightweight read-only QA walkthrough hook for first-person route verification
  window.__VILLAGE_QA__ = {
    isReady: () => isWorldReady,
    isStreamComplete: () => isBackgroundStreamComplete,
    waitForStream: () => backgroundStreamPromise,
    disposeSession,
    reenterSession: () => initLangVuDai(),
    pauseLoop: (v) => { qaPaused = Boolean(v); },
    enterFp: (opts) => {
      if (opts && opts.direct) {
        enterFirstPerson();
      } else if (enterFirstPersonImpl) {
        enterFirstPersonImpl();
      }
    },
    playIntro: () => {
      startStoryPrologue(true);
      return true;
    },
    skipIntro: () => {
      introDirector?.skipToAwakening?.();
      return true;
    },
    triggerMoAlarm: () => {
      hasTriggeredKilnMoAlarm = true;
      fireMoAlarmWithUiGuard();
      return true;
    },
    getIntroState: () => ({
      isPlaying: Boolean(introDirector?.isPlaying?.()),
      isAwakening: Boolean(introDirector?.isAwakening?.()),
      isExtortActive: Boolean(introDirector?.isExtortActive?.()),
      isInCutsceneCameraControl,
      hasPlayedStoryPrologue,
      hasTriggeredKilnMoAlarm,
      isCrouched: Boolean(playerPhysics.isCrouched),
      cutsceneDread: +cutsceneDread.toFixed(3),
    }),
    stealthSystem,
    getStealthState: () => ({
      ...(stealthSystem?.getUiState?.() || {}),
      stamina: +(playerPhysics.stamina ?? 1).toFixed(3),
      isExhausted: Boolean(playerPhysics.isExhausted),
      lanternOn: Boolean(lantern.isOn?.()),
      wasLanternDousedByWater,
      locomotionMode: playerPhysics.locomotionMode,
      isCaptureActive: Boolean(introDirector?.isCaptureActive?.()),
      gameoverModalExists: Boolean(document.getElementById('gameover-modal')),
      victoryOpen: isVictoryOpen(),
      foundClues: getFoundStoryClueCount(),
      totalClues: getTotalStoryClues(),
    }),
    getCaptureState: () => {
      const btn = document.getElementById('btn-capture-restart');
      let restartBtnVisible = false;
      if (btn) {
        const st = window.getComputedStyle(btn);
        const rect = btn.getBoundingClientRect();
        restartBtnVisible =
          st.display !== 'none' &&
          st.visibility !== 'hidden' &&
          Number(st.opacity) > 0.05 &&
          rect.width > 0 &&
          rect.height > 0;
      }
      return {
        isCaptureActive: Boolean(introDirector?.isCaptureActive?.()),
        isCapturePlaying: Boolean(introDirector?.isCapturePlaying?.()),
        isCaptureEnded: Boolean(introDirector?.isCaptureEnded?.()),
        captureElapsed: +(introDirector?.getCaptureElapsed?.() || 0).toFixed(2),
        restartBtnVisible,
        gameoverModalExists: Boolean(document.getElementById('gameover-modal')),
        foundClues: getFoundStoryClueCount(),
      };
    },
    confirmCaptureRestart: () => {
      audio.unlockFromGesture?.();
      audio.ensureStarted();
      introDirector?.confirmCaptureRestart?.();
      return true;
    },
    hasLineOfSight: (x0, y0, z0, x1, y1, z1) =>
      typeof registry.hasLineOfSight === 'function'
        ? registry.hasLineOfSight(x0, y0, z0, x1, y1, z1)
        : null,
    getPlayerPose: () => ({
      x: +camera.position.x.toFixed(2),
      y: +camera.position.y.toFixed(2),
      z: +camera.position.z.toFixed(2),
      footY: +playerPhysics.footY.toFixed(2),
      yaw: +camera.rotation.y.toFixed(3),
      pitch: +camera.rotation.x.toFixed(3),
      isCrouched: Boolean(playerPhysics.isCrouched),
    }),
    throwShard: () => triggerThrowDogBaitAction(),
    throwDogBait: () => triggerThrowDogBaitAction(),
    setLantern: (modeOrOn) => setLanternModeWithUi(modeOrOn, true),
    cycleLantern: () => cycleLanternModeAction(),
    forceAllCluesReady: () => {
      const snapBefore = getMysteryStateSnapshot();
      const prevSob = snapBefore.survival.sobriety;
      const prevSusp = snapBefore.survival.suspicion;
      const needTempGolden = prevSob < 26 || prevSob > 65;
      const needTempSusp = prevSusp >= 60;
      if (needTempGolden) {
        localSurvivalFallback.sobriety = 45;
        mysteryCtrl?.setSobriety?.(45);
      }
      if (needTempSusp) {
        localSurvivalFallback.suspicion = 45;
        mysteryCtrl?.setSuspicion?.(45);
      }
      const orderedIds = [
        'clue-ba-la-ngon-bep',
        ...CANONICAL_15_CLUES.map((c) => c.id).filter((id) => id !== 'clue-ba-la-ngon-bep'),
      ];
      for (const cid of orderedIds) {
        discoveredClues.add(cid);
        localSurvivalFallback.pinnedClueIds.add(cid);
        mysteryCtrl?.discoverClue?.(cid, { lanternMode: 2 });
      }
      for (let i = 0; i < registry.clues.length; i++) {
        const c = registry.clues[i];
        if (!isNonStoryLocalEntry(c) && !discoveredClues.has(c.id)) {
          discoveredClues.add(c.id);
          localSurvivalFallback.pinnedClueIds.add(c.id);
          mysteryCtrl?.discoverClue?.(c.id, { lanternMode: 2 });
        }
      }
      if (needTempGolden) {
        localSurvivalFallback.sobriety = prevSob;
        mysteryCtrl?.setSobriety?.(prevSob);
      }
      if (needTempSusp) {
        localSurvivalFallback.suspicion = prevSusp;
        mysteryCtrl?.setSuspicion?.(prevSusp);
      }
      stashAllToKilnWall();
      return getFoundStoryClueCount();
    },
    survival: {
      getState: () => getMysteryStateSnapshot().survival,
      setSobriety: (val) => {
        const clamped = Math.max(0, Math.min(100, Number(val) || 0));
        localSurvivalFallback.sobriety = clamped;
        mysteryCtrl?.setSobriety?.(clamped);
        lantern.setTremorIntensity?.(clamped < 26 ? Math.min(1, (26 - clamped) / 22) : 0);
        syncStealthHudDirty();
        if (isBrickWallOpen()) renderBrickWallModal();
        return getMysteryStateSnapshot().survival;
      },
      setSuspicion: (val) => {
        const clamped = Math.max(0, Math.min(100, Number(val) || 0));
        localSurvivalFallback.suspicion = clamped;
        mysteryCtrl?.setSuspicion?.(clamped);
        syncStealthHudDirty();
        return getMysteryStateSnapshot().survival;
      },
      setHoursRemaining: (val) => {
        const clamped = Math.max(0, Math.min(72, Number(val) || 0));
        localSurvivalFallback.hoursRemaining = clamped;
        mysteryCtrl?.setHoursRemaining?.(clamped);
        syncStealthHudDirty();
        return getMysteryStateSnapshot().survival;
      },
      drinkWine: (freeSip = false) => drinkWineAction(freeSip),
      eatChaoHanh: () => eatChaoHanhAction(),
      cycleLantern: () => cycleLanternModeAction(),
      setLanternMode: (m) => setLanternModeWithUi(m, true),
      throwDogBait: () => triggerThrowDogBaitAction(),
      feignDrunk: () => triggerFeignDrunkAction(),
      slashFaceExtort: (npcId = 'npc-doi-tao') => executeSlashFaceExtort(npcId),
      presentEvidence: (npcId, clueId) => mysteryCtrl?.presentEvidenceToNpc?.(npcId, clueId),
      setSuspectStamp: (npcId, stamp) => mysteryCtrl?.setSuspectStamp?.(npcId, stamp),
      setIndictmentSlot: (slotKey, val) => mysteryCtrl?.setIndictmentSlot?.(slotKey, val),
      getSuspects: () => mysteryCtrl?.getSuspects?.() || [],
      stashToKilnWall: () => stashAllToKilnWall(),
      assignThiNoTask: (taskKey = 'fetch_dog_bait') => assignThiNoTaskAction(taskKey),
      restAtKiln: (hours = 6) => restAtKilnAction(hours),
      triggerSoftFail: (reason = 'captured') => applyAndPlaySoftFail(reason),
    },
    mystery: {
      getState: () => {
        const snap = getMysteryStateSnapshot();
        return {
          ...snap.raw,
          discoveredClueIds: snap.discoveredClueIds,
          completedExperiments: snap.completedExperiments,
          solvedGates: snap.solvedGates,
          carriedTangibles: snap.carriedTangibles,
          pinnedClueIds: snap.pinnedClueIds,
          survival: snap.survival,
          hasEatenChaoHanh: snap.hasEatenChaoHanh,
          hasBrassKey: snap.hasBrassKey,
          hasOriginalLedger: snap.hasOriginalLedger,
          brickWallOpen: isBrickWallOpen(),
          trialOpen: isTrialOpen(),
          victoryOpen: isVictoryOpen(),
          activeEndingBadge: victoryEndingBadgeEl?.dataset?.ending || null,
          radarText: radarEl?.textContent || '',
        };
      },
      discoverClue: (clueId, bypassGate = false) => {
        if (!bypassGate) {
          const check = checkCanInspectClue(clueId);
          if (!check.allowed) {
            const recLocked = lookupClueRecord(clueId);
            showSimpleInspector(
              'CHƯA ĐỦ ĐIỀU KIỆN KHÁM XÉT PHÁP Y',
              recLocked.title,
              'Chí Phèo chưa thể thu thập vật chứng này.',
              check.reason
            );
            return { ok: false, allowed: false, reason: check.reason };
          }
        }
        const snapBefore = getMysteryStateSnapshot();
        const prevSob = snapBefore.survival.sobriety;
        const prevSusp = snapBefore.survival.suspicion;
        if (bypassGate) {
          if (prevSob < 26 || prevSob > 65) mysteryCtrl?.setSobriety?.(45);
          if (prevSusp >= 60) mysteryCtrl?.setSuspicion?.(45);
        }
        discoveredClues.add(clueId);
        const rec = lookupClueRecord(clueId);
        if (rec.isStolenTangible && !isPlayerInsideKilnSafeHouse()) {
          localSurvivalFallback.carriedTangibles.add(clueId);
        } else if (isPlayerInsideKilnSafeHouse()) {
          localSurvivalFallback.pinnedClueIds.add(clueId);
        }
        if (clueId === 'clue-ao-lua-so-no-buong') {
          localSurvivalFallback.hasOriginalLedger = true;
        }
        const effLamp = bypassGate ? 2 : currentLanternMode;
        const res =
          mysteryCtrl?.discoverClue?.(clueId, { lanternMode: effLamp }) ||
          mysteryCtrl?.onClueDiscovered?.(clueId, { lanternMode: effLamp }) ||
          { ok: true, clueId };
        if (bypassGate) {
          if (prevSob < 26 || prevSob > 65) mysteryCtrl?.setSobriety?.(prevSob);
          if (prevSusp >= 60) mysteryCtrl?.setSuspicion?.(prevSusp);
        }
        syncClueProgressUi();
        updateCompassAndRadar();
        syncStealthHudDirty();
        openForensicClueInspector(rec, false, '');
        if (!isStandaloneStaticMode) {
          fetch('/api/world/clues/discover', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clueId }),
          }).catch(() => null);
        }
        return { ok: true, allowed: true, clueId, ...res };
      },
      runExperiment: (experimentId) => executeMysteryExperiment(experimentId),
      solveGate: (gateId, selectedClueIds, bypassLocation = true) =>
        attemptSolveLogicGate(gateId, selectedClueIds, bypassLocation),
      openBrickWall: (withGlide = true) => openBrickWallModal(withGlide),
      closeBrickWall: () => closeBrickWallModal(),
      stashToKilnWall: () => stashAllToKilnWall(),
      startTrial: () => launchCourtroomOrEarlyEnding(),
      submitProvocation: (choiceId) => handleTrialProvocationSubmit(choiceId),
      submitEvidence: (clueId) => handleTrialEvidenceSubmit(clueId),
      chooseFinale: (choiceId) => handleTrialFinaleChoice(choiceId),
      getClueHotspots: () =>
        registry.clues
          .filter((c) => !isNonStoryLocalEntry(c))
          .map((c) => ({
            id: c.id,
            title: c.title,
            prompt: c.prompt,
            x: +c.pos.x.toFixed(2),
            y: +c.pos.y.toFixed(2),
            z: +c.pos.z.toFixed(2),
            radius: +Number(c.radius || 3.2).toFixed(2),
            disabled: Boolean(c.disabled),
            discovered: discoveredClues.has(c.id),
          })),
    },
    triggerCaptureTest: () => {
      camera.getWorldDirection(forwardVec);
      if (typeof stealthSystem?.forceTriggerCaptureNearPlayer === 'function') {
        stealthSystem.forceTriggerCaptureNearPlayer(
          camera.position.x,
          playerPhysics.footY,
          camera.position.z,
          forwardVec.x,
          forwardVec.z
        );
      } else {
        handleWatchmanCaptured({
          x: camera.position.x,
          y: camera.position.y,
          footY: playerPhysics.footY,
          z: camera.position.z,
          watchmanX: camera.position.x + forwardVec.x * 1.22,
          watchmanY: playerPhysics.footY,
          watchmanZ: camera.position.z + forwardVec.z * 1.22,
          watchmanLabel: 'Tuần Đinh',
        });
      }
      return Boolean(introDirector?.isCaptureActive?.());
    },
    triggerVictoryTest: () => {
      if (stealthSystem?.triggerVictoryDrum) {
        stealthSystem.triggerVictoryDrum();
      } else {
        openVictoryModal();
      }
      return isVictoryOpen();
    },
    getNpcBrainState: () => ({
      npcs: ecoSystem?.npcSystem?.getNpcBrainDiagnostics?.() || null,
      dogs: ecoSystem?.getDogBrainDiagnostics?.() || null,
      lastWhisper: lastWhisperRecord,
      whisperVisible: Boolean(
        npcWhisperStrip && npcWhisperStrip.classList.contains('is-visible')
      ),
    }),
    clearBrainCooldowns: () => {
      clearNpcBrainCooldowns();
      lastWhisperRecord = null;
      return true;
    },
    restartHardcore: (replayPrologue = false) => restartHardcoreFromBeginning(replayPrologue),
    stepGameplay(steps = 20, dtStep = 0.05, inputOverride = null) {
      let lastMove = null;
      const inp = inputOverride || {
        forward: false,
        backward: false,
        left: false,
        right: false,
        sprint: false,
        crouch: Boolean(playerPhysics.isCrouched),
        zoom: false,
      };
      if (latestSimTimeSec <= 0) {
        latestSimTimeSec = clock.elapsedTime || 0.05;
      }
      for (let i = 0; i < steps; i++) {
        latestSimTimeSec += dtStep;
        const capActive = Boolean(introDirector?.isCaptureActive?.());
        const extActive = Boolean(introDirector?.isExtortActive?.());
        if (capActive || extActive || introDirector?.isPlaying?.() || introDirector?.isAwakening?.()) {
          hideNpcWhisperImmediate();
          introDirector?.update?.(dtStep);
          syncAllWorldLodAtCamera();
          ecoSystem?.update?.(latestSimTimeSec, dtStep, camera.position, null);
          atmosphere.update(latestSimTimeSec, dtStep, camera.position);
          if (patinaPass) {
            patinaPass.uniforms.uDread.value = Math.max(
              clueProximityDread,
              Math.min(1.0, cutsceneDread)
            );
            if (patinaPass.uniforms.uDrunkAwaken) {
              patinaPass.uniforms.uDrunkAwaken.value = cutsceneDread;
            }
          }
          if (capActive || extActive || !isExploringVillage) continue;
        }
        lastMove = playerPhysics.update(dtStep, inp, camera);
        if (
          !inp.sprint &&
          playerPhysics.stamina < 1.0 &&
          discoveredClues.has('clue-chi-pheo')
        ) {
          playerPhysics.stamina = Math.min(1.0, playerPhysics.stamina + (dtStep / 4.2) * 0.2);
          if (playerPhysics.isExhausted && playerPhysics.stamina >= 0.28) {
            playerPhysics.isExhausted = false;
          }
        }
        latestLocomotionMode = lastMove.mode || 'dry';
        latestSoftBumpOwnerId = lastMove.softBumpOwnerId || null;
        if (lastMove.enteredDeepSwim || latestLocomotionMode === 'swim') {
          if (lantern.isOn?.()) {
            setLanternEnabledWithUi(false, false, 'Tắt (Ngấm nước)');
            wasLanternDousedByWater = true;
          }
        } else if (latestLocomotionMode === 'dry' && wasLanternDousedByWater) {
          wasLanternDousedByWater = false;
          setLanternEnabledWithUi(true, false);
        }
        registry.updateDoors(dtStep, camera.position.x, camera.position.z);

        const stepSprinting = Boolean(
          inp.sprint &&
            !playerPhysics.isCrouched &&
            !playerPhysics.isExhausted &&
            lastMove.speed > PLAYER_CONFIG.walkSpeed * 1.08
        );
        if (isIntroAlarmBannerVisible() && isInspectorOpen()) {
          closeInspectorPanel(false);
        }
        if (isInspectorOpen()) {
          const dInspX = camera.position.x - inspectorOpenedAtPos.x;
          const dInspZ = camera.position.z - inspectorOpenedAtPos.z;
          if (dInspX * dInspX + dInspZ * dInspZ > 9.0) {
            closeInspectorPanel(true);
          } else {
            hideInteractPromptImmediate();
          }
        }
        if (isInspectorOpen() || isIntroAlarmBannerVisible()) {
          hideNpcWhisperImmediate();
        } else if (whisperHideTimerSec > 0) {
          whisperHideTimerSec -= dtStep;
          if (whisperHideTimerSec <= 0) hideNpcWhisperImmediate();
        }
        if (dogBaitCalmRemainSec > 0) {
          dogBaitCalmRemainSec = Math.max(0, dogBaitCalmRemainSec - dtStep);
        }
        const stepTickRes = mysteryCtrl?.tickSurvival?.(dtStep, {
          isSprinting: stepSprinting,
          isInTrespassZone: isPlayerInsideBaKienCompound(camera.position.x, camera.position.z),
          isHiddenInBanana: isPlayerInBananaBushZone(camera.position.x, camera.position.z),
          stamina: playerPhysics.stamina,
          lanternMode: currentLanternMode,
        });
        if (stepTickRes?.blackoutResult) {
          applyAndPlaySoftFail(
            stepTickRes.blackoutResult.reason || 'blackout',
            null,
            stepTickRes.blackoutResult
          );
          break;
        }
        const mStepSnap = getMysteryStateSnapshot();
        const stepSob = mStepSnap.survival.sobriety;
        lantern.setTremorIntensity?.(stepSob < 26 ? Math.min(1, (26 - stepSob) / 22) : 0);

        _npcBrainContext.playerX = camera.position.x;
        _npcBrainContext.playerY = camera.position.y;
        _npcBrainContext.playerFootY = playerPhysics.footY;
        _npcBrainContext.playerZ = camera.position.z;
        _npcBrainContext.playerSpeed = lastMove.speed;
        _npcBrainContext.isCrouched = Boolean(playerPhysics.isCrouched);
        _npcBrainContext.isSprinting = stepSprinting;
        _npcBrainContext.lanternOn = currentLanternMode > 0;
        _npcBrainContext.lanternMode = currentLanternMode;
        _npcBrainContext.sobriety = stepSob;
        _npcBrainContext.suspicion = mStepSnap.survival.suspicion;
        _npcBrainContext.isWheezing = playerPhysics.stamina < 0.2;
        _npcBrainContext.dogBaitActive = dogBaitCalmRemainSec > 0;
        _npcBrainContext.softBumpOwnerId = latestSoftBumpOwnerId;
        _npcBrainContext.lightningVal =
          atmosphere?.getLightningIntensity?.() ?? fogUniforms.uFogLightning?.value ?? 0;
        _npcBrainContext.watchmenAgents = ecoSystem?.npcSystem?.getWatchmenAgents?.() || null;
        _npcBrainContext.stealthAlertLevel = stealthSystem?.getUiState?.()?.alertLevel || 'calm';
        _npcBrainContext.solvedGates = mStepSnap.solvedGatesSet;
        _npcBrainContext.mysteryState = mStepSnap;

        ecoSystem?.update?.(latestSimTimeSec, dtStep, camera.position, _npcBrainContext);

        _stealthPlayerState.x = camera.position.x;
        _stealthPlayerState.y = camera.position.y;
        _stealthPlayerState.footY = playerPhysics.footY;
        _stealthPlayerState.z = camera.position.z;
        _stealthPlayerState.speed = lastMove.speed;
        _stealthPlayerState.mode = latestLocomotionMode;
        _stealthPlayerState.isCrouched = Boolean(playerPhysics.isCrouched);
        _stealthPlayerState.isSprinting = stepSprinting;
        _stealthPlayerState.stamina = Number.isFinite(playerPhysics.stamina) ? playerPhysics.stamina : 1.0;
        _stealthPlayerState.isExhausted = Boolean(playerPhysics.isExhausted);
        _stealthPlayerState.isWheezing = playerPhysics.stamina < 0.2;
        _stealthPlayerState.lanternMode = currentLanternMode;
        _stealthPlayerState.lanternOn = currentLanternMode > 0;
        _stealthPlayerState.sobriety = stepSob;
        _stealthPlayerState.isInsideWalledCompound = isPlayerInsideBaKienCompound(
          camera.position.x,
          camera.position.z
        );
        _stealthPlayerState.dogBaitCalmActive = dogBaitCalmRemainSec > 0;
        _stealthPlayerState.surfaceType =
          typeof registry.getFootstepSurfaceType === 'function'
            ? registry.getFootstepSurfaceType(camera.position.x, camera.position.z)
            : 'dirt';
        _stealthPlayerState.isIndoorSheltered =
          (typeof registry.getPlayerShelterFactor === 'function'
            ? registry.getPlayerShelterFactor(camera.position.x, camera.position.z)
            : 0) > 0.45;
        _stealthPlayerState.isPaused = false;
        stealthSystem?.update?.(dtStep, _stealthPlayerState);
        syncStealthHudDirty();
      }
      if (composer) composer.render();
      else renderer.render(scene, camera);
      return this.getStealthState();
    },
    setEyeView(x, z, lookX, lookY, lookZ, eyeH = PLAYER_CONFIG.standEyeHeight) {
      abortPrologueForExternalMode();
      qaPaused = true;
      isExploringVillage = true;
      startOverlay?.classList.add('hidden');
      hud?.classList.remove('hidden');
      const gy = registry.getSurfaceElevation(x, z, getTerrainElevation(x, z));
      const y = gy + eyeH;
      camera.position.set(x, y, z);
      camera.lookAt(lookX, lookY, lookZ);
      playerPhysics.syncFromCamera(camera);
      camera.getWorldDirection(forwardVec);
      terrainSystem.updateDistanceLOD(x, z, y, forwardVec.x, forwardVec.z);
      archSystem.updateDistanceLOD(x, z, y, forwardVec.x, forwardVec.z);
      ecoSystem?.updateDistanceLOD?.(x, z, y, forwardVec.x, forwardVec.z);
      mobileControls?.setVisible?.(true);
      lantern.rig.visible = true;
      lantern.setEnabled(true);
      lantern.requestShadowRefresh?.();
      lantern.update(0.1, 0.25, true);
      atmosphere.update(0.1, 1.0, camera.position);
      if (composer) composer.render();
      else renderer.render(scene, camera);
      return { x, y: +y.toFixed(2), z, gy: +gy.toFixed(2) };
    },
    setTopView(x, y, z, lookX, lookY, lookZ) {
      abortPrologueForExternalMode();
      qaPaused = true;
      isExploringVillage = false;
      startOverlay?.classList.add('hidden');
      hud?.classList.add('hidden');
      camera.position.set(x, y, z);
      camera.lookAt(lookX, lookY, lookZ);
      camera.getWorldDirection(forwardVec);
      terrainSystem.updateDistanceLOD(x, z, y, forwardVec.x, forwardVec.z);
      archSystem.updateDistanceLOD(x, z, y, forwardVec.x, forwardVec.z);
      ecoSystem?.updateDistanceLOD?.(x, z, y, forwardVec.x, forwardVec.z);
      mobileControls?.setVisible?.(false);
      lantern.rig.visible = false;
      lantern.update(0.1, 0.0, false);
      atmosphere.update(0.1, 1.0, camera.position);
      if (composer) composer.render();
      else renderer.render(scene, camera);
      return { x, y, z };
    },
    getCounts() {
      return {
        clues: registry.clues.length,
        npcs: registry.npcs.length,
        doors: registry.doors.length,
        entities: registry.editableEntities.size,
        standaloneMode: isStandaloneStaticMode,
      };
    },
    getPerfStats() {
      // Measure real scene drawCalls & triangles into offscreen scene target (avoids null-target TONE_MAPPING recompile!)
      let sceneCalls = 0;
      let sceneTris = 0;
      if (composer) {
        const targetRt = screenSpaceFogActive && msaaSceneRt ? msaaSceneRt : composer.readBuffer;
        const prevMask = camera.layers.mask;
        camera.layers.enableAll();
        renderer.setRenderTarget(targetRt);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        camera.layers.mask = prevMask;
        sceneCalls = renderer.info.render.calls;
        sceneTris = renderer.info.render.triangles;
      } else {
        renderer.render(scene, camera);
        sceneCalls = renderer.info.render.calls;
        sceneTris = renderer.info.render.triangles;
      }
      const t0 = performance.now();
      for (let i = 0; i < 3; i++) {
        if (composer) composer.render();
        else renderer.render(scene, camera);
      }
      const avgMs = (performance.now() - t0) / 3;
      const rafStats = getRealRafPercentiles();
      return {
        avgFrameMs: +avgMs.toFixed(2),
        rAF_p50Ms: rafStats.p50,
        rAF_p95Ms: rafStats.p95,
        qualityTier: highQualityPost ? 'cinematic' : 'light',
        effectiveDpr: +currentEffectiveDpr.toFixed(2),
        dynamicResScale: +dynamicResScale.toFixed(2),
        drawCalls: sceneCalls,
        triangles: sceneTris,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
      };
    },
    findEntity(prefix) {
      for (const [id, e] of registry.editableEntities.entries()) {
        if (id.startsWith(prefix) && !e.deleted) {
          return { id, x: e.x, y: e.y, z: e.z, scale: e.scale || 1 };
        }
      }
      return null;
    },
    getSpatialAuditData() {
      const box3 = new THREE.Box3();
      const size3 = new THREE.Vector3();
      const center3 = new THREE.Vector3();
      const entities = [];
      for (const [id, e] of registry.editableEntities.entries()) {
        let bbox = null;
        if (!e.deleted && e.object3D) {
          e.object3D.updateMatrixWorld(true);
          box3.setFromObject(e.object3D);
          if (!box3.isEmpty()) {
            box3.getSize(size3);
            box3.getCenter(center3);
            bbox = {
              cx: +center3.x.toFixed(2),
              cy: +center3.y.toFixed(2),
              cz: +center3.z.toFixed(2),
              sx: +size3.x.toFixed(2),
              sy: +size3.y.toFixed(2),
              sz: +size3.z.toFixed(2),
            };
          }
        }
        entities.push({
          id,
          label: e.label,
          cat: e.category,
          prefab: e.prefabType || '',
          x: +e.x.toFixed(2),
          y: +e.y.toFixed(2),
          z: +e.z.toFixed(2),
          rotY: +e.rotY.toFixed(4),
          rotDeg: +(e.rotY * 180 / Math.PI).toFixed(1),
          scale: +(e.scale || 1).toFixed(3),
          deleted: Boolean(e.deleted),
          isSpawned: Boolean(e.isSpawned),
          bbox,
        });
      }
      const bundles = {};
      if (ecoSystem?.instancedBundles) {
        for (const [k, meta] of ecoSystem.instancedBundles.entries()) {
          const tr = meta.bundle?.transforms || [];
          bundles[k] = {
            total: tr.length,
            alive: tr.filter((t) => !t.deleted).length,
          };
        }
      }
      return {
        entities,
        roadCorridors: registry.roadCorridors.map((r) => ({
          key: r.key,
          halfWidth: +r.halfWidth.toFixed(2),
          points: r.points,
        })),
        footprints: registry.footprints
          .filter((f) => f.enabled !== false)
          .map((f) => ({
            ownerId: f.ownerId || '',
            tag: f.tag || '',
            cx: +(f.cx ?? (f.minX + f.maxX) * 0.5).toFixed(2),
            cz: +(f.cz ?? (f.minZ + f.maxZ) * 0.5).toFixed(2),
            sx: +(f.sx ?? (f.maxX - f.minX)).toFixed(2),
            sz: +(f.sz ?? (f.maxZ - f.minZ)).toFixed(2),
            rotY: +(f.rotY || 0).toFixed(4),
          })),
        bundles,
      };
    },
    getActiveInteraction() {
      activeCandidate = findBestInteraction();
      return activeCandidate ? { type: activeCandidate.type, label: activeCandidate.label, id: activeCandidate.item?.id } : null;
    },
    async pressInteractAndAdvance(seconds = 1.1) {
      activeCandidate = findBestInteraction();
      if (!activeCandidate) return { ok: false, reason: 'no_candidate' };
      const labelBefore = activeCandidate.label;
      await triggerInteraction();
      const steps = Math.max(10, Math.ceil(seconds / 0.025));
      for (let i = 0; i < steps; i++) {
        registry.updateDoors(0.025, camera.position.x, camera.position.z);
      }
      const after = findBestInteraction();
      return {
        ok: true,
        triggered: labelBefore,
        afterLabel: after?.label || null,
        doorOpen: activeCandidate.item?.isOpen ?? null,
        colliderEnabled: activeCandidate.item?.collider?.enabled ?? null,
        rotY: activeCandidate.item?.currentRotY !== undefined ? +activeCandidate.item.currentRotY.toFixed(2) : null,
      };
    },
    triggerLightningStrike(azimuth = null) {
      const nowElapsed = clock.getElapsedTime();
      atmosphere.triggerLightningStrike(azimuth, nowElapsed - 0.16);
      atmosphere.update(nowElapsed, 0.016, camera.position);
      return { ok: true, elapsed: nowElapsed };
    },
    getDoorsSummary() {
      return registry.doors.map((d) => ({
        id: d.id,
        isOpen: d.isOpen,
        colliderEnabled: Boolean(d.collider?.enabled),
        x: +d.pos.x.toFixed(2),
        y: +d.pos.y.toFixed(2),
        z: +d.pos.z.toFixed(2),
      }));
    },
    walkSegment(x0, z0, x1, z1, steps = 40, crouch = false) {
      abortPrologueForExternalMode();
      qaPaused = true;
      const dx = x1 - x0;
      const dz = z1 - z0;
      const dist = Math.hypot(dx, dz);
      const yaw = Math.atan2(-dx, -dz);
      const eyeH = crouch ? PLAYER_CONFIG.crouchEyeHeight : PLAYER_CONFIG.standEyeHeight;
      const startY = registry.getSurfaceElevation(x0, z0, getTerrainElevation(x0, z0)) + eyeH;
      camera.position.set(x0, startY, z0);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(0, yaw, 0);
      playerPhysics.syncFromCamera(camera);
      playerPhysics.isCrouched = Boolean(crouch);
      const dt = 0.05;
      const speedRef = crouch ? PLAYER_CONFIG.crouchSpeed : PLAYER_CONFIG.walkSpeed;
      const maxIter = Math.max(steps, Math.ceil((dist / speedRef) / dt) + 40);
      let minDist = Infinity;
      let stuckSteps = 0;
      let prevX = x0;
      let prevZ = z0;
      for (let i = 0; i < maxIter; i++) {
        const curX = camera.position.x;
        const curZ = camera.position.z;
        const remX = x1 - curX;
        const remZ = z1 - curZ;
        const rem = Math.hypot(remX, remZ);
        if (rem < minDist) minDist = rem;
        if (rem < 0.45) {
          return {
            ok: true,
            reached: true,
            isCrouched: playerPhysics.isCrouched,
            finalDist: +rem.toFixed(2),
            endX: +curX.toFixed(2),
            endZ: +curZ.toFixed(2),
            endY: +camera.position.y.toFixed(2),
          };
        }
        const steerYaw = Math.atan2(-remX, -remZ);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = steerYaw;
        camera.rotation.x = 0;
        playerPhysics.update(
          dt,
          {
            forward: true,
            backward: false,
            left: false,
            right: false,
            sprint: false,
            crouch: Boolean(crouch),
            zoom: false,
          },
          camera
        );
        if (Math.hypot(camera.position.x - prevX, camera.position.z - prevZ) < 0.015) {
          stuckSteps++;
          if (stuckSteps > 12) {
            return {
              ok: false,
              reached: false,
              isCrouched: playerPhysics.isCrouched,
              stuckAt: [+camera.position.x.toFixed(2), +camera.position.z.toFixed(2)],
              finalDist: +rem.toFixed(2),
            };
          }
        } else {
          stuckSteps = 0;
        }
        prevX = camera.position.x;
        prevZ = camera.position.z;
      }
      return {
        ok: minDist < 0.75,
        reached: minDist < 0.75,
        isCrouched: playerPhysics.isCrouched,
        finalDist: +minDist.toFixed(2),
        endX: +camera.position.x.toFixed(2),
        endZ: +camera.position.z.toFixed(2),
      };
    },
  };

  animate();
}

initLangVuDai().catch((err) => {
  console.error('[LangVuDai] Fatal initialization error:', err);
  const errorBanner = document.getElementById('error-banner');
  if (errorBanner) {
    errorBanner.textContent = `Lỗi khởi tạo Làng Vũ Đại: ${err.message}`;
    errorBanner.classList.remove('hidden');
  }
});
