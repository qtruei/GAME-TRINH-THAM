import * as THREE from 'three';
import { COMPACT_VALLEY_CONFIG } from '../../config/villageArtConfig.js';

// One atlas for all six pieces of paper. Keep the existing meshes and draw calls.
// All coordinates here are in 256 px cells. The open book spans two cells.
const sheets = {
  book: [0, 0, 2], deed: [2, 0], ledger: [3, 0],
  bait: [0, 1], medicine: [1, 1], wrapping: [2, 1], edges: [3, 1],
};

function drawPaperAtlas(ctx) {
  let seed = 1941;
  const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  function line(x, y, u, v, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
  }
  function ink(text, x, y, size, color = '#493424') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.035);
    ctx.font = 'italic ' + size + 'px "Segoe Print", "Noto Serif", serif';
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  // Broken downstrokes suggest faded writing without inventing names or amounts.
  function script(x, y, width) {
    for (let i = 0; i < width; i += 6 + random() * 7) {
      const base = y + random() * 3 - i * 0.017;
      ctx.strokeStyle = random() < 0.8 ? '#4b331fc2' : '#67492e85';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x + i, base);
      ctx.quadraticCurveTo(x + i + 5, base - 4 - random() * 13, x + i + 4, base);
      ctx.lineTo(x + i + 9, base - random() * 5);
      ctx.stroke();
    }
  }

  for (const [kind, [col, row, span = 1]] of Object.entries(sheets)) {
    const w = span * 256;
    ctx.save();
    ctx.translate(col * 256, row * 256);
    ctx.beginPath();
    ctx.rect(0, 0, w, 256);
    ctx.clip();
    const wash = ctx.createRadialGradient(w * 0.43, 106, 20, w * 0.5, 128, w * 0.71);
    wash.addColorStop(0, '#efdeb8');
    wash.addColorStop(0.8, '#d3b184');
    wash.addColorStop(1, '#94673f');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, 256);
    for (let i = 0; i < 620 * span; i++) {
      const x = random() * w, y = random() * 256;
      line(x, y, x + random() * 10, y + random() * 4 - 2, i % 2 ? '#fff7db46' : '#612d151b');
    }

    if (kind === 'edges') {
      for (let y = 0; y < 256; y += 9) line(0, y, 256, y + random() * 3, '#77502e9c', 3);
    } else if (kind === 'book') {
      const gutter = ctx.createLinearGradient(212, 0, 300, 0);
      gutter.addColorStop(0, '#fff2d660');
      gutter.addColorStop(0.49, '#4a2e17c9');
      gutter.addColorStop(0.54, '#573d2190');
      gutter.addColorStop(1, '#fff2d650');
      ctx.fillStyle = gutter;
      ctx.fillRect(212, 0, 88, 256);
      ink('Nam dược', 330, 47, 23);
      for (let y = 73; y < 226; y += 18) script(291, y, 130 + random() * 46);
      // The stem and paired leaves meet at each node.
      for (let i = 0; i < 4; i++) {
        const x = 122 + 14 * Math.sin(i * 1.7), y = 180 - i * 40;
        line(x, y, 122 + 14 * Math.sin((i + 1) * 1.7), y - 40, '#5b4326', 3);
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(side * (1 - i * 0.12), 1);
          ctx.rotate(-0.19 - i * 0.06);
          ctx.fillStyle = '#54512cc9';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(23, -21, 50, -10, 83, -5);
          ctx.bezierCurveTo(56, 3, 34, 22, 0, 0);
          ctx.fill();
          line(0, 0, 81, -5, '#352e1b', 1.8);
          for (let j = 9; j < 56; j += 10) {
            line(j, -j / 16, j + 11, -9, '#ded09a91');
            line(j, -j / 16, j + 11, 6, '#ded09a91');
          }
          ctx.restore();
        }
      }
      ink('lá ngón', 86, 218, 19, '#613918');
      for (const [x, y, r] of [[39, 176, 8], [46, 169, 4], [35, 162, 2]]) {
        ctx.fillStyle = '#78432099';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'ledger') {
      ink('Hương hỏa', 63, 42, 22);
      for (const x of [22, 58, 188, 232]) line(x, 56, x, 234, '#94412da8', 1.5);
      for (let y = 56; y <= 232; y += 22) {
        line(21, y, 233, y, '#8f391fa0');
        if (y === 232) break;
        script(29, y + 15, 15);
        script(67, y + 16, 103);
        script(197, y + 16, 20);
      }
      for (let i = 0; i < 100; i++) {
        const x = 60 + random() * 103, y = 146 + random() * 18;
        line(x, y, x + random() * 29, y - random() * 3, i % 6 ? '#f5e6c4ce' : '#bb9a6c94', 1.8);
      }
    } else if (kind === 'deed') {
      ink('Đơn chuộc vườn', 37, 42, 19);
      for (let y = 72; y < 195; y += 17) script(25, y, 162 + random() * 38);
      line(0, 129, 256, 125, '#76563875', 3);
      line(0, 131, 256, 127, '#ffeac5b0', 2);
      // Torn edge and tooth punctures cut through to the tabletop.
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.moveTo(0, 256);
      for (let x = 0; x <= 260; x += 4) ctx.lineTo(x, 218 + 0.12 * x - random() * 9);
      ctx.lineTo(260, 256);
      ctx.fill();
      for (const [x, y, r] of [[227, 227, 6], [239, 218, 4], [246, 206, 5], [253, 194, 8]]) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = '#734324ac';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalCompositeOperation = 'destination-out';
      }
    } else {
      for (const x of [0, 256]) {
        line(x, 0, 128, 112, '#86572c77', 4);
        line(x, 256, 128, 112, '#86572c77', 4);
      }
      line(0, 114, 256, 114, '#fff6d990', 4);
      line(0, 119, 256, 119, '#633e2580', 5);
      if (kind === 'medicine') {
        ctx.strokeStyle = '#8f281ebf';
        ctx.lineWidth = 4;
        ctx.strokeRect(19, 45, 95, 47);
        ink('Lang Ký', 26, 76, 17, '#872819');
      } else if (kind === 'bait') {
        ink('bả chó', 91, 81, 27, '#5b4029');
        for (const offset of [0, 1]) {
          const x = 56 + offset * 4;
          line(x + 2, 0, x - 3, 256, '#60421f', 6);
          line(x, 0, x - 5, 256, '#c7a060', 3);
        }
      }
    }
    ctx.restore();
  }
}

