// =============================================================================
// VŨ ĐẠI KỲ ÁN: ĐÊM CANH TƯ (1938–1941 INDOCHINA FORENSIC SPECIMEN PLATES)
// Museum-grade procedural Canvas 2D renderer on handmade Giấy Dó paper with
// charcoal shading, cross-hatched sepia ink, natural pigments & brush callouts.
// Cached per (clueId | washedSilk | highRes) -> <4ms one-time CPU render, +0 GPU shaders.
// =============================================================================

const _plateUrlCache = new Map();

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

  // 4. Fold crease lines & 1938 double sepia border
  ctx.strokeStyle = 'rgba(84, 58, 32, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, pad);
  ctx.lineTo(w * 0.5 + 1.5, h - pad);
  ctx.stroke();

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
  ctx.font = `700 ${fsSmall}px "Noto Serif", Georgia, serif`;
  ctx.fillText(codeLabel, inset + (w > 500 ? 10 : 6), inset + (w > 500 ? 19 : 12));

  if (w > 500 && zoneShort) {
    ctx.fillStyle = 'rgba(66, 46, 28, 0.84)';
    ctx.font = 'italic 600 11.2px "Noto Serif", Georgia, serif';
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
  ctx.font = `700 ${w > 500 ? 9.5 : 6.2}px "Noto Serif", Georgia, serif`;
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

function drawCallout(ctx, w, ax, ay, lx, ly, text, isCrimson = false) {
  if (w < 460) return; // Keep pinned wall thumbnails bold & uncluttered; full callouts shine on close-up plate!
  ctx.save();
  const col = isCrimson ? '#7e1e14' : '#261910';
  ctx.font = 'italic 600 12.5px "Noto Serif", Georgia, serif';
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
// 15 BESPOKE 1938 CHARCOAL & NATURAL-PIGMENT FORENSIC ILLUSTRATIONS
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

      drawCallout(ctx, w, 355, 178, 425, 132, 'Dao bầu lưỡi cong cắm sâu sau khi tắt thở', false);
      drawCallout(ctx, w, 252, 276, 205, 214, 'Mép áo khô — tuyệt nhiên không tia máu bắn', true);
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

      drawCallout(ctx, w, 218, 214, 230, 92, 'Vệt máu quệt ngang từ sống dao chùi vào áo', true);
      drawCallout(ctx, w, 486, 314, 404, 355, 'Chén rượu cặn hạt Cà độc dược gây mê', false);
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

      drawCallout(ctx, w, 238, 84, 336, 76, 'Mười đầu móng tay tím bầm sắc chàm', true);
      drawCallout(ctx, w, 482, 224, 410, 294, 'Vành môi tím ngắt — ngạt thở do độc thần kinh', true);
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

      drawCallout(ctx, w, 275, 220, 198, 122, 'Đế chỉ gai trắng khô cong, không dính bùn ướt', false);
      drawCallout(ctx, w, 495, 118, 420, 326, 'Đã bước vào Nhà Ngang trước mưa cuối Canh Ba', true);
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

      drawCallout(ctx, w, 392, 176, 444, 108, 'Vết hoen tím đóng cứng ở lưng (ấn không trắng)', true);
      drawCallout(ctx, w, 258, 272, 196, 344, 'Chết nằm ngửa trên phản > 6h trước khi bị lật úp', false);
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

      drawCallout(ctx, w, 462, 162, 412, 102, 'Khớp khuỷu & cổ tay co cứng toàn phần (Rigor Mortis)', true);
      drawCallout(ctx, w, 344, 274, 284, 346, 'Hai vệt gót chân kéo lê xác từ phản gỗ ra nền đất', false);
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

      drawCallout(ctx, w, 456, 186, 472, 114, 'Mõm ngậm im phăng phắc — không hề trúng bả', true);
      drawCallout(ctx, w, 312, 224, 246, 342, 'Hung thủ ra vào Nhà Ngang là người nhà họ Bá', false);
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

      drawCallout(ctx, w, 258, 206, 214, 112, 'Bã lá ngón rừng nấu chung bã thuốc bắc', true);
      drawCallout(ctx, w, 456, 238, 412, 336, 'Chìa khóa đồng thau rương tư trang Bà Ba', false);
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
        drawCallout(ctx, w, 318, 208, 332, 108, 'Máu khô đóng cục che khuất màu chỉ thật', true);
        drawCallout(ctx, w, 426, 258, 434, 344, 'Nhấn "Nhỏ rượu trắng" để gột sạch lớp máu đen', false);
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

        drawCallout(ctx, w, 344, 146, 348, 98, 'Rượu trắng hòa tan lớp máu khô đông đặc', false);
        drawCallout(ctx, w, 398, 236, 406, 344, 'Lộ sợi tơ tằm Hà Đông nhuộm đỏ cam Hoa Hiên!', true);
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

      drawCallout(ctx, w, 408, 222, 434, 114, 'Cóng sái bị trộn nhựa anh túc sống đặc quánh', true);
      drawCallout(ctx, w, 292, 206, 196, 120, 'Khiến Cụ Bá ngủ li bì mất ý thức canh giờ', false);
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

      drawCallout(ctx, w, 472, 262, 412, 342, 'Mảnh lá chuối mục & bùn đất sét ướt kẹt dưới gót', true);
      drawCallout(ctx, w, 228, 204, 214, 114, 'Đôi guốc mộc quai nhung đặt ngay hiên buồng Bà Ba', false);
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

      // White rice mound inside jar mouth
      ctx.fillStyle = '#f5eedc';
      ctx.beginPath();
      ctx.ellipse(432, 158, 56, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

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
      ctx.restore();

      drawCallout(ctx, w, 238, 276, 198, 346, 'Gấu áo lụa hoa hiên rách khớp sợi chỉ ở Nhà Ngang', true);
      drawCallout(ctx, w, 452, 112, 412, 72, 'Cuốn Sổ Nợ Gốc giấu sâu dưới hũ gạo sành', true);
      break;
    }

    case 'clue-don-thuoc-lang-ky': {
      // [ĐC1] Unfolded diamond giấy bản herbal packet + benign roots & miniature brass scale
      drawHatchShadow(ctx, 310, 245, 175, 72, -0.04, 14, 0.18);

      // Diamond giấy bản wrapping sheet
      ctx.fillStyle = 'rgba(238, 224, 190, 0.82)';
      ctx.strokeStyle = '#2a1e14';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(296, 86);
      ctx.lineTo(472, 218);
      ctx.lineTo(296, 338);
      ctx.lineTo(120, 218);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Benign herbal slices (thục địa đen, táo tàu đỏ, đỗ trọng)
      const herbs = [
        [274, 206, 20, 13, '#2b211b'],
        [314, 224, 18, 12, '#2b211b'],
        [292, 182, 15, 11, '#8c2d1e'],
        [334, 198, 14, 10, '#8c2d1e'],
        [258, 234, 22, 9, '#7a5c38'],
      ];
      for (const hrb of herbs) {
        ctx.fillStyle = hrb[4];
        ctx.beginPath();
        ctx.ellipse(hrb[0], hrb[1], hrb[2], hrb[3], 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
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
      ctx.fillStyle = '#cfa044';
      ctx.beginPath();
      ctx.arc(516, 192, 24, 0, Math.PI);
      ctx.fill();
      ctx.stroke();

      drawCallout(ctx, w, 304, 206, 214, 104, 'Thục địa, kỷ tử, táo tàu — hoàn toàn lành tính', false);
      drawCallout(ctx, w, 516, 196, 444, 336, 'Lá ngón kịch độc bị bỏ thêm tại bếp nhà Bá Kiến', true);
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
        ctx.font = '700 11px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText('20 CENT', coin.x, coin.y + 4);
      }

      drawCallout(ctx, w, 438, 252, 412, 122, 'Hai đồng hào bạc trắng còn vương mùi phấn sáp', true);
      drawCallout(ctx, w, 240, 238, 326, 346, 'Tiền trả Tự Lãng để nhử Chí Phèo xuống Nhà Ngang', false);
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

      drawCallout(ctx, w, 320, 144, 344, 186, 'Tường gạch vườn chuối — dấu chân dừng hẳn bên ngoài', true);
      drawCallout(ctx, w, 392, 272, 348, 348, 'Gia đinh Đội Tảo rình mò, không vượt qua đàn chó dữ', false);
      break;
    }

    case 'clue-goi-ba-lao-hac': {
      // [BẪY3] Folded giấy bản dog-bait parcel tied with dried banana fiber + spilled grey arsenic powder
      drawHatchShadow(ctx, 315, 268, 155, 48, -0.05, 14, 0.25);
      ctx.fillStyle = '#dfd0b0';
      ctx.strokeStyle = '#241b14';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(220, 148);
      ctx.lineTo(352, 128);
      ctx.lineTo(392, 246);
      ctx.lineTo(254, 268);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Crossed dried banana-bark twine
      ctx.strokeStyle = '#6b4c2a';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(238, 208);
      ctx.lineTo(372, 186);
      ctx.moveTo(288, 138);
      ctx.lineTo(324, 256);
      ctx.stroke();
      // Spilled grey arsenic granules on right
      ctx.fillStyle = 'rgba(104, 106, 102, 0.82)';
      ctx.beginPath();
      ctx.ellipse(422, 254, 46, 20, 0.14, 0, Math.PI * 2);
      ctx.fill();
      drawCallout(ctx, w, 305, 196, 254, 108, 'Gói giấy bản bả chó giấu dưới gầm chõng tre', true);
      drawCallout(ctx, w, 422, 254, 412, 342, 'Thạch tín gây nôn máu — khác hẳn triệu chứng Lá ngón', false);
      break;
    }

    case 'clue-sach-duoc-ong-giao': {
      // [BẪY4] Open Hán-Nôm herbal volume (Đoạn Trường Thảo) + torn land redemption petition
      drawHatchShadow(ctx, 316, 266, 175, 54, 0.02, 15, 0.24);
      // Open stitched double-page volume
      ctx.fillStyle = '#e7d7b4';
      ctx.strokeStyle = '#211912';
      ctx.lineWidth = 2.1;
      ctx.fillRect(144, 132, 224, 154);
      ctx.strokeRect(144, 132, 224, 154);
      ctx.beginPath();
      ctx.moveTo(256, 132);
      ctx.lineTo(256, 286);
      ctx.stroke();
      // Vertical brush ink columns + vermilion study circle
      ctx.strokeStyle = '#2d231a';
      ctx.lineWidth = 1.6;
      for (let cxCol = 166; cxCol <= 346; cxCol += 22) {
        if (Math.abs(cxCol - 256) < 8) continue;
        ctx.beginPath();
        ctx.moveTo(cxCol, 150);
        ctx.lineTo(cxCol, 266);
        ctx.stroke();
      }
      ctx.strokeStyle = '#b4341c';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(208, 198, 22, 0, Math.PI * 2);
      ctx.stroke();
      // Torn land deed on right
      ctx.fillStyle = '#efe2c6';
      ctx.strokeStyle = '#261d15';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(398, 156);
      ctx.lineTo(494, 148);
      ctx.lineTo(486, 272);
      ctx.lineTo(436, 252);
      ctx.lineTo(404, 278);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawCallout(ctx, w, 208, 198, 222, 108, 'Sách Nam Dược mở mục Lá ngón gạch son cũ', true);
      drawCallout(ctx, w, 446, 214, 424, 342, 'Đơn chuộc vườn bị xé — chó dữ đã sủa đuổi Ông Giáo', false);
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
      drawCallout(ctx, w, 392, 174, 384, 108, 'Vệt nhựa vỏ sú xảm thuyền hăng chát (không phải máu)', true);
      drawCallout(ctx, w, 286, 276, 282, 344, 'Rãnh kéo hòm rượu lậu lúc mưa Canh Ba', false);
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
      ctx.fillStyle = '#dfd0b0';
      ctx.strokeStyle = '#241b14';
      ctx.fillRect(408, 154, 96, 122);
      ctx.strokeRect(408, 154, 96, 122);
      drawCallout(ctx, w, 256, 174, 252, 108, 'Giá gỗ trống — con ở Tả Vu mượn dao bầu từ chiều', true);
      drawCallout(ctx, w, 454, 214, 424, 344, 'Sổ hương hỏa cạo sửa — dao chỉ đâm xác đã ngừng tim', false);
      break;
    }
  }

  ctx.restore();
  ctx.restore(); // Pop giấy dó deckle clip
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

export function renderForensicSpecimenCanvas(
  clueId,
  { washedSilk = false, highRes = false, canvas = null } = {}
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

  const rng = makeRng(`${clueId}:${washedSilk ? 'washed' : 'raw'}`);
  const meta = PLATE_LABELS[clueId] || [`TIÊU BẢN · ${clueId.toUpperCase()}`, 'Làng Vũ Đại 1941'];
  const codeTitle =
    clueId === 'clue-chi-to-hoa-hien' && washedSilk
      ? 'TIÊU BẢN M9 · ĐÃ RỬA RƯỢU LỘ TƠ HOA HIÊN'
      : meta[0];
  drawGiayDoPaperBase(ctx, w, h, rng, codeTitle, meta[1]);
  drawSpecimenArtwork(ctx, w, h, clueId, Boolean(washedSilk), rng);
  return cvs;
}

export function getForensicPlateDataUrl(
  clueId,
  { washedSilk = false, highRes = false } = {}
) {
  const cacheKey = `${clueId}|${washedSilk ? 1 : 0}|${highRes ? 'hi' : 'lo'}`;
  const hit = _plateUrlCache.get(cacheKey);
  if (hit) return hit;

  const cvs = renderForensicSpecimenCanvas(clueId, { washedSilk, highRes });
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
