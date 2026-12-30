import { createInteractionHint, shortHotspot, shortConversation } from './ui/interactionHint.js';
import { mountCaseDesk } from './ui/caseDesk.js';
import { createFrameMeter } from './gameplay/frameMeter.js';
import { createMobileResolution, computeRenderTargetMetrics } from './gameplay/mobileResolution.js';
import { createMobileWall } from './ui/mobileWall.js';
import { placeCaseProps, preloadCaseProps, visibleProp } from './world/systems/caseProps.js';
import { createPropViewer } from './ui/propViewer.js';
import { setupMobilePlate } from './ui/mobilePlate.js';
import { createPauseMenuController } from './ui/pauseMenuController.js';
import { describeClue, observations, questions } from './gameplay/discovery.js';
import { createEndingDirector } from './gameplay/endingDirector.js';
import { createRunSave } from './gameplay/runSave.js';
import { BAIT_DURATION } from './gameplay/dogBait.js';
import { createStoryDialog, storyScreens } from './gameplay/storyBranchSystem.js';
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
import { createWetFootprints } from './world/wetFootprints.js';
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
import { createVoiceEngine } from './audio/voiceEngine.js';
import {
  getForensicPlateDataUrl,
  getSuspectPortraitDataUrl,
  preloadAllCluePhotos,
} from './ui/forensicSketchPlates.js';

