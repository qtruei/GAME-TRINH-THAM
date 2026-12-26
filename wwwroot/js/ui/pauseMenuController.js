// Boot / Title & Pause Menu Controller ("Vũ Đại Kỳ Án – Đêm Canh Tư", 1941)
// Mirrors live HUD telemetry cleanly without duplicating game-state logic.

function extractPillLabel(buttonEl) {
  if (!buttonEl) return '';
  let text = '';
  for (const node of buttonEl.childNodes) {
    if (node.nodeType === Node.ELEMENT_NODE && node.nodeName === 'KBD') continue;
    text += node.textContent || '';
  }
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s+[FGNV]$/i, '')
    .trim();
}

function parsePercentWidth(fillEl, labelText) {
  const inlineWidth = fillEl?.style?.width?.trim();
  if (inlineWidth) return inlineWidth;
  const match = String(labelText || '').match(/(\d+(?:[.,]\d+)?)/);
  if (!match) return null;
  const num = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(num)) return null;
  const clamped = Math.max(0, Math.min(100, Math.round(num)));
  return `${clamped}%`;
}

export function createPauseMenuController({
  startOverlay,
  signal,
  onOpenNotebook,
  onOpenMap,
} = {}) {
  if (!startOverlay) {
    return {
      syncFromHud() {},
      setActiveTab() {},
      dockMobileSensitivity() {},
    };
  }

  const listenerOpts = signal ? { signal } : undefined;
  const captureOpts = signal ? { capture: true, signal } : { capture: true };

  const tabButtons = Array.from(startOverlay.querySelectorAll('[data-menu-tab]'));
  const panels = Array.from(startOverlay.querySelectorAll('[data-menu-panel]'));
  const railEl = startOverlay.querySelector('.menu-rail');
  const btnMenuNotebook = startOverlay.querySelector('#btn-menu-notebook');
  const btnMenuMap = startOverlay.querySelector('#btn-menu-map');
  const mobileSensSlot = startOverlay.querySelector('#menu-mobile-sens-slot');

  // Menu telemetry display targets
  const menuLiveBadge = startOverlay.querySelector('.menu-live-badge');
  const menuHeaderWatch = startOverlay.querySelector('#menu-header-watch');
  const menuStatZoneCode = startOverlay.querySelector('#menu-stat-zone-code');
  const menuStatZoneName = startOverlay.querySelector('#menu-stat-zone-name');
  const menuStatZoneDesc = startOverlay.querySelector('#menu-stat-zone-desc');
  const menuStatAlert = startOverlay.querySelector('#menu-stat-alert');
  const menuStatWatch = startOverlay.querySelector('#menu-stat-watch');
  const menuStatClues = startOverlay.querySelector('#menu-stat-clues');
  const menuStatSobriety = startOverlay.querySelector('#menu-stat-sobriety');
  const menuBarSobriety = startOverlay.querySelector('#menu-bar-sobriety');
  const menuStatSuspicion = startOverlay.querySelector('#menu-stat-suspicion');
  const menuBarSuspicion = startOverlay.querySelector('#menu-bar-suspicion');
  const menuSummaryLantern = startOverlay.querySelector('#menu-summary-lantern');
  const menuSummaryQuality = startOverlay.querySelector('#menu-summary-quality');
  const menuSummaryAudio = startOverlay.querySelector('#menu-summary-audio');

  // Parse initial total clue count rendered by Razor (e.g. "0 / 12")
  const initialCluesMatch = menuStatClues?.textContent?.match(/\/\s*(\d+)/);
  const initialTotalClues = initialCluesMatch ? initialCluesMatch[1] : null;

  function dockMobileSensitivity() {
    if (!mobileSensSlot) return;
    const sensControl = document.getElementById('mobile-sens-control');
    if (sensControl && sensControl.parentElement !== mobileSensSlot) {
      mobileSensSlot.appendChild(sensControl);
    }
  }

  function syncFromHud() {
    dockMobileSensitivity();

    const hudZoneCode = document.getElementById('zone-code');
    const hudZoneName = document.getElementById('zone-name');
    const hudZoneDesc = document.getElementById('zone-desc');
    const hudWatchPill = document.getElementById('survival-watch-pill');
    const hudAlertPill = document.getElementById('stealth-alert-pill');
    const hudClueCounter = document.getElementById('clue-counter');
    const hudEvidenceTab = document.getElementById('tab-btn-evidence');
    const hudMeterSobriety = document.getElementById('meter-sobriety');
    const hudSobrietyLabel = document.getElementById('sobriety-label');
    const hudSobrietyFill = document.getElementById('sobriety-fill');
    const hudSuspicionLabel = document.getElementById('suspicion-label');
    const hudSuspicionFill = document.getElementById('suspicion-fill');
    const pillLantern = document.getElementById('pill-lantern');
    const pillQuality = document.getElementById('pill-quality');
    const pillAudio = document.getElementById('pill-audio');

    if (hudZoneCode && menuStatZoneCode) {
      const code = hudZoneCode.textContent?.trim();
      if (code) menuStatZoneCode.textContent = code;
    }
    if (hudZoneName && menuStatZoneName) {
      const name = hudZoneName.textContent?.trim();
      if (name) menuStatZoneName.textContent = name;
    }
    if (hudZoneDesc && menuStatZoneDesc) {
      const desc = hudZoneDesc.textContent?.trim();
      if (desc) menuStatZoneDesc.textContent = desc;
    }

    if (hudWatchPill) {
      const fullWatch = hudWatchPill.textContent?.replace(/\s+/g, ' ').trim();
      const isUrgent = hudWatchPill.classList.contains('is-urgent');
      if (fullWatch) {
        if (menuStatWatch) {
          menuStatWatch.textContent = fullWatch;
          menuStatWatch.classList.toggle('is-urgent', isUrgent);
        }
        if (menuHeaderWatch) {
          const parts = fullWatch.split('·').map((s) => s.trim()).filter(Boolean);
          menuHeaderWatch.textContent =
            parts.length >= 3 ? parts.slice(1).join(' · ') : fullWatch;
        }
        if (menuLiveBadge) {
          menuLiveBadge.classList.toggle('is-urgent', isUrgent);
        }
      }
    }

    if (hudAlertPill && menuStatAlert) {
      const alertText = hudAlertPill.textContent?.replace(/\s+/g, ' ').trim();
      if (alertText) menuStatAlert.textContent = alertText;
      if (hudAlertPill.dataset.alert) {
        menuStatAlert.dataset.alert = hudAlertPill.dataset.alert;
      }
    }

    if (menuStatClues) {
      const foundText = hudClueCounter?.textContent?.trim();
      const tabMatch = hudEvidenceTab?.textContent?.match(/\(\s*\d+\s*\/\s*(\d+)\s*\)/);
      const totalClues = tabMatch?.[1] || initialTotalClues;
      if (foundText) {
        menuStatClues.textContent = totalClues ? `${foundText} / ${totalClues}` : foundText;
      }
    }

    if (hudSobrietyLabel) {
      const sobText = hudSobrietyLabel.textContent?.replace(/\s+/g, ' ').trim();
      if (sobText && menuStatSobriety) {
        menuStatSobriety.textContent = sobText;
        if (hudMeterSobriety?.dataset.zone) {
          menuStatSobriety.dataset.zone = hudMeterSobriety.dataset.zone;
        }
      }
      const sobWidth = parsePercentWidth(hudSobrietyFill, sobText);
      if (sobWidth && menuBarSobriety) {
        menuBarSobriety.style.width = sobWidth;
        if (hudMeterSobriety?.dataset.zone) {
          menuBarSobriety.dataset.zone = hudMeterSobriety.dataset.zone;
        }
      }
    }

    if (hudSuspicionLabel) {
      const suspText = hudSuspicionLabel.textContent?.replace(/\s+/g, ' ').trim();
      if (suspText && menuStatSuspicion) {
        menuStatSuspicion.textContent = suspText;
      }
      const suspWidth = parsePercentWidth(hudSuspicionFill, suspText);
      if (suspWidth && menuBarSuspicion) {
        menuBarSuspicion.style.width = suspWidth;
      }
    }

    if (pillLantern && menuSummaryLantern) {
      const lanternLabel = extractPillLabel(pillLantern);
      if (lanternLabel) menuSummaryLantern.textContent = lanternLabel;
    }
    if (pillQuality && menuSummaryQuality) {
      const qualityLabel = extractPillLabel(pillQuality);
      if (qualityLabel) menuSummaryQuality.textContent = qualityLabel;
    }
    if (pillAudio && menuSummaryAudio) {
      const audioLabel = extractPillLabel(pillAudio);
      if (audioLabel) menuSummaryAudio.textContent = audioLabel;
    }
  }

  function setActiveTab(tabId) {
    if (!tabId) return;
    for (const btn of tabButtons) {
      const isActive = btn.dataset.menuTab === tabId;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    }
    for (const panel of panels) {
      const isActive = panel.dataset.menuPanel === tabId;
      panel.classList.toggle('is-active', isActive);
      panel.classList.toggle('hidden', !isActive);
    }
    if (tabId === 'settings') {
      dockMobileSensitivity();
    } else if (tabId === 'briefing') {
      syncFromHud();
    }
  }

  for (const btn of tabButtons) {
    btn.addEventListener(
      'click',
      (e) => {
        e.stopPropagation();
        setActiveTab(btn.dataset.menuTab);
      },
      listenerOpts
    );
  }

  btnMenuNotebook?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      startOverlay.classList.add('hidden');
      onOpenNotebook?.();
    },
    listenerOpts
  );

  btnMenuMap?.addEventListener(
    'click',
    (e) => {
      e.stopPropagation();
      startOverlay.classList.add('hidden');
      onOpenMap?.();
    },
    listenerOpts
  );

  // Keep Briefing summary synced immediately whenever a Settings pill is toggled
  const scheduleSync = () => queueMicrotask(syncFromHud);
  for (const pillId of ['pill-lantern', 'pill-audio', 'pill-voice', 'pill-quality']) {
    document.getElementById(pillId)?.addEventListener('click', scheduleSync, listenerOpts);
  }

  function isPauseModeVisible() {
    return (
      !startOverlay.classList.contains('hidden') &&
      !startOverlay.classList.contains('is-boot-mode')
    );
  }

  function getVisibleRailButtons() {
    if (!railEl) return [];
    return Array.from(railEl.querySelectorAll('.menu-rail-btn')).filter(
      (btn) => !btn.classList.contains('hidden') && !btn.disabled && btn.offsetParent !== null
    );
  }

  // Keyboard arrow navigation inside Pause Mode (capture phase prevents gameplay movement keys)
  window.addEventListener(
    'keydown',
    (e) => {
      if (!isPauseModeVisible()) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;

      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        const buttons = getVisibleRailButtons();
        if (!buttons.length) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const currentIdx = buttons.indexOf(document.activeElement);
        const delta = e.code === 'ArrowDown' ? 1 : -1;
        const nextIdx =
          currentIdx < 0
            ? delta > 0
              ? 0
              : buttons.length - 1
            : (currentIdx + delta + buttons.length) % buttons.length;
        buttons[nextIdx].focus();
      }
    },
    captureOpts
  );

  // Mirror keyboard shortcut toggles (F, N, V, G) while pause menu is visible
  window.addEventListener(
    'keydown',
    (e) => {
      if (!isPauseModeVisible()) return;
      if (e.code === 'KeyF' || e.code === 'KeyN' || e.code === 'KeyV' || e.code === 'KeyG') {
        scheduleSync();
      }
    },
    listenerOpts
  );

  dockMobileSensitivity();
  syncFromHud();

  return {
    syncFromHud,
    setActiveTab,
    dockMobileSensitivity,
  };
}
