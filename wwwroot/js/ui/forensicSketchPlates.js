// =============================================================================
// VŨ ĐẠI KỲ ÁN: ĐÊM CANH TƯ (1938–1941 INDOCHINA FORENSIC SPECIMEN PLATES)
// Photorealistic forensic evidence plates mounted on handmade Giấy Dó paper
// with archival borders, vintage vignette & crisp forensic callout labels,
// backed by a museum-grade procedural Canvas 2D fallback while loading/offline.
// =============================================================================

const _plateUrlCache = new Map();
const _cluePhotoCache = new Map();

export const CLUE_PHOTO_PATHS = Object.freeze({
  'clue-vet-dao-nguc': '/textures/clues/clue-vet-dao-nguc.jpg?v=3d2',
  'clue-vet-mau-ao-chi': '/textures/clues/clue-vet-mau-ao-chi.jpg?v=3d2',
  'clue-sac-mat-tu-thi': '/textures/clues/clue-sac-mat-tu-thi.jpg?v=3d2',
  'clue-de-giay-kho': '/textures/clues/clue-de-giay-kho.jpg?v=3d2',
  'clue-vet-hoen-tu-thi': '/textures/clues/clue-vet-hoen-tu-thi.jpg?v=3d2',
  'clue-tu-the-co-cung': '/textures/clues/clue-tu-the-co-cung.jpg?v=3d2',
  'clue-dan-cho-ba-kien': '/textures/clues/clue-dan-cho-ba-kien.jpg?v=3d2',
  'clue-ba-la-ngon-bep': '/textures/clues/clue-ba-la-ngon-bep.jpg?v=3d2',
  'clue-chi-to-hoa-hien': '/textures/clues/clue-chi-to-hoa-hien.jpg?v=3d2',
  'clue-khay-thuoc-phien': '/textures/clues/clue-khay-thuoc-phien.jpg?v=3d2',
  'clue-guoc-moc-ba-ba': '/textures/clues/clue-guoc-moc-ba-ba.jpg?v=3d2',
  'clue-ao-lua-so-no-buong': '/textures/clues/clue-ao-lua-so-no-buong.jpg?v=3d2',
  'clue-don-thuoc-lang-ky': '/textures/clues/clue-don-thuoc-lang-ky.jpg?v=3d2',
  'clue-dong-bac-tu-lang': '/textures/clues/clue-dong-bac-tu-lang.jpg?v=3d2',
  'clue-dau-chan-doi-tao': '/textures/clues/clue-dau-chan-doi-tao.jpg?v=3d2',
  'clue-goi-ba-lao-hac': '/textures/clues/clue-goi-ba-lao-hac.jpg?v=3d2',
  'clue-sach-duoc-ong-giao': '/textures/clues/clue-sach-duoc-ong-giao.jpg?v=3d2',
  'clue-vet-keo-ben-do': '/textures/clues/clue-vet-keo-ben-do.jpg?v=3d2',
  'clue-vo-dao-hau-cung': '/textures/clues/clue-vo-dao-hau-cung.jpg?v=3d2',
});

export const WASHED_SILK_PHOTO_PATH = '/textures/clues/clue-chi-to-hoa-hien-washed.jpg?v=3d2';

export const SUSPECT_PORTRAIT_PATHS = Object.freeze({
  'npc-ba-ba': '/textures/suspects/npc-ba-ba.jpg?v=3d2',
  'npc-doi-tao': '/textures/suspects/npc-doi-tao.jpg?v=3d2',
  'npc-tu-lang': '/textures/suspects/npc-tu-lang.jpg?v=3d2',
  'npc-lang-ky': '/textures/suspects/npc-lang-ky.jpg?v=3d2',
  'npc-lao-hac': '/textures/suspects/npc-lao-hac.jpg?v=3d2',
  'npc-ong-giao': '/textures/suspects/npc-ong-giao.jpg?v=3d2',
  'npc-lao-lai-do': '/textures/suspects/npc-lao-lai-do.jpg?v=3d2',
  'npc-ong-tu-dinh': '/textures/suspects/npc-ong-tu-dinh.jpg?v=3d2',
  'npc-ba-hang-nuoc': '/textures/suspects/npc-ba-hang-nuoc.jpg?v=3d2',
});

export const AVAILABLE_SUSPECT_PORTRAIT_KEYS = Object.freeze(
  new Set(Object.keys(SUSPECT_PORTRAIT_PATHS))
);

const _suspectPhotoCache = new Map();

// Manifest of clue photo assets currently present under `/textures/clues/`.
// Clues not yet listed fall back instantaneously to the procedural Canvas 2D
// renderer with zero 404 console noise. Add keys here as Wave 2 photos land.
export const AVAILABLE_CLUE_PHOTO_KEYS = Object.freeze(
  new Set([
    'clue-vet-dao-nguc',
    'clue-vet-mau-ao-chi',
    'clue-sac-mat-tu-thi',
    'clue-de-giay-kho',
    'clue-vet-hoen-tu-thi',
    'clue-tu-the-co-cung',
    'clue-dan-cho-ba-kien',
    'clue-ba-la-ngon-bep',
    'clue-chi-to-hoa-hien',
    'clue-chi-to-hoa-hien:washed',
    'clue-khay-thuoc-phien',
    'clue-guoc-moc-ba-ba',
    'clue-ao-lua-so-no-buong',
    'clue-don-thuoc-lang-ky',
    'clue-dong-bac-tu-lang',
    'clue-dau-chan-doi-tao',
    'clue-goi-ba-lao-hac',
    'clue-sach-duoc-ong-giao',
    'clue-vet-keo-ben-do',
    'clue-vo-dao-hau-cung',
  ])
);

const PHOTO_CALLOUTS = Object.freeze({
  'clue-vet-dao-nguc': [
    ['Lưỡi dao cong', false],
    ['Mép áo khô', true],
  ],
  'clue-vet-mau-ao-chi': [
    ['Vệt máu ngang áo', true],
    ['Cặn dưới đáy chén', false],
  ],
  'clue-sac-mat-tu-thi': [
    ['Vành môi tím', true],
    ['Sắc mặt tím tái', false],
  ],
  'clue-de-giay-kho': [
    ['Chỉ gai khô', false],
    ['Rãnh đế giày', true],
  ],
  'clue-vet-hoen-tu-thi': [
    ['Mảng tím ở lưng', true],
    ['Vai áo', false],
  ],
  'clue-tu-the-co-cung': [
    ['Khuỷu tay cứng', true],
    ['Vệt dài trên nền', false],
  ],
  'clue-dan-cho-ba-kien': [
    ['Mõm chó', true],
    ['Tai dựng', false],
  ],
  'clue-ba-la-ngon-bep': [
    ['Bã lá nấu nhừ', true],
    ['Chìa đồng', false],
  ],
  'clue-chi-to-hoa-hien': [
    ['Máu khô', true],
    ['Đầu sợi tưa', false],
  ],
  'clue-chi-to-hoa-hien:washed': [
    ['Vệt máu tan', false],
    ['Tơ màu hoa hiên', true],
  ],
  'clue-khay-thuoc-phien': [
    ['Nhựa đen đặc', true],
    ['Bầu tẩu', false],
  ],
  'clue-guoc-moc-ba-ba': [
    ['Bùn và lá chuối', true],
    ['Quai nhung', false],
  ],
  'clue-ao-lua-so-no-buong': [
    ['Gấu lụa rách', true],
    ['Sổ dưới hũ gạo', true],
  ],
  'clue-don-thuoc-lang-ky': [
    ['Thục địa và kỷ tử', false],
    ['Giấy gói thuốc', true],
  ],
  'clue-dong-bac-tu-lang': [
    ['Hai hào bạc', true],
    ['Bầu rượu', false],
  ],
  'clue-dau-chan-doi-tao': [
    ['Dấu chân ngoài tường', true],
    ['Cỏ ướt', false],
  ],
  'clue-goi-ba-lao-hac': [
    ['Gói giấy bản', true],
    ['Bột khoáng xám', false],
  ],
  'clue-sach-duoc-ong-giao': [
    ['Trang lá ngón', true],
    ['Mảnh đơn chuộc vườn', false],
  ],
  'clue-vet-keo-ben-do': [
    ['Vệt đỏ trên mái chèo', true],
    ['Hai rãnh song song', false],
  ],
  'clue-vo-dao-hau-cung': [
    ['Chỗ trống trên giá', true],
    ['Dòng chữ bị cạo', false],
  ],
});

function normalizeWashedSilk(clueId, washedSilk) {
  return Boolean(washedSilk && clueId === 'clue-chi-to-hoa-hien');
}

function getPhotoAssetKey(clueId, washedSilk = false) {
  return normalizeWashedSilk(clueId, washedSilk) ? 'clue-chi-to-hoa-hien:washed' : clueId;
}

export function hasCluePhotoAsset(clueId, washedSilk = false) {
  return AVAILABLE_CLUE_PHOTO_KEYS.has(getPhotoAssetKey(clueId, washedSilk));
}

export function getCluePhotoPath(clueId, washedSilk = false) {
  if (normalizeWashedSilk(clueId, washedSilk)) {
    return WASHED_SILK_PHOTO_PATH;
  }
  return CLUE_PHOTO_PATHS[clueId] || '';
}

function invalidatePlateCacheForClue(clueId, effectiveWashed) {
  const prefix = `${clueId}|${effectiveWashed ? 1 : 0}|`;
  for (const key of _plateUrlCache.keys()) {
    if (key.startsWith(prefix)) {
      _plateUrlCache.delete(key);
    }
  }
}

export function getLoadedCluePhoto(clueId, washedSilk = false) {
  if (!hasCluePhotoAsset(clueId, washedSilk)) return null;
  const url = getCluePhotoPath(clueId, washedSilk);
  if (!url) return null;
  const entry = _cluePhotoCache.get(url);
  if (entry && entry.status === 'loaded' && entry.img && entry.img.complete && entry.img.naturalWidth > 0) {
    return entry.img;
  }
  return null;
}

export function preloadCluePhoto(clueId, washedSilk = false, onLoaded = null) {
  if (typeof Image === 'undefined') return null;
  const effectiveWashed = normalizeWashedSilk(clueId, washedSilk);
  if (!hasCluePhotoAsset(clueId, effectiveWashed)) return null;
  const url = getCluePhotoPath(clueId, effectiveWashed);
  if (!url) return null;

  const existing = _cluePhotoCache.get(url);
  if (existing) {
    if (existing.status === 'loaded' && existing.img && existing.img.naturalWidth > 0) {
      if (typeof onLoaded === 'function') {
        try {
          onLoaded(existing.img, clueId, effectiveWashed);
        } catch (_) {
          // Isolate callback errors
        }
      }
      return existing.img;
    }
    if (existing.status === 'loading' && typeof onLoaded === 'function') {
      existing.callbacks.add(onLoaded);
    }
    return null;
  }

  const img = new Image();
  img.decoding = 'async';
  const entry = {
    url,
    clueId,
    washedSilk: effectiveWashed,
    img,
    status: 'loading',
    callbacks: new Set(),
  };
  if (typeof onLoaded === 'function') entry.callbacks.add(onLoaded);
  _cluePhotoCache.set(url, entry);

  img.onload = () => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      entry.status = 'loaded';
      invalidatePlateCacheForClue(clueId, effectiveWashed);
      const callbacks = [...entry.callbacks];
      entry.callbacks.clear();
      for (const cb of callbacks) {
        try {
          cb(img, clueId, effectiveWashed);
        } catch (_) {
          // Isolate callback errors
        }
      }
      if (
        typeof window !== 'undefined' &&
        typeof window.dispatchEvent === 'function' &&
        typeof CustomEvent === 'function'
      ) {
        window.dispatchEvent(
          new CustomEvent('clue-plate-loaded', {
            detail: { clueId, washedSilk: effectiveWashed, url },
          })
        );
      }
    } else {
      entry.status = 'error';
      entry.callbacks.clear();
    }
  };
  img.onerror = () => {
    entry.status = 'error';
    entry.callbacks.clear();
  };
  img.src = url;
  return null;
}

export function preloadSuspectPortrait(suspectId, onLoaded = null) {
  if (typeof Image === 'undefined') return null;
  const cleanId = String(suspectId || '').replace(/^eco:/, '');
  if (!AVAILABLE_SUSPECT_PORTRAIT_KEYS.has(cleanId)) return null;
  const url = SUSPECT_PORTRAIT_PATHS[cleanId];
  if (!url) return null;

  const existing = _suspectPhotoCache.get(url);
  if (existing) {
    if (existing.status === 'loaded' && existing.img && existing.img.naturalWidth > 0) {
      if (typeof onLoaded === 'function') {
        try { onLoaded(existing.img, cleanId); } catch (_) {}
      }
      return existing.img;
    }
    if (existing.status === 'loading' && typeof onLoaded === 'function') {
      existing.callbacks.add(onLoaded);
    }
    return null;
  }

  const entry = { status: 'loading', img: null, callbacks: new Set() };
  if (typeof onLoaded === 'function') entry.callbacks.add(onLoaded);
  _suspectPhotoCache.set(url, entry);

  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    if (img.naturalWidth > 0) {
      entry.status = 'loaded';
      entry.img = img;
      _portraitCache.delete(cleanId);
      const cbs = Array.from(entry.callbacks);
      entry.callbacks.clear();
      for (const cb of cbs) {
        try { cb(img, cleanId); } catch (_) {}
      }
      if (
        typeof window !== 'undefined' &&
        typeof window.dispatchEvent === 'function' &&
        typeof CustomEvent === 'function'
      ) {
        window.dispatchEvent(
          new CustomEvent('clue-plate-loaded', {
            detail: { suspectId: cleanId, url },
          })
        );
      }
    } else {
      entry.status = 'error';
      entry.callbacks.clear();
    }
  };
  img.onerror = () => {
    entry.status = 'error';
    entry.callbacks.clear();
  };
  img.src = url;
  return null;
}