async function initLangVuDai() {
  const sessionAbort = new AbortController();
  const { signal: sessionSignal } = sessionAbort;
  // Let the browser fetch the world data while fonts and WebGL initialize.
  const staticVillage = document.documentElement.hasAttribute('data-static-village');
  const staticManifest = staticVillage ? fetch('/data/village-manifest.json').catch(() => null) : null;
  const manifestRequests = staticVillage ? [] : Promise.all([
    fetch('/api/world/manifest').catch(() => null),
    fetch('/api/world/save', { cache: 'no-store' }).catch(() => null),
    fetch('/api/world/layout').catch(() => null),
  ]);
  // Canvas textures keep the first rasterized glyphs until the scene is rebuilt.
  if (document.fonts) {
    const sample = 'Chí sắp quá chén · Uống thêm · Ổ rơm · Vũ Đại';
    const faces = ['500 16px "Noto Serif"', '700 22px "Noto Serif"', 'italic 16px "Noto Serif"',
      '400 15px "Be Vietnam Pro"', '500 15px "Be Vietnam Pro"', '600 15px "Be Vietnam Pro"'];
    await Promise.allSettled(faces.map(face => document.fonts.load(face, sample)));
  }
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
const pillVoice = document.getElementById('pill-voice');
  const pillQuality = document.getElementById('pill-quality');

  const reticleEl = document.getElementById('reticle');
  const interactPromptEl = document.getElementById('interact-prompt');
  const interactLabelEl = document.getElementById('interact-label');

  const inspectorPanel = document.getElementById('inspector-panel');
  const inspectorTag = document.getElementById('inspector-tag');
  const inspectorTitle = document.getElementById('inspector-title');
  const inspectorTabsEl = document.getElementById('inspector-tabs');
  const inspectorBody = document.getElementById('inspector-body');
  let inspectorLine = '';
  function setInspectorLine(text) {
    inspectorBody.textContent = text;
    inspectorLine = inspectorBody.textContent;
  }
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
    inspectorSpecimenImg.alt = 'Ký họa vật chứng';
    inspectorSpecimenCaption = document.createElement('span');
    inspectorSpecimenCaption.id = 'inspector-specimen-caption';
    inspectorSpecimenCaption.className = 'inspector-specimen-caption';
    inspectorSpecimenFrame.append(inspectorSpecimenImg, inspectorSpecimenCaption);
    inspectorPanel.insertBefore(inspectorSpecimenFrame, inspectorPanel.firstChild);
  }
  if (inspectorSpecimenFrame && inspectorPanel) {
    const toggleZoom = (ev) => {
      if (mobileControls.isTouchActive()) return;
      ev?.stopPropagation?.();
      const zoomed = inspectorSpecimenFrame.classList.toggle('is-zoomed');
      inspectorPanel.classList.toggle('is-specimen-zoomed', zoomed);
      inspectorSpecimenFrame.setAttribute('aria-pressed', String(zoomed));
      if (mobileControls.isTouchActive()) {
        inspectorSpecimenCaption.textContent = zoomed ? 'Chạm để thu nhỏ'
          : inspectorSpecimenFrame.classList.contains('is-washed-silk') ? 'Đã lộ tơ Hoa Hiên · Chạm để phóng to' : 'Chạm để phóng to';
      }
    };
    inspectorSpecimenFrame.addEventListener('click', toggleZoom, { signal: sessionSignal });
    inspectorSpecimenFrame.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        toggleZoom(ev);
      }
    }, { signal: sessionSignal });
  }

  const notebookModal = document.getElementById('notebook-modal');
  const notebookStatusBar = document.getElementById('notebook-status-bar');
  const tabBtnEvidence = document.getElementById('tab-btn-evidence');
  const tabBtnDeduction = document.getElementById('tab-btn-deduction');
  const notebookList = document.getElementById('notebook-list');
  const notebookDeductionBoard = document.getElementById('notebook-deduction-board');
  const mapModal = document.getElementById('map-modal');
  // Magnify reading surfaces without zooming the 3D canvas or moving the close button.
  for (const modal of [mapModal, notebookModal]) {
    const header = modal?.querySelector('.modal-header');
    if (!header) continue;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'close-btn reading-size';
    const setLarge = large => {
      modal.classList.toggle('large-print', large);
      toggle.textContent = large ? 'A−' : 'A+';
      toggle.setAttribute('aria-label', large ? 'Cỡ chữ thường' : 'Phóng to chữ');
    };
    setLarge(false);
    header.insertBefore(toggle, header.querySelector('.close-btn'));
    toggle.addEventListener('click', () => setLarge(!modal.classList.contains('large-print')), {signal: sessionSignal});
    let startSpan = 0;
    const span = ([a,b]) => Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY);
    modal.addEventListener('touchstart', e => {
      startSpan = e.touches.length === 2 ? span(e.touches) : 0;
    }, {passive:true, signal:sessionSignal});
    modal.addEventListener('touchmove', e => {
      if (!startSpan || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      const ratio = span(e.touches) / startSpan;
      if (ratio > 1.18 || ratio < 0.82) setLarge(ratio > 1);
    }, {passive:false, signal:sessionSignal});
    sessionSignal.addEventListener('abort', () => {
      toggle.remove();
      modal.classList.remove('large-print');
    }, {once:true});
  }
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
  let suppressUiUnlockPause = false;
  let activeInspectorClueRef = null;
  let activeInspectorTabCount = 0;
  const interactionHint = createInteractionHint();
  let rowingHelpShown = false;
  let lastInteractShown = false;
  let lastInteractLabel = '';

  function releasePointerLockForUi() {
    if (controls.isLocked || (typeof document !== 'undefined' && document.pointerLockElement === canvas)) {
      suppressUiUnlockPause = true;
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

  let lastReticleActive = null;

  function hideInteractPromptImmediate() {
    interactionHint.reset();
    lastInteractShown = false;
    lastInteractLabel = '';
    lastReticleActive = false;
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
    whisperHideTimerSec = mobileControls.isTouchActive() && safeTone === 'danger' ? 2.2 : 3.5;
    if (npcWhisperStrip) {
      npcWhisperStrip.classList.remove('hidden');
      if (npcWhisperStrip.dataset.tone !== safeTone) {
        npcWhisperStrip.dataset.tone = safeTone;
      }
      const caption = mobileControls.isTouchActive() && text.startsWith('Chó giữ cổng Dinh Bá Kiến')
        ? 'Chó sủa · Tuần đinh đang tới' : text;
      if (npcWhisperStrip.textContent !== caption) {
        npcWhisperStrip.textContent = caption;
      }
      if (!npcWhisperStrip.classList.contains('is-visible')) {
        npcWhisperStrip.classList.add('is-visible');
      }
    }
    return true;
  }

  const frameMeter = createFrameMeter(pillQuality, hud, sessionSignal);
  let rafId = 0;
  let pbrTimerId = 0;
  let isSessionDisposed = false;

  // Create audio engine & coarse-pointer mobile controller upfront so early start-overlay taps
  // unlock iOS Safari WebAudio synchronously and mount the Mandatory Landscape Gate at t = 0ms!
  const audio = createVillageAudio();
  // Boot and pause share the same panel. Its class also changes on Esc,
  // touch navigation and replay, even while the render loop is suspended.
  function syncOverlayAudio() {
    const visible = !startOverlay.classList.contains('hidden');
    const boot = startOverlay.classList.contains('is-boot-mode');
    audio.setPauseMenuOpen(visible && !boot);
    if (visible && boot) audio.setMusicState('menu');
    else if (audio.getDirectorState().musicState === 'menu') audio.setMusicState('explore');
  }
  const overlayAudioObserver = new MutationObserver(syncOverlayAudio);
  overlayAudioObserver.observe(startOverlay, { attributes: true, attributeFilter: ['class'] });
  sessionSignal.addEventListener('abort', () => overlayAudioObserver.disconnect(), { once: true });
  syncOverlayAudio();
  const voice = createVoiceEngine({
    getAudioContext: () => {
      audio.ensureStarted();
      return audio.getAudioContext();
    },
    getMasterGain: () => audio.getMasterGain(),
    getListenerPos: () => audio.getListenerPos(),
    evaluateOcclusion: (x, y, z, out) => audio.evaluateOcclusion?.(x, y, z, out) || null,
    onDuckingChange: (isSpeaking) => audio.setVoiceDucking(isSpeaking),
    manifestUrl: '/data/voice-manifest.json',
  });
  voice.loadManifest?.();

  let dialogueVoiceToken = 0;
  let pendingDialogueVoiceTimer = 0;
  let pendingDialogueVoiceResolve = null;
  let lastDialogueVoiceKey = '';
  let lastDialogueVoiceAt = 0;
  function cancelPendingNpcVoice() {
    dialogueVoiceToken += 1;
    if (pendingDialogueVoiceTimer) {
      clearTimeout(pendingDialogueVoiceTimer);
      pendingDialogueVoiceTimer = 0;
    }
    if (pendingDialogueVoiceResolve) {
      const resolve = pendingDialogueVoiceResolve;
      pendingDialogueVoiceResolve = null;
      resolve(null);
    }
  }
  sessionSignal.addEventListener('abort', cancelPendingNpcVoice, { once: true });

  // Bind UI Entry Listeners IMMEDIATELY so early clicks before async world build never get lost!
  let isWorldReady = false;
  let isBackgroundStreamComplete = false;
  let queuedEntryAction = null;
  const roomView = null;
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

  const mobileControls = createMobileControls({
    canvas,
    onInteract: () => triggerInteractionImpl?.(),
    onToggleCrouch: () => toggleCrouchImpl?.(),
    onJump: () => requestJumpImpl?.(),
    onToggleLantern: () => toggleLanternImpl?.(),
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

  const pauseMenu = createPauseMenuController({
    startOverlay,
    signal: sessionSignal,
    onOpenNotebook: () => {
      if (isWorldReady && toggleNotebookImpl) toggleNotebookImpl();
    },
    onOpenMap: () => {
      if (isWorldReady && toggleMapModalImpl) toggleMapModalImpl();
    },
  });

  let mobileWall, returnToWall = false;
  const updateMobilePlate = setupMobilePlate({
    panel: inspectorPanel, frame: inspectorSpecimenFrame, image: inspectorSpecimenImg,
    signal: sessionSignal,
    openNotebook(observation) {
      const clueId = activeInspectorClueId;
      if (observation && activeInspectorClueId) {
        const prior = fieldNotes.get(activeInspectorClueId) || [];
        if (!prior.includes(observation)) {
          fieldNotes.set(activeInspectorClueId, [...prior, observation]);
          saveProgress();
          audio.playPaperRustle();
        }
      }
      closeInspectorPanel(false);
      activeNotebookTab = 'evidence';
      toggleNotebook();
      const entry = notebookList?.querySelector(`[data-noted-clue="${CSS.escape(clueId)}"]`);
      entry?.scrollIntoView({block:'nearest'});
    },
  });

  function onStartEntryGesture( tryLandscape = true ) {
    audio.unlockFromGesture?.();
    if (tryLandscape && mobileControls?.isTouchActive?.()) {
      mobileControls.tryLockLandscapeFullscreen?.();
    }
  }

  const BOOT_LOADING_SLIDES = [
    { url: '/textures/ui/loading-ben-do.webp?v=h3', title: 'Bến Đò Đêm Canh Tư — Miếu Thổ Thần' },
    { url: '/textures/ui/loading-lo-gach.webp?v=h3', title: 'Lò Gạch Cũ — Bóng Người Trong Sương' },
    { url: '/textures/ui/loading-dinh-ba-kien.webp?v=h3', title: 'Cổng Dinh Bá Kiến — Tuần Đinh Canh Đêm' },
    { url: '/textures/ui/loading-nghi-pham.webp?v=h3', title: 'Sân Đại Đình — Mạng Nhện Nghi Phạm' },
  ];
  let loadRemainingSlides;
  let bootLoadingTimer = 0;
  function stopBootLoadingSlideshow() {
    if (bootLoadingTimer) {
      clearInterval(bootLoadingTimer);
      bootLoadingTimer = 0;
    }
  }
  function startBootLoadingSlideshow() {
    stopBootLoadingSlideshow();
    const stageEl = document.getElementById('boot-loading-stage');
    if (!stageEl || !startOverlay?.classList.contains('is-boot-mode')) return;
    const layerA = stageEl.querySelector('.boot-loading-slide.is-layer-a');
    const layerB = stageEl.querySelector('.boot-loading-slide.is-layer-b');
    const titleEl = document.getElementById('boot-loading-scene-title');
    if (!layerA || !layerB) return;

    const loadedUrls = new Set([BOOT_LOADING_SLIDES[0].url]);
    loadRemainingSlides = () => {
      for (let i = 1; i < BOOT_LOADING_SLIDES.length; i += 1) {
        const pre = new Image();
        const targetUrl = BOOT_LOADING_SLIDES[i].url;
        pre.onload = () => loadedUrls.add(targetUrl);
        pre.fetchPriority = 'low';
        pre.src = targetUrl;
      }
    };
    let slideIdx = 0;
    let showingA = true;
    bootLoadingTimer = window.setInterval(() => {
      if (
        isSessionDisposed ||
        !startOverlay?.classList.contains('is-boot-mode') ||
        startOverlay.classList.contains('is-boot-ready')
      ) {
        stopBootLoadingSlideshow();
        return;
      }
      const nextIdx = (slideIdx + 1) % BOOT_LOADING_SLIDES.length;
      const nextSlide = BOOT_LOADING_SLIDES[nextIdx];
      if (!loadedUrls.has(nextSlide.url)) return;
      slideIdx = nextIdx;
      const incoming = showingA ? layerB : layerA;
      const outgoing = showingA ? layerA : layerB;
      incoming.style.backgroundImage = `url('${nextSlide.url}')`;
      incoming.classList.remove('is-active');
      void incoming.offsetWidth;
      incoming.classList.add('is-active');
      outgoing.classList.remove('is-active');
      if (titleEl) titleEl.textContent = nextSlide.title;
      showingA = !showingA;
    }, 4200);
  }
  sessionSignal.addEventListener('abort', stopBootLoadingSlideshow, { once: true });

  function exitBootOverlayMode(useContinueLabel = true) {
    stopBootLoadingSlideshow();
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
    startBootLoadingSlideshow();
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
  } catch (_highPerfErr) {
    try {
      // Fallback to browser-default GPU preference if discrete high-performance context is unavailable
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      });
    } catch (err) {
      errorBanner.textContent =
        `Không thể khởi tạo đồ họa 3D (WebGL2): ${err.message}. ` +
        'Vui lòng bật "Tăng tốc phần cứng" (Hardware Acceleration) trong cài đặt trình duyệt hoặc cập nhật driver card màn hình rồi tải lại trang.';
      errorBanner.classList.remove('hidden');
      return;
    }
  }

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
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
  const worldView = { scene, camera };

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

  // Avoid shared depth attachments and packed HDR resolves on iOS, including desktop-mode iPads.
  const appleTouch = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mobileStartup = appleTouch || isMobileTouchGpu();
  renderer.toneMappingExposure = mobileStartup ? 0.95 : 0.88;
  const usePackedR11G11B10 = !appleTouch && probePackedR11G11B10HdrSupport();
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
        samples: appleTouch ? 0 : isMobileTouchGpu() ? 2 : 4,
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

      if (appleTouch) {
        renderer.setRenderTarget(null);
        return okMsaa && okFog;
      }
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
  const mobileResolution = createMobileResolution();
  let currentEffectiveDpr = 1;
  let dynamicResScale = 1.0;
  let lastAppliedMobileRes = null;
  let warmSpotShadowInitialized = false;
  let motionUntil = 0;
  let lastLiveFrameMs = 16.6;
  let _activeMobilePrefetchCount = 0;
  let _bgWarmActiveCount = 0;
  let _bgWarmTimer = 0;
  let _bgEcoStreamWarmTimer = 0;
  let _unsubEcoStreamAttach = null;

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
      const { scene, camera } = roomView || worldView;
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
        // Avoid rebinding a shared depth texture on iOS. Draw both layers
        // together, then apply fog once instead of in every material.
        if (appleTouch) camera.layers.enable(TRANSLUCENT_FX_LAYER);
        if (msaaSceneRt.samples > 0) {
          activeRenderer.properties.get(msaaSceneRt).__useRenderToTexture = false;
        }
        activeRenderer.setRenderTarget(msaaSceneRt);
        activeRenderer.clear(true, true, false);
        activeRenderer.render(scene, camera);
        lastSceneCalls = activeRenderer.info.render.calls;
        lastSceneTriangles = activeRenderer.info.render.triangles;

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
          // The opaque pass just updated the same scene at the same simulation time.
          const autoUpdate = scene.matrixWorldAutoUpdate;
          scene.matrixWorldAutoUpdate = false;
          try {
            activeRenderer.render(scene, camera);
            lastSceneCalls += activeRenderer.info.render.calls;
            lastSceneTriangles += activeRenderer.info.render.triangles;
          } finally {
            scene.matrixWorldAutoUpdate = autoUpdate;
          }
        }
      } finally {
        camera.layers.mask = prevMask;
        activeRenderer.autoClear = prevAutoClear;
      }
    }
  }

  let retainedSheet = null;
  function validateAppleTargets() {
    if (!appleTouch || !composer) return;
    const gl = renderer.getContext();
    if (gl.isContextLost()) return;
    const previous = renderer.getRenderTarget();
    try {
      for (const target of [msaaSceneRt, composer.readBuffer]) {
        if (!target) continue;
        renderer.setRenderTarget(target);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error('iOS framebuffer unavailable at game resolution');
        }
      }
    } catch (error) {
      if (gl.isContextLost()) return;
      renderer.setRenderTarget(previous);
      bloomPass?.dispose();
      patinaPass?.dispose();
      composer.dispose();
      msaaSceneRt?.dispose();
      msaaSceneRt = null;
      fallbackToDirectRender(error);
    } finally {
      renderer.setRenderTarget(previous);
    }
  }
  if (appleTouch) {
    canvas.addEventListener('webglcontextrestored', validateAppleTargets, {signal:sessionSignal});
  }
  let lastSceneCalls = 0;
  let lastSceneTriangles = 0;
  function applyRenderResolution() {
    // Resizing clears the canvas, including the retained background under a sheet.
    if (retainedSheet) wakeVillage();
    retainedSheet = null;
    const cssW = Math.max(1, window.innerWidth);
    const cssH = Math.max(1, window.innerHeight);
    const mobileGpu = appleTouch || isMobileTouchGpu();
    const metrics = computeRenderTargetMetrics({
      cssW,
      cssH,
      devicePixelRatio: window.devicePixelRatio || 1,
      mobileGpu,
      highQualityPost,
      hasComposer: Boolean(composer),
      dynamicResScale,
      dynamicResEnabled: PERF_LOD_CONFIG.dynamicResScaler !== false,
    });
    const { dpr } = metrics;
    let { rtW, rtH } = metrics;
    currentEffectiveDpr = dpr;
    const targetSamples = highQualityPost && !appleTouch ? (mobileGpu ? 2 : 4) : 0;

    camera.aspect = cssW / cssH;
    camera.updateProjectionMatrix();

    // On mobile, skip redundant FBO reallocations and gl.checkFramebufferStatus()
    // flushes when dimensions, quality tier, and composer state are unchanged.
    if (
      mobileGpu &&
      lastAppliedMobileRes &&
      lastAppliedMobileRes.cssW === cssW &&
      lastAppliedMobileRes.cssH === cssH &&
      lastAppliedMobileRes.rtW === rtW &&
      lastAppliedMobileRes.rtH === rtH &&
      lastAppliedMobileRes.dpr === dpr &&
      lastAppliedMobileRes.targetSamples === targetSamples &&
      lastAppliedMobileRes.highQualityPost === highQualityPost &&
      lastAppliedMobileRes.hasComposer === Boolean(composer) &&
      canvas.style.width === cssW + 'px' &&
      canvas.style.height === cssH + 'px'
    ) {
      if (patinaPass) {
        patinaPass.uniforms.uTexelSize.value.set(1 / rtW, 1 / rtH);
        patinaPass.uniforms.uExposure.value = renderer.toneMappingExposure;
        patinaPass.uniforms.uQualityTier.value = highQualityPost ? 1.0 : 0.0;
      }
      return;
    }

    if (mobileGpu) {
      // setPixelRatio already calls setSize. Resize the drawing buffer just once.
      renderer.setDrawingBufferSize(cssW, cssH, dpr);
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
    } else {
      renderer.setPixelRatio(dpr);
      renderer.setSize(cssW, cssH);
    }

    if (composer) {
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

      // All passes use needsSwap=false. On mobile only the read buffer and
      // active post targets need resizing. Keep depth and color pixel aligned.
      if (mobileGpu) {
        composer.renderTarget2.setSize(rtW, rtH);
      } else {
        composer.setPixelRatio(dpr);
        composer.setSize(cssW, cssH);
      }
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
        // Keep disabled mobile bloom mip targets at 2x2 instead of allocating
        // and churning 11 HalfFloat FBOs on every dynamic-resolution resize.
        if (mobileGpu && !highQualityPost) {
          if (bloomPass.renderTargetBright?.width !== 2 || bloomPass.renderTargetBright?.height !== 2) {
            bloomPass.setSize(2, 2);
          }
        } else {
          bloomPass.setSize(Math.max(2, rtW >> 1), Math.max(2, rtH >> 1));
        }
      }
    }
    validateAppleTargets();
    if (mobileGpu) {
      lastAppliedMobileRes = {
        cssW,
        cssH,
        rtW,
        rtH,
        dpr,
        targetSamples,
        highQualityPost,
        hasComposer: Boolean(composer),
      };
    }
    if (patinaPass) {
      patinaPass.uniforms.uTexelSize.value.set(1 / rtW, 1 / rtH);
      patinaPass.uniforms.uExposure.value = renderer.toneMappingExposure;
      patinaPass.uniforms.uQualityTier.value = highQualityPost ? 1.0 : 0.0;
    }
  }

  try {
    if (appleTouch && !renderer.extensions.has('EXT_color_buffer_float') &&
        !renderer.extensions.has('EXT_color_buffer_half_float')) {
      throw new Error('HDR color attachments unavailable');
    }
    const initialSamples = appleTouch ? 0 : isMobileTouchGpu() ? 2 : 4;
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

      if (!appleTouch) {
        const transDepthStub = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
        transDepthStub.format = THREE.DepthFormat;
        translucentTarget = new THREE.WebGLRenderTarget(1, 1, {
          ...hdrColorFormatOpts,
          depthBuffer: true,
          stencilBuffer: false,
          depthTexture: transDepthStub,
          samples: 0,
        });
      }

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
      const scenePass = new RenderPass(scene, camera);
      const renderScene = scenePass.render.bind(scenePass);
      scenePass.render = (...args) => {
        Object.assign(scenePass, roomView || worldView);
        try { renderScene(...args); } finally { Object.assign(scenePass, worldView); }
        lastSceneCalls = renderer.info.render.calls;
        lastSceneTriangles = renderer.info.render.triangles;
      };
      composer.addPass(scenePass);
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
      // 4-tap Karis-weighted anti-firefly box prefilter + NaN/Inf-safe [0..24] HDR clamp
      // (prevents 1px specular glints from flickering in bloom & fixes >=24 HDR turning black)
      bloomPass.materialHighPassFilter.fragmentShader =
        bloomPass.materialHighPassFilter.fragmentShader.replace(
          'vec4 texel = texture2D( tDiffuse, vUv );',
          `vec2 _bHs = vec2( abs( dFdx( vUv.x ) ), abs( dFdy( vUv.y ) ) ) * 0.25;
		vec3 _b0 = texture2D( tDiffuse, clamp( vUv + vec2( -_bHs.x, -_bHs.y ), vec2( 0.0005 ), vec2( 0.9995 ) ) ).rgb;
		vec3 _b1 = texture2D( tDiffuse, clamp( vUv + vec2(  _bHs.x, -_bHs.y ), vec2( 0.0005 ), vec2( 0.9995 ) ) ).rgb;
		vec3 _b2 = texture2D( tDiffuse, clamp( vUv + vec2( -_bHs.x,  _bHs.y ), vec2( 0.0005 ), vec2( 0.9995 ) ) ).rgb;
		vec3 _b3 = texture2D( tDiffuse, clamp( vUv + vec2(  _bHs.x,  _bHs.y ), vec2( 0.0005 ), vec2( 0.9995 ) ) ).rgb;
		_b0 = vec3( ( _b0.r >= 0.0 ) ? min( _b0.r, 24.0 ) : 0.0, ( _b0.g >= 0.0 ) ? min( _b0.g, 24.0 ) : 0.0, ( _b0.b >= 0.0 ) ? min( _b0.b, 24.0 ) : 0.0 );
		_b1 = vec3( ( _b1.r >= 0.0 ) ? min( _b1.r, 24.0 ) : 0.0, ( _b1.g >= 0.0 ) ? min( _b1.g, 24.0 ) : 0.0, ( _b1.b >= 0.0 ) ? min( _b1.b, 24.0 ) : 0.0 );
		_b2 = vec3( ( _b2.r >= 0.0 ) ? min( _b2.r, 24.0 ) : 0.0, ( _b2.g >= 0.0 ) ? min( _b2.g, 24.0 ) : 0.0, ( _b2.b >= 0.0 ) ? min( _b2.b, 24.0 ) : 0.0 );
		_b3 = vec3( ( _b3.r >= 0.0 ) ? min( _b3.r, 24.0 ) : 0.0, ( _b3.g >= 0.0 ) ? min( _b3.g, 24.0 ) : 0.0, ( _b3.b >= 0.0 ) ? min( _b3.b, 24.0 ) : 0.0 );
		float _w0 = 1.0 / ( 1.0 + luminance( _b0 ) );
		float _w1 = 1.0 / ( 1.0 + luminance( _b1 ) );
		float _w2 = 1.0 / ( 1.0 + luminance( _b2 ) );
		float _w3 = 1.0 / ( 1.0 + luminance( _b3 ) );
		vec4 texel = vec4( ( _b0 * _w0 + _b1 * _w1 + _b2 * _w2 + _b3 * _w3 ) / max( _w0 + _w1 + _w2 + _w3, 1e-5 ), 1.0 );`
        );
    }
    composer.addPass(bloomPass);

    patinaPass = new ShaderPass(createFilmicPatinaMaterial());
    patinaPass.needsSwap = false;
    composer.addPass(patinaPass);
    highQualityPost = !isMobileTouchGpu() && !appleTouch;
  } catch (postErr) {
    fallbackToDirectRender(postErr);
  }

  function fallbackToDirectRender(postErr) {
    console.warn('[PostProcessing] Falling back to standard WebGL rendering:', postErr);
    lastAppliedMobileRes = null;
    composer = null;
    bloomPass = null;
    patinaPass = null;
    screenSpaceFogActive = false;
    camera.layers.enable(TRANSLUCENT_FX_LAYER);
    highQualityPost = false;
    if (pillQuality) pillQuality.innerHTML = `Đồ họa: Tiêu chuẩn <kbd>G</kbd>`;
  }

  applyRenderResolution();
  const assetManager = new VillageAssetManager(renderer, { retainTextureSources: mobileStartup });
  let gpuLost = false, contextLossCount = 0;
  const phoneProbe = new URLSearchParams(location.search).get('test') === 'iphone'
    ? startPhoneProbe() : null;
  function startPhoneProbe() {
    const id = Math.random().toString(36).slice(2, 8);
    let prev = 0, phase = 'load', frames = [], stopped = false;
    let ecoMax = 0, renderMax = 0;
    const options = {signal: sessionSignal};
    const badge = document.createElement('div');
    badge.style.cssText = 'position:fixed;bottom:8px;left:50%;transform:translateX(-50%);z-index:2147483647;pointer-events:none;background:#151515de;color:white;padding:3px 8px;border-radius:6px;font:12px sans-serif';
    badge.textContent = 'Đang kết nối log…';
    document.body.append(badge);
    let connected = false;
    function showStatus(ok, reason) {
      if (ok && connected) return;
      connected = ok;
      badge.hidden = false;
      badge.textContent = ok ? 'Đã gửi log · '+id : 'Lỗi gửi log · '+reason;
      if (ok) setTimeout(()=>{if (connected) badge.hidden = true;}, 7000);
    }
    function report(event) {
      if (stopped) return;
      const sorted = frames.sort((a,b) => a-b);
      frames = [];
      const total = sorted.reduce((s,x) => s+x, 0);
      const query = new URLSearchParams({
        id, event, phase, t: Math.round(performance.now()), n: sorted.length,
        fps: total ? (1000*sorted.length/total).toFixed(1) : 0,
        p95: Math.round(sorted[Math.ceil(sorted.length*.95)-1] || 0),
        max: Math.round(sorted.at(-1) || 0), slow50: sorted.filter(x=>x>50).length,
        freeze100: sorted.filter(x=>x>100).length, lost: contextLossCount, gpu: +gpuLost,
        size: canvas.width+'x'+canvas.height,
        bg: +isBackgroundStreamComplete, ecoMax: ecoMax.toFixed(1), renderMax: renderMax.toFixed(1),
        tex: renderer.info.memory.textures, shaders: renderer.info.programs?.length || 0,
        pct: parseInt(document.querySelector('#loading-percent')?.textContent) || 0,
        zone: (zoneNameEl?.textContent || '').normalize('NFD').replace(/[^a-zA-Z0-9 ]/g,'').slice(0,35)
      });
      ecoMax = renderMax = 0;
      fetch('/_playtest/phone?'+query, {method:'POST', headers:{'X-Playtest':'phone'},
        credentials:'omit',mode:'same-origin',keepalive:true,referrerPolicy:'same-origin'}).then(r=>{
          showStatus(r.status===204, r.status);
          if (r.status===429 || r.status===404) stopped = true;
        }).catch(()=>showStatus(false,'mạng'));
    }
    const timer = setInterval(()=>{if (!document.hidden) report('tick');},4000);
    sessionSignal.addEventListener('abort',()=>{clearInterval(timer);badge.remove();}, {once:true});
    document.addEventListener('visibilitychange',()=>{prev=0;report(document.hidden?'hide':'show')},options);
    window.addEventListener('error',()=>report('jsError'),options);
    window.addEventListener('unhandledrejection',()=>report('promiseError'),options);
    report('start');
    return {report,
      eco(start) { ecoMax = Math.max(ecoMax, performance.now()-start); },
      render(start) { renderMax = Math.max(renderMax, performance.now()-start); },
      tick(now, playing) {
      if (stopped) return;
      phase = playing ? 'play' : 'menu';
      if (!playing || document.hidden) {prev=0;return;}
      if (prev && now>prev) frames.push(now-prev);
      prev=now;
    }};
  }
  // Loading and background warmup run independently from the animation loop.
  // Keep them behind the same recovery barrier, including repeated losses.
  let gpuReady, releaseGpu;
  // The GL flag can change one task before webglcontextlost is delivered.
  // In that gap shader diagnostics can return null even for valid shaders.
  const gpuUnavailable = () => gpuLost || (mobileStartup && renderer.getContext().isContextLost());
  async function waitForGpu() {
    while (!isSessionDisposed && gpuUnavailable()) {
      await (gpuLost ? gpuReady : new Promise(resolve => setTimeout(resolve, 16)));
    }
  }
  let recoveryNote, resumeAfterRestore, refreshWarmEnvironment;
  if (mobileStartup) {
    recoveryNote = document.createElement('div');
    recoveryNote.setAttribute('role', 'status');
    recoveryNote.hidden = true;
    recoveryNote.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#100e0c;color:#f3dfbd;text-align:center;padding-top:42vh';
    document.body.append(recoveryNote);
    sessionSignal.addEventListener('abort', () => {
      releaseGpu?.();
      recoveryNote.remove();
    }, {once:true});
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      if (!gpuLost) gpuReady = new Promise(resolve => { releaseGpu = resolve; });
      gpuLost = true;
      lastAppliedMobileRes = null;
      warmSpotShadowInitialized = false;
      contextLossCount++;
      phoneProbe?.report('lost');
      recoveryNote.textContent = 'Đang khôi phục hình ảnh…';
      recoveryNote.hidden = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      frameMeter.tick(0, false);
    }, {signal: sessionSignal});
    canvas.addEventListener('webglcontextrestored', async () => {
      const generation = contextLossCount;
      try {
        await assetManager.restoreMobileTextures();
        if (isSessionDisposed || generation !== contextLossCount) return;
        // PMREM exists only on the GPU. A complete framebuffer alone cannot
        // restore the lighting on physically based materials.
        const oldEnv = scene.environment;
        scene.environment = buildVietnameseEnvironmentMap(renderer);
        refreshWarmEnvironment?.();
        oldEnv?.dispose();
        frameMeter.markRestored();
        gpuLost = false;
        phoneProbe?.report('restored');
        releaseGpu?.();
        releaseGpu = null;
        recoveryNote.hidden = true;
        resumeAfterRestore?.();
      } catch (error) {
        if (isSessionDisposed || generation !== contextLossCount) return;
        console.error('WebGL recovery failed', error);
        phoneProbe?.report('failed');
        recoveryNote.textContent = 'Không thể khôi phục hình ảnh. Hãy tải lại trang để tiếp tục từ lần lưu gần nhất.';
      }
    }, {signal: sessionSignal});
  }
  // Let KTX2 initialize its worker alongside the manifest, before either GLB parses.
  assetManager.ktx2Loader.init().catch(error => console.warn('KTX2 startup', error));

  let highestLoadingPct = 0;
  function setLoadingProgress(pct, message) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (clamped > highestLoadingPct) {
      highestLoadingPct = clamped;
      if (loadingPercent) loadingPercent.textContent = `${highestLoadingPct}%`;
      if (loadingBar) loadingBar.style.width = `${highestLoadingPct}%`;
    }
    if (message && loadingLabel && !queuedEntryAction && loadingLabel.textContent !== message) {
      loadingLabel.textContent = message;
    }
  }
  const yieldToPaint = () => new Promise((r) => setTimeout(r, 0));

  setLoadingProgress(3, 'Đang nạp cấu hình bản đồ làng Bắc Bộ...');

  // 1. Load World Manifest (tries backend API first, seamlessly falls back to local static JSON /data/village-manifest.json!)
  let mvcManifest = null;
  let saveRecord = null;
  let savedMapLayout = null;
  let isStandaloneStaticMode = false;

  const mats = createVietnameseMaterials();
  const [manifestRes, stateRes, layoutRes] = await manifestRequests;
  if (manifestRes && manifestRes.ok) {
    mvcManifest = await manifestRes.json();
    if (stateRes && stateRes.ok) {
      saveRecord = await stateRes.json();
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
    const localRes = (await staticManifest) ?? await fetch('/data/village-manifest.json');
    if (!localRes.ok) {
      throw new Error(`Không thể tải cấu hình cảnh cục bộ (/data/village-manifest.json: HTTP ${localRes.status})`);
    }
    mvcManifest = await localRes.json();
    if (!savedMapLayout) {
      try {
        const localLayoutRes = await fetch('/data/village-layout.json');
        if (localLayoutRes.ok) {
          savedMapLayout = await localLayoutRes.json();
        }
      } catch {}
    }
  }

  hydrateFromMvcManifest(mvcManifest);

  // Hydrate zone grid dynamically when running standalone static HTML (`wwwroot/index.html`)
  if (zoneGrid && zoneGrid.children.length === 0 && ZONES.length > 0) {
    for (const z of ZONES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'zone-tile';
      btn.dataset.zoneId = z.id;
      btn.innerHTML = `<div class="zone-tile-code">${z.code}</div><div class="zone-tile-title">${z.name}</div>`;
      zoneGrid.appendChild(btn);
    }
  }
  applyRoadAndPondOverrides(savedMapLayout);

  setLoadingProgress(7, 'Đang dựng địa hình Làng Vũ Đại & sông Châu Giang...');
  await yieldToPaint();

  // Build World Systems
  const runSave = createRunSave(saveRecord, isStandaloneStaticMode, message => {
    if (!message) {
      document.getElementById('save-warning')?.remove();
      return;
    }
    const warning = document.getElementById('save-warning') || document.createElement('div');
    warning.id = 'save-warning';
    warning.setAttribute('role', 'alert');
    warning.textContent = message;
    document.body.append(warning);
  });
  const initial = runSave.initial;
  let boardState = initial?.boardState;
  const discoveredClues = new Set(initial?.game.discoveredClueIds || []);
  let stealthSystem = null;
  const mysteryCtrl =
    typeof MysteryModule.createMysteryDeductionController === 'function'
      ? MysteryModule.createMysteryDeductionController({
          onDrumUnlockChanged: (unlocked, solvedCount) => {
            stealthSystem?.setDrumUnlockedByDeduction?.(Boolean(unlocked), solvedCount);
          },
        })
      : null;

  if (initial) mysteryCtrl.restoreRun(initial.game);
  const NHA_NGANG_WAKE_POSE = { x: -52.6, z: -13.8, yaw: 0.78, pitch: -0.14, crouch: true };
  let openingAlarm = Boolean(initial?.openingAlarm);
  const registry = new WorldRegistry();
  loadRemainingSlides?.();
  const terrainSystem = await buildTerrainAndWater(scene, mats, assetManager, registry);
  // Stream core terrain & architectural KTX2 PBR scans concurrently in P0 priority lane during Stage-1 build!
  const ktxPromise = terrainSystem.startTerrainKtxStream?.() || Promise.resolve();
  const pbrPromise = upgradeMaterialsWithScannedPBR(mats, renderer, scene, assetManager);
  const surfacesReady = Promise.allSettled([ktxPromise, pbrPromise]);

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
  if (!mobileStartup) await surfacesReady;
  if (isSessionDisposed) return;
  setLoadingProgress(48, 'Đang nạp hệ sinh thái, Lò Gạch Cũ & nhân vật Tháng Mười 1941...');

  const atmosphere = createAtmosphereAndEffects(scene, registry, audio);
  audio.setLineOfSightChecker?.((x0, y0, z0, x1, y1, z1) =>
    registry.hasLineOfSight(x0, y0, z0, x1, y1, z1)
  );
  atmosphere.setScreenSpaceFogEnabled?.(screenSpaceFogActive);
  const lantern = createPlayerLanternRig(camera, mats, assetManager, registry);
  lantern.setEnabled(true);
  if (pillLantern) pillLantern.innerHTML = `Đèn dầu: Khêu sáng <kbd>F</kbd>`;

  function applyQualityTier(enableHigh, isManual = false) {
    if (isManual) {
      mobileResolution.reset();
      dynamicResScale = 1.0;
    }
    highQualityPost = Boolean(enableHigh && composer && bloomPass);
    if (bloomPass) bloomPass.enabled = highQualityPost;
    if (patinaPass) patinaPass.uniforms.uQualityTier.value = highQualityPost ? 1.0 : 0.0;
    atmosphere.setQualityTier(highQualityPost ? 'cinematic' : 'light');
    lantern.setShadowEnabled(highQualityPost);
    if (mobileStartup) {
      archSystem?.setShadowCastingEnabled?.(highQualityPost);
    }
    applyRenderResolution();
    if (pillQuality && composer) {
      pillQuality.innerHTML = `Đồ họa: ${
        highQualityPost ? 'Điện ảnh Kinh dị' : 'Nhẹ'
      } <kbd>G</kbd>`;
    }
  }
  applyQualityTier(highQualityPost, false);
  const playerPhysics = new PlayerCapsuleController(registry, audio);
  const wetFootprints = createWetFootprints(scene, registry, isMobileTouchGpu());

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
  document.addEventListener(
    'pointerlockerror',
    (e) => {
      pointerLockUnavailable = true;
      e.stopImmediatePropagation();
    },
    { capture: true, signal: sessionSignal }
  );
  const controls = new PointerLockControls(camera, canvas);
  const endingDirector = createEndingDirector(renderer, audio, sessionSignal, mats, () => highQualityPost, voice);
  const storyDialog = createStoryDialog(sessionSignal);
  let savingEnabled = false;
  let resumePose = initial?.earlyInvestigation ? null : initial?.pose;
  let ecoSystem = null;

  let isExploringVillage = false;
  let hadPointerLock = false;
  let pointerLockUnavailable = false;
  let isDraggingLook = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let pendingDragDX = 0;
  let pendingDragDY = 0;
  const dragEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  let hasPlayedStoryPrologue = Boolean(initial && !initial.earlyInvestigation);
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
  const _lodFrustum = new THREE.Frustum();
  const _lodProjScreenMat = new THREE.Matrix4();
  const _lodCamDirPrev = new THREE.Vector3(0, 0, -1);

  function computeLodFrustum() {
    camera.updateMatrixWorld();
    _lodProjScreenMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _lodFrustum.setFromProjectionMatrix(_lodProjScreenMat);
    return _lodFrustum;
  }

  function syncAllWorldLodAtCamera() {
    camera.getWorldDirection(_cutsceneLodDir);
    const frustum = camera.position.y <= 14.0 ? computeLodFrustum() : null;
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
      _cutsceneLodDir.z,
      frustum
    );
    ecoSystem?.updateDistanceLOD?.(
      camera.position.x,
      camera.position.z,
      camera.position.y,
      _cutsceneLodDir.x,
      _cutsceneLodDir.z,
      frustum
    );
    _lodCamDirPrev.copy(_cutsceneLodDir);
    prevCutsceneLodX = camera.position.x;
    prevCutsceneLodZ = camera.position.z;
  }

  function safeRequestPointerLock() {
    if (isMobileTouchGpu() || pointerLockUnavailable) return;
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


  function inferAmbientSpeakerAndText(rawText, cooldownKey = '') {
    const str = String(rawText || '').trim();
    if (!str) return null;
    // Skip non-speech animal / system notices (dog bark alerts already play 3D `playDogBark`)
    if (/^(Chó giữ cổng|Tiếng bước chạy làm chó|Đàn chó)/i.test(str)) return null;
    const keyLow = String(cooldownKey || '').toLowerCase();
    const idPatterns = [
      [/ba-kien/, 'npc-ba-kien'],
      [/ba-ba/, 'npc-ba-ba'],
      [/doi-tao/, 'npc-doi-tao'],
      [/tu-lang/, 'npc-tu-lang'],
      [/lang-ky/, 'npc-lang-ky'],
      [/lao-hac/, 'npc-lao-hac'],
      [/ong-giao/, 'npc-ong-giao'],
      [/lai-do/, 'npc-lao-lai-do'],
      [/ong-tu/, 'npc-ong-tu-dinh'],
      [/ban-rong|ban-hang/, 'npc-ba-ban-rong'],
      [/hang-nuoc|quan-che/, 'npc-ba-hang-nuoc'],
      [/thi-no/, 'npc-thi-no'],
      [/thang-co/, 'npc-thang-co'],
      [/an-xin/, 'npc-ong-an-xin'],
      [/truong-tuan|tuan-dinh/, 'npc-truong-tuan'],
    ];
    let speakerId = null;
    for (const [re, id] of idPatterns) {
      if (re.test(keyLow)) {
        speakerId = id;
        break;
      }
    }
    let spokenText = str;
    const colonMatch = str.match(/^([^:]{2,48}):\s*(.+)$/);
    if (colonMatch) {
      const prefix = colonMatch[1].toLowerCase();
      spokenText = colonMatch[2].replace(/^[“"']|[”"']$/g, '').trim();
      if (!speakerId) {
        if (/bá kiến|cụ bá/.test(prefix)) speakerId = 'npc-ba-kien';
        else if (/bà ba/.test(prefix)) speakerId = 'npc-ba-ba';
        else if (/đội tảo/.test(prefix)) speakerId = 'npc-doi-tao';
        else if (/tự lãng/.test(prefix)) speakerId = 'npc-tu-lang';
        else if (/lang ký/.test(prefix)) speakerId = 'npc-lang-ky';
        else if (/lão hạc/.test(prefix)) speakerId = 'npc-lao-hac';
        else if (/ông giáo|thầy đồ/.test(prefix)) speakerId = 'npc-ong-giao';
        else if (/lái đò/.test(prefix)) speakerId = 'npc-lao-lai-do';
        else if (/ông từ/.test(prefix)) speakerId = 'npc-ong-tu-dinh';
        else if (/bán rong|bán hàng|hàng rong/.test(prefix)) speakerId = 'npc-ba-ban-rong';
        else if (/hàng nước|quán chè|quán nước/.test(prefix)) speakerId = 'npc-ba-hang-nuoc';
        else if (/thị nở/.test(prefix)) speakerId = 'npc-thi-no';
        else if (/thằng cò/.test(prefix)) speakerId = 'npc-thang-co';
        else if (/hành khất|ăn xin/.test(prefix)) speakerId = 'npc-ong-an-xin';
        else if (/tuần đinh|trương tuần/.test(prefix)) speakerId = 'npc-truong-tuan';
        else if (/cậu vàng/.test(prefix)) return { dogBark: true };
      }
    }
    if (!speakerId || !spokenText) return null;
    return { speakerId, spokenText };
  }

  function speakAmbientNpcWhisper(rawText, tone = 'neutral', cooldownKey = '', worldPos = null) {
    if (!voice || isInspectorOpen()) return;
    if (
      !worldPos ||
      !Number.isFinite(worldPos.x) ||
      !Number.isFinite(worldPos.y) ||
      !Number.isFinite(worldPos.z)
    ) {
      return;
    }
    const parsed = inferAmbientSpeakerAndText(rawText, cooldownKey);
    if (!parsed) return;
    if (parsed.dogBark) {
      audio?.playDogBark?.(worldPos, false);
      return;
    }
    const pri = tone === 'danger' ? 1 : 0;
    const cat = tone === 'danger' ? 'warning' : 'ambient';
    const maxDist = tone === 'danger' ? 22.0 : 11.0;
    const refDist = tone === 'danger' ? 3.0 : 1.8;
    voice.speakText(parsed.speakerId, parsed.spokenText, {
      category: cat,
      worldPos,
      worldPosYOffset: 0,
      refDistance: refDist,
      maxDistance: maxDist,
      priority: pri,
    });
  }

  function triggerNpcSoundAlarm(
    sx,
    sz,
    radius,
    priority,
    whisperText = '',
    tone = 'danger',
    cooldownKey = '',
    cooldownSec = 8.0,
    speakerPos = null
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
      const shown = showNpcWhisper(
        whisperText,
        tone || 'danger',
        cooldownKey ? `alarm:${cooldownKey}` : '',
        cooldownSec
      );
      if (shown) {
        const hasSpeakerPos = Boolean(
          speakerPos &&
            Number.isFinite(speakerPos.x) &&
            Number.isFinite(speakerPos.y) &&
            Number.isFinite(speakerPos.z)
        );
        const voicePos = hasSpeakerPos
          ? speakerPos
          : { x: sx, y: getTerrainElevation(sx, sz) + 1.45, z: sz };
        speakAmbientNpcWhisper(whisperText, tone || 'danger', cooldownKey, voicePos);
      }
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
    return storyDialog.open || Boolean(trialModal && !trialModal.classList.contains('hidden'));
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

  const witnessNotesMap = new Map(initial?.notes);
  const fieldNotes = new Map(initial?.fieldNotes);
  const talkTurns = new Map(initial?.talks);
  const gateDraftSelections = new Map(initial?.drafts);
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
  const wallStartRotation = new THREE.Quaternion();
  const wallEndRotation = new THREE.Quaternion();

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
    if (v < 86) return 'drunk';
    return 'blackout';
  }

  function getSobrietyZoneShortLabel(zoneKey) {
    switch (zoneKey) {
      case 'withdrawal':
        return 'Vật rượu';
      case 'golden':
        return 'Tỉnh táo';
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

  function isPlayerInsideNhaNgang(x = camera.position.x, z = camera.position.z) {
    return x >= -56.0 && x <= -48.8 && z >= -16.8 && z <= -10.4;
  }

  function isPlayerInBananaBushZone(x = camera.position.x, z = camera.position.z) {
    if (isPlayerInsideKilnSafeHouse(x, z) || isPlayerInsideNhaNgang(x, z)) return false;
    return (
      Boolean(playerPhysics.isCrouched) &&
      currentLanternMode <= 1 &&
      x >= -58.8 &&
      x <= -41.5 &&
      z >= -23.5 &&
      z <= -8.0
    );
  }

  function resetWitnessPanel() {
    if (!inspectorPanel) return;
    inspectorPanel.classList.remove('is-npc-dialogue', 'is-questioning');
    delete inspectorPanel.dataset.npcId;
    delete inspectorPanel.dataset.reaction;
    inspectorPanel.scrollTop = 0;
  }

  function fireMoAlarmWithUiGuard() {
    resetWitnessPanel();
    pendingMoAlarmOnInspectorClose = false;
    inspectorPanel?.classList.add('hidden');
    activeInspectorClueId = null;
    hideNpcWhisperImmediate();
    introDirector?.triggerMoAlarmSequence?.();
  }

  function closeInspectorPanel(flushPendingAlarm = true, relockFromUserGesture = false) {
    const wasOpen = isInspectorOpen();
    cancelPendingNpcVoice();
    if (wasOpen) voice.stop();
    const reopenWall = wasOpen && returnToWall && flushPendingAlarm && !pendingMoAlarmOnInspectorClose;
    returnToWall = false;
    resetWitnessPanel();
    inspectorPanel?.classList.add('hidden');
    inspectorPanel?.classList.remove('has-specimen', 'is-specimen-zoomed');
    inspectorSpecimenFrame?.classList.remove('is-zoomed');
    hud?.classList.remove('is-inspector-open');
    activeInspectorClueId = null;
    activeInspectorClueRef = null;
    activeInspectorTabCount = 0;
    suppressUiUnlockPause = false;
    if (reopenWall) {
      openBrickWallModal(false);
      return;
    }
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
    const observation = describeClue(clueId, clueId === 'clue-chi-to-hoa-hien' && mysteryCtrl?.getState?.().completedExperiments.includes('wash_silk_thread'),
      mysteryCtrl?.storyState().ledger === 'surrendered');
    const fallbackZone = normalizeClueZoneLabel(
      canon?.zone || manClue?.zone || regClue?.zone || '',
      '',
      ''
    );
    return {
      id: clueId,
      title: observation?.[0] || meta?.title || canon?.title || regClue?.title || manClue?.title || clueId,
      zone: metaZone || fallbackZone || 'Hồ sơ hiện trường Làng Vũ Đại',
      body:
        observation?.[1] || meta?.summary ||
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
    const st = getMysteryStateSnapshot();
    const note = describeClue(clueId, st.completedExperimentsSet.has('wash_silk_thread'),
      st.raw.story?.ledger === 'surrendered');
    if (!note) return [{ label: 'Quan sát', body: fallbackBody }];
    return [{label: 'Quan sát', body: note[1]}, {label: 'Xem kỹ', body: note[2]}];
  }

  function syncDeductionDrumUnlock() {
    const st = getMysteryStateSnapshot();
    stealthSystem?.setDrumUnlockedByDeduction?.(
      st.drumUnlocked,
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

  function saveProgress() {
    if (!savingEnabled || isInCutsceneCameraControl || !mysteryCtrl) return;
    const game = mysteryCtrl.exportRun();
    return runSave.save({
      version: 1, game, boardState: boardState && structuredClone(boardState), pose: pendingCheckpointWakePose || getCurrentPlayerWakePose(),
      notes: [...witnessNotesMap], fieldNotes: [...fieldNotes], talks: [...talkTurns], alarm: hasTriggeredKilnMoAlarm, openingAlarm,
      drafts: [...gateDraftSelections].map(([id, ids]) => [id, [...ids]])
    });
  }

  function presentStory(screen, accept) {
    if (storyDialog.open) return;
    isExploringVillage = false;
    isDraggingLook = hadPointerLock = false;
    mobileControls?.setVisible?.(false);
    keys.forward = keys.backward = keys.left = keys.right = keys.sprint = keys.crouch = false;
    storyDialog.show(screen, accept);
    if (controls.isLocked || document.pointerLockElement === canvas) controls.unlock();
  }

  function resolveLedgerChoice(done = enterFirstPerson) {
    if (mysteryCtrl.storyState().step !== 'priority') return done();
    presentStory(storyScreens.priority, action => {
      if (mysteryCtrl.chooseStory(action)) {
        syncStealthHudDirty();
        saveProgress();
      }
      done();
    });
  }

  function resumeRun() {
    savingEnabled = true;
    const trial = mysteryCtrl.getTrialState();
    if (trial.ended) return openEndingVictoryModal(trial.endingId, trial.ending, true);
    if (trial.active) return openTrialModal(true);
    enterFirstPerson();
    if (openingAlarm) {
      openingAlarm = false;
      hasTriggeredKilnMoAlarm = true;
      fireMoAlarmWithUiGuard();
      saveProgress();
    }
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
          reason: ({
            high_suspicion: 'Thầy lang né mặt, kéo then cửa lại.',
            dark_lamp: 'Tối quá, không nhìn rõ.',
            withdrawal_tremor: 'Tay run, Chí không giữ nổi ngọn đèn.',
            blackout_drunk: 'Mắt Chí hoa lên.',
            brass_key: 'Ổ khóa bằng đồng. Tay Chí lúc này không đủ vững để cạy.'
          })[res.blockerType] || (allowed ? '' : 'Chưa thể xem kỹ lúc này.'),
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
      if (sob >= 86) {
        return {
          allowed: false,
          reason:
            'Mắt Chí hoa lên, cảnh vật cứ chao đảo.',
        };
      }
    }
    if ((rec.requiresBrassKey || clueId === 'clue-ao-lua-so-no-buong') && !st.hasBrassKey && !st.survival.isGoldenZone) {
      return {
        allowed: false,
        reason:
          'Ổ khóa đồng không nhúc nhích.',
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
    const msg = res?.ok === false ? 'Chưa thực hiện được.' : 'Lớp máu tan dần. Sợi tơ ánh lên màu đỏ cam.';
    if (activeInspectorClueId) {
      const rec = lookupClueRecord(activeInspectorClueId);
      openForensicClueInspector(rec, true, '');
      if (inspectorCheckpointToast) {
        inspectorCheckpointToast.textContent = `${msg}`;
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
    const prevLanternMode = currentLanternMode;
    const nextMode = normalizeLanternMode(modeOrBool);
    currentLanternMode = nextMode;
    if (isManual && prevLanternMode === 0 && nextMode > 0) {
      audio.playLanternLight?.();
    }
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
  let lastWatchHoursTenths, lastWatchDay, lastWatchName;
  const lanternLabels = ['Đèn tắt', 'Đèn che', 'Đèn sáng'];
  let prevWatchUrgent = null;
  let prevBananaHidden = null;
  let prevSobrietyInt = -1;
  let prevSobrietyZone = '';
  let prevSuspicionInt = -1;
  let prevWineCount = -1;
  let prevKilnSupply = false;
  let prevBaitCount = -1;
  let prevCoinCount = -1;

  function syncStealthHudDirty(uiState, snapshot, cachedInBanana = null) {
    const ui = uiState || stealthSystem?.getUiState?.() || {};
    const st = snapshot || getMysteryStateSnapshot();
    const surv = st.survival;
    const alertLevel = ui.alertLevel || 'calm';
    chaseAlertDread =
      alertLevel === 'chase'
        ? 0.58
        : alertLevel === 'suspicious'
          ? 0.24 * Math.max(0.35, Number(ui.maxSuspicion) || 0.5)
          : 0;

    // 1. 72-Hour Countdown & Night Watch Pill
    const isUrgent = surv.hoursRemaining <= 16 || surv.suspicion >= 75;
    if (survivalWatchPill) {
      const hrsTenths = Math.round(surv.hoursRemaining * 10);
      if (hrsTenths !== lastWatchHoursTenths || surv.dayNumber !== lastWatchDay ||
          surv.watchName !== lastWatchName) {
        lastWatchHoursTenths = hrsTenths;
        lastWatchDay = surv.dayNumber;
        lastWatchName = surv.watchName;
        const hrsStr = (hrsTenths / 10).toFixed(1);
        const watchTxt = `Còn ${hrsStr.replace('.', ',')} giờ · Ngày ${surv.dayNumber} · ${surv.watchName}`;
        if (watchTxt !== prevWatchText) {
          prevWatchText = watchTxt;
          const period = document.createElement('span');
          period.className = 'watch-period';
          period.textContent = watchTxt.slice(watchTxt.indexOf(' ·'));
          survivalWatchPill.replaceChildren(watchTxt.split(' ·')[0].replace(',0 giờ', ' giờ'), period);
          survivalWatchPill.title = watchTxt;
        }
      }
      if (isUrgent !== prevWatchUrgent) {
        prevWatchUrgent = isUrgent;
        survivalWatchPill.classList.toggle('is-urgent', isUrgent);
      }
    }

    // 2. Banana-Bush Concealment Badge
    const inBanana = cachedInBanana !== null ? cachedInBanana : isPlayerInBananaBushZone();
    if (bananaStealthBadge && inBanana !== prevBananaHidden) {
      const enteredBanana = prevBananaHidden === false && inBanana;
      prevBananaHidden = inBanana;
      bananaStealthBadge.classList.toggle('hidden', !inBanana);
      if (enteredBanana) {
        audio.playBananaLeafRustle?.(camera.position);
      }
    }

    // 3. Stealth Alert Pill (reflecting 3-tier lamp & dog-bait calm)
    let alertText =
      currentLanternMode === 2
        ? 'Đèn sáng · Dễ lộ'
        : currentLanternMode === 1
          ? 'Đèn che'
          : 'Đèn tắt';
    if (inBanana) {
      alertText = 'Đang ẩn nấp';
    } else if (dogBaitCalmRemainSec > 0) {
      alertText = `Mồi dụ chó · ${Math.ceil(dogBaitCalmRemainSec)}s`;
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

    if (mobileControls?.isTouchActive?.()) {
      if (alertLevel === 'chase') alertText = 'Bị truy đuổi';
      else if (alertLevel === 'suspicious') alertText = 'Bị để ý';
      else if (inBanana) alertText = 'Đang ẩn nấp';
      else if (dogBaitCalmRemainSec > 0) alertText = 'Mồi dụ chó · ' + Math.ceil(dogBaitCalmRemainSec) + 's';
      else alertText = lanternLabels[currentLanternMode];
    }

    if (stealthAlertPill) {
      if (alertLevel !== prevStealthAlert) {
        const prevAlert = prevStealthAlert;
        prevStealthAlert = alertLevel;
        stealthAlertPill.dataset.alert = alertLevel;
        const watchPos =
          ui.hasNearestWatchman && ui.nearestWatchmanPos ? ui.nearestWatchmanPos : null;
        if (watchPos) {
          if (alertLevel === 'chase') {
            voice.speakLine('npc-truong-tuan-pursuit', {
              speakerId: 'npc-truong-tuan',
              category: 'pursuit',
              worldPos: watchPos,
              refDistance: 3.0,
              maxDistance: 22.0,
              priority: 2,
            });
          } else if (alertLevel === 'suspicious' && prevAlert === 'calm') {
            voice.speakLine('npc-truong-tuan-alert', {
              speakerId: 'npc-truong-tuan',
              category: 'alert',
              worldPos: watchPos,
              refDistance: 3.0,
              maxDistance: 22.0,
              priority: 1,
            });
          }
        }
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
      if (meterSobrietyEl) {
        meterSobrietyEl.dataset.zone = sobZone;
        meterSobrietyEl.title = getSobrietyZoneShortLabel(sobZone);
      }
      if (sobrietyLabelEl) {
        const label = document.createElement('span');
        label.className = 'sobriety-description';
        label.textContent = ` · ${getSobrietyZoneShortLabel(sobZone)}`;
        sobrietyLabelEl.replaceChildren(String(sobInt), label);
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
      staminaTrack?.closest('.survival-meter-item')?.classList.toggle('is-full', staminaPct === 100);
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
    const kilnSupply = isPlayerInsideKilnSafeHouse();
    if (wCount !== prevWineCount || kilnSupply !== prevKilnSupply) {
      prevKilnSupply = kilnSupply;
      if (btnBeltWine) {
        btnBeltWine.classList.toggle('has-kiln-supply', kilnSupply);
        btnBeltWine.title = kilnSupply ? 'Rượu lò miễn phí (1) · Không trừ bầu' : 'Rượu (1)';
      }
      prevWineCount = wCount;
      if (beltWineCountEl) beltWineCountEl.textContent = String(wCount);
      btnBeltWine?.classList.toggle('is-empty', !kilnSupply && wCount <= 0);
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
    }
    if (cCount !== prevCoinCount) {
      prevCoinCount = cCount;
      beltCoinCountEl?.parentElement?.classList.toggle('is-empty', cCount === 0);
      if (beltCoinCountEl) beltCoinCountEl.textContent = String(cCount);
    }
  }

  function syncClueProgressUi(overrideCount = null, overrideTotal = null) {
    const total = overrideTotal ?? getTotalStoryClues();
    const found = overrideCount ?? getFoundStoryClueCount();
    if (clueCounterEl) clueCounterEl.textContent = String(found);
    stealthSystem?.setClueProgress?.(found, total);
    syncDeductionDrumUnlock();
  }

  function openEndingVictoryModal(endingId, customPayload = null, replay = false) {
    if (endingDirector.active || !endingId) return;
    if (!replay) globalThis.villageMonitor?.event('ending', endingId);
    cancelPendingNpcVoice();
    voice.stop();
    if (!replay) saveProgress();
    savingEnabled = false;
    isInCutsceneCameraControl = true;
    isExploringVillage = isDraggingLook = hadPointerLock = false;
    keys.forward = keys.backward = keys.left = keys.right = keys.sprint = keys.crouch = false;
    if (controls.isLocked) controls.unlock();
    closeInspectorPanel(false);
    hideNpcWhisperImmediate();
    hideInteractPromptImmediate();
    dismissMoAlarmBannerImmediate();
    mobileControls?.setVisible?.(false);
    for (const el of [victoryModal,trialModal,brickWallModal,notebookModal,startOverlay,mapModal,hud,reticleEl])
      el?.classList.add('hidden');
    endingDirector.play(endingId, mysteryCtrl.exportRun(), ecoSystem?.npcSystem, () => {
      isInCutsceneCameraControl = false;
      showVerdict(endingId, customPayload);
    });
  }

  function showVerdict(endingId, customPayload) {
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
        { label: 'Mắt xích', val: `${st.solvedGates.length} / 4` },
        { label: 'Ký họa đã ghim', val: `${st.pinnedClueIds.length} / ${totalStory}` },
        { label: 'Thời gian còn lại', val: `${st.survival.hoursRemaining.toFixed(1)}h / 72h` },
        { label: 'Nghi ngờ · Uy tín', val: `${Math.round(st.survival.suspicion)}% · ${cred}/3` },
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
    saveProgress();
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
        ? st.hasOriginalLedger ? 'Định đoạt Sổ Nợ Gốc' : 'Lời đề nghị của Bá Kiến'
        :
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
          ? !st.hasOriginalLedger ? 'Bá Kiến khép tay Chí quanh túi bạc. “Cầm đi. Chuyện hôm nay, mày đừng kể cho ai.”' : 'Cụ Bá Kiến tái xám mặt nhìn Bà Ba gục khóc bên đôi guốc mộc dính lá chuối ướt, rồi hạ giọng khàn đặc chìa tay về phía cuốn Sổ Nợ Gốc trong tay Chí Phèo: "Anh Chí... Đưa cuốn sổ ấy lại cho ông, năm mẫu ruộng bãi bồi cùng bạc trắng ông giao cả cho mày!"'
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
      trialPromptHintEl.textContent = isWrongAccusationRebuttal ? t.feedbackText || '' : '';
      trialPromptHintEl.classList.toggle('hidden', !trialPromptHintEl.textContent);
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
            const title = cid === 'clue-ao-lua-so-no-buong' && !st.hasOriginalLedger
              ? 'Áo lụa và bản chép' : rec.title;
            card.innerHTML = `
              <div class="trial-clue-option-title">${title}</div>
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
            <button id="btn-replay-wrong-rebuttal-film" type="button" class="secondary-btn">
              ▶ Xem lại đoạn phim đối chất 3D
            </button>
          </div>
        `;
        trialFinaleBoxEl
          .querySelector('#btn-finale-wrong-verdict')
          ?.addEventListener('click', () => handleTrialFinaleChoice('accept_wrong_verdict'));
        trialFinaleBoxEl
          .querySelector('#btn-replay-wrong-rebuttal-film')
          ?.addEventListener('click', () => {
            trialModal?.classList.add('hidden');
            openTrialModal(true);
          });
        trialFinaleBoxEl.classList.remove('hidden');
      } else if (awaitingFinale) {
        trialFinaleBoxEl.replaceChildren();
        for (const option of t.finaleChoices) {
          const button = document.createElement('button');
          button.className = 'trial-finale-choice-btn';
          button.type = 'button';
          const title = document.createElement('div');
          title.className = 'trial-finale-choice-title';
          title.textContent = option.label;
          const detail = document.createElement('div');
          detail.className = 'trial-finale-choice-desc';
          detail.textContent = option.description;
          button.append(title, detail);
          button.onclick = () => handleTrialFinaleChoice(option.id);
          trialFinaleBoxEl.append(button);
        }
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
    if (endingId) {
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
    renderTrialModal();
    return res;
  }

  function handleTrialFinaleChoice(choiceKey) {
    const res = mysteryCtrl.chooseFinalePath(choiceKey);
    if (res.ok && res.endingId) openEndingVictoryModal(res.endingId, res.ending);
    else renderTrialModal();
    return res;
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

  function openTrialModal(playOpening = false) {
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
    if (playOpening) {
      cancelPendingNpcVoice();
      voice.stop();
      hideInteractPromptImmediate();
      const visible = [hud, reticleEl].filter(el => el && !el.classList.contains('hidden'));
      visible.forEach(el => el.classList.add('hidden'));
      isInCutsceneCameraControl = true;
      const trialState = mysteryCtrl?.getTrialState?.();
      const openingFilmId =
        trialState?.phase === 'wrong_accusation_rebuttal' ? 'trial-wrong-rebuttal' : 'public-trial';
      endingDirector.play(openingFilmId, mysteryCtrl.exportRun(), ecoSystem?.npcSystem, () => {
        isInCutsceneCameraControl = false;
        visible.forEach(el => el.classList.remove('hidden'));
        openTrialModal();
      });
      return;
    }
    renderTrialModal();
    trialModal?.classList.remove('hidden');
  }

  function launchCourtroomOrEarlyEnding(confirmed = false) {
    if (!confirmed) {
      const state = getMysteryStateSnapshot();
      const ind = mysteryCtrl.getIndictmentState();
      const name = [ind.culpritLabel || 'Theo chứng cứ trên tường', ind.weaponLabel, ind.todLabel, ind.motiveLabel]
        .filter(Boolean).join(' · ');
      const summary = name + ' · ' + state.solvedGates.length + '/4 mắt xích. Sau khi đánh trống, Chí không thể quay lại điều tra. ' +
        (state.solvedGates.length < 4
          ? 'Chưa đủ 4 mắt xích. Công khai lúc này sẽ thua mà không được trình chứng cứ qua 4 hiệp.'
          : 'Cáo trạng sai có thể khiến Chí chịu án.');
      const confirm = () => presentStory(['Đánh trống đối chất?', summary,
        [['cancel', 'Tiếp tục điều tra'], ['confirm', 'Công khai chứng cứ']]], action => {
        if (action !== 'confirm') return enterFirstPerson();
        const result = launchCourtroomOrEarlyEnding(true);
        if (!result.ok && !result.endingId) presentStory(['Chưa thể đối chất', result.reason,
          [['back', 'Quay lại điều tra']]], enterFirstPerson);
      });
      const step = mysteryCtrl.storyState().step;
      if (step === 'priority') resolveLedgerChoice(confirm);
      else confirm();
      return { ok: true, pendingConfirmation: true };
    }
    lastTrialFeedback = null;
    let startRes = null;
    if (mysteryCtrl && typeof mysteryCtrl.startTrial === 'function') {
      startRes = mysteryCtrl.startTrial();
    }
    if (startRes && startRes.ok === false && startRes.reason && !startRes.endingId) {
      return startRes;
    }
    if (startRes?.isWrongAccusation) {
      openTrialModal(true);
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
    openTrialModal(true);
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
    voice,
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
        queueMicrotask(() => { if (isExploringVillage && !isSessionDisposed) resumeRun(); });
        camera.rotation.order = 'YXZ';
        if (Math.abs(camera.rotation.z) > 1e-4) {
          camera.rotation.z = 0;
        }
        if (!getMysteryStateSnapshot()?.story?.opening) {
          showNpcWhisper(
            'Nhà Ngang: Quan sát thi thể [E] tìm manh mối, hoặc lẩn ra vườn chuối.',
            'neutral',
            'wake-opening-hint',
            12
          );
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
            activeCaptureIsSoftFail = false;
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
        : 'Xem kết cục · Oan hồn Lò Gạch';
      primaryBtn.textContent = label;
      primaryBtn.setAttribute('aria-label', label);
    }
    if (captureFullResetBtnEl) {
      captureFullResetBtnEl.classList.toggle('hidden', !hasCheckpoint);
    }
  }

  function fallbackApplySoftFail(reason = 'captured') {
    const nextSusp = Math.min(100, localSurvivalFallback.suspicion + MysteryModule.CAPTURE_SUSPICION);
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
    if (isTrueOver) saveProgress();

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
      saveProgress();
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
      if (!isTrueOver && activeCaptureIsSoftFail) {
        pendingCheckpointWakePose = failRes?.spawnPose || KILN_SAFEHOUSE_POSE;
        playerPhysics.stamina = 0.5;
        playerPhysics.isExhausted = false;
        stealthSystem?.resetAll?.(false);
        updateCompassAndRadar();
        syncStealthHudDirty();
      } else {
        pendingCheckpointWakePose = null;
        if (isTrueOver) {
          // The director begins awakening immediately after this callback.
          queueMicrotask(() => {
            if (isSessionDisposed) return;
            abortPrologueForExternalMode();
            openEndingVictoryModal('ending-3-bad', failRes.ending);
          });
        } else void restartHardcoreFromBeginning(false);
        return;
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
    onVictoryReady: updateCompassAndRadar,
    onVictoryTriggered: () => {
      launchCourtroomOrEarlyEnding();
    },
  });

  async function restartHardcoreFromBeginning(replayPrologue = false) {
    if (!await runSave.reset()) return false;
    openingAlarm = false;
    cancelPendingNpcVoice();
    voice.stop();
    endingDirector.stop(false);
    abortPrologueForExternalMode();
    if (softFailAutoWakeTimer) {
      clearTimeout(softFailAutoWakeTimer);
      softFailAutoWakeTimer = 0;
    }
    trialModal?.classList.add('hidden');
    victoryModal?.classList.add('hidden');
    brickWallModal?.classList.add('hidden');
    closeInspectorPanel(false);
    dismissMoAlarmBannerImmediate();
    savingEnabled = false;
    resumePose = null;
    talkTurns.clear();
    mysteryCtrl?.resetAll?.();
    archSystem.breakables.reset();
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
    fieldNotes.clear();
    boardState = undefined;
    mobileWall?.reset();
    gateDraftSelections.clear();
    gateFeedbackMap.clear();
    pendingCheckpointWakePose = null;
    hasTriggeredKilnMoAlarm = false;
    wasLanternDousedByWater = false;
    chaseAlertDread = 0;
    ecoSystem?.tickDogBait(Infinity);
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
    hasPlayedStoryPrologue = true;
    resumeRun();
    return true;
  }

  if (btnVictoryReplay) {
    const replayFilm = document.createElement('button');
    replayFilm.className = 'secondary-btn';
    replayFilm.type = 'button';
    replayFilm.textContent = 'Xem lại cảnh kết';
    replayFilm.onclick = () => {
      const trial = mysteryCtrl.getTrialState();
      openEndingVictoryModal(trial.endingId, trial.ending, true);
    };
    btnVictoryReplay.before(replayFilm);
    sessionSignal.addEventListener('abort', () => replayFilm.remove(), {once:true});
  }
  if (btnVictoryContinue) btnVictoryContinue.textContent = 'Chơi ván mới · Bỏ qua phim';
  btnVictoryContinue?.addEventListener(
    'click',
    () => {
      audio.unlockFromGesture?.();
      audio.ensureStarted();
      void restartHardcoreFromBeginning(false);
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
    if (endingDirector.active) return;
    dismissMoAlarmBannerImmediate();
    hideNpcWhisperImmediate();
    pendingMoAlarmOnInspectorClose = false;
    if (isReplay && savingEnabled) {
      saveProgress();
      pendingCheckpointWakePose = getCurrentPlayerWakePose();
    }
    exitBootOverlayMode(true);
    if (isReplay) {
      if (!savingEnabled) hasTriggeredKilnMoAlarm = false;
      clearNpcBrainCooldowns();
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
    audio.setPauseMenuOpen(false);
    audio.setMusicState('prologue');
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
      if (resumePose) {
        const { x, y, z, yaw, pitch, crouch } = resumePose;
        const floor = Number.isFinite(y) ? y : registry.getSurfaceElevation(x, z, getTerrainElevation(x, z));
        playerPhysics.eyeOffset = crouch ? PLAYER_CONFIG.crouchEyeHeight : PLAYER_CONFIG.standEyeHeight;
        camera.position.set(x, floor + playerPhysics.eyeOffset, z);
        camera.rotation.set(pitch, yaw, 0, 'YXZ');
        playerPhysics.syncFromCamera(camera);
        playerPhysics.isCrouched = playerPhysics.crouchToggled = Boolean(crouch);
        playerPhysics.stamina = (initial?.game.stamina ?? 100) / 100;
        setLanternModeWithUi(resumePose.lanternMode ?? initial?.game.lanternMode ?? 2);
        hasTriggeredKilnMoAlarm = Boolean(initial?.alarm);
        syncDeductionDrumUnlock();
        syncClueProgressUi();
        syncAllWorldLodAtCamera();
        resumePose = null;
      }
      resumeRun();
    }
  }

  function openPauseOverlay() {
    if (isInspectorOpen() || isBrickWallOpen() || !mapModal.classList.contains('hidden') || !notebookModal.classList.contains('hidden')) return;
    cancelPendingNpcVoice();
    voice.stop();
    saveProgress();
    exitBootOverlayMode(hasPlayedStoryPrologue);
    abortPrologueForExternalMode();
    isExploringVillage = false;
    isDraggingLook = false;
    mobileControls?.setVisible?.(false);
    if (controls.isLocked) controls.unlock();
    startOverlay.classList.remove('hidden');
    pauseMenu.syncFromHud();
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
  const VOICE_VOLUME_STEPS = [1.0, 0.7, 0.4, 0.0];
  let voiceVolumeStepIdx = 0;

  function syncAudioMixerUi() {
    const vols = audio.getBusVolumes?.() || { music: 0.75, ambience: 0.85, sfx: 1.0 };
    const syncChannel = (key, val01) => {
      const pct = Math.round(Math.max(0, Math.min(1, val01)) * 100);
      const slider = document.getElementById(`audio-slider-${key}`);
      const label = document.getElementById(`audio-val-${key}`);
      if (slider && Number(slider.value) !== pct) slider.value = String(pct);
      if (label) label.textContent = `${pct}%`;
    };
    syncChannel('music', vols.music);
    syncChannel('ambience', vols.ambience);
    syncChannel('sfx', vols.sfx);
    syncChannel('voice', voice.isMuted?.() ? 0 : voice.getVolume?.() ?? 1.0);
  }

  function applyVoiceVolume01(vol) {
    const clamped = Math.max(0, Math.min(1, Number(vol) || 0));
    if (clamped <= 0) {
      cancelPendingNpcVoice();
      voice.setMuted(true);
      voice.stop();
    } else {
      voice.setMuted(false);
      voice.setVolume(clamped);
    }
    if (pillVoice) {
      const label = clamped <= 0 ? 'Tắt' : `${Math.round(clamped * 100)}%`;
      pillVoice.innerHTML = `Lời thoại: ${label} <kbd>V</kbd>`;
    }
    syncAudioMixerUi();
    return clamped;
  }

  for (const busKey of ['music', 'ambience', 'sfx', 'voice']) {
    const sliderEl = document.getElementById(`audio-slider-${busKey}`);
    sliderEl?.addEventListener(
      'input',
      (e) => {
        e.stopPropagation();
        audio.unlockFromGesture?.();
        audio.ensureStarted();
        const val01 = Math.max(0, Math.min(1, Number(sliderEl.value) / 100));
        if (busKey === 'voice') {
          applyVoiceVolume01(val01);
        } else {
          audio.setBusVolume?.(busKey, val01);
          syncAudioMixerUi();
        }
      },
      { signal: sessionSignal }
    );
  }
  syncAudioMixerUi();

  function cycleVoiceVolumeAction() {
    audio.unlockFromGesture?.();
    voiceVolumeStepIdx = (voiceVolumeStepIdx + 1) % VOICE_VOLUME_STEPS.length;
    return applyVoiceVolume01(VOICE_VOLUME_STEPS[voiceVolumeStepIdx]);
  }

  function toggleAudioAction() {
    audio.unlockFromGesture?.();
    const muted = audio.toggleMute();
    if (muted) {
      cancelPendingNpcVoice();
      voice.stop();
    }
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
    audio.playClothRustle?.();
  };

  function drinkWineAction(freeSip = false, confirmed = false) {
    if (isVictoryOpen() || isTrialOpen() || introDirector?.isCaptureActive?.()) {
      return { ok: false, reason: 'blocked' };
    }
    audio.unlockFromGesture?.();
    audio.ensureStarted();
    const state = getMysteryStateSnapshot().survival;
    const freeHere = freeSip || isPlayerInsideKilnSafeHouse();
    const supplyNote = freeHere ? 'Rượu lò miễn phí, không trừ bầu. ' : '';
    if (!confirmed && state.sobriety + 24 >= 86 && (freeHere || state.inventory.wineSips > 0)) {
      const exploring = isExploringVillage;
      presentStory(['Chí sắp quá chén', supplyNote + 'Uống thêm sẽ khiến Chí ngất, mất 6 giờ, tăng 20 điểm nghi ngờ và mất tang vật chưa ghim.',
        [['back', 'Cất bầu rượu'], ['drink', 'Vẫn uống']]], action => {
        if (exploring) {
          isExploringVillage = true;
          mobileControls?.setVisible?.(true);
          if (!isInspectorOpen()) safeRequestPointerLock();
        }
        if (action === 'drink') drinkWineAction(freeSip, true);
      });
      return { ok: false, pendingConfirmation: true };
    }
    let res = null;
    if (mysteryCtrl && typeof mysteryCtrl.drinkWineSip === 'function') {
      res = mysteryCtrl.drinkWineSip({ freeSip: freeHere });
    } else {
      if (!freeHere && localSurvivalFallback.wineSips <= 0) {
        res = {
          ok: false,
          sobriety: localSurvivalFallback.sobriety,
          zone: getSobrietyZoneKey(localSurvivalFallback.sobriety),
          triggeredBlackout: false,
          message: 'Bầu rượu đã cạn.',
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
              : `Nhấp ngụm rượu đế — Độ Rượu lên ${Math.round(localSurvivalFallback.sobriety)} (${getSobrietyZoneShortLabel(z)})!`,
        };
      }
    }
    if (res?.ok !== false) {
      audio.playBottleSlosh?.();
      audio.playWinePour?.();
    } else {
      audio.playBottleSlosh?.();
    }
    syncStealthHudDirty();
    if (isBrickWallOpen()) renderBrickWallModal();
    if (!notebookModal.classList.contains('hidden')) renderNotebook();

    const stNow = getMysteryStateSnapshot();
    const msg = supplyNote + (res?.message ||
      (res?.ok === false
        ? 'Bầu rượu đã cạn!'
        : `Nhấp ngụm rượu đế — Độ Rượu: ${Math.round(stNow.survival.sobriety)} (${getSobrietyZoneShortLabel(stNow.survival.sobrietyZone)})`));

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
          'Hơi cháo hành nóng hổi của Thị Nở thấm tới đâu tỉnh người tới đó — hồi 100% Thể Lực & đưa Độ Rượu về đúng 45 (Tâm Vùng Vàng)!',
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
      'Đã ăn Bát Cháo Hành nóng — hồi 100% Thể Lực & Độ Rượu về đúng 45 (Vùng Vàng Sáng Trí)!';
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
      const surface = registry.getSurfaceElevation(baitX, baitZ, getTerrainElevation(baitX, baitZ));
      if (!registry.hasLineOfSight(camera.position.x, camera.position.y, camera.position.z,
        baitX, surface + 0.12, baitZ)) {
        showNpcWhisper('Có vật chắn. Chọn chỗ trống để ném cơm.', 'danger', 'act:bait-blocked', 0.5);
        return false;
      }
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
        // Stealth already forwards the throw to the registry's ecosystem handler.
        const thrown = stealthSystem?.throwDogBait?.(baitX, baitZ, BAIT_DURATION)
          ?? ecoSystem?.throwDogBait(baitX, baitZ, BAIT_DURATION).ok;
        if (!thrown) {
          if (mysteryCtrl?.addInventory) mysteryCtrl.addInventory({ dogBaits: 1 });
          else localSurvivalFallback.dogBaits++;
          syncStealthHudDirty();
          return false;
        }
        dogBaitCalmRemainSec = BAIT_DURATION;
        syncStealthHudDirty();
        showNpcWhisper(
          'Đã ném cơm nguội. Mồi dụ chó có tác dụng trong 24 giây.',
          'ally',
          'act:bait',
          0.5
        );
        return true;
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
    if (latestLocomotionMode === 'swim' || playerPhysics.standingBoat) {
      showNpcWhisper('Lên bờ rồi mới giả say được.', 'fear', 'act:feign-water', 0.6);
      return { ok: false, reason: 'on_water' };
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
            'Chí loạng choạng, lè nhè hát như người say.',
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
        ? 'Chí loạng choạng, lè nhè hát như người say.'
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
      releasePointerLockForUi();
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
          // Restore the touch layer on both skip and completion. The clue panel
          // still suppresses input through syncMobileHudDirty until it closes.
          mobileControls?.setVisible?.(true);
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
    saveProgress();
    const needsChoice = () => mysteryCtrl.storyState().step === 'priority' && mysteryCtrl.getTrialState().phase === 'idle';
    if (needsChoice()) queueMicrotask(() => {
      if (!storyDialog.open && needsChoice())
        resolveLedgerChoice(() => { if (isBrickWallOpen()) renderBrickWallModal(); else enterFirstPerson(); });
    });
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
            ? 'Thị Nở gật đầu: sẽ lén ra rào bếp sau Dinh Bá Kiến bới đống tro mang về khi Chí ngủ dậy!'
            : 'Thị Nở gật đầu: sẽ vét nồi cơm nguội & xương ống đem tới Lò Gạch khi Chí ngủ dậy!',
      };
    }
    if (isInspectorOpen() && inspectorCheckpointToast) {
      inspectorCheckpointToast.textContent = res?.message || 'Đã giao việc cho Thị Nở!';
      inspectorCheckpointToast.classList.remove('hidden');
    }
    return res;
  }

  function restAtKilnAction(hours = 6, inspectorMode = null) {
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
        message: `Ngả lưng trên ổ rơm Lò Gạch qua ${hours} tiếng — nồi Cháo Hành mới đã sôi, còn ${nextH.toFixed(1)}h!${taskNote}`,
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
    if (inspectorMode && isInspectorOpen()) openKilnSafeHouseInspector(inspectorMode);
    if (isInspectorOpen() && inspectorCheckpointToast) {
      inspectorCheckpointToast.textContent =
        res?.message || `Đã nghỉ +${hours}h trên ổ rơm Lò Gạch — Thị Nở vừa nấu nồi Cháo Hành mới!`;
      inspectorCheckpointToast.classList.remove('hidden');
    }
    return res;
  }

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
    zoneDescEl.textContent = '';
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

  // On mobile during live exploration, give the active render loop breathing room
  // around touch swipes and slow frames so background GPU work never fights input
  // or triggers iOS WebGL context loss. Capped so continuous motion cannot starve warmup.
  async function yieldForMobileBackgroundWork() {
    await yieldToNextRaf();
    if (isSessionDisposed || !isExploringVillage) return;
    const deferStart = performance.now();
    let extraYields = 0;
    while (!isSessionDisposed && isExploringVillage && extraYields < 3) {
      const now = performance.now();
      const inMotion = now < motionUntil;
      const frameStrained = lastLiveFrameMs > 20.0;
      if ((!inMotion && !frameStrained) || now - deferStart >= 320) break;
      extraYields++;
      await yieldToNextRaf();
    }
  }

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
  refreshWarmEnvironment = () => { warmScene.environment = scene.environment; };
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

  function createWarmProxy(obj, allowCastShadow = true) {
    if (obj.isSkinnedMesh) {
      const sk = new THREE.SkinnedMesh(obj.geometry, obj.material);
      if (obj.skeleton) {
        obj.skeleton.update?.();
        sk.bind(obj.skeleton, obj.bindMatrix);
      }
      sk.castShadow = allowCastShadow;
      sk.receiveShadow = Boolean(obj.receiveShadow);
      sk.frustumCulled = false;
      if (allowCastShadow && obj.customDepthMaterial) sk.customDepthMaterial = obj.customDepthMaterial;
      return sk;
    }
    if (obj.isInstancedMesh) {
      const im = new THREE.InstancedMesh(obj.geometry, obj.material, 1);
      im.instanceMatrix = obj.instanceMatrix;
      if (obj.instanceColor) im.instanceColor = obj.instanceColor;
      im.count = Math.min(1, Math.max(1, obj.count || 1));
      im.castShadow = allowCastShadow;
      im.receiveShadow = Boolean(obj.receiveShadow);
      im.frustumCulled = false;
      if (allowCastShadow && obj.customDepthMaterial) im.customDepthMaterial = obj.customDepthMaterial;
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
      m.castShadow = allowCastShadow;
      m.receiveShadow = Boolean(obj.receiveShadow);
      m.frustumCulled = false;
      if (allowCastShadow && obj.customDepthMaterial) m.customDepthMaterial = obj.customDepthMaterial;
      return m;
    }
    return null;
  }

  async function timeSliceInitTextures(onlyVisible, isStage1, targetRoot = scene) {
    const scanRoot = targetRoot || scene;
    const pendingTex = [];
    const seenMaterials = new WeakSet();
    const visit = (obj) => {
      if (!obj.material) return;
      const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < arr.length; i++) {
        const m = arr[i];
        if (!m || seenMaterials.has(m)) continue;
        seenMaterials.add(m);
        for (let s = 0; s < TEX_SLOTS.length; s++) {
          const t = m[TEX_SLOTS[s]];
          if (t && !t.userData?.isPlaceholder && !seenWarmTex.has(t)) {
            seenWarmTex.add(t);
            pendingTex.push(t);
          }
        }
      }
    };
    if (onlyVisible) scanRoot.traverseVisible(visit);
    else scanRoot.traverse(visit);

    const isMobileBg = !isStage1 && mobileStartup;
    const baseBudgetMs = PERF_LOD_CONFIG.timeSlicedTexUpload !== false
      ? (onlyVisible ? 3.5 : isMobileBg ? 1.3 : 2.2)
      : 9999;
    let sliceStart = performance.now();
    let texInSlice = 0;
    for (let i = 0; i < pendingTex.length; i++) {
      if (gpuUnavailable()) await waitForGpu();
      if (isSessionDisposed) return;
      renderer.initTexture(pendingTex[i]);
      texInSlice++;
      const activeBudgetMs = isMobileBg && isExploringVillage && lastLiveFrameMs > 18.5
        ? 0.8
        : baseBudgetMs;
      const hitMobileCap = isMobileBg && isExploringVillage && texInSlice >= 1 &&
        (lastLiveFrameMs > 22.0 || performance.now() < motionUntil);
      if (hitMobileCap || performance.now() - sliceStart >= activeBudgetMs) {
        if (isStage1) {
          const pct = 85 + Math.round(((i + 1) / Math.max(1, pendingTex.length)) * 3);
          setLoadingProgress(pct, 'Đang đồng bộ kết cấu 3D toàn bản đồ Làng Vũ Đại...');
          await yieldToPaint();
        } else if (isMobileBg) {
          await yieldForMobileBackgroundWork();
        } else {
          await yieldToNextRaf();
        }
        sliceStart = performance.now();
        texInSlice = 0;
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
    if (gpuUnavailable()) await waitForGpu();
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
      if (gpuUnavailable()) return;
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

  const shouldWarmShadowDepth = () => !(mobileStartup && !highQualityPost);

  async function warmUpFullWorldMicroBatched(isBlockingMode = false, targetRoot = scene) {
    if (isSessionDisposed) return;
    const scanRoot = targetRoot || scene;
    const isMobileBg = !isBlockingMode && mobileStartup;
    const warmShadowDepth = shouldWarmShadowDepth();
    bindVolumetricFogToScene(scanRoot);
    await timeSliceInitTextures(isBlockingMode, isBlockingMode, scanRoot);
    if (isSessionDisposed) return;

    if (isBlockingMode) {
      setLoadingProgress(89, 'Đang khởi tạo ống kính điện ảnh AgX & sương trăng...');
      await precompilePostProcessingShadersAsync();
      if (isSessionDisposed) return;
    }

    // Compile visible meshes first. Hidden geometry is warmed in later frames
    // with the same shader signatures, materials and full-resolution buffers.
    const shaderJobs = [];
    const geoOnlyJobs = [];
    const queueMesh = (obj, shadersOnly = false) => {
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
      } else if (!shadersOnly && obj.geometry && !warmedGeos.has(obj.geometry)) {
        warmedGeos.add(obj.geometry);
        geoOnlyJobs.push(obj);
      }
    };
    if (isBlockingMode) {
      scanRoot.traverseVisible(queueMesh);
      // Warm one representative per unseen shader before the first touch turn.
      // Leave the rest of the hidden geometry in the background queue.
      if (appleTouch || isMobileTouchGpu()) scanRoot.traverse(obj => queueMesh(obj, true));
    } else {
      scanRoot.traverse(queueMesh);
    }

    if (!isBlockingMode && shaderJobs.length === 0 && geoOnlyJobs.length === 0) return;

    // Async parallel shader + shadow-depth compile batches (polls isReady() across rAF ticks -> 0ms link stalls!)
    warmScene.fog = scene.fog;
    warmScene.environment = scene.environment;
    // On mobile with lantern shadows disabled (!highQualityPost), warmSpot.castShadow stays
    // true so NUM_SPOT_LIGHT_SHADOWS matches the main scene, but initialize the 64x64 shadow
    // map once on an empty batch and skip all per-batch shadow-depth proxy compiles & renders.
    if (!warmShadowDepth && !warmSpotShadowInitialized && (shaderJobs.length > 0 || geoOnlyJobs.length > 0)) {
      if (gpuUnavailable()) await waitForGpu();
      if (isSessionDisposed) return;
      warmBatchGroup.clear();
      warmSpot.shadow.needsUpdate = true;
      renderer.setRenderTarget(warmRt);
      renderer.clear(true, true, false);
      renderer.render(warmScene, warmCam);
      renderer.setRenderTarget(null);
      warmSpot.shadow.needsUpdate = false;
      warmSpotShadowInitialized = true;
    }
    // Submit enough work to keep parallel shader compilers busy before polling.
    // Limit peak memory on phones and keep non-blocking streaming responsive.
    const parallelDesktop = hasParallelCompileExt && !isMobileTouchGpu();
    const SHADER_BATCH_SIZE = isBlockingMode ? (parallelDesktop ? 64 : hasParallelCompileExt ? 24 : 8) :
      (appleTouch || isMobileTouchGpu() ? 1 : 4);
    // Keep at most one extra group in flight on parallel mobile drivers.
    // The second group stays detached until its own draw, so the first draw
    // cannot force WebGL to synchronously link programs still compiling.
    const overlap = isBlockingMode && mobileStartup && hasParallelCompileExt;
    function submitShaderBatch(i) {
      const group = overlap ? new THREE.Group() : warmBatchGroup;
      group.clear();
      const end = Math.min(shaderJobs.length, i + SHADER_BATCH_SIZE);
      for (let k = i; k < end; k++) {
        const proxy = createWarmProxy(shaderJobs[k], warmShadowDepth);
        if (proxy) group.add(proxy);
        if (warmShadowDepth) {
          const depthProxy = createShadowDepthWarmProxy(shaderJobs[k]);
          if (depthProxy) group.add(depthProxy);
        }
      }
      const ready = group.children.length
        ? compileAndPollReadyAsync(group, warmCam, warmScene, warmRt, 2400, isBlockingMode)
        : Promise.resolve();
      // Observe a queued failure immediately, then propagate it at the draw barrier.
      if (overlap) ready.catch(() => {});
      return {group, ready};
    }
    let queued = null;
    for (let i = 0; i < shaderJobs.length; i += SHADER_BATCH_SIZE) {
      if (gpuUnavailable()) await waitForGpu();
      if (isSessionDisposed) return;
      const {group, ready} = queued ?? submitShaderBatch(i);
      const next = i + SHADER_BATCH_SIZE;
      queued = overlap && next < shaderJobs.length ? submitShaderBatch(next) : null;
      if (group.children.length > 0) {
        await ready;
        if (gpuUnavailable()) await waitForGpu();
        if (isSessionDisposed) return;
        if (overlap) warmBatchGroup.add(group);
        if (warmShadowDepth) {
          warmSpot.shadow.needsUpdate = true;
          warmSpotShadowInitialized = true;
        }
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
      await (isBlockingMode ? yieldToPaint() : isMobileBg ? yieldForMobileBackgroundWork() : yieldToNextRaf());
    }

    if (isBlockingMode) {
      setLoadingProgress(98, 'Đang hoàn tất khung cảnh mở đầu Tháng Mười 1941...');
    }

    // Upload remaining unique BufferGeometries (shaders already hot -> ~0.15ms per geometry)
    const GEO_BATCH_SIZE = isMobileBg ? 3 : 14;
    // Keep the same warm-up draws. Yield on a time budget instead of per tiny batch.
    let batchStart = performance.now();
    for (let i = 0; i < geoOnlyJobs.length; i += GEO_BATCH_SIZE) {
      if (gpuUnavailable()) await waitForGpu();
      if (isSessionDisposed) return;
      warmBatchGroup.clear();
      const end = Math.min(geoOnlyJobs.length, i + GEO_BATCH_SIZE);
      for (let k = i; k < end; k++) {
        const proxy = createWarmProxy(geoOnlyJobs[k], false);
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
      if (!isBlockingMode || performance.now() - batchStart >= 5) {
        await (isBlockingMode ? yieldToPaint() : isMobileBg ? yieldForMobileBackgroundWork() : yieldToNextRaf());
        batchStart = performance.now();
      }
    }
    if (isSessionDisposed) return;

    // Never change live camera visibility or shadow state during background uploads.
    if (!isBlockingMode) return;
    // Preflight the four local views without forcing every distant LOD into view.
    // (4 cardinal ground views + 1 exact `[V]` Aerial pose with same-tick LOD restore -> +0 Pan & +0 Aerial progs!)
    warmCam.fov = 95;
    warmCam.updateProjectionMatrix();
    for (let dir = 0; dir < 4; dir++) {
      if (gpuUnavailable()) await waitForGpu();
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
    if (gpuUnavailable()) await waitForGpu();
    if (isSessionDisposed) return;

    if (isBlockingMode) {
      setLoadingProgress(99, 'Đang dựng khung hình khởi đầu...');
      if (composer) composer.render();
      else renderer.render(scene, camera);
    }
  }

  let backgroundStreamPromise = Promise.resolve();

  let caseProps = [];
  async function runStage2WorldStream(isBlockingMode = false) {
    // Resuming a save can put the camera anywhere. Only split a fresh start.
    const overrides = savedMapLayout?.overrides || {};
    const opening = initial ? null : {
      ...NHA_NGANG_WAKE_POSE, overrides,
      editedBundles: new Set(Object.keys(overrides).filter(k => k.startsWith('inst:')).map(k => k.split(':')[1])),
    };
    const archDeferred = archSystem.startDeferredStream?.(!!opening && !overrides['arch:dinh-lang-vu-dai']) || Promise.resolve();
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
      audio, opening
    );
    if (mobileStartup) void preloadCaseProps(assetManager);
    // Queue GPU programs while the network and decoders are still busy. All
    // textures and programs must settle before the first playable frame.
    const postReady = mobileStartup && hasParallelCompileExt
      ? precompilePostProcessingShadersAsync().catch(error => {
          _postShadersWarmed = false;
          console.warn('Retrying shader preparation during warmup', error);
        })
      : null;
    await Promise.allSettled([archDeferred, ecoSystem.readyPromise, surfacesReady, postReady]);
    if (isSessionDisposed) return;
    // The stream also contains optional props. Never start a case without the victim.
    if (!ecoSystem.npcSystem.isVictimReady()) {
      const retry = document.createElement('dialog');
      retry.className = 'world-load-failure';
      retry.setAttribute('aria-label', 'Chưa tải được hiện trường');
      retry.textContent = 'Chưa tải được hình ảnh Lý Cường tại Nhà Ngang. Hãy kiểm tra kết nối rồi tải lại làng.';
      const button = document.createElement('button');
      button.className = 'primary-btn';
      button.textContent = 'Tải lại làng';
      button.onclick = () => window.location.reload();
      retry.append(button);
      retry.addEventListener('cancel', event => event.preventDefault());
      document.body.append(retry);
      retry.showModal();
      sessionSignal.addEventListener('abort', () => retry.remove(), { once: true });
      return;
    }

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

    caseProps = await placeCaseProps(scene, assetManager, registry, sessionSignal);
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

    await warmUpWithRecovery(isBlockingMode);
    if (gpuUnavailable()) await waitForGpu();
    if (isSessionDisposed) return;
    setLoadingProgress(100, 'Đã sẵn sàng');
  }

  async function warmUpWithRecovery(blocking, targetRoot = scene) {
    while (!isSessionDisposed) {
      const generation = contextLossCount;
      try {
        await warmUpFullWorldMicroBatched(blocking, targetRoot);
        return;
      } catch (error) {
        if (!mobileStartup || (generation === contextLossCount && !gpuUnavailable())) throw error;
        warmBatchGroup.clear();
        await waitForGpu();
      }
    }
  }

  let _bgWarmChain = Promise.resolve();
  const _bgWarmPendingRoots = new Set();
  let _bgWarmFlushPromise = null;
  let _bgWarmFlushResolve = null;

  function scheduleIncrementalMobileWarmup(targetRoot = scene) {
    if (!mobileStartup || isSessionDisposed) return Promise.resolve();
    const nextRoot = targetRoot || scene;
    if (nextRoot === scene) {
      _bgWarmPendingRoots.clear();
      _bgWarmPendingRoots.add(scene);
    } else if (!_bgWarmPendingRoots.has(scene)) {
      _bgWarmPendingRoots.add(nextRoot);
    }
    if (_bgWarmFlushPromise) return _bgWarmFlushPromise;
    _bgWarmFlushPromise = new Promise((resolve) => {
      _bgWarmFlushResolve = resolve;
      const delayMs = isExploringVillage ? 120 : 0;
      _bgWarmTimer = setTimeout(() => {
        _bgWarmTimer = 0;
        _bgWarmFlushPromise = null;
        _bgWarmFlushResolve = null;
        if (isSessionDisposed || _bgWarmPendingRoots.size === 0) {
          resolve();
          return;
        }
        const rootsToWarm = _bgWarmPendingRoots.has(scene)
          ? [scene]
          : [..._bgWarmPendingRoots];
        _bgWarmPendingRoots.clear();
        _bgWarmChain = _bgWarmChain
          .then(async () => {
            if (isSessionDisposed) return;
            _bgWarmActiveCount++;
            try {
              for (let i = 0; i < rootsToWarm.length; i++) {
                if (isSessionDisposed) return;
                await warmUpWithRecovery(false, rootsToWarm[i]);
              }
            } finally {
              _bgWarmActiveCount = Math.max(0, _bgWarmActiveCount - 1);
            }
          })
          .catch((err) => {
            console.warn('Incremental mobile GPU warmup skipped', err);
          });
        _bgWarmChain.then(resolve);
      }, delayMs);
    });
    return _bgWarmFlushPromise;
  }

  function startBackgroundUploads() {
    if (!mobileStartup) {
      backgroundStreamPromise = Promise.allSettled([
        archSystem.streamDistantHall(), ecoSystem.streamDistantVisuals(false)
      ]).then(async () => {
        if (isSessionDisposed) return;
        await warmUpWithRecovery(false);
      }).catch(err => {
        console.warn('Background GPU warmup skipped', err);
      }).finally(() => {
        isBackgroundStreamComplete = true;
      });
      return;
    }

    // Mobile incremental background streaming: switch assetLoader into gentle
    // live-play pacing (1 fetch / 1 texture per frame), warm Đình Làng right on
    // arrival, and warm newly attached ecosystem/NPC meshes event-driven via
    // ecoSystem.onStreamAttach so walking into Phố Chợ early never stalls on
    // cold shader compiles.
    assetManager.setMobileLivePacing?.(true);
    if (typeof ecoSystem?.onStreamAttach === 'function') {
      _unsubEcoStreamAttach?.();
      _unsubEcoStreamAttach = ecoSystem.onStreamAttach((ev) => {
        if (!isSessionDisposed) {
          scheduleIncrementalMobileWarmup(
            ev?.object?.isObject3D ? ev.object : (ecoSystem?.root || scene)
          );
        }
      });
    }
    const hallPromise = Promise.resolve(archSystem.streamDistantHall?.()).then(() => {
      if (isSessionDisposed) return;
      return scheduleIncrementalMobileWarmup(archSystem.getDistantHallGroup?.() || archSystem.root);
    });
    let ecoStreamDone = false;
    const scheduleMidStreamEcoWarm = () => {
      if (isSessionDisposed || ecoStreamDone || _unsubEcoStreamAttach) return;
      _bgEcoStreamWarmTimer = setTimeout(() => {
        _bgEcoStreamWarmTimer = 0;
        if (isSessionDisposed || ecoStreamDone) return;
        scheduleIncrementalMobileWarmup(ecoSystem?.root || scene).finally(() => {
          scheduleMidStreamEcoWarm();
        });
      }, 1400);
    };
    scheduleMidStreamEcoWarm();
    const ecoPromise = Promise.resolve(ecoSystem.streamDistantVisuals?.(false)).finally(() => {
      ecoStreamDone = true;
      if (_bgEcoStreamWarmTimer) {
        clearTimeout(_bgEcoStreamWarmTimer);
        _bgEcoStreamWarmTimer = 0;
      }
    });
    backgroundStreamPromise = Promise.allSettled([hallPromise, ecoPromise]).then(async () => {
      if (isSessionDisposed) return;
      await scheduleIncrementalMobileWarmup(scene);
      await _bgWarmChain;
    }).catch(err => {
      console.warn('Background GPU warmup skipped', err);
    }).finally(() => {
      isBackgroundStreamComplete = true;
    });
  }

  // Unified 0% -> 100% map & actor loading bar before revealing centered "Vào Game" button
  await runStage2WorldStream(true);
  if (isSessionDisposed || !ecoSystem?.npcSystem.isVictimReady()) return;
  const saveTimer = setInterval(() => { if (isExploringVillage) saveProgress(); }, 8000);
  sessionSignal.addEventListener('abort', () => clearInterval(saveTimer), { once: true });
  window.addEventListener('pagehide', saveProgress, { signal: sessionSignal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveProgress();
  }, { signal: sessionSignal });
  isWorldReady = true;
  startBackgroundUploads();

  // Execute any queued button click, or transition minimalist boot overlay to centered "Vào Game" CTA
  if (queuedEntryAction === 'fps') {
    exitBootOverlayMode(true);
    enterStoryOrResume();
  } else if (queuedEntryAction === 'replay-intro') {
    exitBootOverlayMode(true);
    startStoryPrologue(true);
  } else if (startOverlay?.classList.contains('is-boot-mode')) {
    stopBootLoadingSlideshow();
    setLoadingProgress(100, 'Đã sẵn sàng');
    loadingBlock?.classList.add('hidden');
    if (btnEnter) {
      btnEnter.textContent = initial?.game.trial.ended ? 'Xem kết cục' : initial ? 'Tiếp tục điều tra' : 'Vào Game';
      btnEnter.classList.remove('hidden');
    }
    startOverlay.classList.add('is-boot-ready');
  }

  let selectedMapZoneId = null;

  function syncTacticalMapZoneSelection(preferredZone = null) {
    if (!zoneGrid) return;
    const nearWake =
      Math.hypot(camera.position.x - NHA_NGANG_WAKE_POSE.x, camera.position.z - NHA_NGANG_WAKE_POSE.z) < 5;
    const activeWorldZone = registry.getActiveZone(camera.position.x, camera.position.z);
    const currentWorldId =
      nearWake || isPlayerInsideBaKienCompound(camera.position.x, camera.position.z)
        ? 'ba-kien'
        : activeWorldZone?.id || null;
    const focusZone =
      preferredZone ||
      ZONES.find((z) => z.id === (currentWorldId || selectedMapZoneId)) ||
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
      mapTacticalHintEl.textContent = (focusZone.id === currentWorldId ? 'Đang ở · ' : '') + focusZone.name;
    }
  }

  const zoneLabels = {
    'ben-song': 'Cổng làng', 'xom-ngheo': 'Xóm gốm', 'lo-gach': 'Lò gạch ven sông',
    'ba-kien': 'Dinh Bá Kiến', 'trung-tam': 'Đình làng', 'cho-que': 'Chợ phiên',
    'ao-lang': 'Ao đình', 'xom-giua': 'Nhà nho', 'dan-thuong': 'Xóm Nam',
    'xom-bac': 'Nhà họ Nguyễn', 'lo-gach-dong-lua': 'Lò gạch giữa đồng',
  };

  function bindZoneGrid() {
    if (!zoneGrid) return;
    zoneGrid.querySelectorAll('.zone-tile-desc').forEach(el => el.remove());
    const existingTiles = zoneGrid.querySelectorAll('.zone-tile[data-zone-id]');
    if (existingTiles.length > 0) {
      existingTiles.forEach((btn) => {
        const zone = ZONES.find(z => z.id === btn.dataset.zoneId);
        if (zone) {
          btn.title = zone.name;
          btn.querySelector('.zone-tile-title').textContent = zoneLabels[zone.id] || zone.name;
        }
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
      btn.title = z.name;
      btn.innerHTML = `
        <div class="zone-tile-code">${z.code}</div>
        <div class="zone-tile-title">${zoneLabels[z.id] || z.name}</div>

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
        reason: 'Tay Chí run bần bật, ghim cứ tuột khỏi tay.',
      };
    }
    if (sob > 65) {
      return {
        allowed: false,
        reason: 'Men rượu khiến những nét than nhòe đi trước mắt.',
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
    const feedbackTxt = solved ? 'Đã nối các ghi chép.' :
      cleanIds.length < 3 ? 'Còn ô trống.' : 'Các dấu vết chưa khớp nhau.';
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

  let refreshCaseDesk;
  function renderBrickWallModal() {
    saveProgress();
    if (!brickWallModal) return;
    const phone = mobileControls.isTouchActive();
    const heading = brickWallModal.querySelector('#brick-wall-heading');
    heading.textContent = 'Hồ sơ vụ án';
    const st = getMysteryStateSnapshot();
    const surv = st.survival;
    const wallCheck = checkBrickWallDeductionAllowed();
    const gates = getNormalizedLogicGates();

    if (brickWallSobrietyBanner) {
      brickWallSobrietyBanner.classList.toggle('is-golden', wallCheck.allowed);
      brickWallSobrietyBanner.classList.toggle('is-locked', !wallCheck.allowed);
      brickWallSobrietyBanner.textContent = wallCheck.allowed
        ? 'Chí đặt tay lên vách gạch. Tay đã hết run.'
        : wallCheck.reason;
    }

    if (btnWallEatChao) {
      btnWallEatChao.disabled = !surv.chaoHanhAvailableToday && surv.isGoldenZone;
      btnWallEatChao.textContent = surv.chaoHanhAvailableToday ? 'Ăn cháo' : 'Hết cháo';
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
    if (brickWallSuspectsStrip && !phone) {
      brickWallSuspectsStrip.classList.remove('ms-gallery');
      const suspects = mysteryCtrl?.getSuspects?.() || [];
      const clearedCnt = suspects.filter((s) => st.suspectStamps?.[s.id] === 'cleared').length;
      const accusedObj = suspects.find((s) => s.id === st.accusedSuspectId);
      brickWallSuspectsStrip.innerHTML = `
        <div class="brick-suspects-head">
          <span>Đã loại ${clearedCnt}/${suspects.length} · Buộc tội: ${accusedObj?.name || 'Chưa chọn'}</span>
          <span>Bấm dấu để đổi trạng thái</span>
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
            ? '✕ Đã loại'
            : stamp === 'accused'
              ? 'Buộc tội'
              : '? Nghi vấn';
        cardEl.innerHTML = `
          <div class="suspect-portrait-img-wrap" title="${susp.name}">
            <img class="suspect-portrait-img" src="${portUrl}" alt="${susp.name}" />
          </div>
          <div class="suspect-portrait-name">${susp.shortName}</div>
          ${isBusted ? '<div class="suspect-busted-tag">Đã đổi lời khai</div>' : ''}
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
        [...(arr || [])].sort((a, b) => a.label.localeCompare(b.label, 'vi'))
          .map(
            (o) =>
              `<option value="${o.id}" ${curVal === o.id ? 'selected' : ''}>${o.label}</option>`
          )
          .join('');

      brickWallIndictmentBox.innerHTML = `
        <div class="indictment-scroll-title">Bản cáo trạng</div>

        <div class="indictment-sentence-grid">
          <div class="indictment-field">
            <label for="indict-sel-culprit">Hung thủ</label>
            <select id="indict-sel-culprit" class="indictment-select" data-indict-slot="culprit">
              ${mkOpts(opts.culprit, ind.culprit, 'Chọn người')}
            </select>
          </div>
          <div class="indictment-field">
            <label for="indict-sel-weapon">Hung khí</label>
            <select id="indict-sel-weapon" class="indictment-select" data-indict-slot="weapon">
              ${mkOpts(opts.weapon, ind.weapon, 'Chọn hung khí')}
            </select>
          </div>
          <div class="indictment-field">
            <label for="indict-sel-tod">Thời điểm</label>
            <select id="indict-sel-tod" class="indictment-select" data-indict-slot="tod">
              ${mkOpts(opts.tod, ind.tod, 'Chọn giờ')}
            </select>
          </div>
          <div class="indictment-field">
            <label for="indict-sel-motive">Động cơ</label>
            <select id="indict-sel-motive" class="indictment-select" data-indict-slot="motive">
              ${mkOpts(opts.motive, ind.motive, 'Chọn động cơ')}
            </select>
          </div>
        </div>
        <button type="button" id="btn-indictment-confront" class="indictment-confront-btn" ${
          st.drumUnlocked ? '' : 'disabled'
        }>
          ${
            st.drumUnlocked
              ? `${st.solvedGates.length < 4 ? 'Công khai sớm' : 'Đối chất'} ${
                  ind.culpritLabel ? `(Buộc tội: ${ind.culpritLabel})` : ''
                }`
              : 'Giải 2 mắt xích hoặc chọn người buộc tội'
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
      brickWallPinnedSummary.textContent = `Manh mối · ${pinnedCanonCount}`;
    }
    if (brickWallGatesSummary) {
      const hypCnt = st.hypothesisGates?.length || 0;
      brickWallGatesSummary.textContent =
        hypCnt > 0
          ? `Đã giải ${st.solvedGates.length}/${gates.length} · ${hypCnt} giả thuyết`
          : `Đã giải ${st.solvedGates.length}/${gates.length}`;
    }

    const wallClues = [];
    if (brickWallCardsGrid) {
      brickWallCardsGrid.innerHTML = '';
      const washedSilk = st.completedExperimentsSet.has('wash_silk_thread');
      CANONICAL_15_CLUES.forEach((canon, idx) => {
        const rec = lookupClueRecord(canon.id);
        const isPinned = pinnedSet.has(rec.id) || discoveredClues.has(rec.id);
        if (!isPinned) return;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `brick-pin-card ${isPinned ? '' : 'is-unpinned'} ${
          linkedClues.has(rec.id) ? 'is-gate-linked' : ''
        }`.trim();
        card.dataset.wallClueId = rec.id;
        card.title = rec.zone + ' · Xem chi tiết';
        const plateUrl = isPinned
          ? getForensicPlateDataUrl(rec.id, { washedSilk, highRes: false, unmarked:phone })
          : '';
        wallClues.push({id:rec.id, title:rec.title, img:plateUrl});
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

        `;
        if (isPinned) {
          card.addEventListener('click', () => {
            // Stay in the investigation UI; entering first person would capture the pointer.
            brickWallModal.classList.add('hidden');
            brickWallGlideRemainSec = 0;
            returnToWall = true;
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
        const [subject, question] = questions[gId] || ['Ghi chép', ''];
        const gTitle = subject;
        const gQuestion = isSolved ? '' : question;
        const statusBadge = isSolved
          ? '✓ Đã giải'
          : isHypothesis
            ? 'Cần kiểm chứng'
            : '';

        card.innerHTML = `
          <div class="deduction-gate-head">
            <div>
              <div class="deduction-gate-act">${statusBadge}</div>
              <h3 class="deduction-gate-title">${gTitle}</h3>
            </div>
          </div>
          <p class="deduction-gate-question">${gQuestion}</p>
        `;

        if (!isSolved) {
          const savedDraft =
            gateDraftSelections.get(gId) || (isHypothesis && hypObj?.picks) || ['', '', ''];
          let savingDraft = false;
          const slotsRow = document.createElement('div');
          slotsRow.className = 'deduction-slots-row';
          const selects = [];
          const updateAvailableClues = () => {
            const selected = new Set(selects.map(s => s.value).filter(Boolean));
            for (const slot of selects) {
              if (phone) slot.parentElement.dataset.choice = slot.selectedOptions[0]?.textContent || '';
              for (const option of slot.options) {
                option.disabled = option.value !== slot.value && selected.has(option.value);
              }
            }
          };

          for (let sIdx = 0; sIdx < 3; sIdx++) {
            const sel = document.createElement('select');
            sel.className = 'deduction-slot-select';
            sel.disabled = !wallCheck.allowed;
            sel.setAttribute('aria-label', `Ghim tờ ký họa ${sIdx + 1} cho ${gTitle}`);
            const blankOpt = document.createElement('option');
            blankOpt.value = '';
            blankOpt.textContent = `Manh mối ${sIdx + 1}`;
            sel.appendChild(blankOpt);

            for (const optRec of pinnedOptions) {
              const o = document.createElement('option');
              o.value = optRec.id;
              o.textContent = optRec.title;
              if (savedDraft[sIdx] === optRec.id) o.selected = true;
              sel.appendChild(o);
            }
            sel.addEventListener('change', () => {
              updateAvailableClues();
              gateDraftSelections.set(gId, selects.map(control => control.value));
              if (!savingDraft) {
                savingDraft = true;
                queueMicrotask(() => {
                  savingDraft = false;
                  if (!isSessionDisposed) saveProgress();
                });
              }
            });
            selects.push(sel);
            if (phone) {
              const field = document.createElement('div');
              field.className = 'mobile-sketch-slot';
              field.append(sel);
              slotsRow.append(field);
            } else slotsRow.appendChild(sel);
          }
          updateAvailableClues();
          card.appendChild(slotsRow);

          const actRow = document.createElement('div');
          actRow.className = 'deduction-gate-actions';
          const verifyBtn = document.createElement('button');
          verifyBtn.type = 'button';
          verifyBtn.className = 'primary-btn';
          verifyBtn.dataset.solveGate = gId;
          verifyBtn.disabled = !wallCheck.allowed;
          verifyBtn.textContent = !wallCheck.allowed
            ? 'Chưa thể nối dây'
            : isHypothesis
              ? 'Nối lại ký họa'
              : 'Kiểm tra';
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
          const fbDiv = document.createElement('details');
          fbDiv.className = 'deduction-feedback is-conclusion';
          const summary = document.createElement('summary');
          summary.textContent = 'Xem kết luận';
          fbDiv.append(summary, solvedConclusion);
          card.appendChild(fbDiv);
        } else if (isHypothesis && hypObj) {
          const fbDiv = document.createElement('div');
          fbDiv.className = 'deduction-feedback is-hypothesis-doubt';
          fbDiv.textContent = 'Giả thuyết chưa được kiểm chứng.';
          card.appendChild(fbDiv);
        } else if (!isSolved && fbRec && fbRec.text) {
          const fbDiv = document.createElement('div');
          fbDiv.className = `deduction-feedback ${fbRec.ok ? 'is-conclusion' : ''}`;
          fbDiv.textContent = fbRec.text;
          card.appendChild(fbDiv);
        }
        brickWallGatesGrid.appendChild(card);
      }

    }

    if (phone) {
      mobileWall ??= createMobileWall(brickWallModal, audio, sessionSignal);
      mobileWall.render({
        st, clues:wallClues, notes:witnessNotesMap, boardState,
        saveBoard(data) { boardState = data; saveProgress(); },
        suspects:mysteryCtrl.getSuspects().map(s => ({...s, img:getSuspectPortraitDataUrl(s.id)})),
        setStamp(id, stamp) {
          audio.playWallSound(true);
          mysteryCtrl.setSuspectStamp(id, stamp);
          renderBrickWallModal();
        },
      });
      if (!wallClues.length) brickWallCardsGrid.textContent = 'Chưa có ký họa nào trên vách lò.';
      return;
    }
    refreshCaseDesk ??= mountCaseDesk(brickWallModal, questions, drawBrickWallTwineSvg, sessionSignal);
    refreshCaseDesk();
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
    brickWallModal.classList.remove('hidden');
    renderBrickWallModal();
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

    const foundCount = getFoundStoryClueCount();
    const gates = getNormalizedLogicGates();

    if (tabBtnEvidence) {
      tabBtnEvidence.textContent = `Manh mối (${foundCount})`;
    }
    if (tabBtnDeduction) {
      tabBtnDeduction.textContent = `Suy luận (${st.solvedGates.length} / ${gates.length})`;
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
        `Còn ${surv.hoursRemaining.toFixed(1).replace('.', ',')} giờ · Ngày ${surv.dayNumber} (${surv.watchName})`,
        surv.hoursRemaining <= 16 ? 'is-warn' : 'is-unlocked'
      );
      addBadge(
        `Độ Rượu: ${Math.round(surv.sobriety)} (${getSobrietyZoneShortLabel(surv.sobrietyZone)})`,
        surv.isGoldenZone ? 'is-unlocked' : 'is-warn'
      );
      if (st.carriedTangibles.length || st.pinnedClueIds.length) addBadge(
        `Mang theo ${st.carriedTangibles.length} · Đã ghim ${st.pinnedClueIds.length}`,
        st.carriedTangibles.length > 0 ? 'is-warn' : 'is-unlocked'
      );
      if (st.raw.story?.metTao || st.hasBrassKey) addBadge(
        st.raw.story?.metTao ? 'Đội Tảo đã chỉ cách mở then' : 'Chìa khóa đồng',
        st.hasBrassKey ? 'is-unlocked' : ''
      );

      if (isPlayerInsideKilnSafeHouse() || surv.inventory.wineSips > 0) {
        const wineBtn = document.createElement('button');
        wineBtn.type = 'button';
        wineBtn.className = 'forensic-exp-btn';
        wineBtn.textContent = isPlayerInsideKilnSafeHouse() ? 'Rượu lò miễn phí' : `Uống rượu (${surv.inventory.wineSips})`;
        wineBtn.addEventListener('click', () => drinkWineAction(false));
        notebookStatusBar.appendChild(wineBtn);
      }

      if (isPlayerInsideKilnSafeHouse()) {
        const wallBtn = document.createElement('button');
        wallBtn.type = 'button';
        wallBtn.className = 'forensic-exp-btn';
        wallBtn.textContent = 'Mở tường ký họa';
        wallBtn.addEventListener('click', () => openBrickWallModal(true));
        notebookStatusBar.appendChild(wallBtn);
      }

    }

    if (notebookList) {
      notebookList.innerHTML = '';
      const preface = document.createElement('p');
      preface.textContent = '“Ba ngày. Tìm ra đứa giết con tao và cuốn sổ.” — Bá Kiến';
      notebookList.appendChild(preface);
      const allClueEntries = [...discoveredClues].map(lookupClueRecord);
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
            <div class="notebook-zone-count">Đã tìm ${foundInZone} manh mối</div>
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
              chips.push(`<span class="clue-chip is-pinned-safe">Đã ghim</span>`);
            } else if (st.carriedTangiblesSet.has(rec.id) || rec.isStolenTangible) {
              chips.push(
                `<span class="clue-chip is-carried-risk">⚠️ Giấu trong vạt áo</span>`
              );
            } else {
              chips.push(`<span class="clue-chip">Ghi nhớ</span>`);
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
                  unmarked: mobileControls.isTouchActive(),
                }
              )}" alt="Tiêu bản ký họa" loading="lazy" /></div>`
            : '';
          art.innerHTML = `
            ${plateHtml}
            <h4>${rec.title}</h4>

            ${chipsHtml}
          `;
          if (found) {
            art.dataset.notedClue = rec.id;
            art.tabIndex = 0;
            art.setAttribute('role', 'button');
            art.addEventListener('keydown', e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                art.click();
              }
            });
            for (const observation of fieldNotes.get(rec.id) || []) {
              const line = document.createElement('p');
              line.textContent = '✎ ' + observation;
              art.append(line);
            }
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

      if (witnessNotesMap.size) {
        const witnessSec = document.createElement('section');
        witnessSec.className = 'notebook-witness-section';
        witnessSec.innerHTML = `<div class="notebook-zone-title">Lời khai (${witnessNotesMap.size})</div>`;
        const wGrid = document.createElement('div');
        wGrid.className = 'notebook-witness-grid';
        for (const note of witnessNotesMap.values()) {
          const wCard = document.createElement('details');
          wCard.className = 'witness-note-card';
          const name = document.createElement('summary');
          name.className = 'witness-note-name';
          name.textContent = [note.speaker, note.role].filter(Boolean).join(' · ');
          wCard.appendChild(name);
          for (const line of note.lines || [note.line]) {
            const quote = document.createElement('p');
            quote.className = 'witness-note-line';
            quote.textContent = '“' + line + '”';
            wCard.appendChild(quote);
          }
          wGrid.appendChild(wCard);
        }
        witnessSec.appendChild(wGrid);
        notebookList.appendChild(witnessSec);
      }
    }

    if (notebookDeductionBoard) {
      notebookDeductionBoard.innerHTML = '';
      for (const g of gates) {
        const gId = g.id || g.gateId;
        const isSolved = st.solvedGatesSet.has(gId);
        const card = document.createElement('article');
        card.className = `deduction-gate-card ${isSolved ? 'is-solved' : ''}`;
        const [subject, question] = questions[gId] || ['Ghi chép', ''];
        const gTitle = subject;
        const gQuestion = isSolved ? '' : question;
        const solvedConclusion =
          (g.conclusionTitle && g.conclusionText
            ? `${g.conclusionTitle} — ${g.conclusionText}`
            : g.conclusionText || g.conclusion || g.unlockedSummary) || '';

        card.innerHTML = `
          <div class="deduction-gate-head">
            <div>
              <div class="deduction-gate-act">${
                isSolved ? '✓ Đã giải' : ''
              }</div>
              <h3 class="deduction-gate-title">${gTitle}</h3>
            </div>
          </div>
          <p class="deduction-gate-question">${gQuestion}</p>
          ${
            isSolved && solvedConclusion
              ? `<details class="deduction-feedback is-conclusion"><summary>Xem kết luận</summary>${solvedConclusion}</details>`
              : ''
          }
        `;
        notebookDeductionBoard.appendChild(card);
      }
    }

    setNotebookActiveTab(activeNotebookTab);
  }

  function showSimpleInspector(tag, title, body, lockMessage = '') {
    resetWitnessPanel();
    hideNpcWhisperImmediate();
    dismissMoAlarmBannerImmediate();
    hideInteractPromptImmediate();
    inspectorOpenedAtPos.set(camera.position.x, camera.position.y, camera.position.z);
    activeInspectorClueId = null;
    activeInspectorClueRef = null;
    activeInspectorTabCount = 0;
    inspectorTag.textContent = tag;
    inspectorTitle.textContent = title;
    setInspectorLine(body);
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
        '<kbd>Q</kbd> / <kbd>Esc</kbd> Đóng';
    }
    hud?.classList.add('is-inspector-open');
    inspectorPanel.classList.remove('hidden');
    releasePointerLockForUi();
  }

  function openForensicClueInspector(clueObj, keepCurrentTab = false, checkpointSavedLabel = '') {
    resetWitnessPanel();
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

    inspectorTag.textContent = 'KÝ HỌA · ' + rec.zone.toUpperCase();
    inspectorTitle.textContent = rec.title;
    inspectorLockNotice?.classList.add('hidden');

    const stForPlate = getMysteryStateSnapshot();
    const washedSilk = stForPlate.completedExperimentsSet.has('wash_silk_thread');
    if (inspectorSpecimenFrame && inspectorSpecimenImg) {
      if (!keepCurrentTab) {
        inspectorDossierMain.scrollTop = 0;
        inspectorSpecimenFrame.setAttribute('aria-pressed', 'false');
        inspectorSpecimenFrame.classList.remove('is-zoomed');
        inspectorPanel?.classList.remove('is-specimen-zoomed');
      }
      inspectorSpecimenImg.src = getForensicPlateDataUrl(clueId, {
        washedSilk,
        highRes: true,
        unmarked: mobileControls.isTouchActive(),
      });
      const isRevealedSilk = clueId === 'clue-chi-to-hoa-hien' && washedSilk;
      inspectorSpecimenFrame.classList.toggle('is-washed-silk', isRevealedSilk);
      if (inspectorSpecimenCaption) {
        inspectorSpecimenCaption.textContent = isRevealedSilk
          ? '✓ Đã rửa rượu lộ tơ Hoa Hiên · Click phóng to'
          : 'Ký họa · Nhấn để xem gần';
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
    setInspectorLine(activeTab.body);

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
        btn.textContent = isDone ? exp.doneLabel : `${exp.buttonLabel}`;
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
        pinBtn.textContent = 'Ghim lên tường';
        pinBtn.addEventListener('click', () => openBrickWallModal(true));
        inspectorActionsEl.appendChild(pinBtn);
      }

      inspectorActionsEl.classList.toggle('hidden', inspectorActionsEl.children.length === 0);
    }

    if (inspectorCheckpointToast) {
      if (checkpointSavedLabel) {
        inspectorCheckpointToast.textContent = checkpointSavedLabel;
        inspectorCheckpointToast.classList.remove('hidden');
      } else if (rec.isStolenTangible && !getMysteryStateSnapshot().pinnedClueIdsSet.has(clueId)) {
        inspectorCheckpointToast.textContent =
          'Đã cất trong vạt áo.';
        inspectorCheckpointToast.classList.remove('hidden');
      } else {
        inspectorCheckpointToast.classList.add('hidden');
      }
    }

    if (inspectorFooterEl) {
      inspectorFooterEl.innerHTML =
        tabs.length > 1
          ? '<kbd>←</kbd> <kbd>→</kbd> Chuyển mục · <kbd>Esc</kbd> Đóng'
          : defaultInspectorFooterHtml ||
            'Nhấn <kbd>Q</kbd> / <kbd>Esc</kbd> đóng';
    }
    hud?.classList.add('is-inspector-open');
    inspectorPanel.classList.remove('hidden');
    if (mobileControls.isTouchActive()) {
      updateMobilePlate({clueId, title:rec.title, body:activeTab.body, washedSilk, keepCurrentTab});
    }
    releasePointerLockForUi();
  }

  // Hot-swap photorealistic specimen plates into any open inspector, notebook, or brick-wall UI
  // the instant an async clue photo finishes downloading (no stale procedural fallback).
  window.addEventListener('clue-plate-loaded', (ev) => {
    const suspectId = ev?.detail?.suspectId;
    if (suspectId) {
      const escapedSus =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? CSS.escape(suspectId)
          : suspectId.replace(/["\\]/g, '\\$&');
      const freshPortUrl = getSuspectPortraitDataUrl(suspectId);
      if (freshPortUrl && brickWallModal && !brickWallModal.classList.contains('hidden')) {
        brickWallModal
          .querySelectorAll(`.suspect-portrait-card[data-suspect-id="${escapedSus}"] img.suspect-portrait-img, .ms-card[data-suspect-id="${escapedSus}"] img.ms-portrait`)
          .forEach((imgEl) => {
            imgEl.src = freshPortUrl;
          });
        const detailHost = brickWallModal.querySelector('#brick-wall-suspects-strip');
        if (detailHost && detailHost.dataset.selected === suspectId) {
          const detailImg = detailHost.querySelector('.ms-folder img.ms-portrait');
          if (detailImg) detailImg.src = freshPortUrl;
        }
      }
      return;
    }
    const clueId = ev?.detail?.clueId;
    if (!clueId) return;
    const st = getMysteryStateSnapshot();
    const curWashed = st.completedExperimentsSet.has('wash_silk_thread');
    const touch = mobileControls.isTouchActive();
    const escaped =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(clueId)
        : clueId.replace(/["\\]/g, '\\$&');

    if (
      inspectorPanel &&
      !inspectorPanel.classList.contains('hidden') &&
      inspectorSpecimenImg &&
      activeInspectorClueId === clueId
    ) {
      inspectorSpecimenImg.src = getForensicPlateDataUrl(clueId, {
        washedSilk: curWashed,
        highRes: true,
        unmarked: touch,
      });
    }

    if (notebookModal && !notebookModal.classList.contains('hidden') && notebookList) {
      const imgs = notebookList.querySelectorAll(
        `[data-noted-clue="${escaped}"] img.clue-entry-plate-img`
      );
      if (imgs.length) {
        const plateUrl = getForensicPlateDataUrl(clueId, {
          washedSilk: curWashed,
          highRes: false,
          unmarked: touch,
        });
        for (const img of imgs) img.src = plateUrl;
      }
    }

    if (isBrickWallOpen() && brickWallModal) {
      const imgs = brickWallModal.querySelectorAll(
        `[data-wall-clue-id="${escaped}"] img.brick-sketch-img, .thread-card[data-key="${escaped}"] img, .mw-pick[data-key="${escaped}"] img`
      );
      if (imgs.length) {
        const plateUrl = getForensicPlateDataUrl(clueId, {
          washedSilk: curWashed,
          highRes: false,
          unmarked: touch,
        });
        for (const img of imgs) img.src = plateUrl;
      }
    }
  }, { signal: sessionSignal });

  // Warm photorealistic forensic clue plates during idle time after boot unless Save-Data is enabled.
  const clueWarmTimer = setTimeout(() => {
    if (!sessionSignal.aborted && !navigator?.connection?.saveData) {
      preloadAllCluePhotos();
    }
  }, 1800);
  sessionSignal.addEventListener('abort', () => clearTimeout(clueWarmTimer), { once: true });

  function openKilnSafeHouseInspector(mode = 'straw_bed') {
    const st = getMysteryStateSnapshot();
    const surv = st.survival;
    if (mode === 'chao_hanh') {
      showSimpleInspector(
        'Lò gạch cũ · Bếp tro',
        'Nồi cháo hành',
        'Dưới đáy lò ẩm lạnh, nồi đất Thị Nở mang sang vẫn còn bốc khói. Mùi hành hoa thơm nồng.'
      );
    } else {
      showSimpleInspector(
        `Lò gạch cũ · Còn ${surv.hoursRemaining.toFixed(1).replace('.', ',')} giờ`,
        'Ổ rơm bên vách lò',
        'Chí giũ lại ổ rơm. Ngủ một giấc cũng mất sáu tiếng.'
      );
    }
    if (!inspectorActionsEl) return;
    inspectorActionsEl.innerHTML = '';

    const chaoBtn = document.createElement('button');
    chaoBtn.type = 'button';
    chaoBtn.className = 'forensic-exp-btn';
    chaoBtn.textContent = surv.chaoHanhAvailableToday ? 'Ăn cháo hành' : 'Nồi cháo đã cạn';
    chaoBtn.disabled = !surv.chaoHanhAvailableToday;
    chaoBtn.addEventListener('click', () => {
      if (eatChaoHanhAction().ok) {
        chaoBtn.textContent = 'Nồi cháo đã cạn';
        chaoBtn.disabled = true;
      }
    });
    inspectorActionsEl.appendChild(chaoBtn);
    if (mobileControls.isTouchActive()) {
      const drink = document.createElement('button');
      drink.type = 'button';
      drink.className = 'forensic-exp-btn';
      drink.textContent = 'Nhấp rượu';
      drink.addEventListener('click', () => drinkWineAction(true));
      inspectorActionsEl.appendChild(drink);
    }

    const taskBaitBtn = document.createElement('button');
    taskBaitBtn.type = 'button';
    taskBaitBtn.className = `forensic-exp-btn ${surv.thiNoTaskToday === 'fetch_dog_bait' ? 'is-done' : ''}`;
    taskBaitBtn.textContent =
      surv.thiNoTaskToday === 'fetch_dog_bait'
        ? '✓ Đã nhờ Thị mang cơm'
        : 'Nhờ Thị mang cơm';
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
        ? 'Thị đã nhận lời ghé bếp'
        : 'Nhờ Thị ghé qua bếp nhà cụ Bá';
    taskAshBtn.addEventListener('click', () => {
      assignThiNoTaskAction('scout_kitchen_ash');
      openKilnSafeHouseInspector(mode);
    });
    if (witnessNotesMap.has('npc-thi-no') && !discoveredClues.has('clue-ba-la-ngon-bep')) {
      inspectorActionsEl.appendChild(taskAshBtn);
    }

    const sleepBtn = document.createElement('button');
    sleepBtn.type = 'button';
    sleepBtn.className = 'forensic-exp-btn';
    sleepBtn.textContent = 'Ngủ 6 giờ';
    let confirmedRisk = false;
    sleepBtn.addEventListener('click', () => {
      if (!confirmedRisk && getMysteryStateSnapshot().survival.hoursRemaining <= 6) {
        confirmedRisk = true;
        sleepBtn.textContent = 'Sẽ hết giờ và thua ván này. Vẫn ngủ?';
        return;
      }
      restAtKilnAction(6, mode);
    });
    inspectorActionsEl.appendChild(sleepBtn);

    const wallBtn = document.createElement('button');
    wallBtn.type = 'button';
    wallBtn.className = 'forensic-exp-btn';
    wallBtn.textContent = 'Xem tường ký họa';
    wallBtn.addEventListener('click', () => openBrickWallModal(true));
    inspectorActionsEl.appendChild(wallBtn);
    wallBtn.dataset.kiln = "true";

    inspectorActionsEl.classList.remove('hidden');
  }

  const NPC_WARNING_SPEAKERS = new Set([
    'npc-ba-kien',
    'npc-lao-hac',
    'npc-ba-ba',
    'npc-lao-lai-do',
    'npc-ba-ban-rong',
  ]);
  const NPC_REACTION_SPEAKERS = new Set([
    'npc-thi-no',
    'npc-tu-lang',
    'npc-ong-giao',
    'npc-ba-hang-nuoc',
    'npc-ong-tu-dinh',
  ]);
  const NPC_CHALLENGE_SPEAKERS = new Set(['npc-doi-tao']);

  function speakNpcContextLine(
    npcId,
    text,
    {
      worldPos = null,
      context = 'greeting',
      priority = 1,
      breathGapMs = null,
      requireInspectorOpen = true,
    } = {}
  ) {
    const cleanId = voice.resolveSpeakerId(npcId);
    const turn = talkTurns.get(npcId) || talkTurns.get(`eco:${npcId}`) || 0;
    let category = context;
    if (context === 'greeting' && turn > 1) {
      category = 'reaction';
    }
    if (category === 'warning' && !NPC_WARNING_SPEAKERS.has(cleanId)) {
      category = NPC_CHALLENGE_SPEAKERS.has(cleanId)
        ? 'challenge'
        : NPC_REACTION_SPEAKERS.has(cleanId)
          ? 'reaction'
          : 'greeting';
    } else if (category === 'reaction' && !NPC_REACTION_SPEAKERS.has(cleanId)) {
      category = NPC_WARNING_SPEAKERS.has(cleanId)
        ? 'warning'
        : NPC_CHALLENGE_SPEAKERS.has(cleanId)
          ? 'challenge'
          : 'greeting';
    }
    if (cleanId === 'npc-truong-tuan') {
      category = context === 'pursuit' ? 'pursuit' : 'alert';
    }

    const trimmedText = typeof text === 'string' ? text.trim() : '';
    const dedupeKey = `${cleanId}|${category}|${trimmedText}`;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (dedupeKey === lastDialogueVoiceKey && nowMs - lastDialogueVoiceAt < 900) {
      return null;
    }
    lastDialogueVoiceKey = dedupeKey;
    lastDialogueVoiceAt = nowMs;

    const wasSpeaking = Boolean(voice.isSpeaking?.());
    cancelPendingNpcVoice();
    const myToken = dialogueVoiceToken;
    if (wasSpeaking) {
      voice.stop();
    }

    const gapMs = Number.isFinite(breathGapMs)
      ? Math.max(0, breathGapMs)
      : wasSpeaking
        ? 160
        : 0;

    if (gapMs > 0) {
      return new Promise((resolve) => {
        pendingDialogueVoiceResolve = resolve;
        pendingDialogueVoiceTimer = setTimeout(() => {
          pendingDialogueVoiceTimer = 0;
          pendingDialogueVoiceResolve = null;
          if (myToken !== dialogueVoiceToken) {
            resolve(null);
            return;
          }
          if (requireInspectorOpen && !isInspectorOpen()) {
            resolve(null);
            return;
          }
          resolve(voice.speakText(cleanId, text, { category, worldPos, priority }));
        }, gapMs);
      });
    }

    return voice.speakText(cleanId, text, { category, worldPos, priority });
  }

  function openWitnessInspector(npcObj, speaker, role, line) {
    const npcId = String(npcObj?.id || '').replace(/^eco:/, '');
    const st = getMysteryStateSnapshot();
    const surv = st.survival;
    const suspectMeta = mysteryCtrl?.getSuspectById?.(npcId) || null;
    const alreadyBusted = st.bustedNpcIdsSet.has(npcId);
    let lockMsg = '';
    const pursued = stealthSystem?.getUiState?.()?.alertLevel === 'chase';
    const branchLine = pursued ? '' : mysteryCtrl.storyTalk(npcId);
    _npcBrainContext.mysteryState = getMysteryStateSnapshot();
    if (branchLine) line = branchLine;
    let bodyLine = line;

    if (npcId === 'npc-lang-ky' && surv.suspicion >= 60) {
      lockMsg = 'Thầy Lang Ký khép cửa hiệu thuốc.';
      bodyLine =
        'Ấy chết, bác Chí đi ngay cho! Khắp chợ đang đồn ầm bác bị tuần đinh truy lùng chuyện cậu Lý Cường, tôi làm nghề bốc thuốc hiền lành không dám dây vào đâu!';
    } else if (suspectMeta && !pursued && !branchLine) {
      bodyLine = alreadyBusted
        ? `${suspectMeta.bustedConfession}`
        : line;
    }

    function rememberStatement(statement) {
      const previous = witnessNotesMap.get(npcId);
      const lines = previous?.lines || (previous?.line ? [previous.line] : []);
      if (statement && !lines.includes(statement)) {
        witnessNotesMap.set(npcId, { id: npcId, speaker, role, lines: [...lines, statement] });
      }
      saveProgress();
    }
    if (!pursued) {
      if (!branchLine && !alreadyBusted && !lockMsg) {
        talkTurns.set(npcObj.id, (talkTurns.get(npcObj.id) || 0) + 1);
      }
      rememberStatement(bodyLine);
    }
    showSimpleInspector(
      String(role || 'Làng Vũ Đại').toUpperCase(),
      speaker || 'Người dân Vũ Đại',
      bodyLine,
      lockMsg
    );
    speakNpcContextLine(npcId, bodyLine, {
      worldPos: null,
      context: pursued ? 'pursuit' : lockMsg ? 'warning' : alreadyBusted ? 'reaction' : 'greeting',
      priority: 1,
    });
    if (mobileControls.isTouchActive()) {
      inspectorPanel.dataset.npcId = npcId;
      inspectorPanel.classList.add('is-npc-dialogue');
    }

    if (!inspectorActionsEl) return;
    inspectorActionsEl.innerHTML = '';

    if (suspectMeta && !alreadyBusted && !pursued && !lockMsg) {
      const challenge = mysteryCtrl.witnessChallenge(npcId);
      const onPhone = inspectorPanel.classList.contains('is-npc-dialogue');
      const canQuestion = !challenge.blocked && st.discoveredClueIds.length >= 2;
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.id = 'btn-open-present-evidence';
      toggle.className = 'forensic-exp-btn';
      toggle.textContent = challenge.blocked ? 'Chưa muốn nói thêm' : 'Chất vấn lời khai';
      toggle.disabled = challenge.blocked;
      const drawer = document.createElement('div');
      drawer.id = 'present-evidence-drawer';
      drawer.className = 'present-evidence-drawer hidden';
      toggle.setAttribute('aria-controls', drawer.id);
      toggle.setAttribute('aria-expanded', 'false');
      toggle.addEventListener('click', () => {
        audio.playPaperRustle();
        const hidden = drawer.classList.toggle('hidden');
        toggle.setAttribute('aria-expanded', String(!hidden));
        if (onPhone && canQuestion) {
          inspectorPanel.classList.toggle('is-questioning', !hidden);
          inspectorPanel.scrollTop = 0;
          inspectorActionsEl.scrollTop = 0;
          if (hidden) toggle.focus({preventScroll:true});
        } else if (!hidden) drawer.scrollIntoView({block:'nearest'});
      });
      inspectorActionsEl.append(toggle, drawer);
      if (challenge.blocked) {
        drawer.classList.remove('hidden');
        toggle.setAttribute('aria-expanded','true');
        drawer.textContent = onPhone ? '“Có gì mới thì hãy quay lại. Giờ để tôi yên.”'
          : 'Người này đã mất kiên nhẫn. Cần một tình tiết mới hoặc chờ 6 giờ kể từ lần chất vấn.';
      } else if (st.discoveredClueIds.length < 2) {
        drawer.textContent = 'Chưa đủ hai ký họa để đối chiếu lời kể.';
      } else {
        const makeSelect = (id, prompt, options) => {
          const select = document.createElement('select');
          select.className = 'present-evidence-select';
          select.id = id;
          select.setAttribute('aria-label', prompt);
          select.add(new Option(prompt, ''));
          for (const [value, title] of options) select.add(new Option(title, value));
          drawer.appendChild(select);
          return select;
        };
        const choices = st.discoveredClueIds.map(id => [id,lookupClueRecord(id).title])
          .sort((a,b) => a[1].localeCompare(b[1],'vi'));
        const subject = makeSelect('sel-witness-topic','Hỏi về…',challenge.topics.entries());
        const first = makeSelect('sel-present-evidence-clue','Ký họa thứ nhất',choices);
        const second = makeSelect('sel-witness-support','Ký họa đối chiếu',choices);
        const submit = document.createElement('button');
        submit.type = 'button';
        submit.className = 'forensic-exp-btn';
        submit.id = 'btn-confirm-present-evidence';
        submit.disabled = true;
        submit.textContent = 'Chất vấn';
        const risk = document.createElement('small');
        risk.textContent = 'Nếu suy luận sai, nghi ngờ tăng 12 điểm và nhân chứng sẽ tạm im lặng.';
        if (onPhone) {
          const back = document.createElement('button');
          back.type = 'button';
          back.id = 'btn-back-testimony';
          back.className = 'forensic-exp-btn';
          back.textContent = 'Quay lại';
          back.addEventListener('click', () => toggle.click());
          drawer.appendChild(back);
        } else drawer.appendChild(risk);
        drawer.appendChild(submit);
        drawer.addEventListener('change', () => {
          for (const option of second.options) option.disabled = !!option.value && option.value === first.value;
          if (first.value === second.value) second.value = '';
          submit.disabled = !(subject.value && first.value && second.value);
        });
        submit.addEventListener('click', () => {
          audio.playPaperRustle();
          const result = mysteryCtrl.presentEvidenceToNpc(npcId,first.value,second.value,Number(subject.value));
          inspectorPanel.classList.remove('is-questioning');
          if (result.trueGameOver) {
            applyAndPlaySoftFail('suspicion_100', null, result);
            return;
          }
          syncStealthHudDirty();
          updateCompassAndRadar();
          npcObj?.onTalk?.();
          setInspectorLine(result.message);
          speakNpcContextLine(npcId, result.message, {
            worldPos: null,
            context: result.busted ? 'reaction' : 'warning',
            priority: 2,
            breathGapMs: 220,
          });
          if (onPhone) inspectorPanel.dataset.reaction = result.busted ? 'admit' : 'avoid';
          inspectorBody.scrollTop = 0;
          toggle.remove();
          drawer.remove();
          if (result.busted) rememberStatement(result.message);
          else saveProgress();
          if (inspectorCheckpointToast) {
            inspectorCheckpointToast.textContent = result.busted
              ? 'Đã ghi thêm lời khai vào sổ tay.'
              : onPhone ? 'Người đối diện quay đi, dè chừng.' : 'Nhân chứng ngừng trả lời. Nghi ngờ tăng 12 điểm.';
            inspectorCheckpointToast.classList.remove('hidden');
          }
          inspectorActionsEl.classList.toggle('hidden', !inspectorActionsEl.children.length);
        });
      }
    }

    if (npcId === 'npc-lang-ky' && surv.suspicion < 60 && !discoveredClues.has('clue-don-thuoc-lang-ky')) {
      const rxBtn = document.createElement('button');
      rxBtn.type = 'button';
      rxBtn.className = 'forensic-exp-btn';
      rxBtn.textContent = 'Xin xem sổ thuốc';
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
      sipBtn.textContent = 'Xin Tự Lãng một ngụm rượu';
      sipBtn.addEventListener('click', () => drinkWineAction(true));
      inspectorActionsEl.appendChild(sipBtn);

      if (!st.raw.bribedNpcIds?.includes('npc-tu-lang') &&
          (surv.inventory.silverCoins > 0 || surv.inventory.wineSips > 0)) {
        const bribeBtn = document.createElement('button');
        bribeBtn.type = 'button';
        bribeBtn.className = 'forensic-exp-btn';
        bribeBtn.textContent = 'Biếu một hào hoặc mời rượu để hỏi thêm';
        bribeBtn.addEventListener('click', () => {
          audio.playPaperRustle();
          if (typeof mysteryCtrl?.bribeWitness === 'function') {
            const response = mysteryCtrl.bribeWitness('npc-tu-lang');
            if (!response.ok) {
              setInspectorLine(response.reason);
              return;
            }
            setInspectorLine(response.confession);
            speakNpcContextLine('npc-tu-lang', response.confession, {
              worldPos: null,
              context: 'reaction',
              priority: 2,
              breathGapMs: 220,
            });
            bribeBtn.remove();
            getMysteryStateSnapshot();
            rememberStatement(response.confession);
            syncClueProgressUi();
            syncStealthHudDirty();
            return;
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
        'Ép Tự Lãng khai · −22 thể lực, +18 nghi ngờ';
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
        'Ăn vạ Đội Tảo · −22 thể lực, +18 nghi ngờ';
      extortBtn.addEventListener('click', () =>
        executeSlashFaceExtort('npc-doi-tao', { playCutscene: true })
      );
      inspectorActionsEl.appendChild(extortBtn);
    }

    if (npcId === 'npc-thi-no' && isPlayerInsideKilnSafeHouse()) {
      const safeBtn = document.createElement('button');
      safeBtn.type = 'button';
      safeBtn.className = 'forensic-exp-btn';
      safeBtn.textContent = 'Ghé bếp cùng Thị Nở';
      safeBtn.addEventListener('click', () => openKilnSafeHouseInspector('chao_hanh'));
      inspectorActionsEl.appendChild(safeBtn);
    }

    if (npcId === 'npc-ba-kien' && st.drumUnlocked) {
      const confrontBtn = document.createElement('button');
      confrontBtn.type = 'button';
      confrontBtn.className = 'forensic-exp-btn';
      const accObj = st.accusedSuspectId ? mysteryCtrl?.getSuspectById?.(st.accusedSuspectId) : null;
      confrontBtn.textContent = accObj
        ? `Đối chất · Buộc tội ${accObj.name}!`
        : 'Đối chất tại sân Bá Kiến';
      confrontBtn.addEventListener('click', () => {
        closeInspectorPanel(false);
        launchCourtroomOrEarlyEnding();
      });
      inspectorActionsEl.appendChild(confrontBtn);
    }

    if (npcId === 'npc-lao-lai-do' && !pursued) {
      const leave = document.createElement('button');
      leave.className = 'forensic-exp-btn';
      leave.textContent = 'Thuê đò rời Vũ Đại';
      leave.onclick = () => presentStory(['Rời làng ngay?', 'Chí sẽ mang tiếng oan. Ván này kết thúc khi đò rời bến.',
        [['stay', 'Ở lại điều tra'], ['go', 'Xuống đò']]], action => {
        closeInspectorPanel(false);
        if (action === 'go') {
          const result = mysteryCtrl.escapeVillage();
          if (result.ok) return openEndingVictoryModal(result.endingId, result.ending);
        }
        enterFirstPerson();
      });
      inspectorActionsEl.append(leave);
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

  const propViewer = createPropViewer({
    renderer, environment: scene.environment, signal: sessionSignal, requestFrame: wakeVillage,
    resume() {
      mobileControls.setVisible(isExploringVillage);
      if (hadPointerLock && isExploringVillage) safeRequestPointerLock();
      wakeVillage();
    },
  });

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
    label: 'Ngừng chèo',
  };

  // Name only what can be seen from a step away. Keep deductions in the notebook.
  const nearbyObjects = {
    'clue-vet-dao-nguc': 'chuôi dao',
    'clue-vet-mau-ao-chi': 'vạt áo',
    'clue-sac-mat-tu-thi': 'khuôn mặt',
    'clue-de-giay-kho': 'đôi giày',
    'clue-vet-hoen-tu-thi': 'lưng áo',
    'clue-tu-the-co-cung': 'cánh tay',
    'clue-chi-to-hoa-hien': 'chân phản',
    'clue-ao-lua-so-no-buong': 'rương gỗ',
    'clue-ba-la-ngon-bep': 'đống tro',
    'clue-khay-thuoc-phien': 'khay đèn',
    'clue-guoc-moc-ba-ba': 'đôi guốc',
    'clue-dan-cho-ba-kien': 'đàn chó',
    'clue-don-thuoc-lang-ky': 'gói thuốc',
    'clue-dong-bac-tu-lang': 'đồng bạc',
    'clue-dau-chan-doi-tao': 'mặt đất',
    'clue-goi-ba-lao-hac': 'gói giấy',
    'clue-sach-duoc-ong-giao': 'quyển sách',
    'clue-vet-keo-ben-do': 'bờ đất',
    'clue-vo-dao-hau-cung': 'giá gỗ',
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
    let closestClueAim = -1;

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
      // Even at arm's length the target must be in view. A closed door
      // blocks other targets, but must not occlude its own handle.
      if (type === 'door' || type === 'npc' || type === 'boat') {
        if (align < 0.78 || !registry.hasLineOfSight(
          camPos.x, camPos.y, camPos.z, pos.x, pos.y, pos.z,
          type === 'door' ? item.collider : null
        )) return;
      }
      // Several details on the body are within arm's reach at once.
      // Let the gaze select each one instead of always taking the nearest.
      // Props are considered last. A closer lantern must not take the prompt
      // when the player is aiming at a detail on the body behind it.
      if (type === 'clue' && Object.hasOwn(observations, item.id)) {
        closestClueAim = Math.max(closestClueAim, align);
      }
      if (type === 'prop' && (align <= closestClueAim || !visibleProp(item, camPos, align, registry))) return;
      const detail = type === 'prop' || (type === 'clue' && Object.hasOwn(observations, item.id));
      if (type === 'clue') {
        if (align < (detail ? 0.78 : 0.55)) return;
        // Stop just short of the contact point on a wall or tabletop.
        const end = Math.max(0, 1 - 0.22 / dist);
        if (!registry.hasLineOfSight(camPos.x, camPos.y, camPos.z,
          camPos.x + dx * end, camPos.y + dy * end, camPos.z + dz * end,
          item.targetCollider || null)) return;
      }

      const score = detail ? 5 * (1 - align) + 0.12 * dist : dist * (1.35 - align * 0.5);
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
      consider('door', d, d.pos, 3.6, d.isOpen ? 'Đóng cửa' : 'Mở cửa');
    }
    for (let i = 0; i < registry.clues.length; i++) {
      const c = registry.clues[i];
      if (c.disabled) continue;
      const known = Object.hasOwn(observations, c.id);
      consider('clue', c, c.pos, known ? Math.min(c.radius, 2.35) : c.radius);
    }
    for (let i = 0; i < registry.npcs.length; i++) {
      const n = registry.npcs[i];
      if (n.disabled) continue;
      consider('npc', n, n.pos, n.radius);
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
        'Chèo đò'
      );
    }

    for (const prop of caseProps) consider('prop', prop, prop.pos, prop.reach, prop.label);
    if (!hasBest) return null;
    // Only format the winning prompt. Re-read discovery state even if the target is unchanged.
    const best = _bestInteractCandidate;
    if (best.type === 'clue') {
      const c = best.item;
      best.label = Object.hasOwn(observations, c.id)
        ? (discoveredClues.has(c.id) ? 'Xem lại ' : 'Xem ') + (nearbyObjects[c.id] || 'vật lạ')
        : isVictoryDrumEntry(c) ? 'Đánh trống' : shortHotspot(c);
    } else if (best.type === 'npc') {
      const n = best.item;
      best.label = isVictoryDrumEntry(n) ? 'Đánh trống' : shortConversation(n);
    }
    return best;
  }

  async function triggerInteraction() {
    if (propViewer.active || isInCutsceneCameraControl || introDirector?.isAwakening?.() ||
        introDirector?.isCaptureActive?.()) return;
    activeCandidate = findBestInteraction();
    if (!activeCandidate) return;
    audio.ensureStarted();

    if (activeCandidate.type === 'prop') {
      if (isInspectorOpen() || isIntroAlarmBannerVisible()) return;
      isDraggingLook = isZooming = false;
      keys.forward = keys.backward = keys.left = keys.right = keys.sprint = false;
      mobileControls.setVisible(false);
      hideNpcWhisperImmediate();
      hideInteractPromptImmediate();
      releasePointerLockForUi();
      frameMeter.tick(0, false);
      propViewer.show(activeCandidate.item);
      return;
    }

    if (activeCandidate.type === 'boat') {
      const change = playerPhysics.toggleRowing(camera, activeCandidate.item);
      if (change?.rowing && !rowingHelpShown) {
        rowingHelpShown = showNpcWhisper(mobileControls.isTouchActive()
          ? 'Dùng cần điều khiển để chèo. Giữ hướng và nhấn Nhảy để rời đò.'
          : 'WASD lái đò · E ngừng chèo · Giữ hướng + Space để nhảy khỏi đò');
      }
      activeCandidate = findBestInteraction();
      return;
    }

    if (activeCandidate.type === 'door') {
      const d = activeCandidate.item;
      // Let `registry.updateDoors(dt)` toggle `d.collider.enabled` smoothly at mid-swing (~45%) instead of frame 0!
      d.isOpen = !d.isOpen;
      lantern.requestShadowRefresh?.();
      audio.playDoorCreak(d.pos, d.isOpen);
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
        audio.playBottleSlosh?.();
        c.disabled = true;
        if (typeof mysteryCtrl?.addInventory === 'function') {
          mysteryCtrl.addInventory({ wineSips: 2 });
        } else {
          localSurvivalFallback.wineSips += 2;
        }
        syncStealthHudDirty();
        showNpcWhisper('Nhặt được vò rượu đế giấu góc bếp (+2 ngụm rượu)!', 'ally', `forage:${cid}`, 0.5);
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
        showNpcWhisper('Vét được hai nắm cơm nguội & xương ống (+2 mồi dụ chó)!', 'ally', `forage:${cid}`, 0.5);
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
        if (c.id === 'clue-ao-lua-so-no-buong') {
          audio.playLockpickClick?.(c.pos);
        } else {
          audio.playPaperRustle();
        }
        showSimpleInspector(
          'CHƯA ĐỦ ĐIỀU KIỆN KHÁM XÉT PHÁP Y',
          'Khám xét',
          'Chí Phèo chưa thể thu thập hoặc soi rõ vật chứng này ở trạng thái hiện tại.',
          gateCheck.reason
        );
        return;
      }

      discoveredClues.add(c.id);
      const clueMatHint =
        /dao|chia|khoa|tien|bac|kim|vong|guom/i.test(cid)
          ? 'metal'
          : /ao-lua|vai|khan|giay-dep/i.test(cid)
            ? 'cloth'
            : /ruou|chai|vo|bat/i.test(cid)
              ? 'bottle'
              : /ruong|hom|tu/i.test(cid)
                ? 'wood'
                : 'paper';
      audio.playEvidenceInspect?.(clueMatHint);
      const recCheck = lookupClueRecord(c.id);
      if (recCheck.isStolenTangible && !isPlayerInsideKilnSafeHouse()) {
        localSurvivalFallback.carriedTangibles.add(c.id);
      } else if (isPlayerInsideKilnSafeHouse()) {
        localSurvivalFallback.pinnedClueIds.add(c.id);
      }
      if (!mysteryCtrl && c.id === 'clue-ao-lua-so-no-buong') {
        localSurvivalFallback.hasOriginalLedger = true;
      }
      if (mysteryCtrl) {
        if (typeof mysteryCtrl.discoverClue === 'function') {
          const result = mysteryCtrl.discoverClue(c.id, { lanternMode: currentLanternMode });
          if (result.ended) {
            discoveredClues.delete(c.id);
            openEndingVictoryModal(result.endingId, mysteryCtrl.getTrialState().ending);
            return;
          }
        } else if (typeof mysteryCtrl.onClueDiscovered === 'function') {
          mysteryCtrl.onClueDiscovered(c.id, { lanternMode: currentLanternMode });
        }
      }

      syncClueProgressUi();
      updateCompassAndRadar();
      syncStealthHudDirty();
      if (recCheck.requiresBrassKey || c.id === 'clue-ao-lua-so-no-buong') {
        audio.playLockpickClick?.(c.pos);
      } else {
        audio.playPaperRustle();
      }
      if (c.id === 'clue-vet-dao-nguc' && !hasTriggeredKilnMoAlarm) {
        hasTriggeredKilnMoAlarm = true;
        pendingMoAlarmOnInspectorClose = true;
      }

      openForensicClueInspector(c, false, '');

      saveProgress();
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
      mState.talkTurn = talkTurns.get(n.id) || 0;
      const dynamicLine =
        ecoSystem?.npcSystem?.resolveNpcDialogue?.(
          n.id,
          n,
          discoveredClues,
          stealthSystem?.getUiState?.(),
          mState
        ) || null;
      const turn = talkTurns.get(n.id) || 0;
      const fallbackLine = dynamicLine || n.lines?.[turn % n.lines.length] || '…';
      openWitnessInspector(n, n.speaker, n.role, fallbackLine);
    }
  }

  function toggleNotebook() {
    if (isInspectorOpen()) return;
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
    if (isInspectorOpen()) return;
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
  pillVoice?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      cycleVoiceVolumeAction();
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

  document.addEventListener('pointerlockchange', () => {
    hud.classList.toggle('has-look-lock', document.pointerLockElement === canvas);
  }, { signal: sessionSignal });

  controls.addEventListener('lock', () => {
    // An earlier request can finish after a choice dialog has taken focus.
    if (storyDialog.open) {
      controls.unlock();
      return;
    }
    hadPointerLock = true;
    isExploringVillage = true;
    startOverlay.classList.add('hidden');
    notebookModal.classList.add('hidden');
    brickWallModal?.classList.add('hidden');
    mapModal.classList.add('hidden');
    hud.classList.remove('hidden');
  });

  controls.addEventListener('unlock', () => {
    if (suppressUiUnlockPause || isInspectorOpen()) {
      suppressUiUnlockPause = false;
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
      pauseMenu.syncFromHud();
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
    if (propViewer.active) return;
    if (endingDirector.active) {
      if (['Escape','Enter','Space'].includes(e.code) && !e.repeat) {
        e.preventDefault();
        endingDirector.stop();
      }
      return;
    }
    if (storyDialog.open) return;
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

    // While 3D Cinematic Prologue or Ending camera is running, allow Space/Escape skip + N/G while blocking HUD modals/movement
    if (isInCutsceneCameraControl || (introDirector && introDirector.isPlaying?.() && !isExploringVillage)) {
      if (e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        audio.unlockFromGesture?.();
        audio.ensureStarted();
        if (endingDirector.active) {
          endingDirector.stop();
        } else {
          introDirector?.skipToAwakening?.();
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

    // Block gameplay keys while Victory or Courtroom Trial modal is open
    if (isVictoryOpen() || isTrialOpen()) {
      return;
    }

    if ((e.code === 'Escape' || e.code === 'KeyQ') && isBrickWallOpen()) {
      e.preventDefault();
      closeBrickWallModal();
      return;
    }

    if ((e.code === 'Escape' || e.code === 'KeyQ') && isInspectorOpen()) {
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

    if ((e.code === 'Escape' || e.code === 'KeyQ') && !mapModal.classList.contains('hidden')) {
      e.preventDefault();
      toggleMapModal();
      return;
    }

    if ((e.code === 'Escape' || e.code === 'KeyQ') && !notebookModal.classList.contains('hidden')) {
      e.preventDefault();
      toggleNotebook();
      return;
    }

    if (isInspectorOpen() || isBrickWallOpen()) return;
    const readingNotebook = !notebookModal.classList.contains('hidden');
    const readingMap = !mapModal.classList.contains('hidden');
    if ((readingNotebook && e.code !== 'Tab') || (readingMap && e.code !== 'KeyM')) return;
    if (e.repeat && ['Tab', 'KeyM', 'KeyP'].includes(e.code)) {
      e.preventDefault();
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
    // While locked, the browser routes mouse clicks to the 3D canvas, even over HUD buttons.
    if (e.code === 'KeyB' && !isTyping && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey &&
        isExploringVillage && !isInspectorOpen() && !isMobileTouchGpu() && !isInCutsceneCameraControl) {
      e.preventDefault();
      if (document.pointerLockElement === canvas) {
        isDraggingLook = isZooming = false;
        releasePointerLockForUi();
      } else {
        safeRequestPointerLock();
      }
      return;
    }
    if (e.code === 'KeyP') {
      e.preventDefault();
      if (startOverlay.classList.contains('hidden')) openPauseOverlay();
      else enterStoryOrResume();
      return;
    }

    if (!startOverlay.classList.contains('hidden') && !['KeyN', 'KeyV', 'KeyG'].includes(e.code)) return;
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
      case 'KeyV': {
        cycleVoiceVolumeAction();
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

  window.addEventListener('resize', applyRenderResolution, { signal: sessionSignal });
  // Rotation can finish while the map is still streaming, before listeners exist.
  if (canvas.style.width !== window.innerWidth + 'px' ||
      canvas.style.height !== window.innerHeight + 'px') applyRenderResolution();

  const clock = new THREE.Clock();
  const forwardVec = new THREE.Vector3();
  const COMPASS_DIRS = ['BẮC', 'ĐÔNG BẮC', 'ĐÔNG', 'ĐÔNG NAM', 'NAM', 'TÂY NAM', 'TÂY', 'TÂY BẮC'];

  // Dirty-checked HUD state (zero redundant DOM writes when values haven't changed)
  let lastZoneId = null;
  let lastCompassDeg = -1;
  let lastCompassText = '';
  let lastRadarCount = -1;
  let lodAccumSec = PERF_LOD_CONFIG.lodTickInterval;
  let cachedOnHardSurface = false;
  function onCeramicImpact(pos, strength, broken) {
    audio.playCeramicCupDrop(pos, strength, broken);
    if (broken || strength > .35) {
      stealthSystem?.notifySoundEvent?.(pos.x, pos.z, broken ? 13 : 4 + 4*strength, 1);
    }
  }
  let grassyGround = false;

  syncClueProgressUi();

  function updateCompassAndRadar() {
    camera.getWorldDirection(forwardVec);
    const deg = (Math.round((Math.atan2(forwardVec.x, -forwardVec.z) * 180) / Math.PI) + 360) % 360;
    if (deg !== lastCompassDeg) {
      lastCompassDeg = deg;
      const dirName = COMPASS_DIRS[Math.round(deg / 45) % 8];
      const nextCompass = `${dirName} · ${String(deg).padStart(3, '0')}°`;
      if (nextCompass !== lastCompassText) {
        lastCompassText = nextCompass;
        compassEl.textContent = nextCompass;
      }
    }

    const count = mysteryCtrl?.syncRadar?.(discoveredClues) ?? getMysteryStateSnapshot().carriedTangibles.length;
    if (count !== lastRadarCount) {
      lastRadarCount = count;
      radarEl.hidden = count === 0;
      radarEl.style.display = count ? '' : 'none';
      radarEl.textContent = count ? 'Trong vạt áo · ' + count : '';
    }
  }

  function disposeSession() {
    if (isSessionDisposed) return { alreadyDisposed: true };
    saveProgress();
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
    if (_bgWarmTimer) {
      clearTimeout(_bgWarmTimer);
      _bgWarmTimer = 0;
    }
    if (_bgWarmFlushResolve) {
      const done = _bgWarmFlushResolve;
      _bgWarmFlushResolve = null;
      _bgWarmFlushPromise = null;
      done();
    }
    if (_bgEcoStreamWarmTimer) {
      clearTimeout(_bgEcoStreamWarmTimer);
      _bgEcoStreamWarmTimer = 0;
    }
    if (_unsubEcoStreamAttach) {
      _unsubEcoStreamAttach();
      _unsubEcoStreamAttach = null;
    }
    _bgWarmPendingRoots.clear();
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
    voice?.dispose?.();
    audio?.dispose?.();
    wetFootprints.dispose();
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
    renderer.dispose();
    return {
      disposed: true,
      geometriesAfterDispose: renderer.info.memory.geometries,
      texturesAfterDispose: renderer.info.memory.textures,
    };
  }

  window.addEventListener('pagehide', event => {
    if (!event.persisted) disposeSession();
  }, { signal: sessionSignal });

  const RAF_RING_SIZE = 120;
  const rafDeltaRing = new Float32Array(RAF_RING_SIZE);
  const rafSortScratch = new Float32Array(RAF_RING_SIZE);
  let rafWriteIdx = 0;
  let rafSampleCount = 0;
  // Read existing frame samples only when telemetry polls, never start another render loop.
  globalThis.villageReadFrames = () => {
    if (!isExploringVillage || !rafSampleCount || performance.now() - lastRafNow > 1500) return 0;
    let ms = 0;
    for (let i = 0; i < rafSampleCount; i++) ms += rafDeltaRing[i];
    return ms > 0 ? 1000 * rafSampleCount / ms : 0;
  };
  sessionSignal.addEventListener('abort', () => { delete globalThis.villageReadFrames; }, { once: true });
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
  let prevMobDescription = null;
  let prevMobCrouch = null;
  let prevMobLantern = null;
  let prevMobModal = null;
  let prevMobQuality = null;

  function syncMobileHudDirty(isModalOpen) {
    if (!mobileControls?.isTouchActive?.()) return;
    const hasCand = Boolean(activeCandidate);
    const promptTxt = activeCandidate?.label || '';
    const item = activeCandidate?.item;
    const description = activeCandidate?.type === 'door' ? (item.isOpen ? item.labelClose : item.labelOpen)
      : activeCandidate?.type === 'npc' ? item.speaker || item.role : promptTxt;
    const crouched = Boolean(playerPhysics.isCrouched);
    const lanternOn = Boolean(lantern.isOn?.());
    const qualLbl = highQualityPost ? 'cinematic' : 'light';
    if (
      hasCand !== prevMobHasCand ||
      promptTxt !== prevMobPrompt || description !== prevMobDescription ||
      crouched !== prevMobCrouch ||
      lanternOn !== prevMobLantern ||
      isModalOpen !== prevMobModal ||
      qualLbl !== prevMobQuality
    ) {
      prevMobHasCand = hasCand;
      prevMobPrompt = promptTxt;
      prevMobDescription = description;
      prevMobCrouch = crouched;
      prevMobLantern = lanternOn;
      prevMobModal = isModalOpen;
      prevMobQuality = qualLbl;
      mobileControls.syncHudState({
        hasCandidate: hasCand,
        promptText: promptTxt,
        promptDescription: description || promptTxt,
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
    onWhisper: (line, tone, key, cooldown, worldPos = null) => {
      if (!/\[|\d+%|hãy |mắt xích|bằng chứng|manh mối|tang vật|độ rượu|phím|điểm nghi ngờ|khêu đèn|Cổng Suy Luận/i.test(line)) {
        const shown = showNpcWhisper(line, tone, key, cooldown);
        if (shown && worldPos) {
          speakAmbientNpcWhisper(line, tone, key, worldPos);
        }
      }
    },
    onSoundAlarm: triggerNpcSoundAlarm,
  };
  let latestSoftBumpOwnerId = null;

  // Dialogue is a render-only shot. Preserve physics, saved pose and touch look.
  const shot = {
    player: new THREE.Quaternion(), view: new THREE.Quaternion(),
    target: new THREE.Quaternion(), head: new THREE.Quaternion(),
    face: new THREE.Vector3(), angles: new THREE.Euler(0, 0, 0, 'YXZ'),
    motion: window.matchMedia('(prefers-reduced-motion: reduce)'),
    active: false, actor: null, actorIndex: -1, speakerId: null, line: '', time: 0
  };

  function frameMobileSpeaker(dt) {
    const id = mobileControls?.isTouchActive?.() && isInspectorOpen() &&
      inspectorPanel.classList.contains('is-npc-dialogue') && inspectorPanel.dataset.npcId;
    const actors = id && ecoSystem?.npcSystem?.riggedStoryNpcs;
    let actor = null;
    if (actors) {
      // A streamed model may replace the speaker while the panel is open.
      if (!shot.actor || shot.speakerId !== id || actors[shot.actorIndex] !== shot.actor) {
        const entityId = 'eco:' + id;
        shot.actorIndex = actors.findIndex(n =>
          n.npcRef?.id === id || n.entityId === id || n.entityId === entityId);
        shot.speakerId = id;
      }
      actor = actors[shot.actorIndex] ?? null;
    }
    if (!actor && !shot.active) return;
    if (!actor) {
      // Follow fresh look input immediately while the dialogue offset fades.
      shot.view.premultiply(shot.player.invert()).premultiply(camera.quaternion);
    }
    shot.player.copy(camera.quaternion);
    if (!shot.active) shot.view.copy(shot.player);
    shot.active = true;
    shot.target.copy(shot.player);
    if (actor) {
      const asking = inspectorPanel.classList.contains('is-questioning');
      const line = inspectorLine;
      if (actor !== shot.actor || line !== shot.line) {
        shot.time = 0;
        shot.line = line;
        actor.npcRef?.onTalk?.();
        actor.talkTimer = THREE.MathUtils.clamp(line.length / 17, 1.6, 6);
      }
      shot.time += dt;
      actor.holder.getWorldPosition(shot.face);
      shot.face.y += (actor.targetHeight || 1.65) * 0.91;
      shot.face.sub(camera.position);
      const {x, y, z} = shot.face;
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2));
      const pitch = Math.atan2(y, Math.hypot(x,z)) - Math.atan(tan * (asking ? 0.28 : 0.48));
      const yaw = Math.atan2(-x, -z) - (asking ? Math.atan(tan * camera.aspect * 0.54) : 0);
      shot.target.setFromEuler(shot.angles.set(pitch, yaw, 0));
      if (actor.headBone && !shot.motion.matches) {
        shot.head.copy(actor.headBone.quaternion);
        const t = shot.time;
        const reaction = inspectorPanel.dataset.reaction;
        const nod = asking ? 0.035 : 0.09 * Math.sin(6 * t) * Math.exp(-1.4 * t);
        actor.headBone.rotateX(nod);
        if (reaction === 'avoid') actor.headBone.rotateY(0.45 * (1 - Math.exp(-5 * t)));
        if (reaction === 'admit') actor.headBone.rotateX(0.13 * Math.sin(Math.min(Math.PI, t * 1.6)));
        if (asking) actor.headBone.rotateZ(-0.055);
      }
    }
    shot.actor = actor || null;
    shot.view.slerp(shot.target, shot.motion.matches ? 1 : 1 - Math.exp(-12 * dt));
    if (!actor && shot.view.angleTo(shot.player) < 0.002) shot.active = false;
    else camera.quaternion.copy(shot.view);
  }

  // DOM gestures have their own event loop. Wake the WebGL loop once on
  // dismissal, sheet change, rotation or context restore, even for keyboard exits.
  function wakeVillage() {
    if (isSessionDisposed || gpuLost || rafId) return;
    retainedSheet = null;
    lastRafNow = 0;
    const pausedAt = clock.elapsedTime;
    clock.getDelta();
    clock.elapsedTime = pausedAt;
    rafId = requestAnimationFrame(animate);
  }
  const overlayObserver = new MutationObserver(wakeVillage);
  for (const pane of [brickWallModal, notebookModal, mapModal, inspectorPanel, startOverlay,
                      trialModal, victoryModal, document.getElementById('story-choice')]) {
    if (pane) overlayObserver.observe(pane, {attributes:true, attributeFilter:['class','open']});
  }
  sessionSignal.addEventListener('abort', () => overlayObserver.disconnect(), {once:true});
  window.addEventListener('pageshow', wakeVillage, {signal:sessionSignal});
  resumeAfterRestore = () => {
    if (mobileStartup) {
      propViewer.setEnvironment(scene.environment);
      lantern.requestShadowRefresh?.();
      mobileResolution.reset();
      retainedSheet = null;
      lastRafNow = 0;
    }
    wakeVillage();
  };
  if (!mobileStartup) canvas.addEventListener('webglcontextrestored', wakeVillage, {signal:sessionSignal});
  let lastMobileFastLodTs = 0;
  const _musicStatePayload = {
    isMenuOpen: false,
    isPrologue: false,
    isTrial: false,
    endingId: null,
    alertLevel: 'calm',
    suspicion: 0,
    isHiddenOrCrouched: false,
    nearestWatchmanDist: 999,
    isInsideBaKien: false,
    isInspectingEvidence: false,
    clueProximity: 0,
  };

  const survivalInput = {};
  const survivalResult = {};
  function animate(rafTimestamp) {
    if (isSessionDisposed || gpuLost) return;
    if (propViewer.active) {
      rafId = 0;
      propViewer.render();
      return;
    }
    rafId = requestAnimationFrame(animate);
    if (endingDirector.active) {
      lastRafNow = 0;
      clock.getDelta();
      frameMeter.tick(0, false);
      endingDirector.render(rafTimestamp ?? performance.now());
      return;
    }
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
    const portrait = mobileControls?.isPortraitBlocked?.();
    const meterPlaying = isExploringVillage && !portrait && !anyModalVisible && !isInspectorOpen() && !storyDialog.open;
    frameMeter.tick(nowTs, meterPlaying);
    phoneProbe?.tick(nowTs, meterPlaying);
    if (portrait) {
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
    // Static DOM overlays remain interactive without redrawing the village.
    // Let the wall camera move first, and keep live conversations and films animated.
    const touchSheet = mobileControls.isTouchActive();
    const staticDesktopSheet = !isExploringVillage && !isBrickWallOpen() &&
      (!mapModal.classList.contains('hidden') || !notebookModal.classList.contains('hidden'));
    const sheet = !isPrologueActive && (touchSheet || staticDesktopSheet) && !storyDialog.open &&
      (isBrickWallOpen() ? brickWallModal :
       !notebookModal.classList.contains('hidden') ? notebookModal :
       !mapModal.classList.contains('hidden') ? mapModal :
       isInspectorOpen() && activeInspectorClueId ? inspectorPanel : null);
    if (sheet && brickWallGlideRemainSec <= 0 && !shot.active) {
      lastRafNow = 0;
      clock.getDelta();
      if (retainedSheet !== sheet) {
        syncMobileHudDirty(true);
        if (composer) composer.render();
        else renderer.render(scene, camera);
        retainedSheet = sheet;
      }
      cancelAnimationFrame(rafId);
      rafId = 0;
      return;
    }
    retainedSheet = null;
    const isModalCovering = !isExploringVillage && !isPrologueActive && anyModalVisible;
    if (isModalCovering) {
      lastRafNow = 0;
      syncMobileHudDirty(true);
      if (brickWallGlideRemainSec > 0) {
        const gDt = Math.min(clock.getDelta(), 0.05);
        brickWallGlideRemainSec = Math.max(0, brickWallGlideRemainSec - gDt);
        wallStartRotation.copy(camera.quaternion);
        camera.lookAt(_brickWallLookTarget);
        wallEndRotation.copy(camera.quaternion);
        camera.quaternion.copy(wallStartRotation).slerp(wallEndRotation, Math.min(1, gDt * 12));
        if (composer) composer.render();
        else renderer.render(scene, camera);
        return;
      }
      if (nowTs - lastModalRenderTs < 64.0) return;
      lastModalRenderTs = nowTs;
    }

    const measuring = isExploringVillage && !isPrologueActive && !anyModalVisible &&
      !isInspectorOpen() && document.visibilityState === 'visible';
    if (!measuring || !lastRafNow) {
      rafSampleCount = rafWriteIdx = 0;
      drsAccumSec = 0;
      drsHighHeadroomStreak = drsLowStreak = 0;
    }
    const frameInterval = measuring && lastRafNow > 0 ? nowTs - lastRafNow : 0;
    if (frameInterval > 0) {
      const gapMs = frameInterval;
      if (gapMs > 0.5) {
        lastLiveFrameMs = gapMs;
        rafDeltaRing[rafWriteIdx] = gapMs;
        rafWriteIdx = (rafWriteIdx + 1) % RAF_RING_SIZE;
        if (rafSampleCount < RAF_RING_SIZE) rafSampleCount++;
      }
    }
    lastRafNow = measuring ? nowTs : 0;

    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;
    latestSimTimeSec = elapsed;

    // React even during background uploads, but wait for streaming & active touch
    // swipes to settle before raising resolution (preventing mid-swipe FBO hitches).
    if (appleTouch || isMobileTouchGpu()) {
      if (measuring && PERF_LOD_CONFIG.dynamicResScaler !== false) {
        const mobileStreamReady =
          isBackgroundStreamComplete &&
          _activeMobilePrefetchCount === 0 &&
          _bgWarmActiveCount === 0;
        const next = mobileResolution.sample(
          frameInterval,
          dynamicResScale,
          mobileStreamReady,
          nowTs < motionUntil
        );
        if (next !== dynamicResScale) {
          dynamicResScale = next;
          applyRenderResolution();
        }
      }
    } else if (
      PERF_LOD_CONFIG.dynamicResScaler !== false &&
      isBackgroundStreamComplete &&
      measuring && rafSampleCount >= 12
    ) {
      drsAccumSec += Math.min(.25, frameInterval / 1000);
      if (drsAccumSec >= 2.0) {
        drsAccumSec = 0;
        const { p50, p85, p90 } = getRealRafPercentiles();
        if (highQualityPost) {
          if (dynamicResScale !== 1.0) {
            dynamicResScale = 1.0;
            applyRenderResolution();
          }
          if (p50 > 33.3) {
            drsLowStreak++;
            if (drsLowStreak >= 2) {
              drsLowStreak = 0;
              showNpcWhisper(
                'Khung hình đang thấp — nhấn [G] để chuyển sang đồ họa Nhẹ nếu cần.',
                'neutral',
                'perf-suggest-light',
                120
              );
            }
          } else {
            drsLowStreak = 0;
          }
        } else if (p85 > 18.0) {
          drsHighHeadroomStreak = 0;
          if (dynamicResScale > 0.72) {
            const step = p50 > 33 ? 0.14 : 0.08;
            dynamicResScale = Math.max(0.72, +(dynamicResScale - step).toFixed(2));
            applyRenderResolution();
          }
        } else {
          drsLowStreak = 0;
          if (p90 < 17.5 && dynamicResScale < 1.0) {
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
          if (mobileStartup) motionUntil = nowTs + 160;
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
        const regenMul = mysteryCtrl?.hasEatenPorridge() ? 0.22 : 0.08;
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
          audio.playLanternDouseSizzle?.();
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
        const nearWake = Math.hypot(camera.position.x - NHA_NGANG_WAKE_POSE.x, camera.position.z - NHA_NGANG_WAKE_POSE.z) < 5;
        const activeZone = nearWake ? {id: 'wake', name: 'DINH BÁ KIẾN — Nhà Ngang'} :
          registry.getActiveZone(camera.position.x, camera.position.z);
        if (activeZone && activeZone.id !== lastZoneId) {
          lastZoneId = activeZone.id;
          const parts = activeZone.name.split(' — ');
          zoneCodeEl.textContent = parts[0] || 'LÀNG VŨ ĐẠI';
          zoneNameEl.textContent = parts[1] || activeZone.name;
          zoneDescEl.textContent = '';
        }
        updateCompassAndRadar();
      }

      interactAccumSec += dt;
      const interactInterval = mobileStartup ? 0.066 : 0.033;
      if (interactAccumSec >= interactInterval || playerPhysics.rowingBoat !== lastInteractRowing) {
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
      const focus = !isPrologueActive && !isInspectorOpen() ? activeCandidate : null;
      const sprinting = _playerInputState.sprint && actualSpeed > PLAYER_CONFIG.walkSpeed * 1.08;
      const suppressHint = sprinting || isIntroAlarmBannerVisible() || mobileControls.isTouchActive();
      const showText = interactionHint.visible(suppressHint ? null : focus, performance.now());
      const nextReticleActive = Boolean(focus);
      if (nextReticleActive !== lastReticleActive) {
        lastReticleActive = nextReticleActive;
        reticleEl.classList.toggle('active', nextReticleActive);
      }
      if (showText !== lastInteractShown) {
        lastInteractShown = showText;
        interactPromptEl.classList.toggle('hidden', !showText);
      }
      if (showText && focus.label !== lastInteractLabel) {
        lastInteractLabel = focus.label;
        interactLabelEl.textContent = focus.label;
      }
    } else {
      activeCandidate = null;
      hideInteractPromptImmediate();
    }

    // Advance real-time 3D Cinematic Prologue, Capture Cutscene, ~4.5s hollow-kiln dizzy awakening & bamboo Mõ Tre alarm timers
    introDirector?.update?.(dt);
    if (isPrologueActive && activeCandidate) {
      activeCandidate = null;
      hideInteractPromptImmediate();
    }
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
    camera.getWorldDirection(forwardVec);
    const camTurnDot = forwardVec.dot(_lodCamDirPrev);
    const camTurnedFast = mobileStartup
      ? py <= 14.0 && (camTurnDot < 0.94 || (camTurnDot < 0.985 && nowTs - lastMobileFastLodTs >= 32))
      : py <= 14.0 && camTurnDot < 0.994;
    if (camTurnedFast) {
      if (mobileStartup) {
        lastMobileFastLodTs = nowTs;
        motionUntil = nowTs + 160;
      }
      // Immediate 3D frustum sync on rapid camera turns so edges NEVER pop-in
      const frustum = computeLodFrustum();
      archSystem.updateDistanceLOD(px, pz, py, forwardVec.x, forwardVec.z, frustum);
      ecoSystem?.updateDistanceLOD?.(px, pz, py, forwardVec.x, forwardVec.z, frustum);
      if (runStaggeredLod && (appleTouch || isMobileTouchGpu())) {
        // A continuous swipe already refreshed both scene groups. Don't starve terrain.
        if (lodStageIdx === 0) terrainSystem.updateDistanceLOD(px, pz, py, forwardVec.x, forwardVec.z);
        lodStageIdx = (lodStageIdx + 1) % 3;
      }
      _lodCamDirPrev.copy(forwardVec);
    } else if (runStaggeredLod) {
      const frustum = lodStageIdx !== 0 && py <= 14.0 ? computeLodFrustum() : null;
      if (lodStageIdx === 0) {
        terrainSystem.updateDistanceLOD(px, pz, py, forwardVec.x, forwardVec.z);
      } else if (lodStageIdx === 1) {
        archSystem.updateDistanceLOD(px, pz, py, forwardVec.x, forwardVec.z, frustum);
      } else {
        ecoSystem?.updateDistanceLOD?.(px, pz, py, forwardVec.x, forwardVec.z, frustum);
      }
      _lodCamDirPrev.copy(forwardVec);
      lodStageIdx = (lodStageIdx + 1) % 3;
    }

    if (runPeriodicCheck) {
      if (py > 14.0) {
        ecoSystem?.streamDistantVisuals?.(true);
      } else {
        const prefetched = ecoSystem?.prefetchNearPosition?.(px, pz, 56.0);
        if (mobileStartup && Array.isArray(prefetched) && prefetched.length > 0) {
          _activeMobilePrefetchCount += prefetched.length;
          for (let i = 0; i < prefetched.length; i++) {
            Promise.resolve(prefetched[i])
              .then((res) => {
                if (!isSessionDisposed && !_unsubEcoStreamAttach) {
                  scheduleIncrementalMobileWarmup(
                    res?.isObject3D ? res : (ecoSystem?.root || scene)
                  );
                }
              })
              .catch((err) => {
                console.warn('Mobile zone prefetch settled with error', err);
              })
              .finally(() => {
                _activeMobilePrefetchCount = Math.max(0, _activeMobilePrefetchCount - 1);
              });
          }
        }
      }
      // O(1) spatial hash surface lookup per Shared Contract #2 ('wood' | 'brick' | 'dirt', with safe boolean fallback)
      if (typeof registry.getFootstepSurfaceType === 'function') {
        cachedOnHardSurface = registry.getFootstepSurfaceType(px, pz);
      } else {
        cachedOnHardSurface =
          !registry.isClearForFoliage(px, pz, -0.25) ||
          (px + 36.5) * (px + 36.5) + (pz + 22.5) * (pz + 22.5) < 256.0 ||
          (px - 21.2) * (px - 21.2) + (pz + 10.1) * (pz + 10.1) < 256.0;
      }

      grassyGround = cachedOnHardSurface === 'dirt' && registry.isClearForFoliage(px, pz, .12);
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
      const lens = patinaPass.uniforms;
      const focus = isPrologueActive && camera.userData.focusDistance;
      lens.tLensDepth.value = msaaSceneRt?.depthTexture || null;
      lens.uLens.value.set(camera.near, camera.far, focus || 3,
        focus && screenSpaceFogActive && !isMobileTouchGpu() ? 4.5 : 0);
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
    const wakeSource = playerPhysics.rowingBoat || playerPhysics;
    terrainSystem.update(elapsed, actualSpeed, latestLocomotionMode, wakeSource.x, wakeSource.z, isMobileTouchGpu());
    wetFootprints.update(dt, playerPhysics, isExploringVillage && !isPrologueActive);
    archSystem.update(elapsed);

    const reading = isInspectorOpen();
    const isStealthPaused =
      !isExploringVillage || reading ||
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
      dogBaitCalmRemainSec = ecoSystem.tickDogBait(dt);
    }

    let activeSobriety = localSurvivalFallback.sobriety;
    const insideTrespass = isPlayerInsideBaKienCompound(px, pz);
    let hiddenInBanana = false;
    if (!isStealthPaused) {
      // Leaving Nhà Ngang before examining it counts as flight. Never move the player.
      if (savingEnabled && Math.hypot(px - NHA_NGANG_WAKE_POSE.x, pz - NHA_NGANG_WAKE_POSE.z) > 9 &&
          mysteryCtrl.leaveScene()) saveProgress();
      hiddenInBanana = isPlayerInBananaBushZone(px, pz);
      let tickRes = null;
      if (mysteryCtrl && typeof mysteryCtrl.tickSurvival === 'function') {
        survivalInput.isSprinting = playerIsSprintingNow;
        survivalInput.isInTrespassZone = insideTrespass;
        survivalInput.isHiddenInBanana = hiddenInBanana;
        survivalInput.playerStamina01 = playerPhysics.stamina;
        survivalInput.lanternMode = currentLanternMode;
        tickRes = mysteryCtrl.tickSurvival(dt, survivalInput, survivalResult);
      } else {
        localSurvivalFallback.hoursRemaining = Math.max(
          0,
          localSurvivalFallback.hoursRemaining - dt / MysteryModule.SECONDS_PER_CASE_HOUR
        );
        localSurvivalFallback.sobriety = Math.max(
          0,
          localSurvivalFallback.sobriety - (1.4 / 60.0) * dt
        );
      }
      const mSnap = mysteryCtrl?.readFrame() ?? getMysteryStateSnapshot();
      activeSobriety = mSnap.survival.sobriety;
      if (tickRes?.blackoutResult) {
        applyAndPlaySoftFail(
          tickRes.blackoutResult.reason || 'blackout',
          null,
          tickRes.blackoutResult
        );
      } else if (tickRes?.triggeredBlackout || activeSobriety >= 86) {
        applyAndPlaySoftFail('blackout');
      } else if (mSnap.trial?.ended) {
        openEndingVictoryModal(mSnap.trial.endingId, mSnap.trial.ending);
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
      _npcBrainContext.softBumpOwnerId = latestSoftBumpOwnerId;
      _npcBrainContext.lightningVal =
        atmosphere?.getLightningIntensity?.() ?? fogUniforms.uFogLightning?.value ?? 0;
      _npcBrainContext.watchmenAgents = ecoSystem?.npcSystem?.getWatchmenAgents?.() || null;
      _npcBrainContext.stealthAlertLevel = stealthSystem?.getAlertLevel() || 'calm';
      _npcBrainContext.solvedGates = mSnap.solvedGatesSet;
      _npcBrainContext.mysteryState = mSnap;
    }

    if (patinaPass && patinaPass.uniforms.uDrunkAwaken && cutsceneDread <= 0.001) {
      const drunkSway =
        activeSobriety >= 66 ? Math.min(0.32, ((activeSobriety - 65) / 25) * 0.28) : 0;
      patinaPass.uniforms.uDrunkAwaken.value = drunkSway;
    }

    const ecoStart = phoneProbe ? performance.now() : 0;
    ecoSystem?.update?.(
      elapsed,
      dt,
      camera.position,
      (!isStealthPaused || (reading && isExploringVillage && !isPrologueActive && !anyModalVisible))
        ? _npcBrainContext : null
    );

    phoneProbe?.eco(ecoStart);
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
    _stealthPlayerState.isInsideWalledCompound = insideTrespass;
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
    // Borrow this tick's state for synchronous consumers only. Keep getUiState for snapshots.
    const stealthFrame = stealthSystem?.update?.(dt, _stealthPlayerState);
    if (!isStealthPaused) {
      syncStealthHudDirty(stealthFrame, _npcBrainContext.mysteryState, hiddenInBanana);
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
    syncMobileHudDirty(anyModalVisible || isInspectorOpen());
    camera.getWorldDirection(forwardVec);
    const nearbyShadowMotion = nearbyDoorSwinging
      ? 3
      : ecoSystem?.hasNearbyDynamicCaster?.(px, pz, forwardVec.x, forwardVec.z, 8.5) ?? 0;
    lantern.update(
      elapsed,
      Math.min(1.2, actualSpeed / PLAYER_CONFIG.walkSpeed),
      nearbyShadowMotion,
      latestLocomotionMode === 'swim'
    );
    audio.syncListener?.(camera.position, forwardVec, camera.up);
    voice.updateSpatialListener?.(camera.position);
    if (runPeriodicCheck) {
      const mSnapAudio = _npcBrainContext.mysteryState || getMysteryStateSnapshot();
      const hrsLeft = Number(mSnapAudio?.survival?.hoursRemaining ?? 72);
      const hourOfDay = (((72 - hrsLeft) % 24) + 24) % 24;
      const isDaytimeVillage = hourOfDay >= 6 && hourOfDay < 17;
      audio.setZoneContext?.(lastZoneId || 'cho-que', isDaytimeVillage);

      const stealthUiNow = stealthFrame ?? stealthSystem?.getUiState?.();
      const endingActiveId =
        isVictoryOpen() && mSnapAudio?.trial?.endingId ? mSnapAudio.trial.endingId : null;
      _musicStatePayload.isMenuOpen = startOverlay.classList.contains('is-boot-mode') && !startOverlay.classList.contains('hidden');
      _musicStatePayload.isPrologue = Boolean(isPrologueActive);
      _musicStatePayload.isTrial = Boolean(isTrialOpen());
      _musicStatePayload.endingId = endingActiveId;
      _musicStatePayload.alertLevel = stealthUiNow?.alertLevel || 'calm';
      _musicStatePayload.suspicion = Number(stealthUiNow?.maxSuspicion ?? 0);
      _musicStatePayload.isHiddenOrCrouched = Boolean(playerPhysics.isCrouched || (isStealthPaused ? isPlayerInBananaBushZone(px, pz) : hiddenInBanana));
      _musicStatePayload.nearestWatchmanDist = Number(stealthUiNow?.nearestWatchmanDist ?? 999);
      _musicStatePayload.isInsideBaKien = insideTrespass;
      _musicStatePayload.isInspectingEvidence = Boolean(reading);
      _musicStatePayload.clueProximity = clueProximityDread;
      audio.setMusicState?.(_musicStatePayload);
    }
    // Swimming and rowing already have dedicated stroke timers in hybridPhysics.
    const grounded = playerPhysics.onGround && latestLocomotionMode !== 'swim' && latestLocomotionMode !== 'boat';
    archSystem.breakables.update(dt, playerPhysics, !isStealthPaused, onCeramicImpact);
    windUniforms.updateContact(dt, playerPhysics.x, playerPhysics.footY, playerPhysics.z,
      !isStealthPaused && grounded && !playerPhysics.standingBoat, isMobileTouchGpu());
    const isRicePaddyZone = lastZoneId === 'lo-gach-dong-lua';
    const isLeavesZone = lastZoneId === 'xom-bac' || lastZoneId === 'xom-ngheo' || (isStealthPaused ? isPlayerInBananaBushZone(px, pz) : hiddenInBanana);
    const isGravelZone = lastZoneId === 'lo-gach';
    const stepSurface = playerPhysics.standingBoat
      ? 'wood'
      : isWadingStep
        ? 'puddle'
        : cachedOnHardSurface === 'dirt' && playerPhysics.waterDepth > 0
          ? isRicePaddyZone
            ? 'paddy'
            : 'mud'
          : grassyGround
            ? isLeavesZone
              ? 'leaves'
              : 'grass'
            : cachedOnHardSurface === 'dirt' && isGravelZone
              ? 'gravel'
              : cachedOnHardSurface;
    audio.update(
      elapsed,
      dt,
      grounded ? actualSpeed : 0,
      stepSurface,
      isWadingStep,
      playerPhysics.isCrouched,
      playerPhysics.isExhausted
    );

    frameMobileSpeaker(dt);
    const drawStart = phoneProbe ? performance.now() : 0;
    // Always route both `cinematic` and `light` tiers through `composer.render()` so scene materials
    // never toggle `TONE_MAPPING` #defines (eliminating the 11.65s [G] shader-recompile freeze!).
    try {
      if (composer) composer.render();
      else {
        renderer.render(scene, camera);
        lastSceneCalls = renderer.info.render.calls;
        lastSceneTriangles = renderer.info.render.triangles;
      }
    } finally {
      phoneProbe?.render(drawStart);
      if (shot.active) {
        camera.quaternion.copy(shot.player);
        camera.updateMatrixWorld();
        if (shot.actor?.headBone && !shot.motion.matches) shot.actor.headBone.quaternion.copy(shot.head);
      }
    }
  }

  // Lightweight read-only QA walkthrough hook for first-person route verification
  window.__VILLAGE_QA__ = {
    isReady: () => isWorldReady,
    isStreamComplete: () => isBackgroundStreamComplete,
    waitForStream: () => backgroundStreamPromise,
    ensureZoneLoaded: async (x, z, radius = 58.0) => {
      await Promise.allSettled([
        archSystem.streamDistantHall?.(),
        ecoSystem?.ensureZoneLoaded?.(x, z, radius),
      ]);
      const frustum = computeLodFrustum();
      camera.getWorldDirection(forwardVec);
      archSystem.updateDistanceLOD(x, z, camera.position.y, forwardVec.x, forwardVec.z, frustum);
      ecoSystem?.updateDistanceLOD?.(x, z, camera.position.y, forwardVec.x, forwardVec.z, frustum);
      lantern.requestShadowRefresh?.();
    },
    getStreamStats: () => ecoSystem?.getStreamStats?.() || null,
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
    audio,
    voice,
    getSpatialAudioState: () => ({
      listenerPos: audio.getListenerPos?.() || null,
      isVoiceSpeaking: Boolean(voice.isSpeaking?.()),
      isVoiceMuted: Boolean(voice.isMuted?.()),
      nearestWatchmanPos: stealthSystem?.getUiState?.()?.nearestWatchmanPos || null,
      hasNearestWatchman: Boolean(stealthSystem?.getUiState?.()?.hasNearestWatchman),
    }),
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
      presentEvidence: (...args) => mysteryCtrl?.presentEvidenceToNpc?.(...args),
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
        if (!mysteryCtrl && clueId === 'clue-ao-lua-so-no-buong') {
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
        saveProgress();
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
      if (endingDirector.active) return { paused: true, reason: 'ending' };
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
          dogBaitCalmRemainSec = ecoSystem.tickDogBait(dtStep);
        }
        const stepTickRes = mysteryCtrl?.tickSurvival?.(dtStep, {
          isSprinting: stepSprinting,
          isInTrespassZone: isPlayerInsideBaKienCompound(camera.position.x, camera.position.z),
          isHiddenInBanana: isPlayerInBananaBushZone(camera.position.x, camera.position.z),
          playerStamina01: playerPhysics.stamina,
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
        _npcBrainContext.softBumpOwnerId = latestSoftBumpOwnerId;
        _npcBrainContext.lightningVal =
          atmosphere?.getLightningIntensity?.() ?? fogUniforms.uFogLightning?.value ?? 0;
        _npcBrainContext.watchmenAgents = ecoSystem?.npcSystem?.getWatchmenAgents?.() || null;
        _npcBrainContext.stealthAlertLevel = stealthSystem?.getUiState?.()?.alertLevel || 'calm';
        _npcBrainContext.solvedGates = mStepSnap.solvedGatesSet;
        _npcBrainContext.mysteryState = mStepSnap;

        camera.getWorldDirection(forwardVec);
        audio.syncListener?.(camera.position, forwardVec, camera.up);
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
        voice.updateSpatialListener?.(camera.position);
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
      audio.syncListener?.(camera.position, forwardVec, camera.up);
      voice.updateSpatialListener?.(camera.position);
      const eyeFrustum = y <= 14.0 ? computeLodFrustum() : null;
      terrainSystem.updateDistanceLOD(x, z, y, forwardVec.x, forwardVec.z);
      archSystem.updateDistanceLOD(x, z, y, forwardVec.x, forwardVec.z, eyeFrustum);
      ecoSystem?.updateDistanceLOD?.(x, z, y, forwardVec.x, forwardVec.z, eyeFrustum);
      _lodCamDirPrev.copy(forwardVec);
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
    getClueStudioAnchors() {
      const targetNames = [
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
      ];
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3();
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      const forward = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const objects = {};
      for (const name of targetNames) {
        const obj = scene.getObjectByName(name);
        if (!obj) continue;
        obj.updateWorldMatrix(true, true);
        box.setFromObject(obj);
        box.getCenter(center);
        box.getSize(size);
        obj.getWorldQuaternion(quat);
        forward.set(0, 0, 1).applyQuaternion(quat).normalize();
        objects[name] = {
          cx: +center.x.toFixed(3),
          cy: +center.y.toFixed(3),
          cz: +center.z.toFixed(3),
          sx: +size.x.toFixed(3),
          sy: +size.y.toFixed(3),
          sz: +size.z.toFixed(3),
          fx: +forward.x.toFixed(3),
          fy: +forward.y.toFixed(3),
          fz: +forward.z.toFixed(3),
        };
      }
      const clues = registry.clues.map((c) => ({
        id: c.id,
        x: +c.pos.x.toFixed(3),
        y: +c.pos.y.toFixed(3),
        z: +c.pos.z.toFixed(3),
      }));
      return { objects, clues };
    },
    getNpcStudioAnchors() {
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3();
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      const forward = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const npcs = {};
      for (const [id, e] of registry.editableEntities.entries()) {
        if (e.deleted || !e.object3D) continue;
        if (e.category !== 'NhanVat' && !id.includes('npc') && !id.includes('ly-cuong') && !id.includes('corpse')) continue;
        e.object3D.visible = true;
        // Temporarily hide floating Octahedron talkPin when computing true character body bbox
        const hiddenPins = [];
        e.object3D.traverse((ch) => {
          if (ch.isMesh && ch.geometry?.type === 'OctahedronGeometry' && ch.position.y > 1.5 && ch.visible) {
            ch.visible = false;
            hiddenPins.push(ch);
          }
        });
        e.object3D.updateMatrixWorld(true);
        box.setFromObject(e.object3D);
        for (const p of hiddenPins) p.visible = true;
        if (box.isEmpty()) continue;
        box.getCenter(center);
        box.getSize(size);
        e.object3D.getWorldQuaternion(quat);
        forward.set(0, 0, 1).applyQuaternion(quat).normalize();
        npcs[id] = {
          id,
          label: e.label || '',
          prefab: e.prefabType || '',
          cx: +center.x.toFixed(3),
          cy: +center.y.toFixed(3),
          cz: +center.z.toFixed(3),
          minY: +box.min.y.toFixed(3),
          maxY: +box.max.y.toFixed(3),
          sx: +size.x.toFixed(3),
          sy: +size.y.toFixed(3),
          sz: +size.z.toFixed(3),
          rotY: +((e.rotY || 0)).toFixed(4),
          fx: +forward.x.toFixed(3),
          fz: +forward.z.toFixed(3),
        };
      }
      return npcs;
    },
    getCorpseStudioParts() {
      const holder = scene.getObjectByName('Thi_The_Ly_Cuong_Nha_Ngang_Vuon_Chuoi_1941');
      if (!holder) return null;
      holder.updateMatrixWorld(true);
      const toW = (lx, ly, lz) => {
        const v = new THREE.Vector3(lx, ly, lz).applyMatrix4(holder.matrixWorld);
        return { x: +v.x.toFixed(3), y: +v.y.toFixed(3), z: +v.z.toFixed(3) };
      };
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(holder.getWorldQuaternion(new THREE.Quaternion())).normalize();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(holder.getWorldQuaternion(new THREE.Quaternion())).normalize();
      return {
        origin: toW(0, 0.22, 0),
        head: toW(-0.08, 0.24, 0.56),
        hand: toW(0.28, 0.20, 0.22),
        back: toW(0.0, 0.34, 0.14),
        feet: toW(0.0, 0.20, -0.82),
        fx: +fwd.x.toFixed(3),
        fz: +fwd.z.toFixed(3),
        rx: +right.x.toFixed(3),
        rz: +right.z.toFixed(3),
      };
    },
    setCorpseVisible(vis) {
      const holder = scene.getObjectByName('Thi_The_Ly_Cuong_Nha_Ngang_Vuon_Chuoi_1941');
      if (holder) holder.visible = Boolean(vis);
      return Boolean(holder);
    },
    spawnWashedSilkStudioProp(x = -52.55, y = 2.28, z = -13.65) {
      if (scene.userData._washedSilkStudioProp) {
        scene.remove(scene.userData._washedSilkStudioProp);
      }
      const grp = new THREE.Group();
      grp.name = 'Bat_Ruou_Rua_Chi_To_Hoa_Hien';
      grp.position.set(x, y, z);
      // Dark weathered ironwood tabletop slab cleanly framing the ceramic bowl & stoneware wine jug
      const tableMat = new THREE.MeshStandardMaterial({
        color: 0x3a2618,
        roughness: 0.78,
        metalness: 0.04,
      });
      const tableTop = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.72), tableMat);
      tableTop.position.set(0.04, -0.02, -0.04);
      grp.add(tableTop);
      // Crackle-glazed ceramic bowl (bát men rạn)
      const bowlPts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.048, 0.0),
        new THREE.Vector2(0.056, 0.018),
        new THREE.Vector2(0.095, 0.068),
        new THREE.Vector2(0.105, 0.092),
        new THREE.Vector2(0.098, 0.094),
        new THREE.Vector2(0.088, 0.064),
        new THREE.Vector2(0.048, 0.016),
        new THREE.Vector2(0.001, 0.014),
      ];
      const bowlMat = new THREE.MeshStandardMaterial({
        color: 0xd8cdb6,
        roughness: 0.28,
        metalness: 0.04,
      });
      const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 28), bowlMat);
      grp.add(bowl);
      // Clear rice wine liquid surface + dissolved reddish-brown blood cloud at bottom
      const wineMat = new THREE.MeshStandardMaterial({
        color: 0xe6decb,
        transparent: true,
        opacity: 0.42,
        roughness: 0.06,
        metalness: 0.08,
      });
      const wineDisk = new THREE.Mesh(new THREE.CircleGeometry(0.092, 24), wineMat);
      wineDisk.rotation.x = -Math.PI * 0.5;
      wineDisk.position.y = 0.066;
      grp.add(wineDisk);
      const bloodSwirlMat = new THREE.MeshStandardMaterial({
        color: 0x6b1e16,
        transparent: true,
        opacity: 0.55,
        roughness: 0.4,
      });
      const swirl = new THREE.Mesh(new THREE.CircleGeometry(0.042, 18), bloodSwirlMat);
      swirl.rotation.x = -Math.PI * 0.5;
      swirl.scale.set(1.25, 0.78, 1.0);
      swirl.position.set(-0.018, 0.022, 0.014);
      grp.add(swirl);
      // Vibrant reddish-orange marigold Hà Đông silk thread coiled in wine & draped over wet rim
      const silkMat = new THREE.MeshStandardMaterial({
        color: 0xd8481c,
        emissive: 0x2e0c02,
        roughness: 0.32,
        metalness: 0.08,
      });
      const threadPts = [
        new THREE.Vector3(-0.028, 0.042, 0.018),
        new THREE.Vector3(0.014, 0.056, -0.022),
        new THREE.Vector3(0.045, 0.062, 0.024),
        new THREE.Vector3(0.012, 0.065, 0.052),
        new THREE.Vector3(0.062, 0.088, 0.064),
        new THREE.Vector3(0.094, 0.096, 0.048),
        new THREE.Vector3(0.118, 0.052, 0.072),
        new THREE.Vector3(0.142, 0.008, 0.095),
        new THREE.Vector3(0.175, 0.004, 0.062),
      ];
      const silkCurve = new THREE.CatmullRomCurve3(threadPts);
      const silkMesh = new THREE.Mesh(new THREE.TubeGeometry(silkCurve, 44, 0.0022, 8, false), silkMat);
      grp.add(silkMesh);
      // Stoneware rice-wine jug blurred in background right
      const jugPts = [
        new THREE.Vector2(0.001, 0.0),
        new THREE.Vector2(0.058, 0.0),
        new THREE.Vector2(0.088, 0.08),
        new THREE.Vector2(0.082, 0.16),
        new THREE.Vector2(0.032, 0.21),
        new THREE.Vector2(0.038, 0.24),
        new THREE.Vector2(0.028, 0.242),
      ];
      const jugMat = new THREE.MeshStandardMaterial({
        color: 0x4b2e1b,
        roughness: 0.34,
        metalness: 0.06,
      });
      const jug = new THREE.Mesh(new THREE.LatheGeometry(jugPts, 20), jugMat);
      jug.position.set(0.16, 0.0, -0.17);
      grp.add(jug);
      scene.add(grp);
      scene.userData._washedSilkStudioProp = grp;
      return { ok: true, x, y, z };
    },
    spawnDryShoeStudioProp(x = -51.72, y = 1.385, z = -13.92) {
      if (scene.userData._dryShoeStudioProp) {
        scene.remove(scene.userData._dryShoeStudioProp);
      }
      const grp = new THREE.Group();
      grp.name = 'Doi_Giay_Vai_Trang_Kho_Cong_Ly_Cuong';
      grp.position.set(x, y, z);
      const clothMat = new THREE.MeshStandardMaterial({ color: 0xded6c5, roughness: 0.86, metalness: 0.02 });
      const soleMat = new THREE.MeshStandardMaterial({ color: 0xc2b294, roughness: 0.92, metalness: 0.02 });
      const stitchMat = new THREE.MeshStandardMaterial({ color: 0x7c6a50, roughness: 0.95 });
      const liningMat = new THREE.MeshStandardMaterial({ color: 0x221c18, roughness: 0.9 });
      for (const [idx, ox, oz, ry, rz] of [
        [0, -0.09, 0.02, 0.25, 0.0],
        [1, 0.09, -0.02, -0.35, 2.72],
      ]) {
        const shoe = new THREE.Group();
        shoe.position.set(ox, idx === 1 ? 0.055 : 0.0, oz);
        shoe.rotation.set(idx === 1 ? 0.14 : 0.0, ry, rz);
        // Smooth rounded 1941 traditional Vietnamese cloth shoe silhouette (rounded toe + oval vamp + dry hemp sole!)
        const soleMid = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.014, 0.145), soleMat);
        soleMid.position.set(0, 0.007, 0);
        shoe.add(soleMid);
        for (const [zEnd, rEnd] of [[0.074, 0.039], [-0.074, 0.036]]) {
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(rEnd, rEnd, 0.014, 16), soleMat);
          cap.position.set(0, 0.007, zEnd);
          shoe.add(cap);
        }
        const toeDome = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), clothMat);
        toeDome.scale.set(0.95, 0.85, 2.05);
        toeDome.position.set(0, 0.014, 0.048);
        shoe.add(toeDome);
        const heelWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.040, 0.056, 16), clothMat);
        heelWrap.scale.set(1.0, 1.0, 1.35);
        heelWrap.position.set(0, 0.040, -0.056);
        shoe.add(heelWrap);
        const opening = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.024, 14), liningMat);
        opening.scale.set(1.0, 1.0, 1.55);
        opening.position.set(0, 0.058, -0.034);
        shoe.add(opening);
        // Fine dry hemp sole stitching lines on underside (proving zero mud from rainy yard!)
        for (let st = -4; st <= 4; st++) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.003, 0.004), stitchMat);
          rib.position.set(0, -0.001, st * 0.022);
          shoe.add(rib);
        }
        grp.add(shoe);
      }
      scene.add(grp);
      scene.userData._dryShoeStudioProp = grp;
      return { ok: true, x, y, z };
    },
    setCluePhotoView({
      x,
      y,
      z,
      lookX,
      lookY,
      lookZ,
      fov = 42,
      lightX = null,
      lightY = null,
      lightZ = null,
      lightIntensity = 3.2,
      lightDistance = 7.5,
      lightColor = 0xffbd72,
      fillIntensity = 0.75,
      hideGlints = true,
      exposure = 1.04,
      hideOverlayCss = true,
    } = {}) {
      abortPrologueForExternalMode();
      qaPaused = true;
      isExploringVillage = false;
      startOverlay?.classList.add('hidden');
      hud?.classList.add('hidden');
      mobileControls?.setVisible?.(false);
      if (hideOverlayCss) {
        for (const sel of [
          '#hud',
          '#start-overlay',
          '#intro-cinematic-overlay',
          '#npc-whisper-strip',
          '#interact-prompt',
          '#stealth-vignette',
          '#mobile-controls',
          '#loading-screen',
        ]) {
          const el = document.querySelector(sel);
          if (el) el.style.display = 'none';
        }
      }
      if (hideGlints) {
        for (const c of registry.clues) {
          if (c.visualMesh) c.visualMesh.visible = false;
        }
        // Also hide floating yellow NPC talk/alert Octahedron pins during portrait/clue studio shots
        scene.traverse((obj) => {
          if (
            obj.isMesh &&
            obj.geometry?.type === 'OctahedronGeometry' &&
            obj.position.y > 1.5
          ) {
            obj.visible = false;
          }
        });
      }
      // Lazily attach a warm kerosene studio key light + cool moonlight fill light for forensic photography
      if (!scene.userData._clueStudioKeyLight) {
        const keyL = new THREE.PointLight(0xffbd72, 0, 8.0, 1.45);
        keyL.castShadow = false;
        scene.add(keyL);
        const fillL = new THREE.PointLight(0x88a8cc, 0, 8.0, 1.6);
        fillL.castShadow = false;
        scene.add(fillL);
        scene.userData._clueStudioKeyLight = keyL;
        scene.userData._clueStudioFillLight = fillL;
      }
      const keyL = scene.userData._clueStudioKeyLight;
      const fillL = scene.userData._clueStudioFillLight;
      keyL.color.setHex(lightColor);
      keyL.intensity = lightIntensity;
      keyL.distance = lightDistance;
      keyL.position.set(
        lightX !== null ? lightX : x * 0.65 + lookX * 0.35,
        lightY !== null ? lightY : Math.max(y, lookY) + 0.38,
        lightZ !== null ? lightZ : z * 0.65 + lookZ * 0.35
      );
      fillL.intensity = fillIntensity;
      fillL.position.set(x, y + 0.55, z);

      camera.fov = fov;
      camera.near = 0.05;
      camera.updateProjectionMatrix();
      camera.position.set(x, y, z);
      camera.lookAt(lookX, lookY, lookZ);
      camera.getWorldDirection(forwardVec);
      terrainSystem.updateDistanceLOD(lookX, lookZ, lookY, forwardVec.x, forwardVec.z);
      archSystem.updateDistanceLOD(lookX, lookZ, lookY, forwardVec.x, forwardVec.z);
      ecoSystem?.updateDistanceLOD?.(lookX, lookZ, lookY, forwardVec.x, forwardVec.z);
      // Force full visibility on nearby LOD groups for photo capture, and hide ALL clue glint sparkles AFTER LOD sync
      scene.traverse((obj) => {
        if (obj.isMesh && obj.userData?.shadowLodHidden) obj.visible = true;
      });
      if (hideGlints) {
        for (const c of registry.clues) {
          if (c.visualMesh) c.visualMesh.visible = false;
        }
        // Also hide floating yellow NPC talk/alert Octahedron pins during portrait/clue studio shots
        scene.traverse((obj) => {
          if (
            obj.isMesh &&
            obj.geometry?.type === 'OctahedronGeometry' &&
            obj.position.y > 1.5
          ) {
            obj.visible = false;
          }
        });
      }
      lantern.rig.visible = false;
      lantern.update(0.1, 0.0, false);
      atmosphere.update(0.1, 1.0, camera.position);
      renderer.toneMappingExposure = exposure;
      if (patinaPass) {
        if (patinaPass.uniforms.uDread) patinaPass.uniforms.uDread.value = 0.14;
        if (patinaPass.uniforms.uDrunkAwaken) patinaPass.uniforms.uDrunkAwaken.value = 0.0;
        if (patinaPass.uniforms.uRain) patinaPass.uniforms.uRain.value = 0.0;
      }
      scene.updateMatrixWorld(true);
      if (composer) {
        composer.render();
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
      return { ok: true, x, y, z, lookX, lookY, lookZ, fov };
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
    getFrameStats: () => ({
      gpuLost, contextLossCount,
      fps: frameMeter.fps, ...getRealRafPercentiles(), samples: rafSampleCount,
      tier: highQualityPost ? 'cinematic' : 'light', scale: dynamicResScale,
      width: canvas.width, height: canvas.height,
    }),
    getPerfStats() {
      // Reading telemetry must never submit an extra WebGL frame.
      let totalMs = 0;
      for (let i = 0; i < rafSampleCount; i++) totalMs += rafDeltaRing[i];
      const avgMs = rafSampleCount ? totalMs / rafSampleCount : 0;
      const rafStats = getRealRafPercentiles();
      return {
        avgFrameMs: +avgMs.toFixed(2),
        rAF_p50Ms: rafStats.p50,
        rAF_p95Ms: rafStats.p95,
        qualityTier: highQualityPost ? 'cinematic' : 'light',
        effectiveDpr: +currentEffectiveDpr.toFixed(2),
        dynamicResScale: +dynamicResScale.toFixed(2),
        drawCalls: lastSceneCalls,
        triangles: lastSceneTriangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        shadowUpdates: lantern.getShadowUpdateCount?.() ?? 0,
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
    getCaseProps: () => caseProps.map(({id, pos}) => ({ id, x:pos.x, y:pos.y, z:pos.z })),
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
    setNpcPinsVisible(v) {
      const list = ecoSystem?.npcSystem?.riggedStoryNpcs || [];
      const vis = Boolean(v);
      for (let i = 0; i < list.length; i++) {
        if (list[i]?.talkPin) list[i].talkPin.visible = vis;
      }
      return list.length;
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