export function createEvidencePaper(fallback) {
  const canvas = typeof document !== 'undefined' && document.createElement('canvas');
  if (!canvas) return geometry => new THREE.Mesh(geometry, fallback);
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return geometry => new THREE.Mesh(geometry, fallback);
  drawPaperAtlas(ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({
    map, roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide,
  });

  return (geometry, kind) => {
    const { uv, normal } = geometry.attributes;
    const side = kind === 'book' || kind === 'ledger' ? 'edges' : 'wrapping';
    for (let i = 0; i < uv.count; i++) {
      const top = normal.getY(i) > 0.9 || geometry.type === 'PlaneGeometry';
      const [col, row, span = 1] = sheets[top ? kind : side];
      // Inset the UVs to prevent adjacent cells bleeding into the mip levels.
      uv.setXY(i, (256 * col + 5 + uv.getX(i) * (256 * span - 10)) / canvas.width,
        1 - (256 * row + 5 + (1 - uv.getY(i)) * 246) / canvas.height);
    }
    return new THREE.Mesh(geometry, material);
  };
}

// Match the sculpted bank, which can be well below the unsmoothed gameplay grid.
function bankHeight(geometry, x, z) {
  const { width, height, widthSegments: cols, heightSegments: rows } = geometry.parameters;
  const { minX, minZ } = COMPACT_VALLEY_CONFIG.terrainCrop;
  const u = (x - minX) * cols / width, v = (z - minZ) * rows / height;
  if (u < 0 || u >= cols || v < 0 || v >= rows) return -Infinity;
  const i = Math.floor(v) * (cols + 1) + Math.floor(u);
  const fx = u % 1, fz = v % 1;
  const pos = geometry.attributes.position;
  const a = pos.getY(i), b = pos.getY(i + 1);
  const c = pos.getY(i + cols + 1), d = pos.getY(i + cols + 2);
  // PlaneGeometry's two triangles share the b-c diagonal.
  return fx + fz <= 1
    ? a + fx * (b - a) + fz * (c - a)
    : d + (1 - fx) * (c - d) + (1 - fz) * (b - d);
}

export function addLandingTracks(scene, root, oar, waterY) {
  const terrain = scene.getObjectByName('Terrain_LangVuDai')?.geometry;
  if (terrain?.type !== 'PlaneGeometry') return;
  const vertices = [], colors = [], indices = [];
  // A pair of straight grooves running down to the oar. Stop at the wet bank.
  const earth = [0x8f6844, 0x493322, 0x382919, 0xa77f53].map(c => new THREE.Color(c));
  for (let step = 0; step <= 24; step++) {
    const back = 4.66 - step * 0.065;
    const z = oar.z - back;
    const x = oar.x + back * 0.096;
    if (bankHeight(terrain, x - 0.25, z) <= waterY + 0.045) break;
    for (const side of [-1, 1]) {
      const start = vertices.length / 3;
      const width = (0.027 + 0.004 * Math.sin(step * 4.3 + side)) * Math.min(1, (step + 1) / 4);
      for (const [j, amount] of [-1, -0.58, 0.5, 1].entries()) {
        const px = x + side * 0.20 + amount * width;
        vertices.push(px, bankHeight(terrain, px, z) + 0.009, z);
        colors.push(earth[j].r, earth[j].g, earth[j].b);
        if (step && j < 3) {
          const k = start + j;
          indices.push(k - 8, k, k - 7, k, k + 1, k - 7);
        }
      }
    }
  }
  if (!indices.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const tracks = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  tracks.name = 'Vet_Keo_Dat_Am_Ben_Do';
  tracks.receiveShadow = true;
  root.add(tracks);
}