export function preloadAllSuspectPortraits() {
  if (typeof Image === 'undefined') return;
  for (const sid of AVAILABLE_SUSPECT_PORTRAIT_KEYS) {
    preloadSuspectPortrait(sid);
  }
}

export function preloadAllCluePhotos() {
  if (typeof Image === 'undefined') return;
  for (const key of AVAILABLE_CLUE_PHOTO_KEYS) {
    if (key === 'clue-chi-to-hoa-hien:washed') {
      preloadCluePhoto('clue-chi-to-hoa-hien', true);
    } else {
      preloadCluePhoto(key, false);
    }
  }
  preloadAllSuspectPortraits();
}

function drawCoverPhotoInFrame(
  ctx,
  img,
  x,
  y,
  w,
  h,
  { mattePx = 0, showCorners = false, vignetteAlpha = 0.28, warmTintAlpha = 0.05 } = {}
) {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH || w <= 0 || h <= 0) return;

  ctx.save();
  if (mattePx > 0) {
    // Soft shadow beneath mounted archival photograph
    ctx.save();
    ctx.shadowColor = 'rgba(42, 24, 12, 0.34)';
    ctx.shadowBlur = mattePx * 1.8;
    ctx.shadowOffsetX = mattePx * 0.45;
    ctx.shadowOffsetY = mattePx * 0.7;
    ctx.fillStyle = '#efe3c8';
    ctx.fillRect(x, y, w, h);
    ctx.restore();

    ctx.strokeStyle = 'rgba(58, 39, 22, 0.62)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
  }

  const ix = x + mattePx;
  const iy = y + mattePx;
  const iw = Math.max(1, w - mattePx * 2);
  const ih = Math.max(1, h - mattePx * 2);

  // Object-cover crop centered cleanly without distortion
  const srcRatio = natW / natH;
  const dstRatio = iw / ih;
  let sx = 0;
  let sy = 0;
  let sw = natW;
  let sh = natH;
  if (srcRatio > dstRatio) {
    sw = natH * dstRatio;
    sx = (natW - sw) * 0.5;
  } else if (srcRatio < dstRatio) {
    sh = natW / dstRatio;
    sy = (natH - sh) * 0.5;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iw, ih);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, ix, iy, iw, ih);

  // Subtle warm archival paper glaze so photograph harmonizes with Giấy Dó
  if (warmTintAlpha > 0) {
    ctx.fillStyle = `rgba(164, 124, 68, ${warmTintAlpha})`;
    ctx.fillRect(ix, iy, iw, ih);
  }

  // Subtle vintage oil-lamp lens vignette around edges
  if (vignetteAlpha > 0) {
    const cx = ix + iw * 0.5;
    const cy = iy + ih * 0.5;
    const innerR = Math.min(iw, ih) * 0.36;
    const outerR = Math.hypot(iw, ih) * 0.56;
    const vig = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    vig.addColorStop(0, 'rgba(22, 13, 7, 0)');
    vig.addColorStop(0.66, 'rgba(22, 13, 7, 0.04)');
    vig.addColorStop(1, `rgba(22, 13, 7, ${vignetteAlpha})`);
    ctx.fillStyle = vig;
    ctx.fillRect(ix, iy, iw, ih);
  }
  ctx.restore();

  // Crisp inner hairline around photographic print
  ctx.strokeStyle = 'rgba(42, 26, 14, 0.48)';
  ctx.lineWidth = 0.85;
  ctx.strokeRect(ix + 0.4, iy + 0.4, iw - 0.8, ih - 0.8);

  // Classic 1940s archival dark-sepia photo-mounting corners (góc dán ảnh)
  if (showCorners) {
    const cs = Math.max(7, Math.min(13, Math.round(Math.min(w, h) * 0.042)));
    const corners = [
      [x - 1, y - 1, 1, 1],
      [x + w + 1, y - 1, -1, 1],
      [x - 1, y + h + 1, 1, -1],
      [x + w + 1, y + h + 1, -1, -1],
    ];
    ctx.fillStyle = 'rgba(54, 36, 22, 0.84)';
    ctx.strokeStyle = 'rgba(232, 214, 178, 0.42)';
    ctx.lineWidth = 0.7;
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + dx * cs, cy);
      ctx.lineTo(cx, cy + dy * cs);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPhotoCalloutStrip(ctx, w, h, clueId, effectiveWashed) {
  if (unmarkedPlates.has(ctx) || w < 460) return;
  const key = effectiveWashed && clueId === 'clue-chi-to-hoa-hien' ? 'clue-chi-to-hoa-hien:washed' : clueId;
  const items = PHOTO_CALLOUTS[key];
  if (!items || !items.length) return;

  ctx.save();
  ctx.font = 'italic 500 12.2px "Noto Serif", Cambria, "Times New Roman", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const padL = 16;
  const padR = 10;
  const pillH = 22;
  const gap = 14;
  const measured = items.map(([text, isCrimson]) => {
    const tw = ctx.measureText(text).width;
    return { text, isCrimson, pw: Math.ceil(tw + padL + padR) };
  });

  const totalW = measured.reduce((sum, it) => sum + it.pw, 0) + gap * (measured.length - 1);
  let curX = Math.max(28, (w - totalW) * 0.5);
  const cy = h - 32;
  const py = cy - pillH * 0.5;

  for (const it of measured) {
    const col = it.isCrimson ? '#7e1e14' : '#261910';

    ctx.save();
    ctx.shadowColor = 'rgba(38, 22, 10, 0.24)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1.5;
    ctx.fillStyle = 'rgba(244, 232, 206, 0.96)';
    ctx.fillRect(curX, py, it.pw, pillH);
    ctx.restore();

    ctx.strokeStyle = it.isCrimson ? 'rgba(136, 36, 24, 0.52)' : 'rgba(86, 58, 34, 0.42)';
    ctx.lineWidth = 0.95;
    ctx.strokeRect(curX, py, it.pw, pillH);

    // Archival ink index dot
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(curX + 8.5, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillText(it.text, curX + padL, cy + 0.5);
    curX += it.pw + gap;
  }
  ctx.restore();
}

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 123456789;
}

function makeRng(seedStr) {
  let s = hashSeed(seedStr);
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// Paper and ink use their own random streams: changing a fibre must never move
// a detail in a specimen, including the before/after silk comparison.
function drawPaperGrain(ctx, x, y, width, height, count) {
  const rng = makeRng('paper:' + [x, y, width, height].join(','));
  ctx.save();
  for (const color of ['rgba(82,45,18,.16)', 'rgba(255,251,221,.48)']) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const px = x + rng() * width;
      const py = y + rng() * height;
      const length = i % 9 ? 0.8 + rng() : 3 + 5 * rng();
      ctx.moveTo(px, py);
      ctx.lineTo(px + length, py + length * (rng() - 0.5));
    }
    ctx.stroke();
  }
  ctx.restore();
}

// The two sides of a pressed fold catch the light differently.
function drawCrease(ctx, x1, y1, x2, y2, width) {
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(Math.atan2(y2 - y1, x2 - x1));
  const g = ctx.createLinearGradient(0, -width, 0, width);
  g.addColorStop(0, 'rgba(98,55,24,0)');
  g.addColorStop(0.46, 'rgba(98,55,24,.17)');
  g.addColorStop(0.51, 'rgba(255,249,215,.57)');
  g.addColorStop(1, 'rgba(255,249,215,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, -width, Math.hypot(x2 - x1, y2 - y1), 2 * width);
  ctx.restore();
}

// Trace the unfolded sheet or book cover once, including the fibrous torn
// edge of the petition. Layers sit below the ink outline and clipped artwork.
function drawSheet(ctx, corners, details, { pages = 1, torn = false } = {}) {
  const rng = makeRng('edge:' + corners[0].join(','));
  const edge = [];
  corners.forEach(([x, y], index) => {
    const [x2, y2] = corners[(index + 1) % corners.length];
    const rough = torn && (index === 2 || index === 3);
    const n = Math.ceil(Math.hypot(x2 - x, y2 - y) / (rough ? 2.7 : 12));
    edge.push([x, y]);
    for (let i = 1; i < n; i++) {
      edge.push([
        x + (x2 - x) * i / n + (rng() - 0.5) * (rough ? 4 : 1.2),
        y + (y2 - y) * i / n + (rng() - 0.5) * (rough ? 6 : 1.2),
      ]);
    }
  });
  const xs = corners.map(p => p[0]);
  const ys = corners.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  const w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = pages; i >= 0; i--) {
    ctx.beginPath();
    edge.forEach(([px, py], j) => {
      if (j === 0) ctx.moveTo(px + i, py + i * 2);
      else ctx.lineTo(px + i, py + i * 2);
    });
    ctx.closePath();
    if (i === pages) {
      ctx.save();
      ctx.shadowColor = 'rgba(54,29,10,.44)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = '#735337';
      ctx.fill();
      ctx.restore();
    }
    ctx.lineWidth = i ? 0.9 : 1.6;
    ctx.strokeStyle = i ? '#795631' : '#382719';
    if (i) ctx.fillStyle = i % 2 ? '#e7d2a4' : '#c3a476';
    else {
      const paper = ctx.createLinearGradient(x, y, x + w * 0.35, y + h);
      paper.addColorStop(0, '#dbc18d');
      paper.addColorStop(0.2, '#f8edce');
      paper.addColorStop(0.68, '#eedcb5');
      paper.addColorStop(1, '#d3b17d');
      ctx.fillStyle = paper;
    }
    ctx.fill();
    ctx.stroke();
  }
  ctx.clip();
  drawPaperGrain(ctx, x, y, w, h, Math.ceil(w * h / 120));
  details(rng);
  ctx.restore();
}

// Gestural pen strokes at sketch scale; no new readable names or sums.
function drawInkRows(ctx, rng, x, y, width, rows, spacing) {
  ctx.save();
  ctx.strokeStyle = 'rgba(60,38,24,.79)';
  ctx.lineCap = 'round';
  for (let row = 0; row < rows; row++) {
    const baseline = y + row * spacing;
    const right = x + width * (0.76 + rng() * 0.24);
    ctx.lineWidth = 0.85 + rng() * 0.6;
    ctx.beginPath();
    for (let pen = x + rng() * 3; pen < right;) {
      ctx.moveTo(pen, baseline);
      for (let j = 0; j < 4 && pen < right; j++) {
        const next = pen + 2 + rng() * 3;
        ctx.bezierCurveTo(pen + 3, baseline - 2 - rng() * 6,
          pen - 1, baseline + 1 + rng(), next, baseline + rng() - 0.5);
        pen = next;
      }
      pen += 2 + rng() * 3;
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawGiayDoPaperBase(ctx, w, h, rng, codeLabel, zoneShort) {
  ctx.clearRect(0, 0, w, h);

  // 1. Hand-torn deckle-edged Giấy Dó clipping silhouette
  const pad = w > 500 ? 7 : 4;
  ctx.save();
  ctx.beginPath();
  const stepsX = 36;
  const stepsY = 24;
  for (let i = 0; i <= stepsX; i++) {
    const x = pad + ((w - pad * 2) * i) / stepsX;
    const jit = (rng() - 0.5) * (w > 500 ? 4.2 : 2.5);
    if (i === 0) ctx.moveTo(x, pad + jit);
    else ctx.lineTo(x, pad + jit);
  }
  for (let i = 1; i <= stepsY; i++) {
    const y = pad + ((h - pad * 2) * i) / stepsY;
    const jit = (rng() - 0.5) * (w > 500 ? 4.2 : 2.5);
    ctx.lineTo(w - pad + jit, y);
  }
  for (let i = stepsX - 1; i >= 0; i--) {
    const x = pad + ((w - pad * 2) * i) / stepsX;
    const jit = (rng() - 0.5) * (w > 500 ? 4.4 : 2.6);
    ctx.lineTo(x, h - pad + jit);
  }
  for (let i = stepsY - 1; i >= 1; i--) {
    const y = pad + ((h - pad * 2) * i) / stepsY;
    const jit = (rng() - 0.5) * (w > 500 ? 4.2 : 2.5);
    ctx.lineTo(pad + jit, y);
  }
  ctx.closePath();

  // Base warm aged giấy dó tone illuminated by kerosene oil lamp
  const grad = ctx.createRadialGradient(
    w * 0.46,
    h * 0.44,
    w * 0.06,
    w * 0.5,
    h * 0.5,
    w * 0.72
  );
  grad.addColorStop(0, '#f4e7c8');
  grad.addColorStop(0.58, '#e3cca0');
  grad.addColorStop(1, '#bfa171');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.clip();

  // 2. Damp rain/tea foxing blotches & burnt soot corners
  for (let i = 0; i < 7; i++) {
    const bx = rng() * w;
    const by = rng() * h;
    const br = (0.08 + rng() * 0.18) * w;
    const bg = ctx.createRadialGradient(bx, by, 2, bx, by, br);
    bg.addColorStop(0, 'rgba(124, 86, 42, 0.13)');
    bg.addColorStop(0.65, 'rgba(104, 70, 32, 0.06)');
    bg.addColorStop(1, 'rgba(90, 58, 24, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Mulberry bark fibers (xơ vỏ cây dó)
  const fiberCount = w > 500 ? 150 : 80;
  for (let i = 0; i < fiberCount; i++) {
    const fx = rng() * w;
    const fy = rng() * h;
    const fl = (w > 500 ? 8 : 5) + rng() * (w > 500 ? 18 : 10);
    const fa = rng() * Math.PI * 2;
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(255, 248, 228, 0.34)' : 'rgba(98, 72, 40, 0.17)';
    ctx.lineWidth = w > 500 ? 0.8 : 0.55;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(
      fx + Math.cos(fa + 0.4) * fl * 0.55,
      fy + Math.sin(fa + 0.4) * fl * 0.55,
      fx + Math.cos(fa) * fl,
      fy + Math.sin(fa) * fl
    );
    ctx.stroke();
  }

  drawPaperGrain(ctx, pad, pad, w - 2 * pad, h - 2 * pad, w > 500 ? 960 : 250);

  // 4. Fold crease lines & 1938 double sepia border
  drawCrease(ctx, w * 0.5 + 1.5, h - pad, w * 0.5, pad, w * 0.014);
  const inset = w > 500 ? 18 : 11;
  ctx.strokeStyle = 'rgba(58, 39, 22, 0.62)';
  ctx.lineWidth = w > 500 ? 1.5 : 1.0;
  ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  ctx.strokeStyle = 'rgba(78, 53, 30, 0.32)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(inset + 3.5, inset + 3.5, w - (inset + 3.5) * 2, h - (inset + 3.5) * 2);

  // 5. Top archival plate code & red vermilion stamp seal
  const fsSmall = w > 500 ? 12.5 : 8.2;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#3b2818';
  ctx.font = `700 ${fsSmall}px "Noto Serif", Cambria, "Times New Roman", Georgia, serif`;
  ctx.fillText(codeLabel, inset + (w > 500 ? 10 : 6), inset + (w > 500 ? 19 : 12));

  if (w > 500 && zoneShort) {
    ctx.fillStyle = 'rgba(66, 46, 28, 0.84)';
    ctx.font = 'italic 400 11.2px "Noto Serif", Cambria, "Times New Roman", Georgia, serif';
    ctx.fillText(zoneShort, inset + 10, inset + 35);
  }
  ctx.restore();

  // Vermilion Cinnabar Chop Stamp (Triện Son Ký Họa)
  const sx = w - inset - (w > 500 ? 54 : 32);
  const sy = inset + (w > 500 ? 8 : 5);
  const sw = w > 500 ? 44 : 26;
  const sh = w > 500 ? 22 : 14;
  ctx.save();
  ctx.translate(sx + sw * 0.5, sy + sh * 0.5);
  ctx.rotate(-0.045);
  ctx.strokeStyle = 'rgba(158, 34, 22, 0.78)';
  ctx.lineWidth = w > 500 ? 1.6 : 1.1;
  ctx.strokeRect(-sw * 0.5, -sh * 0.5, sw, sh);
  ctx.fillStyle = 'rgba(158, 34, 22, 0.82)';
  ctx.font = `700 ${w > 500 ? 9.5 : 6.2}px "Noto Serif", Cambria, "Times New Roman", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CANH TƯ', 0, 0.5);
  ctx.restore();

  return { pad, inset };
}

function drawHatchShadow(ctx, x, y, rx, ry, angle = -0.35, lines = 14, alpha = 0.28) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, 'rgba(53,29,11,0.25)');
  shade.addColorStop(1, 'rgba(53,29,11,0)');
  ctx.save();
  ctx.scale(rx, ry);
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
  ctx.strokeStyle = `rgba(30, 22, 16, ${alpha})`;
  ctx.lineWidth = 1.05;
  for (let i = -lines; i <= lines; i++) {
    const t = i / lines;
    const yy = t * ry;
    const halfX = Math.sqrt(Math.max(0, 1 - t * t)) * rx;
    ctx.beginPath();
    ctx.moveTo(-halfX, yy);
    ctx.lineTo(halfX, yy);
    ctx.stroke();
  }
  ctx.restore();
}

const unmarkedPlates = new WeakSet();
function drawCallout(ctx, w, ax, ay, lx, ly, text, isCrimson = false) {
  if (unmarkedPlates.has(ctx)) return;
  if (w < 460) return; // Keep pinned wall thumbnails bold & uncluttered; full callouts shine on close-up plate!
  ctx.save();
  const col = isCrimson ? '#7e1e14' : '#261910';
  ctx.font = 'italic 400 12.5px "Noto Serif", Cambria, "Times New Roman", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const safeLy = Math.max(66, Math.min(366, ly));
  const tw = ctx.measureText(text).width;
  const rawX0 = lx >= ax ? lx + 6 : lx - 6 - tw;
  const x0 = Math.max(30, Math.min(610 - tw, rawX0));
  const pillX = x0 - 5;
  const pillY = safeLy - 10;
  const pillW = tw + 10;
  const pillH = 20;
  const lineEndX =
    ax < pillX ? pillX : ax > pillX + pillW ? pillX + pillW : ax < x0 + tw * 0.5 ? pillX : pillX + pillW;

  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  const mx = (ax + lineEndX) * 0.5;
  ctx.quadraticCurveTo(mx, safeLy, lineEndX, safeLy);
  ctx.stroke();

  // Ink dot at specimen point
  ctx.beginPath();
  ctx.arc(ax, ay, 2.7, 0, Math.PI * 2);
  ctx.fill();

  // Warm giấy dó parchment label backing so ink callouts stay 100% legible over dark woodwork/charcoal
  ctx.fillStyle = 'rgba(241, 229, 203, 0.91)';
  ctx.fillRect(pillX, pillY, pillW, pillH);
  ctx.strokeStyle = isCrimson ? 'rgba(136, 36, 24, 0.42)' : 'rgba(86, 58, 34, 0.34)';
  ctx.lineWidth = 0.85;
  ctx.strokeRect(pillX, pillY, pillW, pillH);

  ctx.fillStyle = col;
  ctx.fillText(text, x0, safeLy);
  ctx.restore();
}

// =============================================================================
// 19 BESPOKE 1938 CHARCOAL & NATURAL-PIGMENT FORENSIC ILLUSTRATIONS
// (Coordinates normalized to 640×400 space and scaled uniformly for any size)
// =============================================================================
function drawSpecimenArtwork(ctx, w, h, clueId, washedSilk, rng) {
  ctx.save();
  const sx = w / 640;
  const sy = h / 400;
  ctx.scale(sx, sy);

  switch (clueId) {
    case 'clue-vet-dao-nguc': {
      // [M1] Forged Vietnamese Dao Bầu plunged into tunic chest with NO arterial blood spatter
      drawHatchShadow(ctx, 320, 295, 185, 42, -0.1, 16, 0.22);

      // Peasant chest tunic folds (áo cánh nâu)
      ctx.fillStyle = 'rgba(84, 62, 42, 0.24)';
      ctx.strokeStyle = '#241a13';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(118, 336);
      ctx.bezierCurveTo(165, 228, 475, 228, 522, 336);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Collar lapels & ribcloth creases
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(42, 30, 21, 0.72)';
      ctx.beginPath();
      ctx.moveTo(235, 250);
      ctx.lineTo(316, 332);
      ctx.moveTo(405, 250);
      ctx.lineTo(324, 332);
      ctx.moveTo(185, 295);
      ctx.quadraticCurveTo(245, 278, 292, 292);
      ctx.moveTo(455, 298);
      ctx.quadraticCurveTo(395, 280, 352, 294);
      ctx.stroke();

      // Tiny stagnant dark venous slit (no radial spray droplets!)
      ctx.fillStyle = '#380b08';
      ctx.beginPath();
      ctx.ellipse(322, 274, 24, 7.5, -0.08, 0, Math.PI * 2);
      ctx.fill();

      // Forged curved-belly Dao Bầu steel blade entering chest at slight angle
      ctx.save();
      ctx.translate(322, 272);
      ctx.rotate(0.14);
      const bladeGrad = ctx.createLinearGradient(-22, -135, 24, 0);
      bladeGrad.addColorStop(0, '#5a5550');
      bladeGrad.addColorStop(0.55, '#2f2a26');
      bladeGrad.addColorStop(1, '#1d1714');
      ctx.fillStyle = bladeGrad;
      ctx.strokeStyle = '#14100d';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-11, 2); // straight spine entering slit
      ctx.lineTo(-13, -124);
      ctx.lineTo(8, -124);
      ctx.bezierCurveTo(26, -86, 25, -34, 13, 2); // signature curved Dao Bầu belly!
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Coagulated dark blood clinging near lower blade edge
      ctx.fillStyle = 'rgba(88, 16, 12, 0.82)';
      ctx.beginPath();
      ctx.moveTo(-10, 2);
      ctx.quadraticCurveTo(2, -32, 13, 2);
      ctx.fill();

      // Brass bolster ferrule (khâu đồng thau)
      ctx.fillStyle = '#b98b3c';
      ctx.strokeStyle = '#24180c';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-13, -142, 23, 18);
      ctx.strokeRect(-13, -142, 23, 18);

      // Turned ironwood handle (cán gỗ lim tiện tròn)
      const woodGrad = ctx.createLinearGradient(-15, -220, 15, -142);
      woodGrad.addColorStop(0, '#3a2216');
      woodGrad.addColorStop(0.5, '#593624');
      woodGrad.addColorStop(1, '#29160e');
      ctx.fillStyle = woodGrad;
      ctx.beginPath();
      ctx.moveTo(-12, -142);
      ctx.quadraticCurveTo(-17, -182, -13, -214);
      ctx.quadraticCurveTo(-1, -223, 11, -214);
      ctx.quadraticCurveTo(15, -182, 10, -142);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Dashed inspection ring highlighting clean fabric around wound
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(134, 34, 24, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(322, 280, 74, 28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      drawCallout(ctx, w, 355, 178, 425, 132, 'Lưỡi dao cong', false);
      drawCallout(ctx, w, 252, 276, 205, 214, 'Mép áo khô', true);
      break;
    }

    case 'clue-vet-mau-ao-chi': {
      // [M2] Horizontal blade-wipe streak on Chí's torn sleeve + overturned Datura wine cup
      drawHatchShadow(ctx, 225, 250, 115, 65, 0.12, 14, 0.18);
      drawHatchShadow(ctx, 455, 282, 85, 34, -0.2, 12, 0.22);

      // Torn coarse cloth sleeve
      ctx.fillStyle = 'rgba(104, 76, 48, 0.34)';
      ctx.strokeStyle = '#251b13';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(106, 135);
      ctx.lineTo(256, 112);
      ctx.lineTo(324, 205);
      ctx.lineTo(292, 326);
      ctx.lineTo(255, 314);
      ctx.lineTo(238, 330);
      ctx.lineTo(196, 316);
      ctx.lineTo(120, 324);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Flat horizontal blade-wipe blood smear (two parallel edge tracks!)
      ctx.strokeStyle = '#6e1610';
      ctx.lineWidth = 14;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(146, 224);
      ctx.bezierCurveTo(188, 212, 238, 228, 282, 217);
      ctx.stroke();
      ctx.strokeStyle = '#380906';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(145, 218);
      ctx.bezierCurveTo(188, 206, 238, 222, 284, 211);
      ctx.stroke();

      // Overturned ceramic wine cup (chén sành nghiêng đổ)
      ctx.fillStyle = 'rgba(132, 118, 96, 0.55)';
      ctx.strokeStyle = '#231912';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(432, 258, 24, 38, 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(440, 222);
      ctx.quadraticCurveTo(506, 232, 502, 268);
      ctx.quadraticCurveTo(486, 298, 420, 293);
      ctx.stroke();

      // Spilled wine residue & prickly Datura (quả cà độc dược gai) pod
      ctx.fillStyle = 'rgba(92, 74, 34, 0.28)';
      ctx.beginPath();
      ctx.ellipse(394, 294, 46, 16, -0.1, 0, Math.PI * 2);
      ctx.fill();

      // Prickly Datura capsule + seeds
      ctx.fillStyle = 'rgba(74, 82, 42, 0.55)';
      ctx.strokeStyle = '#262918';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(486, 314, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(486 + Math.cos(ang) * 17, 314 + Math.sin(ang) * 17);
        ctx.lineTo(486 + Math.cos(ang) * 25, 314 + Math.sin(ang) * 25);
        ctx.stroke();
      }

      drawCallout(ctx, w, 218, 214, 230, 92, 'Vệt máu ngang áo', true);
      drawCallout(ctx, w, 486, 314, 404, 355, 'Cặn dưới đáy chén', false);
      break;
    }

    case 'clue-sac-mat-tu-thi': {
      // [M3] Anatomical dorsal/palmar stiffened hand with cyanotic violet nail beds + inset cyanotic lips
      // Zero cartoon faces — pure 1938 medical forensic plate!
      drawHatchShadow(ctx, 250, 240, 120, 90, -0.25, 16, 0.18);

      // Forearm & anatomically proportioned hand
      const fingers = [
        { bx: 186, by: 224, tx: 146, ty: 170, w: 18 }, // thumb
        { bx: 210, by: 188, tx: 196, ty: 96, w: 17 },  // index
        { bx: 238, by: 182, tx: 238, ty: 82, w: 18 },  // middle
        { bx: 266, by: 188, tx: 278, ty: 94, w: 17 },  // ring
        { bx: 290, by: 202, tx: 314, ty: 124, w: 15 }, // little
      ];

      ctx.fillStyle = 'rgba(214, 198, 172, 0.62)';
      ctx.strokeStyle = '#241b16';
      ctx.lineWidth = 2.1;
      // Palm & wrist
      ctx.beginPath();
      ctx.moveTo(198, 344);
      ctx.lineTo(186, 232);
      ctx.quadraticCurveTo(205, 178, 294, 198);
      ctx.lineTo(298, 274);
      ctx.lineTo(276, 344);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      for (const f of fingers) {
        const ang = Math.atan2(f.ty - f.by, f.tx - f.bx);
        const nx = -Math.sin(ang) * (f.w * 0.5);
        const ny = Math.cos(ang) * (f.w * 0.5);
        ctx.fillStyle = 'rgba(212, 196, 170, 0.72)';
        ctx.beginPath();
        ctx.moveTo(f.bx + nx, f.by + ny);
        ctx.lineTo(f.tx + nx * 0.82, f.ty + ny * 0.82);
        ctx.quadraticCurveTo(
          f.tx + Math.cos(ang) * 10,
          f.ty + Math.sin(ang) * 10,
          f.tx - nx * 0.82,
          f.ty - ny * 0.82
        );
        ctx.lineTo(f.bx - nx, f.by - ny);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Deep cyanotic slate-purple fingertip & nail bed!
        ctx.fillStyle = 'rgba(54, 34, 78, 0.84)';
        ctx.beginPath();
        ctx.ellipse(
          f.tx - Math.cos(ang) * 4,
          f.ty - Math.sin(ang) * 4,
          f.w * 0.44,
          f.w * 0.56,
          ang + Math.PI * 0.5,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // Inset magnifying box: detailed anatomical parted lips shaded cyanotic indigo-violet
      ctx.strokeStyle = 'rgba(58, 39, 22, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.fillStyle = 'rgba(236, 221, 190, 0.65)';
      ctx.fillRect(376, 118, 212, 134);
      ctx.strokeRect(376, 118, 212, 134);

      // Upper & lower lips (anatomical Cupid's bow & vermilion border shaded violet-indigo)
      ctx.fillStyle = 'rgba(64, 38, 86, 0.74)';
      ctx.strokeStyle = '#24182e';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(410, 186);
      ctx.quadraticCurveTo(454, 158, 472, 170);
      ctx.quadraticCurveTo(482, 176, 492, 170);
      ctx.quadraticCurveTo(512, 158, 554, 186);
      ctx.quadraticCurveTo(482, 194, 410, 186);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(56, 32, 78, 0.82)';
      ctx.beginPath();
      ctx.moveTo(410, 186);
      ctx.quadraticCurveTo(482, 194, 554, 186);
      ctx.quadraticCurveTo(520, 224, 482, 224);
      ctx.quadraticCurveTo(444, 224, 410, 186);
      ctx.fill();
      ctx.stroke();

      drawCallout(ctx, w, 238, 84, 336, 76, 'Móng tay tím bầm', true);
      drawCallout(ctx, w, 482, 224, 410, 294, 'Vành môi tím', true);
      break;
    }

    case 'clue-de-giay-kho': {
      // [M4] Clean dry stitched Northern cloth shoe sole contrasted with rain-mud outside
      drawHatchShadow(ctx, 305, 238, 170, 56, -0.08, 15, 0.22);

      // Overturned cloth shoe sole (đế giày vải khâu chỉ gai trắng)
      ctx.save();
      ctx.translate(300, 222);
      ctx.rotate(-0.12);
      ctx.fillStyle = '#ede0c2';
      ctx.strokeStyle = '#211811';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-148, 4);
      ctx.bezierCurveTo(-152, -46, -54, -52, 18, -36);
      ctx.bezierCurveTo(84, -22, 146, -34, 152, 6);
      ctx.bezierCurveTo(154, 46, 84, 48, 16, 36);
      ctx.bezierCurveTo(-56, 24, -144, 52, -148, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Concentric quilted hemp sole stitching rows (chỉ gai khâu đế khô cong!)
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#5c4831';
      ctx.lineWidth = 1.4;
      for (const sc of [0.82, 0.62, 0.4]) {
        ctx.save();
        ctx.scale(sc, sc);
        ctx.beginPath();
        ctx.ellipse(0, 2, 144, 38, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.setLineDash([]);
      ctx.restore();

      // Slanted rain streaks in top-right window frame showing storm outside
      ctx.strokeStyle = 'rgba(54, 72, 86, 0.55)';
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 16; i++) {
        const rx = 468 + (i % 8) * 16;
        const ry = 76 + Math.floor(i / 8) * 38;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 14, ry + 28);
        ctx.stroke();
      }

      drawCallout(ctx, w, 275, 220, 198, 122, 'Chỉ gai khô', false);
      drawCallout(ctx, w, 495, 118, 420, 326, 'Rãnh đế giày', true);
      break;
    }

    case 'clue-vet-hoen-tu-thi': {
      // [M5] Dorsal back torso anatomy showing fixed purple Livor Mortis across scapulae & loins
      drawHatchShadow(ctx, 320, 320, 165, 34, 0, 12, 0.2);

      // Anatomical dorsal shoulders, back & waist
      ctx.fillStyle = 'rgba(218, 200, 170, 0.66)';
      ctx.strokeStyle = '#231a13';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(192, 336);
      ctx.bezierCurveTo(184, 240, 176, 152, 232, 118);
      ctx.quadraticCurveTo(285, 96, 320, 98);
      ctx.quadraticCurveTo(355, 96, 408, 118);
      ctx.bezierCurveTo(464, 152, 456, 240, 448, 336);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Spine vertebral furrow
      ctx.strokeStyle = 'rgba(58, 42, 30, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(320, 106);
      ctx.bezierCurveTo(318, 180, 322, 255, 320, 330);
      ctx.stroke();

      // Mottled deep-violet Livor Mortis pooling across upper back & flanks with central pressure blanching
      const livorZones = [
        { x: 256, y: 175, rx: 46, ry: 34, rot: -0.2 },
        { x: 384, y: 175, rx: 46, ry: 34, rot: 0.2 },
        { x: 262, y: 266, rx: 42, ry: 36, rot: 0.12 },
        { x: 378, y: 266, rx: 42, ry: 36, rot: -0.12 },
      ];
      for (const z of livorZones) {
        const lg = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.rx);
        lg.addColorStop(0, 'rgba(86, 32, 62, 0.72)');
        lg.addColorStop(0.65, 'rgba(72, 28, 54, 0.42)');
        lg.addColorStop(1, 'rgba(68, 26, 48, 0)');
        ctx.fillStyle = lg;
        ctx.save();
        ctx.translate(z.x, z.y);
        ctx.rotate(z.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, z.rx, z.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Pale contact pressure zones over scapula peaks
      ctx.fillStyle = 'rgba(236, 222, 192, 0.58)';
      ctx.beginPath();
      ctx.ellipse(268, 166, 16, 11, -0.2, 0, Math.PI * 2);
      ctx.ellipse(372, 166, 16, 11, 0.2, 0, Math.PI * 2);
      ctx.fill();

      drawCallout(ctx, w, 392, 176, 444, 108, 'Mảng tím ở lưng', true);
      drawCallout(ctx, w, 258, 272, 196, 344, 'Vai áo', false);
      break;
    }

    case 'clue-tu-the-co-cung': {
      // [M6] Phản gỗ lim corner + twin heel drag grooves across ash floor + rigid flexed wrist
      // Phản gỗ lim corner
      ctx.fillStyle = 'rgba(86, 52, 30, 0.46)';
      ctx.strokeStyle = '#221710';
      ctx.lineWidth = 2.3;
      ctx.fillRect(88, 96, 168, 92);
      ctx.strokeRect(88, 96, 168, 92);
      // Turned wooden leg
      ctx.fillRect(222, 188, 22, 58);
      ctx.strokeRect(222, 188, 22, 58);

      // Twin parallel heel drag furrows across dusty brick floor
      ctx.strokeStyle = 'rgba(72, 54, 36, 0.78)';
      ctx.lineWidth = 7;
      ctx.setLineDash([16, 4]);
      ctx.beginPath();
      ctx.moveTo(234, 232);
      ctx.bezierCurveTo(312, 256, 392, 288, 504, 326);
      ctx.moveTo(206, 248);
      ctx.bezierCurveTo(286, 274, 368, 306, 480, 342);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rigid bent forearm & clawed wrist (Rigor Mortis)
      ctx.fillStyle = 'rgba(214, 196, 166, 0.72)';
      ctx.strokeStyle = '#211812';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(372, 206);
      ctx.lineTo(458, 148);
      ctx.lineTo(520, 196);
      ctx.lineTo(504, 214);
      ctx.lineTo(454, 176);
      ctx.lineTo(388, 226);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      drawCallout(ctx, w, 462, 162, 412, 102, 'Khuỷu tay cứng', true);
      drawCallout(ctx, w, 344, 274, 284, 346, 'Vệt dài trên nền', false);
      break;
    }

    case 'clue-dan-cho-ba-kien': {
      // [M7] Two alert black guard hounds crouching silently beside bamboo fence & chain
      drawHatchShadow(ctx, 320, 302, 195, 36, 0, 14, 0.24);

      // Bamboo fence stakes behind kennel
      ctx.strokeStyle = 'rgba(68, 52, 34, 0.52)';
      ctx.lineWidth = 5;
      for (let x = 112; x <= 528; x += 38) {
        ctx.beginPath();
        ctx.moveTo(x, 108);
        ctx.lineTo(x, 274);
        ctx.stroke();
      }
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(100, 162);
      ctx.lineTo(540, 162);
      ctx.moveTo(100, 228);
      ctx.lineTo(540, 228);
      ctx.stroke();

      // Primary muscular Vietnamese hound silhouette in charcoal & ink wash
      ctx.fillStyle = 'rgba(34, 28, 23, 0.88)';
      ctx.strokeStyle = '#14100c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(164, 298); // hind paw
      ctx.quadraticCurveTo(176, 226, 242, 220); // haunch & back
      ctx.lineTo(346, 212); // ridgeback
      ctx.lineTo(384, 168); // strong neck
      ctx.lineTo(392, 134); // pricked left ear
      ctx.lineTo(408, 156);
      ctx.lineTo(420, 138); // pricked right ear
      ctx.lineTo(424, 164);
      ctx.lineTo(466, 178); // closed muzzle!
      ctx.lineTo(460, 194);
      ctx.lineTo(422, 196);
      ctx.lineTo(406, 244); // chest
      ctx.lineTo(436, 298); // front paw
      ctx.lineTo(410, 298);
      ctx.lineTo(386, 256);
      ctx.lineTo(256, 264);
      ctx.lineTo(222, 298);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // curled tail
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(182, 234);
      ctx.quadraticCurveTo(142, 198, 166, 174);
      ctx.stroke();

      // Bright alert amber eye
      ctx.fillStyle = '#e6b24c';
      ctx.beginPath();
      ctx.arc(418, 174, 3.2, 0, Math.PI * 2);
      ctx.fill();

      drawCallout(ctx, w, 456, 186, 472, 114, 'Mõm chó', true);
      drawCallout(ctx, w, 312, 224, 246, 342, 'Tai dựng', false);
      break;
    }

    case 'clue-ba-la-ngon-bep': {
      // [M8] Smoldering kitchen ash heap + serrated Lá Ngón leaves + antique butterfly-bow brass key
      drawHatchShadow(ctx, 275, 286, 170, 52, -0.06, 16, 0.28);

      // Charcoal & wood-ash mound
      const ashGrad = ctx.createRadialGradient(264, 256, 18, 264, 274, 155);
      ashGrad.addColorStop(0, 'rgba(64, 56, 49, 0.78)');
      ashGrad.addColorStop(0.65, 'rgba(92, 80, 68, 0.52)');
      ashGrad.addColorStop(1, 'rgba(92, 80, 68, 0)');
      ctx.fillStyle = ashGrad;
      ctx.beginPath();
      ctx.ellipse(264, 272, 158, 56, 0, 0, Math.PI * 2);
      ctx.fill();

      // Boiled Gelsemium elegans (Lá Ngón) opposite-paired lanceolate leaves
      const leaves = [
        { x: 226, y: 224, rot: -0.55 },
        { x: 266, y: 208, rot: 0.35 },
        { x: 294, y: 244, rot: 0.85 },
      ];
      ctx.strokeStyle = '#333b1c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(192, 258);
      ctx.quadraticCurveTo(250, 218, 316, 236);
      ctx.stroke();

      for (const lf of leaves) {
        ctx.save();
        ctx.translate(lf.x, lf.y);
        ctx.rotate(lf.rot);
        ctx.fillStyle = 'rgba(92, 108, 44, 0.76)';
        ctx.strokeStyle = '#252c13';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(22, -16, 54, 0);
        ctx.quadraticCurveTo(22, 16, 0, 0);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(2, 0);
        ctx.lineTo(50, 0);
        ctx.stroke();
        ctx.restore();
      }

      // Sculpted antique brass chest key (chìa khóa đồng cổ chạm bướm)
      ctx.save();
      ctx.translate(418, 224);
      ctx.rotate(0.24);
      ctx.strokeStyle = '#2b1d0b';
      ctx.fillStyle = '#cfa044';
      ctx.lineWidth = 2.0;
      // Butterfly bow ring
      ctx.beginPath();
      ctx.arc(-44, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e7d0a4';
      ctx.beginPath();
      ctx.arc(-44, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Shaft & ward teeth
      ctx.fillStyle = '#cfa044';
      ctx.fillRect(-26, -4, 96, 8);
      ctx.strokeRect(-26, -4, 96, 8);
      ctx.fillRect(46, 4, 22, 18);
      ctx.strokeRect(46, 4, 22, 18);
      ctx.clearRect(53, 10, 6, 12);
      ctx.restore();

      drawCallout(ctx, w, 258, 206, 214, 112, 'Bã lá nấu nhừ', true);
      drawCallout(ctx, w, 456, 238, 412, 336, 'Chìa đồng', false);
      break;
    }

    case 'clue-chi-to-hoa-hien': {
      // [M9] DYNAMIC TRANSFORMATION: Clotted black blood thread vs Rice-Wine washed Marigold-Vermilion Silk!
      // Wooden bed post (chân phản gỗ lim)
      const postGrad = ctx.createLinearGradient(118, 0, 214, 0);
      postGrad.addColorStop(0, '#3b2316');
      postGrad.addColorStop(0.5, '#5b3824');
      postGrad.addColorStop(1, '#2a180e');
      ctx.fillStyle = postGrad;
      ctx.strokeStyle = '#1b110b';
      ctx.lineWidth = 2.3;
      ctx.fillRect(124, 78, 86, 266);
      ctx.strokeRect(124, 78, 86, 266);

      // Forged square iron nail (đinh đỉa sắt rỉ) protruding from post
      ctx.fillStyle = '#332b26';
      ctx.strokeStyle = '#15110e';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(210, 196);
      ctx.lineTo(286, 178);
      ctx.lineTo(290, 186);
      ctx.lineTo(210, 208);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (!washedSilk) {
        // BEFORE wash_silk_thread: crusted black-clotted thread matted on rusty nail
        ctx.strokeStyle = '#240907';
        ctx.lineWidth = 5.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(262, 184);
        ctx.bezierCurveTo(288, 242, 344, 176, 386, 238);
        ctx.bezierCurveTo(414, 278, 456, 246, 488, 268);
        ctx.stroke();

        // Dried clotted blood crusts clinging along the thread
        ctx.fillStyle = '#3d0c08';
        for (const pt of [
          [274, 204, 6],
          [318, 208, 7],
          [372, 224, 6.5],
          [426, 258, 5.5],
        ]) {
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], pt[2], 0, Math.PI * 2);
          ctx.fill();
        }
        drawCallout(ctx, w, 318, 208, 332, 108, 'Máu khô', true);
        drawCallout(ctx, w, 426, 258, 434, 344, 'Đầu sợi tưa', false);
      } else {
        // AFTER wash_silk_thread: tilted wine bottle pouring clear rice wine, washing blood away to reveal radiant Hoa Hiên silk!
        // Diluted crimson blood wash pooling faintly below
        const washGrad = ctx.createRadialGradient(356, 314, 6, 356, 314, 88);
        washGrad.addColorStop(0, 'rgba(142, 28, 20, 0.36)');
        washGrad.addColorStop(1, 'rgba(142, 28, 20, 0)');
        ctx.fillStyle = washGrad;
        ctx.beginPath();
        ctx.ellipse(356, 314, 88, 24, 0, 0, Math.PI * 2);
        ctx.fill();

        // Clear rice-wine droplets falling from top-right gourd spout
        ctx.fillStyle = 'rgba(255, 252, 242, 0.85)';
        ctx.strokeStyle = 'rgba(72, 62, 48, 0.65)';
        ctx.lineWidth = 1.2;
        for (const dp of [
          [356, 112],
          [344, 146],
          [336, 178],
        ]) {
          ctx.beginPath();
          ctx.moveTo(dp[0], dp[1] - 9);
          ctx.quadraticCurveTo(dp[0] + 7, dp[1] + 4, dp[0], dp[1] + 8);
          ctx.quadraticCurveTo(dp[0] - 7, dp[1] + 4, dp[0], dp[1] - 9);
          ctx.fill();
          ctx.stroke();
        }

        // Lustrous twisted Hà Đông marigold-vermilion (màu hoa hiên) silk strand!
        ctx.strokeStyle = '#d9441e';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(262, 184);
        ctx.bezierCurveTo(294, 244, 348, 174, 396, 236);
        ctx.bezierCurveTo(428, 276, 474, 238, 514, 258);
        ctx.stroke();

        // Fine golden-orange silk sheen highlight
        ctx.strokeStyle = '#ff9d42';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(264, 183);
        ctx.bezierCurveTo(296, 241, 350, 172, 398, 234);
        ctx.bezierCurveTo(430, 274, 476, 236, 514, 256);
        ctx.stroke();

        drawCallout(ctx, w, 344, 146, 348, 98, 'Vệt máu tan', false);
        drawCallout(ctx, w, 398, 236, 406, 344, 'Tơ màu hoa hiên', true);
      }
      break;
    }

    case 'clue-khay-thuoc-phien': {
      // [M10] Carved opium tray, long bamboo-ivory pipe (dọc tẩu), glass lamp & thick raw poppy resin pot
      drawHatchShadow(ctx, 325, 294, 215, 40, 0, 14, 0.24);

      // Hardwood khay khảm trai tray
      ctx.fillStyle = 'rgba(56, 34, 22, 0.72)';
      ctx.strokeStyle = '#1b120c';
      ctx.lineWidth = 2.4;
      ctx.fillRect(114, 258, 412, 36);
      ctx.strokeRect(114, 258, 412, 36);
      ctx.strokeStyle = 'rgba(224, 216, 186, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(124, 265, 392, 22);

      // Glass chimney lamp (đèn lạc pha lê) with warm flame
      ctx.fillStyle = 'rgba(184, 142, 66, 0.78)';
      ctx.strokeStyle = '#24190e';
      ctx.lineWidth = 1.8;
      ctx.fillRect(268, 234, 48, 24);
      ctx.strokeRect(268, 234, 48, 24);
      ctx.fillStyle = 'rgba(255, 236, 186, 0.45)';
      ctx.beginPath();
      ctx.moveTo(274, 234);
      ctx.quadraticCurveTo(266, 188, 280, 166);
      ctx.lineTo(304, 166);
      ctx.quadraticCurveTo(318, 188, 310, 234);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Flame
      ctx.fillStyle = '#f59e2d';
      ctx.beginPath();
      ctx.ellipse(292, 206, 6, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ceramic opium jar (cóng sái) oozing thick black raw poppy resin
      ctx.fillStyle = '#3a2b22';
      ctx.beginPath();
      ctx.ellipse(408, 238, 24, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#120d0a';
      ctx.beginPath();
      ctx.arc(408, 222, 13, 0, Math.PI * 2);
      ctx.fill();

      // Long bamboo opium pipe (dọc tẩu trúc bịt ngà)
      ctx.save();
      ctx.translate(320, 198);
      ctx.rotate(-0.16);
      ctx.fillStyle = '#5e3b22';
      ctx.strokeStyle = '#1b110b';
      ctx.lineWidth = 2.1;
      ctx.fillRect(-210, -6, 410, 12);
      ctx.strokeRect(-210, -6, 410, 12);
      // Ivory endpieces & damper bowl (nõ tẩu)
      ctx.fillStyle = '#efe3c6';
      ctx.fillRect(-216, -7, 16, 14);
      ctx.strokeRect(-216, -7, 16, 14);
      ctx.fillStyle = '#7e2d1a';
      ctx.beginPath();
      ctx.arc(112, -12, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      drawCallout(ctx, w, 408, 222, 434, 114, 'Nhựa đen đặc', true);
      drawCallout(ctx, w, 292, 206, 196, 120, 'Bầu tẩu', false);
      break;
    }

    case 'clue-guoc-moc-ba-ba': {
      // [M12] Pair of waisted Vietnamese women's wooden clogs (guốc mộc sơn son quai nhung) + wet banana leaf shred
      drawHatchShadow(ctx, 315, 272, 190, 48, -0.05, 15, 0.23);

      // Upright clog
      ctx.fillStyle = 'rgba(136, 46, 30, 0.68)';
      ctx.strokeStyle = '#22150f';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(132, 244);
      ctx.quadraticCurveTo(212, 232, 308, 244);
      ctx.lineTo(302, 286);
      ctx.lineTo(258, 286);
      ctx.quadraticCurveTo(222, 258, 184, 286);
      ctx.lineTo(138, 286);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Black velvet strap with brass studs
      ctx.fillStyle = 'rgba(28, 24, 22, 0.88)';
      ctx.beginPath();
      ctx.moveTo(192, 242);
      ctx.quadraticCurveTo(226, 182, 264, 242);
      ctx.lineTo(246, 244);
      ctx.quadraticCurveTo(226, 204, 208, 244);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Second clog tilted on its side showing wet mud & veined banana-leaf shred wedged underneath!
      ctx.save();
      ctx.translate(426, 238);
      ctx.rotate(0.18);
      ctx.fillStyle = 'rgba(124, 44, 28, 0.65)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 92, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Torn green-brown veined banana leaf shred + wet garden clay
      ctx.fillStyle = 'rgba(84, 108, 46, 0.82)';
      ctx.strokeStyle = '#243014';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-24, 10);
      ctx.quadraticCurveTo(28, -8, 86, 18);
      ctx.lineTo(68, 42);
      ctx.quadraticCurveTo(18, 34, -24, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      drawCallout(ctx, w, 472, 262, 412, 342, 'Bùn và lá chuối', true);
      drawCallout(ctx, w, 228, 204, 214, 114, 'Quai nhung', false);
      break;
    }

    case 'clue-ao-lua-so-no-buong': {
      // [M13] Glazed stoneware rice jar (hũ gạo sành da lươn) with Original Debt Ledger sticking out + frayed silk hem
      drawHatchShadow(ctx, 215, 290, 105, 40, 0.08, 12, 0.22);
      drawHatchShadow(ctx, 435, 298, 110, 42, -0.06, 14, 0.25);

      // Torn marigold-vermilion Hà Đông silk robe hem (áo lụa hoa hiên rách gấu)
      ctx.fillStyle = 'rgba(208, 72, 36, 0.56)';
      ctx.strokeStyle = '#5e1d0e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(116, 126);
      ctx.lineTo(256, 114);
      ctx.lineTo(292, 276);
      // Frayed torn hem notch!
      ctx.lineTo(252, 286);
      ctx.lineTo(238, 262);
      ctx.lineTo(222, 292);
      ctx.lineTo(132, 284);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.clip();
      const silk = ctx.createLinearGradient(113, 200, 287, 170);
      for (const [stop, shade] of [
        [0, '#902f19'], [0.19, '#ef8a52'], [0.28, '#b34220'],
        [0.58, '#ec7541'], [0.72, '#ba421f'], [0.81, '#ff9b59'], [1, '#92301c'],
      ]) silk.addColorStop(stop, shade);
      ctx.fillStyle = silk;
      ctx.fillRect(114, 112, 180, 182);
      ctx.strokeStyle = 'rgba(255,221,162,.28)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      for (let x = 84; x < 270; x += 3) {
        ctx.moveTo(x, 114);
        ctx.quadraticCurveTo(x + 8, 197, x + 33, 297);
      }
      ctx.stroke();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = '#81301e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(130, 276);
      ctx.lineTo(223, 284);
      ctx.moveTo(252, 278);
      ctx.lineTo(290, 268);
      ctx.stroke();
      ctx.restore();

      // Loose frayed silk threads dangling from the tear
      ctx.strokeStyle = '#d9441e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(238, 262);
      ctx.quadraticCurveTo(246, 304, 232, 322);
      ctx.moveTo(245, 270);
      ctx.quadraticCurveTo(258, 306, 252, 326);
      ctx.stroke();

      // Bulged glazed stoneware rice jar (hũ gạo sành da lươn)
      const jarGrad = ctx.createRadialGradient(418, 228, 16, 432, 244, 96);
      jarGrad.addColorStop(0, '#8f653c');
      jarGrad.addColorStop(0.65, '#59391f');
      jarGrad.addColorStop(1, '#2d1b0e');
      ctx.fillStyle = jarGrad;
      ctx.strokeStyle = '#1c1109';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(376, 158);
      ctx.bezierCurveTo(334, 206, 342, 304, 386, 328);
      ctx.lineTo(478, 328);
      ctx.bezierCurveTo(522, 304, 530, 206, 488, 158);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.clip();
      const riceRng = makeRng('jar');
      for (let y = 177; y < 328; y += 5 + riceRng() * 6) {
        ctx.strokeStyle = riceRng() > 0.5 ? 'rgba(240,170,96,.24)' : 'rgba(34,15,3,.38)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(346, y);
        ctx.quadraticCurveTo(432, y + 25, 518, y - 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,227,161,.4)';
      ctx.beginPath();
      ctx.ellipse(383, 206, 6, 21, 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // White rice mound inside jar mouth
      ctx.fillStyle = '#f5eedc';
      ctx.beginPath();
      ctx.ellipse(432, 158, 56, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.clip();
      for (let i = 0; i < 85; i++) {
        ctx.fillStyle = i % 2 ? '#d6bd8e' : '#fff9e6';
        ctx.beginPath();
        ctx.ellipse(375 + riceRng() * 114, 143 + riceRng() * 31, 3, 1.1,
          riceRng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Black-lacquered stitched Cuốn Sổ Nợ Gốc protruding from the rice!
      ctx.save();
      ctx.translate(438, 134);
      ctx.rotate(0.22);
      ctx.fillStyle = '#1f1916';
      ctx.strokeStyle = '#d8aa52';
      ctx.lineWidth = 2.0;
      ctx.fillRect(-34, -46, 68, 76);
      ctx.strokeRect(-34, -46, 68, 76);
      // Red title strip & binding stitches
      ctx.fillStyle = '#a8291d';
      ctx.fillRect(-10, -36, 18, 52);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = '#dfbe83';
      ctx.beginPath();
      ctx.moveTo(-27, -40);
      ctx.lineTo(-27, 23);
      for (let y = -40; y <= 23; y += 15) {
        ctx.moveTo(-34, y - 1);
        ctx.lineTo(-27, y);
      }
      ctx.stroke();
      ctx.restore();

      drawCallout(ctx, w, 238, 276, 198, 346, 'Gấu lụa rách', true);
      drawCallout(ctx, w, 452, 112, 412, 72, 'Sổ dưới hũ gạo', true);
      break;
    }

    case 'clue-don-thuoc-lang-ky': {
      // [ĐC1] Unfolded diamond giấy bản herbal packet + benign roots & miniature brass scale
      drawHatchShadow(ctx, 310, 245, 175, 72, -0.04, 14, 0.18);

      // Diamond giấy bản wrapping sheet
      drawSheet(ctx, [[296, 86], [472, 218], [296, 338], [120, 218]], () => {
        drawCrease(ctx, 208, 143, 208, 281, 9);
        drawCrease(ctx, 384, 143, 384, 281, 9);
        drawCrease(ctx, 201, 152, 390, 152, 8);
        drawCrease(ctx, 201, 278, 390, 278, 8);
        drawCrease(ctx, 120, 218, 472, 218, 5);
      });

      // Benign herbal slices (thục địa đen, táo tàu đỏ, đỗ trọng)
      const herbs = [
        [274, 206, 20, 13, '#2b211b'],
        [314, 224, 18, 12, '#2b211b'],
        [292, 182, 15, 11, '#8c2d1e'],
        [334, 198, 14, 10, '#8c2d1e'],
        [258, 234, 22, 9, '#7a5c38'],
      ];
      const roots = makeRng('herbs');
      for (const [x, y, rx, ry, color] of herbs) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(0.3);
        ctx.fillStyle = color;
        ctx.strokeStyle = '#392418';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < 30; i++) {
          const a = Math.PI * i / 15;
          const r = 0.88 + roots() * 0.22;
          ctx.lineTo(Math.cos(a) * rx * r, Math.sin(a) * ry * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.clip();
        ctx.strokeStyle = 'rgba(255,212,143,.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const v = (roots() - 0.5) * ry * 1.5;
          ctx.moveTo(-rx, v);
          ctx.quadraticCurveTo(-rx * 0.4, v - 5, rx * roots(), v + 1);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Brass cân tiểu ly balance pan on right
      ctx.strokeStyle = '#8f6822';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(456, 124);
      ctx.lineTo(548, 112);
      ctx.moveTo(516, 116);
      ctx.lineTo(494, 192);
      ctx.moveTo(516, 116);
      ctx.lineTo(538, 192);
      ctx.stroke();
      const brass = ctx.createLinearGradient(492, 192, 540, 192);
      brass.addColorStop(0, '#845720');
      brass.addColorStop(0.36, '#ffe49a');
      brass.addColorStop(0.75, '#c28d34');
      brass.addColorStop(1, '#845720');
      ctx.fillStyle = brass;
      ctx.beginPath();
      ctx.arc(516, 192, 24, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      drawCallout(ctx, w, 304, 206, 214, 104, 'Thục địa và kỷ tử', false);
      drawCallout(ctx, w, 390, 249, 444, 336, 'Giấy gói thuốc', true);
      break;
    }

    case 'clue-dong-bac-tu-lang': {
      // [BẪY1] Double-bulb gourd wine bottle (bầu rượu hồ lô) + two embossed Indochina 20-Cent silver coins
      drawHatchShadow(ctx, 240, 294, 95, 34, 0, 12, 0.24);
      drawHatchShadow(ctx, 438, 282, 85, 28, 0.1, 10, 0.2);

      // Bottle gourd (bầu rượu hồ lô nút lá chuối)
      const gourdGrad = ctx.createRadialGradient(226, 218, 12, 238, 234, 86);
      gourdGrad.addColorStop(0, '#c8964e');
      gourdGrad.addColorStop(0.7, '#875927');
      gourdGrad.addColorStop(1, '#472b12');
      ctx.fillStyle = gourdGrad;
      ctx.strokeStyle = '#1f140b';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(226, 108);
      ctx.bezierCurveTo(194, 118, 196, 166, 216, 184);
      ctx.bezierCurveTo(164, 208, 168, 304, 238, 308);
      ctx.bezierCurveTo(308, 304, 312, 208, 260, 184);
      ctx.bezierCurveTo(280, 166, 282, 118, 250, 108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Red hemp waist cord & banana-leaf stopper
      ctx.strokeStyle = '#9e281b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(214, 184);
      ctx.lineTo(262, 184);
      ctx.stroke();
      ctx.fillStyle = '#586e32';
      ctx.fillRect(228, 86, 20, 22);
      ctx.strokeRect(228, 86, 20, 22);

      // Two gleaming silver Đông Dương 20-Cent coins
      for (const coin of [
        { x: 406, y: 248 },
        { x: 472, y: 272 },
      ]) {
        const cg = ctx.createRadialGradient(coin.x - 10, coin.y - 10, 3, coin.x, coin.y, 38);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.6, '#cfd5d8');
        cg.addColorStop(1, '#7c8488');
        ctx.fillStyle = cg;
        ctx.strokeStyle = '#25282a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(coin.x, coin.y, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(coin.x, coin.y, 29, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#33383b';
        ctx.font = '700 11px "Noto Serif", serif';
        ctx.textAlign = 'center';
        ctx.fillText('20 CENT', coin.x, coin.y + 4);
      }

      drawCallout(ctx, w, 438, 252, 412, 122, 'Hai hào bạc', true);
      drawCallout(ctx, w, 240, 238, 326, 346, 'Bầu rượu', false);
      break;
    }

    case 'clue-dau-chan-doi-tao':
    default: {
      // [BẪY2] Muddy male bootprints pressed into wet grass stopping OUTSIDE the banana-garden brick wall
      // Brick garden wall base across top
      ctx.fillStyle = 'rgba(108, 48, 32, 0.58)';
      ctx.strokeStyle = '#24150f';
      ctx.lineWidth = 2.2;
      ctx.fillRect(96, 82, 448, 62);
      ctx.strokeRect(96, 82, 448, 62);
      for (let x = 152; x < 540; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 82);
        ctx.lineTo(x, 144);
        ctx.stroke();
      }

      // Two recessed muddy male boot-sole tread imprints (distinct sole + heel cleat!)
      const boots = [
        { x: 244, y: 242, rot: -0.24 },
        { x: 392, y: 266, rot: 0.16 },
      ];
      for (const b of boots) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = 'rgba(54, 40, 28, 0.72)';
        ctx.strokeStyle = '#1e1610';
        ctx.lineWidth = 2.2;
        // Forefoot sole
        ctx.beginPath();
        ctx.ellipse(0, -28, 32, 46, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Separate heel block
        ctx.beginPath();
        ctx.roundRect(-25, 26, 50, 34, 10);
        ctx.fill();
        ctx.stroke();
        // Hobnail mud dimples
        ctx.fillStyle = '#1b130d';
        for (let ny = -54; ny <= -4; ny += 16) {
          ctx.beginPath();
          ctx.arc(-14, ny, 2.5, 0, Math.PI * 2);
          ctx.arc(14, ny, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Bent wet grass blades along wall
      ctx.strokeStyle = '#384a22';
      ctx.lineWidth = 1.8;
      for (let gx = 126; gx <= 512; gx += 26) {
        ctx.beginPath();
        ctx.moveTo(gx, 164);
        ctx.quadraticCurveTo(gx + 10, 146, gx + 22, 152);
        ctx.stroke();
      }

      drawCallout(ctx, w, 320, 144, 344, 186, 'Dấu chân ngoài tường', true);
      drawCallout(ctx, w, 392, 272, 348, 348, 'Cỏ ướt', false);
      break;
    }

    case 'clue-goi-ba-lao-hac': {
      // [BẪY3] Folded giấy bản dog-bait parcel tied with dried banana fiber + spilled grey arsenic powder
      drawHatchShadow(ctx, 315, 268, 155, 48, -0.05, 14, 0.25);
      drawSheet(ctx, [[220, 148], [352, 128], [392, 246], [254, 268]], () => {
        drawCrease(ctx, 220, 148, 392, 246, 12);
        drawCrease(ctx, 254, 268, 352, 128, 13);
        ctx.fillStyle = 'rgba(98,65,31,.13)';
        ctx.beginPath();
        ctx.moveTo(220, 148);
        ctx.lineTo(316, 206);
        ctx.lineTo(352, 128);
        ctx.fill();
      });
      // Layer the two strands so that the upper one casts a shadow.
      for (const [x, y, x2, y2] of [[238, 208, 372, 186], [288, 138, 324, 256]]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(y2 - y, x2 - x));
        const len = Math.hypot(x2 - x, y2 - y);
        ctx.fillStyle = 'rgba(73,40,13,.25)';
        ctx.fillRect(0, 1, len, 4);
        ctx.fillStyle = '#6b4c2a';
        ctx.fillRect(0, -2.2, len, 4.4);
        ctx.strokeStyle = '#d7af6a';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let i = 0; i < len - 4; i += 5) {
          ctx.moveTo(i, 1.5);
          ctx.quadraticCurveTo(i + 1, -1.5, i + 4, -1.8);
        }
        ctx.stroke();
        ctx.restore();
      }
      const powder = ctx.createRadialGradient(415, 247, 2, 422, 254, 37);
      powder.addColorStop(0, '#fff9e9');
      powder.addColorStop(0.55, '#d3cec1');
      powder.addColorStop(1, '#969184');
      ctx.fillStyle = powder;
      ctx.beginPath();
      ctx.ellipse(422, 254, 46, 20, 0.14, 0, Math.PI * 2);
      ctx.fill();
      const grains = makeRng('granules');
      for (let i = 0; i < 145; i++) {
        const a = grains() * Math.PI * 2;
        const r = Math.sqrt(grains()) * 1.13;
        const size = 0.6 + grains() * 1.7;
        ctx.fillStyle = i % 3 ? 'rgba(255,253,236,.82)' : 'rgba(90,82,70,.38)';
        ctx.fillRect(422 + Math.cos(a) * 46 * r, 254 + Math.sin(a) * 20 * r, size, size);
      }
      drawCallout(ctx, w, 305, 196, 254, 108, 'Gói giấy bản', true);
      drawCallout(ctx, w, 422, 254, 412, 342, 'Bột trắng', false);
      break;
    }

    case 'clue-sach-duoc-ong-giao': {
      // [BẪY4] Open Hán-Nôm herbal volume (Đoạn Trường Thảo) + torn land redemption petition
      drawHatchShadow(ctx, 316, 266, 175, 54, 0.02, 15, 0.24);
      // Open stitched volume, with the vine already described in the dossier.
      drawSheet(ctx, [
        [144, 132], [202, 128], [256, 135], [309, 128], [368, 132],
        [368, 286], [308, 282], [256, 290], [202, 282], [144, 286],
      ], ink => {
        const spine = ctx.createLinearGradient(232, 0, 280, 0);
        spine.addColorStop(0, 'rgba(96,52,26,0)');
        spine.addColorStop(0.49, 'rgba(76,44,21,.52)');
        spine.addColorStop(0.55, 'rgba(87,54,24,.25)');
        spine.addColorStop(1, 'rgba(96,52,26,0)');
        ctx.fillStyle = spine;
        ctx.fillRect(232, 130, 48, 160);
        ctx.strokeStyle = '#866747';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(153, 144, 92, 128);
        ctx.strokeRect(267, 144, 92, 128);
        ctx.strokeStyle = '#473222';
        for (const x of [162, 178, 234, 276, 291, 306, 321, 336, 351]) {
          ctx.beginPath();
          for (let y = 150; y < 265; y += 12) {
            for (let j = 0; j < 4; j++) {
              const px = x - 5 + ink() * 5, py = y + ink() * 7;
              ctx.moveTo(px, py);
              ctx.quadraticCurveTo(px + 3, py + ink() * 3, px + 4 + ink() * 3, py - 1);
              ctx.moveTo(px + 3, py - 2);
              ctx.lineTo(px + ink() * 5, py + 2);
            }
          }
          ctx.lineWidth = 0.75 + ink() * 0.4;
          ctx.stroke();
        }
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(196, 260);
        ctx.bezierCurveTo(226, 224, 187, 215, 215, 155);
        ctx.stroke();
        for (const [x, y] of [[205, 238], [204, 208], [207, 178]]) {
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(side, 1);
            ctx.fillStyle = '#76704a';
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(1, -13, 18, -18);
            ctx.quadraticCurveTo(16, -2, 0, 0);
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = '#e4cd97';
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(1, -1);
            ctx.lineTo(14, -14);
            ctx.stroke();
            ctx.restore();
          }
        }
      }, { pages: 3 });
      ctx.strokeStyle = '#b4341c';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(208, 198, 22, 0, Math.PI * 2);
      ctx.stroke();
      // Torn land deed on right
      drawSheet(ctx, [[398, 156], [494, 148], [486, 272], [436, 252], [404, 278]], ink => {
        drawCrease(ctx, 400, 222, 493, 212, 7);
        ctx.translate(408, 173);
        ctx.rotate(-0.078);
        drawInkRows(ctx, ink, 13, 0, 48, 1, 10);
        drawInkRows(ctx, ink, 0, 14, 71, 8, 10);
      }, { torn: true });
      drawCallout(ctx, w, 208, 198, 222, 108, 'Trang lá ngón', true);
      drawCallout(ctx, w, 446, 214, 424, 342, 'Mảnh đơn chuộc vườn', false);
      break;
    }

    case 'clue-vet-keo-ben-do': {
      // [BẪY5] Cracked wooden ferry oar smeared with dark reddish mangrove caulking pitch + stone dock grooves
      drawHatchShadow(ctx, 320, 274, 185, 48, -0.08, 14, 0.25);
      // Stone dock drag grooves
      ctx.strokeStyle = 'rgba(58, 52, 46, 0.65)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(138, 286);
      ctx.lineTo(484, 252);
      ctx.moveTo(156, 312);
      ctx.lineTo(498, 278);
      ctx.stroke();
      // Diagonal wooden oar blade
      ctx.save();
      ctx.translate(310, 198);
      ctx.rotate(-0.28);
      ctx.fillStyle = '#7b5332';
      ctx.strokeStyle = '#1f160f';
      ctx.lineWidth = 2.2;
      ctx.fillRect(-165, -7, 150, 14);
      ctx.strokeRect(-165, -7, 150, 14);
      ctx.beginPath();
      ctx.moveTo(-15, -10);
      ctx.lineTo(156, -24);
      ctx.lineTo(164, 24);
      ctx.lineTo(-15, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Reddish-brown caulking pitch smear on blade
      ctx.fillStyle = 'rgba(116, 36, 20, 0.82)';
      ctx.beginPath();
      ctx.ellipse(92, 2, 44, 15, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawCallout(ctx, w, 392, 174, 384, 108, 'Vệt đỏ trên mái chèo', true);
      drawCallout(ctx, w, 286, 276, 282, 344, 'Hai rãnh song song', false);
      break;
    }

    case 'clue-vo-dao-hau-cung': {
      // [BẪY6] Empty red-lacquer ceremonial knife rack with dust outline of missing Dao Bầu + altered ledger
      drawHatchShadow(ctx, 320, 278, 178, 46, 0, 14, 0.24);
      ctx.fillStyle = '#6c2218';
      ctx.strokeStyle = '#1e1310';
      ctx.lineWidth = 2.2;
      ctx.fillRect(142, 224, 232, 26);
      ctx.strokeRect(142, 224, 232, 26);
      ctx.fillRect(168, 156, 18, 70);
      ctx.strokeRect(168, 156, 18, 70);
      ctx.fillRect(328, 156, 18, 70);
      ctx.strokeRect(328, 156, 18, 70);
      ctx.fillStyle = '#aa5333';
      ctx.fillRect(144, 226, 228, 3);
      ctx.fillRect(171, 158, 3, 65);
      ctx.fillRect(331, 158, 3, 65);
      ctx.fillStyle = '#41140f';
      ctx.fillRect(144, 243, 228, 5);
      ctx.fillRect(182, 158, 3, 65);
      ctx.fillRect(342, 158, 3, 65);
      // Dashed ghost silhouette of missing Dao Bầu on rack
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = '#9c3222';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(150, 174);
      ctx.quadraticCurveTo(262, 148, 358, 176);
      ctx.quadraticCurveTo(278, 204, 198, 188);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      // Altered temple incense ledger on right
      drawSheet(ctx, [[408, 154], [504, 154], [504, 276], [408, 276]], ink => {
        ctx.fillStyle = '#63452b';
        ctx.fillRect(408, 154, 9, 122);
        ctx.fillStyle = '#f3dc97';
        for (let y = 164; y < 274; y += 19) ctx.fillRect(408, y, 7, 1.8);
        ctx.fillStyle = 'rgba(142,47,25,.44)';
        for (let y = 171; y < 274; y += 12) ctx.fillRect(418, y, 82, 0.8);
        ctx.fillRect(476, 157, 1, 116);
        drawInkRows(ctx, ink, 421, 168, 51, 9, 12);
        drawInkRows(ctx, ink, 481, 168, 13, 9, 12);
        // Roughened fibres interrupt the fourth line, without revealing its text.
        ctx.fillStyle = '#f8edce';
        ctx.fillRect(424, 199, 44, 8);
        for (let i = 0; i < 63; i++) {
          ctx.fillStyle = i % 3 ? '#fff8dd' : 'rgba(161,124,77,.39)';
          ctx.fillRect(421 + ink() * 43, 198 + ink() * 9, 2 + ink() * 6, 0.9);
        }
      }, { pages: 3 });
      drawCallout(ctx, w, 256, 174, 252, 108, 'Chỗ trống trên giá', true);
      drawCallout(ctx, w, 454, 203, 424, 344, 'Dòng chữ bị cạo', false);
      break;
    }
  }

  ctx.restore();
}

const PLATE_LABELS = {
  'clue-vet-dao-nguc': ['TIÊU BẢN M1 · NHÁT DAO BẦU', 'Khu IV — Nhà Ngang Cuối Vườn Chuối'],
  'clue-vet-mau-ao-chi': ['TIÊU BẢN M2 · VỆT MÁU & RƯỢU MÊ', 'Khu IV — Nhà Ngang Cuối Vườn Chuối'],
  'clue-sac-mat-tu-thi': ['TIÊU BẢN M3 · MÔI & MÓNG TÍM NGẮT', 'Khu IV — Nhà Ngang Cuối Vườn Chuối'],
  'clue-de-giay-kho': ['TIÊU BẢN M4 · ĐẾ GIÀY VẢI KHÔ', 'Khu IV — Nhà Ngang Cuối Vườn Chuối'],
  'clue-vet-hoen-tu-thi': ['TIÊU BẢN M5 · VẾT HOEN TỬ THI', 'Khu IV — Nhà Ngang Cuối Vườn Chuối'],
  'clue-tu-the-co-cung': ['TIÊU BẢN M6 · CO CỨNG & VỆT KÉO LÊ', 'Khu IV — Nhà Ngang Cuối Vườn Chuối'],
  'clue-dan-cho-ba-kien': ['TIÊU BẢN M7 · ĐÀN CHÓ KHÔNG SỦA', 'Khu IV — Vườn Chuối & Chuồng Chó'],
  'clue-ba-la-ngon-bep': ['TIÊU BẢN M8 · BÃ LÁ NGÓN & CHÌA ĐỒNG', 'Khu IV — Hàng Rào Bếp Sau Bá Kiến'],
  'clue-chi-to-hoa-hien': ['TIÊU BẢN M9 · SỢI CHỈ CHÂN PHẢN GỖ', 'Khu IV — Nhà Ngang Cuối Vườn Chuối'],
  'clue-khay-thuoc-phien': ['TIÊU BẢN M10 · TẨU & SÁI THUỐC PHIỆN', 'Khu IV — Gian Chính Nhà Bá Kiến'],
  'clue-guoc-moc-ba-ba': ['TIÊU BẢN M12 · ĐÔI GUỐC KẸT LÁ CHUỐI', 'Khu IV — Tả Vu Buồng Bà Ba'],
  'clue-ao-lua-so-no-buong': ['TIÊU BẢN M13 · ÁO LỤA & HŨ GẠO SỔ NỢ', 'Khu IV — Tả Vu Buồng Bà Ba'],
  'clue-don-thuoc-lang-ky': ['ĐỐI CHỨNG ĐC1 · THANG THUỐC BỔ THẬN', 'Khu VI — Hiệu Thuốc Phố Chợ'],
  'clue-dong-bac-tu-lang': ['BẪY NGHI PHẠM 1 · BẦU RƯỢU & HÀO BẠC', 'Khu X — Miếu Thổ Thần Cổ'],
  'clue-dau-chan-doi-tao': ['BẪY NGHI PHẠM 2 · DẤU GIÀY NGOÀI RÀO', 'Khu IV — Ngoài Tường Vườn Chuối'],
  'clue-goi-ba-lao-hac': ['BẪY NGHI PHẠM 3 · GÓI BẢ CHÓ THẠCH TÍN', 'Khu IX — Chõng Tre Nhà Lão Hạc'],
  'clue-sach-duoc-ong-giao': ['BẪY NGHI PHẠM 4 · SÁCH ĐỘC THẢO & ĐƠN RÁCH', 'Khu VIII — Án Thư Nhà Ông Giáo'],
  'clue-vet-keo-ben-do': ['BẪY NGHI PHẠM 5 · VỆT KÉO HÒM & MÁI CHÈO', 'Khu I — Bến Đò Sông Châu Giang'],
  'clue-vo-dao-hau-cung': ['BẪY NGHI PHẠM 6 · GIÁ TRỐNG MẤT DAO BẦU', 'Khu V — Hậu Cung Đại Đình'],
};

export function drawWallSketch(ctx, clueId, x, y, width, height) {
  const photo = getLoadedCluePhoto(clueId, false);
  ctx.save();
  ctx.translate(x, y);
  if (photo) {
    drawCoverPhotoInFrame(ctx, photo, 0, 0, width, height, {
      mattePx: 0,
      showCorners: false,
      vignetteAlpha: 0.28,
      warmTintAlpha: 0.06,
    });
  } else {
    preloadCluePhoto(clueId, false);
    drawSpecimenArtwork(ctx, width, height, clueId, false, makeRng(clueId));
  }
  ctx.restore();
}

export function renderForensicSpecimenCanvas(
  clueId,
  { washedSilk = false, highRes = false, canvas = null, unmarked = false } = {}
) {
  const w = highRes ? 640 : 360;
  const h = highRes ? 400 : 230;
  const cvs =
    canvas ||
    (typeof document !== 'undefined' ? document.createElement('canvas') : null);
  if (!cvs) return null;
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d');
  if (!ctx) return cvs;

  const effectiveWashed = normalizeWashedSilk(clueId, washedSilk);
  const photo = getLoadedCluePhoto(clueId, effectiveWashed);
  if (!photo) {
    preloadCluePhoto(clueId, effectiveWashed);
  }

  const rng = makeRng(`${clueId}:${effectiveWashed ? 'washed' : 'raw'}`);
  const meta = PLATE_LABELS[clueId] || [`TIÊU BẢN · ${clueId.toUpperCase()}`, 'Làng Vũ Đại 1941'];
  const codeTitle = photo ? 'ẢNH VẬT CHỨNG' : 'KÝ HỌA';
  drawGiayDoPaperBase(ctx, w, h, rng, codeTitle, meta[1]);
  if (unmarked) unmarkedPlates.add(ctx);
  try {
    if (photo) {
      if (w >= 460) {
        const fx = unmarked ? 54 : 58;
        const fy = 58;
        const fw = w - fx * 2;
        const fh = unmarked ? h - 88 : h - 106;
        drawCoverPhotoInFrame(ctx, photo, fx, fy, fw, fh, {
          mattePx: 4,
          showCorners: true,
          vignetteAlpha: 0.3,
          warmTintAlpha: 0.05,
        });
        drawPhotoCalloutStrip(ctx, w, h, clueId, effectiveWashed);
      } else {
        const fx = 24;
        const fy = 35;
        const fw = w - fx * 2;
        const fh = h - 54;
        drawCoverPhotoInFrame(ctx, photo, fx, fy, fw, fh, {
          mattePx: 2.5,
          showCorners: true,
          vignetteAlpha: 0.24,
          warmTintAlpha: 0.04,
        });
      }
    } else {
      drawSpecimenArtwork(ctx, w, h, clueId, effectiveWashed, rng);
    }
  } finally {
    unmarkedPlates.delete(ctx);
    ctx.restore(); // Pop only the paper clip owned by this canvas.
  }
  return cvs;
}

export function getForensicPlateDataUrl(
  clueId,
  { washedSilk = false, highRes = false, unmarked = false, onLoaded = null } = {}
) {
  const effectiveWashed = normalizeWashedSilk(clueId, washedSilk);
  const cacheKey = `${clueId}|${effectiveWashed ? 1 : 0}|${highRes ? 'hi' : 'lo'}|${Boolean(unmarked)}`;
  const photo = getLoadedCluePhoto(clueId, effectiveWashed);
  if (!photo) {
    preloadCluePhoto(clueId, effectiveWashed, onLoaded);
  }
  const hit = _plateUrlCache.get(cacheKey);
  if (hit) return hit;

  const cvs = renderForensicSpecimenCanvas(clueId, {
    washedSilk: effectiveWashed,
    highRes,
    unmarked,
  });
  if (!cvs || typeof cvs.toDataURL !== 'function') return '';
  const dataUrl = cvs.toDataURL('image/png');
  _plateUrlCache.set(cacheKey, dataUrl);
  return dataUrl;
}

const _portraitCache = new Map();

/**
 * Generates an expressive 1938 Đông Dương charcoal-on-giấy-dó bust portrait (`220x240`)
 * for each of the 9 Suspects pinned across the top of the Lò Gạch Cũ Crime Wall.
 */
export function getSuspectPortraitDataUrl(suspectId) {
  const cleanId = String(suspectId || '').replace(/^eco:/, '');
  if (_portraitCache.has(cleanId)) return _portraitCache.get(cleanId);
  if (typeof document === 'undefined') return '';

  const w = 220;
  const h = 240;
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d');
  if (!ctx) return '';

  // Trigger preload & render real in-game 3D suspect mugshot mounted on archival Giấy Dó frame when loaded
  const photoUrl = SUSPECT_PORTRAIT_PATHS[cleanId];
  const cachedPhoto = photoUrl ? _suspectPhotoCache.get(photoUrl) : null;
  if (cachedPhoto && cachedPhoto.status === 'loaded' && cachedPhoto.img && cachedPhoto.img.naturalWidth > 0) {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 16, w * 0.5, h * 0.5, w * 0.72);
    bg.addColorStop(0, '#ebe0c6');
    bg.addColorStop(0.75, '#d7c49e');
    bg.addColorStop(1, '#b89f74');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    drawCoverPhotoInFrame(ctx, cachedPhoto.img, 8, 8, w - 16, h - 16, {
      mattePx: 4,
      showCorners: true,
      vignetteAlpha: 0.24,
      warmTintAlpha: 0.05,
    });

    ctx.strokeStyle = 'rgba(54, 38, 24, 0.58)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    const url = cvs.toDataURL('image/jpeg', 0.9);
    _portraitCache.set(cleanId, url);
    return url;
  }
  if (AVAILABLE_SUSPECT_PORTRAIT_KEYS.has(cleanId)) {
    preloadSuspectPortrait(cleanId);
  }

  const rng = makeRng(`portrait:${cleanId}`);

  // Aged giấy dó base + soot edge vignette
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 16, w * 0.5, h * 0.5, w * 0.72);
  bg.addColorStop(0, '#ebe0c6');
  bg.addColorStop(0.75, '#d7c49e');
  bg.addColorStop(1, '#b89f74');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper fibers
  for (let i = 0; i < 48; i++) {
    ctx.strokeStyle = `rgba(92, 68, 42, ${(0.06 + rng() * 0.08).toFixed(3)})`;
    ctx.lineWidth = 0.8;
    const fx = rng() * w;
    const fy = rng() * h;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + (rng() - 0.5) * 18, fy + (rng() - 0.5) * 10);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(54, 38, 24, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(7, 7, w - 14, h - 14);

  const cx = w * 0.5;
  const charcoal = '#1f1813';
  const skinShade = '#d9c4a3';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Charcoal halo smudge behind head
  const sm = ctx.createRadialGradient(cx, 108, 12, cx, 114, 78);
  sm.addColorStop(0, 'rgba(38, 28, 20, 0.22)');
  sm.addColorStop(1, 'rgba(38, 28, 20, 0)');
  ctx.fillStyle = sm;
  ctx.beginPath();
  ctx.arc(cx, 112, 78, 0, Math.PI * 2);
  ctx.fill();

  // Shoulders / Tunic (áo dài / áo nâu / áo lụa)
  let robeColor = '#4a3828';
  if (cleanId === 'npc-ba-ba') robeColor = '#b84324'; // Hoa hiên marigold-vermilion silk!
  else if (cleanId === 'npc-doi-tao') robeColor = '#2b2826';
  else if (cleanId === 'npc-ong-giao' || cleanId === 'npc-lang-ky') robeColor = '#2f353b';
  else if (cleanId === 'npc-ong-tu-dinh' || cleanId === 'npc-tu-lang') robeColor = '#5a3620';
  else if (cleanId === 'npc-ba-hang-nuoc') robeColor = '#634832';

  ctx.fillStyle = robeColor;
  ctx.strokeStyle = charcoal;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(34, 228);
  ctx.quadraticCurveTo(44, 168, cx - 18, 158);
  ctx.lineTo(cx + 18, 158);
  ctx.quadraticCurveTo(w - 44, 168, w - 34, 228);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Traditional diagonal Vietnamese collar line (vạt áo ngũ thân / áo bà ba)
  ctx.beginPath();
  ctx.moveTo(cx - 12, 160);
  ctx.lineTo(cx + 26, 202);
  ctx.lineTo(cx + 24, 226);
  ctx.stroke();

  // Neck & Head contour
  ctx.fillStyle = skinShade;
  ctx.fillRect(cx - 13, 140, 26, 24);
  ctx.beginPath();
  if (cleanId === 'npc-lao-hac' || cleanId === 'npc-tu-lang') {
    // Gaunt, hollow-cheeked elderly face
    ctx.moveTo(cx - 30, 86);
    ctx.quadraticCurveTo(cx - 32, 126, cx - 18, 146);
    ctx.quadraticCurveTo(cx, 158, cx + 18, 146);
    ctx.quadraticCurveTo(cx + 32, 126, cx + 30, 86);
    ctx.quadraticCurveTo(cx, 62, cx - 30, 86);
  } else if (cleanId === 'npc-ba-ba') {
    // Graceful oval young face
    ctx.ellipse(cx, 108, 29, 38, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(cx, 108, 32, 39, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  // Headgear & Hair specific to each character
  ctx.fillStyle = '#1b1613';
  if (cleanId === 'npc-ba-ba') {
    // Khăn nhung vấn tóc + trâm vàng
    ctx.beginPath();
    ctx.arc(cx, 96, 34, Math.PI * 1.06, Math.PI * 1.94);
    ctx.lineTo(cx + 30, 104);
    ctx.quadraticCurveTo(cx, 82, cx - 30, 104);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gold hairpin
    ctx.strokeStyle = '#d4a13e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 18, 72);
    ctx.lineTo(cx + 42, 60);
    ctx.stroke();
    ctx.strokeStyle = charcoal;
    ctx.lineWidth = 2.2;
  } else if (cleanId === 'npc-ba-hang-nuoc') {
    // Khăn mỏ quạ Bắc Bộ
    ctx.beginPath();
    ctx.moveTo(cx, 64);
    ctx.lineTo(cx - 36, 98);
    ctx.lineTo(cx - 30, 114);
    ctx.quadraticCurveTo(cx, 82, cx + 30, 114);
    ctx.lineTo(cx + 36, 98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (cleanId === 'npc-lao-lai-do') {
    // Nón lá cũ sờn vành
    ctx.fillStyle = '#9c7c4c';
    ctx.beginPath();
    ctx.moveTo(cx, 44);
    ctx.lineTo(cx - 64, 96);
    ctx.quadraticCurveTo(cx, 84, cx + 64, 96);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (
    cleanId === 'npc-doi-tao' ||
    cleanId === 'npc-ong-giao' ||
    cleanId === 'npc-lang-ky' ||
    cleanId === 'npc-ong-tu-dinh' ||
    cleanId === 'npc-tu-lang'
  ) {
    // Khăn xếp chữ nhân truyền thống
    ctx.fillStyle = cleanId === 'npc-ong-tu-dinh' ? '#4a2518' : '#1b1715';
    ctx.beginPath();
    ctx.moveTo(cx - 34, 92);
    ctx.lineTo(cx - 31, 68);
    ctx.quadraticCurveTo(cx, 58, cx + 31, 68);
    ctx.lineTo(cx + 34, 92);
    ctx.quadraticCurveTo(cx, 80, cx - 34, 92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (cleanId === 'npc-lao-hac') {
    // Tóc bạc búi củ hành lưa thưa
    ctx.strokeStyle = '#5c5349';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, 96, 31, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.strokeStyle = charcoal;
  }

  // Eyes, Brows & Character Expressions
  ctx.strokeStyle = charcoal;
  ctx.lineWidth = 2.0;
  if (cleanId === 'npc-ba-ba') {
    // Sharp arched brows, sideways calculating gaze & vermilion lips
    ctx.beginPath();
    ctx.moveTo(cx - 20, 98);
    ctx.quadraticCurveTo(cx - 12, 92, -4 + cx, 97);
    ctx.moveTo(cx + 4, 97);
    ctx.quadraticCurveTo(cx + 12, 92, cx + 20, 98);
    ctx.stroke();
    ctx.fillStyle = charcoal;
    ctx.beginPath();
    ctx.arc(cx - 11, 105, 2.4, 0, Math.PI * 2);
    ctx.arc(cx + 13, 105, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a82c1c';
    ctx.beginPath();
    ctx.ellipse(cx, 131, 6.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Folding silk fan held near chin
    ctx.fillStyle = '#e8d4b0';
    ctx.beginPath();
    ctx.moveTo(cx + 18, 212);
    ctx.lineTo(cx - 8, 174);
    ctx.quadraticCurveTo(cx + 22, 160, cx + 48, 178);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Brows & Eyes
    const angry = cleanId === 'npc-doi-tao';
    const sad = cleanId === 'npc-lao-hac';
    ctx.beginPath();
    ctx.moveTo(cx - 21, sad ? 101 : angry ? 95 : 98);
    ctx.lineTo(cx - 6, sad ? 96 : angry ? 101 : 98);
    ctx.moveTo(cx + 6, sad ? 96 : angry ? 101 : 98);
    ctx.lineTo(cx + 21, sad ? 101 : angry ? 95 : 98);
    ctx.stroke();

    ctx.fillStyle = charcoal;
    ctx.beginPath();
    ctx.arc(cx - 13, 106, 2.5, 0, Math.PI * 2);
    ctx.arc(cx + 13, 106, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Round brass spectacles for Ông Giáo & Thầy Lang Ký
    if (cleanId === 'npc-ong-giao' || cleanId === 'npc-lang-ky') {
      ctx.strokeStyle = '#705224';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx - 13, 106, 8.5, 0, Math.PI * 2);
      ctx.moveTo(cx - 4.5, 106);
      ctx.lineTo(cx + 4.5, 106);
      ctx.moveTo(cx + 21.5, 106);
      ctx.arc(cx + 13, 106, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = charcoal;
    }

    // Nose & Mouth / Facial hair
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx, 106);
    ctx.lineTo(cx - 3, 120);
    ctx.lineTo(cx + 3, 121);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - 9, 132);
    ctx.quadraticCurveTo(cx, sad ? 128 : 134, cx + 9, 132);
    ctx.stroke();

    // Mustache / Goatee
    if (cleanId === 'npc-doi-tao') {
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(cx - 18, 131);
      ctx.quadraticCurveTo(cx, 124, cx + 18, 131);
      ctx.stroke();
    } else if (
      cleanId === 'npc-tu-lang' ||
      cleanId === 'npc-lang-ky' ||
      cleanId === 'npc-lao-hac' ||
      cleanId === 'npc-lao-lai-do' ||
      cleanId === 'npc-ong-tu-dinh'
    ) {
      ctx.strokeStyle = cleanId === 'npc-lao-hac' || cleanId === 'npc-ong-tu-dinh' ? '#6a6258' : charcoal;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx - 6, 144);
      ctx.quadraticCurveTo(cx, 166, cx + 2, 172);
      ctx.moveTo(cx + 5, 144);
      ctx.quadraticCurveTo(cx + 1, 164, cx - 2, 170);
      ctx.stroke();
    }

    // Deep forehead & cheek wrinkles for Lão Hạc
    if (cleanId === 'npc-lao-hac') {
      ctx.strokeStyle = 'rgba(48, 36, 26, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx - 16, 84);
      ctx.lineTo(cx + 16, 84);
      ctx.moveTo(cx - 14, 89);
      ctx.lineTo(cx + 14, 89);
      ctx.moveTo(cx - 22, 116);
      ctx.lineTo(cx - 16, 134);
      ctx.moveTo(cx + 22, 116);
      ctx.lineTo(cx + 16, 134);
      ctx.stroke();
    }
  }

  const url = cvs.toDataURL('image/png');
  _portraitCache.set(cleanId, url);
  return url;
}
