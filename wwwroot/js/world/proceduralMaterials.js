import * as THREE from 'three';
import { brickRain } from './shaders/weatherMotion.js';
import {
  TRANSLUCENT_FX_LAYER,
  fogUniforms,
  bindVolumetricFogToScene,
  createScreenSpaceVolumetricFogMaterial,
} from './shaders/volumetricFogShader.js';
import {
  windUniforms,
  waterUniforms,
  injectNextGenWaterShader,
  enableWindSway,
} from './shaders/waterAndWindShaders.js';

export {
  TRANSLUCENT_FX_LAYER,
  fogUniforms,
  bindVolumetricFogToScene,
  createScreenSpaceVolumetricFogMaterial,
  windUniforms,
  waterUniforms,
  enableWindSway,
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function hash2i(ix, iy) {
  let n = ix * 374761393 + iy * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function tileNoise2D(x, y, p) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % p) + p) % p;
  const x1 = (x0 + 1) % p;
  const y0 = ((yi % p) + p) % p;
  const y1 = (y0 + 1) % p;
  const nx0 = hash2i(x0, y0) + (hash2i(x1, y0) - hash2i(x0, y0)) * u;
  const nx1 = hash2i(x0, y1) + (hash2i(x1, y1) - hash2i(x0, y1)) * u;
  return nx0 + (nx1 - nx0) * v;
}

function tileFbm(u, v, baseFreq = 8, octaves = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = baseFreq;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    val += amp * tileNoise2D(u * freq, v * freq, freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}

function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function heightBufferToNormalTexture(heightBuf, w, h, strength, repeatX = 1, repeatY = 1) {
  const outCanvas = makeCanvas(w, h);
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => heightBuf[(((y % h) + h) % h) * w + (((x % w) + w) % w)];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2.0 * r + br - (tl + 2.0 * l + bl);
      const dY = bl + 2.0 * b + br - (tl + 2.0 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const idx = (y * w + x) * 4;
      dst[idx] = clamp255((nx * inv * 0.5 + 0.5) * 255);
      dst[idx + 1] = clamp255((ny * inv * 0.5 + 0.5) * 255);
      dst[idx + 2] = clamp255((nz * inv * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

function toTexture(canvas, repeatX = 1, repeatY = 1, isSRGB = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makePlaceholderTex(r, g, b, repeatX = 1, repeatY = 1, isSRGB = true) {
  const data = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    const idx = i * 4;
    data[idx] = r;
    data[idx + 1] = g;
    data[idx + 2] = b;
    data[idx + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.userData = { isPlaceholder: true };
  tex.needsUpdate = true;
  return tex;
}

function disposePlaceholderSlots(mat) {
  if (!mat) return;
  for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) {
    const prev = mat[k];
    if (prev && prev.userData?.isPlaceholder) {
      prev.dispose();
    }
  }
}

export function buildVietnameseEnvironmentMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const skyGeo = new THREE.SphereGeometry(40, 28, 18);
  const posAttr = skyGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cTop = new THREE.Color(0x0b1320);
  const cMid = new THREE.Color(0x1b2836);
  const cBot = new THREE.Color(0x080c10);
  const tmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const ny = posAttr.getY(i) / 40;
    if (ny >= 0) tmp.copy(cMid).lerp(cTop, Math.pow(ny, 0.55));
    else tmp.copy(cMid).lerp(cBot, Math.min(1, -ny * 1.6));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  envScene.add(
    new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })
    )
  );

  const sunOrb = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 12, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.68, 0.86) })
  );
  sunOrb.position.set(22, 18, -26);
  envScene.add(sunOrb);

  const tex = pmrem.fromScene(envScene, 0.035).texture;
  pmrem.dispose();
  return tex;
}

/**
 * Authentic Northern Vietnamese Rural Color & Material Palette ("Nâu sồng - Xám rạ bạc - Gạch Bát Tràng trầm - Đá ong")
 */
export function createVietnameseMaterials() {
  // 1. GỖ LIM BẮC BỘ ĐỂ MỘC (Deep dark unvarnished aged ironwood)
  const wSz = 256;
  const woodC = makeCanvas(wSz, wSz);
  const woodH = new Float32Array(wSz * wSz);
  {
    const ctx = woodC.getContext('2d');
    const img = ctx.createImageData(wSz, wSz);
    for (let y = 0; y < wSz; y++) {
      const v = y / wSz;
      for (let x = 0; x < wSz; x++) {
        const u = x / wSz;
        const grain = Math.sin((u * 16 + tileFbm(u, v, 4, 3) * 1.8) * Math.PI * 2) * 0.5 + 0.5;
        const fib = tileFbm(u * 4, v * 0.5, 16, 3);
        woodH[y * wSz + x] = grain * 0.45 + fib * 0.55;
        const idx = (y * wSz + x) * 4;
        img.data[idx] = clamp255(36 + grain * 22 + fib * 12);
        img.data[idx + 1] = clamp255(23 + grain * 14 + fib * 8);
        img.data[idx + 2] = clamp255(15 + grain * 9 + fib * 5);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const ironwoodMat = new THREE.MeshStandardMaterial({
    map: toTexture(woodC, 1, 2),
    normalMap: heightBufferToNormalTexture(woodH, wSz, wSz, 2.6, 1, 2),
    roughness: 0.64,
    metalness: 0.04,
  });

  // 2. NGÓI MŨI HÀI CỔ NÂU ĐEN RÊU MỐC (4x4 instant placeholder keeping PBR defines warm; procedural Canvas2D generated lazily only if KTX2/JPG fail!)
  let _lazyTileFallback = null;
  function getLazyRoofTileFallback() {
    if (_lazyTileFallback) return _lazyTileFallback;
    const tSz = 256;
    const tileC = makeCanvas(tSz, tSz);
    const tileH = new Float32Array(tSz * tSz);
    const ctx = tileC.getContext('2d');
    const img = ctx.createImageData(tSz, tSz);
    const rows = 12;
    const cols = 10;
    for (let y = 0; y < tSz; y++) {
      const v = y / tSz;
      for (let x = 0; x < tSz; x++) {
        const u = x / tSz;
        const ri = Math.floor(v * rows);
        const ly = (v * rows) % 1;
        const cf = u * cols + (ri % 2) * 0.5;
        const ci = Math.floor(cf);
        const lx = (cf % 1) - 0.5;
        const arch = Math.sqrt(lx * lx * 1.15 + ly * ly * 0.72);
        const micro = tileFbm(u, v, 16, 3);
        const moss = Math.max(0, (tileFbm(u + 0.3, v, 6, 3) - 0.58) * 2.8);
        const tv = hash2i(ci % cols, ri % rows);
        const lip = ly < 0.14 ? 0.5 + ly * 3.5 : 1.0;

        tileH[y * tSz + x] = (1 - Math.min(1, arch * 0.9)) * 0.65 + ly * 0.25 + micro * 0.1;
        let r = (66 + tv * 26 + micro * 12) * lip;
        let g = (38 + tv * 15 + micro * 8) * lip;
        let b = (29 + tv * 10 + micro * 6) * lip;
        if (moss > 0) {
          const m = Math.min(0.75, moss);
          r = r * (1 - m) + 34 * m;
          g = g * (1 - m) + 49 * m;
          b = b * (1 - m) + 24 * m;
        }
        const idx = (y * tSz + x) * 4;
        img.data[idx] = clamp255(r);
        img.data[idx + 1] = clamp255(g);
        img.data[idx + 2] = clamp255(b);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    _lazyTileFallback = {
      diff: toTexture(tileC, 6, 4),
      nor: heightBufferToNormalTexture(tileH, tSz, tSz, 4.0, 6, 4),
      arm: makePlaceholderTex(255, 209, 0, 6, 4, false),
    };
    return _lazyTileFallback;
  }

  const roofTileArmPh = makePlaceholderTex(240, 210, 0, 3, 2, false);
  const roofTileMat = new THREE.MeshStandardMaterial({
    map: makePlaceholderTex(82, 48, 36, 3, 2, true),
    normalMap: makePlaceholderTex(128, 128, 255, 3, 2, false),
    roughnessMap: roofTileArmPh,
    aoMap: roofTileArmPh,
    roughness: 0.78,
  });
  roofTileMat.customProgramCacheKey = () => 'langvudai_roof_tile_v2';
  roofTileMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `varying vec3 vTileWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\nvTileWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n`
      );
    shader.fragmentShader =
      `varying vec3 vTileWorldPos;\n` +
      `float tileHash(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }\n` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec2 tCell = floor(vTileWorldPos.xz * 4.5);
        float tileFw = max(fwidth(vTileWorldPos.x), fwidth(vTileWorldPos.z)) * 4.5;
        float tileAa = 1.0 - smoothstep(0.22, 0.65, tileFw);
        float tRnd = tileHash(tCell);
        float macroW = 0.5 + 0.5 * sin(vTileWorldPos.x * 0.65 + cos(vTileWorldPos.z * 0.58) * 1.6);
        // Subtle freshly replaced warmer tiles (~4%) + pale weathered tiles (~18%), band-limited at distance
        vec3 paleTile = diffuseColor.rgb * vec3(1.16, 1.13, 1.08) + vec3(0.04, 0.035, 0.025);
        vec3 freshTile = diffuseColor.rgb * vec3(1.26, 0.96, 0.84) + vec3(0.045, 0.012, 0.005);
        float isPale = smoothstep(0.76, 0.92, tRnd) * tileAa;
        float isFresh = smoothstep(0.955, 0.985, tRnd) * tileAa;
        vec3 baseCol = mix(diffuseColor.rgb * (0.90 + 0.16 * macroW), paleTile, isPale * 0.56);
        diffuseColor.rgb = mix(baseCol, freshTile, isFresh * 0.72);
        `
      );
  };

  // 3. SÂN GẠCH BÁT TRÀNG & ĐƯỜNG GẠCH NGHIÊNG RÊU ẨM (512x512 Canvas2D FBM+Sobel deferred lazily to error fallback)
  let _lazyBrickFallback = null;
  function getLazyBrickFallback() {
    if (_lazyBrickFallback) return _lazyBrickFallback;
    const bSz = 512;
    const brickC = makeCanvas(bSz, bSz);
    const brickRoughC = makeCanvas(bSz, bSz);
    const brickH = new Float32Array(bSz * bSz);
    const ctx = brickC.getContext('2d');
    const rCtx = brickRoughC.getContext('2d');
    const cImg = ctx.createImageData(bSz, bSz);
    const rImg = rCtx.createImageData(bSz, bSz);
    const rows = 16;
    const cols = 8;
    for (let y = 0; y < bSz; y++) {
      const v = y / bSz;
      const ri = Math.floor(v * rows);
      const ir = (v * rows) % 1;
      for (let x = 0; x < bSz; x++) {
        const u = x / bSz;
        const cf = u * cols + (ri % 2) * 0.5;
        const ci = Math.floor(cf);
        const ic = cf % 1;
        const micro = tileFbm(u, v, 20, 3);
        const puddle = Math.max(0, Math.min(1, (tileFbm(u + 0.1, v + 0.4, 4, 4) - 0.6) * 7.5));
        const isMortar = ic < 0.06 || ic > 0.94 || ir < 0.09 || ir > 0.91;
        const bv = hash2i(ci % cols, ri % rows);
        const moss = Math.max(0, (tileFbm(u + 0.6, v + 0.2, 8, 3) - 0.55) * 2.5);

        let r, g, b, hVal, rough;
        if (isMortar) {
          hVal = 0.18;
          r = 32 + moss * 10;
          g = 38 + moss * 30;
          b = 24 + moss * 8;
          rough = 0.92;
        } else {
          hVal = 0.68 + micro * 0.22;
          const t = 0.78 + bv * 0.36;
          r = 164 * t + micro * 18;
          g = 88 * t + micro * 12;
          b = 62 * t + micro * 9;
          rough = 0.74 + (1 - micro) * 0.18;
        }
        if (puddle > 0) {
          r *= 1 - puddle * 0.42;
          g *= 1 - puddle * 0.42;
          b *= 1 - puddle * 0.36;
          rough = rough * (1 - puddle) + 0.05 * puddle;
          hVal = hVal * (1 - puddle * 0.85) + 0.72 * puddle * 0.85;
        }
        brickH[y * bSz + x] = hVal;
        const idx = (y * bSz + x) * 4;
        cImg.data[idx] = clamp255(r);
        cImg.data[idx + 1] = clamp255(g);
        cImg.data[idx + 2] = clamp255(b);
        cImg.data[idx + 3] = 255;
        const rv = clamp255(rough * 255);
        rImg.data[idx] = rv;
        rImg.data[idx + 1] = rv;
        rImg.data[idx + 2] = rv;
        rImg.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(cImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    _lazyBrickFallback = { brickC, brickRoughC, brickH, bSz };
    return _lazyBrickFallback;
  }

  const courtyardArmPh = makePlaceholderTex(235, 174, 0, 1, 1, false);
  const courtyardBrickMat = new THREE.MeshStandardMaterial({
    map: makePlaceholderTex(146, 82, 58, 1, 1, true),
    normalMap: makePlaceholderTex(128, 128, 255, 1, 1, false),
    roughnessMap: courtyardArmPh,
    aoMap: courtyardArmPh,
    aoMapIntensity: 0.92,
    roughness: 0.68,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  courtyardBrickMat.customProgramCacheKey = () => 'langvudai_wet_battrang_brick_v3';
  courtyardBrickMat.onBeforeCompile = (shader) => {
    shader.uniforms.uBrickRain = brickRain;
    shader.uniforms.uBrickTime = fogUniforms.uFogTime;
    shader.vertexShader =
      `varying vec3 vBrickWorldPos; varying float vBrickFlat;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 brickLocal = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          brickLocal = instanceMatrix * brickLocal;
        #endif
        vBrickWorldPos = (modelMatrix * brickLocal).xyz;
        vBrickFlat = smoothstep(0.80, 0.97, dot(normalize(transformedNormal), viewMatrix[1].xyz));
        `
      );
    shader.fragmentShader =
      `varying vec3 vBrickWorldPos; varying float vBrickFlat;
       uniform float uBrickTime;
       uniform float uBrickRain;\n` +
      `float bHash(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }\n` +
      `float bNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f); return mix(mix(bHash(i), bHash(i+vec2(1.0,0.0)), u.x), mix(bHash(i+vec2(0.0,1.0)), bHash(i+vec2(1.0,1.0)), u.x), u.y); }\n` +
      `float evalBrickWetPuddle(vec2 wp){\n  float n1 = bNoise(wp * 0.23);\n  float n2 = bNoise(wp * 0.74 + vec2(4.3, 2.1));\n  return smoothstep(0.54, 0.73, n1 * 0.64 + n2 * 0.36);\n}\n` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 bWp = vBrickWorldPos.xz;
          float bMacro = bNoise(bWp * 0.17) * 0.65 + bNoise(bWp * 0.52 + vec2(2.7, 6.1)) * 0.35;
          float bMoss = smoothstep(0.58, 0.84, bNoise(bWp * 0.44 + vec2(8.1, 3.4)));
          float bPuddle = evalBrickWetPuddle(bWp) * vBrickFlat;
          // Break up repeating 2.4m brick UV grid with century-old soot, moss crevices & wet rain-film basins
          vec3 agedBrick = diffuseColor.rgb * mix(vec3(0.76, 0.72, 0.68), vec3(1.14, 1.06, 0.98), bMacro);
          agedBrick = mix(agedBrick, agedBrick * vec3(0.52, 0.74, 0.46) + vec3(0.012, 0.024, 0.010), bMoss * 0.38);
          diffuseColor.rgb = agedBrick * mix(0.94, 0.54, bPuddle);
          `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec3 brickUpView = viewMatrix[1].xyz;
          // Sparse, world-anchored rings. Their footprint stays inside each cell.
          if (uBrickRain > 0.01 && bPuddle > 0.12 && dot(vViewPosition,vViewPosition) < 36.0) {
            vec2 cell = floor(bWp * 1.55);
            float seed = bHash(cell + vec2(51.9, 8.1));
            float age = fract(uBrickTime * (0.44 + 0.21 * seed) + seed);
            if (age < 0.48) {
              vec2 center = 0.35 + vec2(seed, bHash(cell + 4.7)) * 0.30;
              vec2 radial = fract(bWp * 1.55) - center;
              float radius = length(radial);
              float edge = (radius - age * 0.60) * 24.0;
              float wave = edge * max(0.0, 1.0 - edge * edge);
              float fade = (1.0 - smoothstep(0.10, 0.48, age)) * (1.0 - smoothstep(9.0, 36.0, dot(vViewPosition,vViewPosition)));
              vec2 slope = radial * (0.17 * uBrickRain * fade * wave / max(radius, 0.02));
              brickUpView = normalize(brickUpView + mat3(viewMatrix) * vec3(slope.x, 0.0, slope.y));
            }
          }
          normal = normalize(mix(normal, brickUpView, bPuddle * 0.82));
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float rDew = bNoise(vBrickWorldPos.xz * 0.36 + vec2(1.9, 5.4));
          float dampCeramicRough = mix(0.72, 0.44, rDew);
          roughnessFactor = mix(min(roughnessFactor, dampCeramicRough), 0.072, bPuddle * 0.94);
          `
        );
  };

  const redBrickArmPh = makePlaceholderTex(240, 224, 0, 1, 1, false);
  const redBrickWallMat = new THREE.MeshStandardMaterial({
    map: makePlaceholderTex(154, 86, 60, 1, 1, true),
    normalMap: makePlaceholderTex(128, 128, 255, 1, 1, false),
    roughnessMap: redBrickArmPh,
    aoMap: redBrickArmPh,
    aoMapIntensity: 0.94,
    color: 0xc97b5d,
    roughness: 0.88,
  });

  // 4. TƯỜNG VÔI CỔ BONG TRÓC LỘ GẠCH & RÊU CHÂN TƯỜNG
  const pSz = 256;
  const wallC = makeCanvas(pSz, pSz);
  const wallH = new Float32Array(pSz * pSz);
  {
    const ctx = wallC.getContext('2d');
    const img = ctx.createImageData(pSz, pSz);
    for (let y = 0; y < pSz; y++) {
      const v = y / pSz;
      for (let x = 0; x < pSz; x++) {
        const u = x / pSz;
        const peel = tileFbm(u, v, 5, 4);
        const streak = tileFbm(u * 2.5, v * 0.45, 8, 3);
        const micro = tileFbm(u, v, 20, 3);
        const moss = Math.max(0, (v - 0.68) * 3.1) * (0.4 + streak * 0.8);
        let r, g, b, h;
        if (peel < 0.32) {
          const brInRow = (v * 18) % 1;
          const isM = brInRow < 0.14;
          h = isM ? 0.18 : 0.42 + micro * 0.12;
          r = isM ? 40 : 88 + micro * 20;
          g = isM ? 35 : 44 + micro * 10;
          b = isM ? 28 : 32 + micro * 8;
        } else {
          h = 0.75 + micro * 0.18;
          const st = 0.68 + streak * 0.38;
          r = (108 + micro * 16) * st;
          g = (99 + micro * 14) * st;
          b = (81 + micro * 12) * st;
        }
        if (moss > 0) {
          const m = Math.min(0.85, moss);
          r = r * (1 - m) + 28 * m;
          g = g * (1 - m) + 46 * m;
          b = b * (1 - m) + 20 * m;
        }
        wallH[y * pSz + x] = h;
        const idx = (y * pSz + x) * 4;
        img.data[idx] = clamp255(r);
        img.data[idx + 1] = clamp255(g);
        img.data[idx + 2] = clamp255(b);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const plasterWallMat = new THREE.MeshStandardMaterial({
    map: toTexture(wallC, 2, 1),
    normalMap: heightBufferToNormalTexture(wallH, pSz, pSz, 3.6, 2, 1),
    roughness: 0.92,
  });

  // 4B. TƯỜNG GẠCH TRÁT VÔI TRẮNG NGÀ & XÁM NHẠT BẮC BỘ 1900–1920 (Canvas2D fallback deferred lazily)
  let _lazyLimeFallback = null;
  function getLazyLimeFallback() {
    if (_lazyLimeFallback) return _lazyLimeFallback;
    const limeC = makeCanvas(pSz, pSz);
    const limeH = new Float32Array(pSz * pSz);
    const ctx = limeC.getContext('2d');
    const img = ctx.createImageData(pSz, pSz);
    for (let y = 0; y < pSz; y++) {
      const v = y / pSz;
      for (let x = 0; x < pSz; x++) {
        const u = x / pSz;
        const micro = tileFbm(u, v, 18, 4);
        const trowel = tileFbm(u * 1.8, v * 0.9, 6, 3);
        limeH[y * pSz + x] = 0.65 + trowel * 0.22 + micro * 0.13;
        const idx = (y * pSz + x) * 4;
        const base = 196 + (trowel - 0.5) * 24 + (micro - 0.5) * 16;
        img.data[idx] = clamp255(base + 5);
        img.data[idx + 1] = clamp255(base + 1);
        img.data[idx + 2] = clamp255(base - 9);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    _lazyLimeFallback = { limeC, limeH };
    return _lazyLimeFallback;
  }

  const limeArmPh = makePlaceholderTex(240, 237, 0, 1, 1, false);
  const limePlasterWallMat = new THREE.MeshStandardMaterial({
    map: makePlaceholderTex(198, 195, 185, 1, 1, true),
    normalMap: makePlaceholderTex(128, 128, 255, 1, 1, false),
    roughnessMap: limeArmPh,
    aoMap: limeArmPh,
    aoMapIntensity: 0.88,
    roughness: 0.93,
    metalness: 0.0,
    vertexColors: true,
  });
  limePlasterWallMat.customProgramCacheKey = () => 'langvudai_lime_plaster_wall_v2';
  limePlasterWallMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `varying vec3 vLimeWorldPos;\nvarying vec2 vLimeUv;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\nvLimeWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvLimeUv = uv;\n`
      );
    shader.fragmentShader =
      `varying vec3 vLimeWorldPos;\nvarying vec2 vLimeUv;\n` +
      `float limeHash(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 41.3); return fract(p.x * p.y); }\n` +
      `float limeNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f); return mix(mix(limeHash(i), limeHash(i+vec2(1.0,0.0)), u.x), mix(limeHash(i+vec2(0.0,1.0)), limeHash(i+vec2(1.0,1.0)), u.x), u.y); }\n` +
      `float limeFbm(vec2 p){ float s = 0.0; float a = 0.5; for(int i=0;i<4;i++){ s += a * limeNoise(p); p *= 2.13; a *= 0.5; } return s; }\n` +
      `float limeAaBrick(float c, float m){ float fw = clamp(fwidth(c), 0.0005, 0.5); float f = fract(c); float e = smoothstep(m - fw, m + fw, f) * (1.0 - smoothstep(1.0 - fw, 1.0, f)); return mix(e, 1.0 - m, smoothstep(0.26, 0.5, fw)); }\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        vec2 wp = vLimeWorldPos.xz;
        float wallCoord = wp.x * 0.77 + wp.y * 0.64;
        float wallFw = max(fwidth(wallCoord), fwidth(vLimeWorldPos.y));
        float fineAa = 1.0 - smoothstep(0.022, 0.068, wallFw);
        float wallPosHash = limeFbm(wp * 0.25 + vec2(3.1, 7.4));
        float grit = limeFbm(vec2(wallCoord * 3.8, vLimeWorldPos.y * 4.2));
        float fineGrit = mix(0.5, limeNoise(vec2(wallCoord * 14.0, vLimeWorldPos.y * 15.0)), fineAa);

        // Linear-calibrated authentic ivory-white & pale-grey aged lime plaster (sun-facing faces slightly paler/sun-bleached!)
        vec3 ivoryLime = vec3(0.57, 0.55, 0.50);
        vec3 paleGreyLime = vec3(0.41, 0.40, 0.37);
        float sunSide = clamp(dot(normalize(vNormal), normalize(vec3(-0.63, 0.49, 0.59))), 0.0, 1.0);
        vec3 limeBase = mix(paleGreyLime, ivoryLime, smoothstep(0.20, 0.78, wallPosHash * 0.58 + grit * 0.28 + sunSide * 0.18));
        limeBase *= (0.86 + 0.20 * grit + 0.07 * fineGrit);

        // Normalized local height hNorm (0 at ground foot -> 1 under coping)
        float hNorm = clamp(vColor.r, 0.0, 1.0);

        // Multi-frequency vertical rainwater drip streaks under coping (organic post-rain patina!)
        float drip1 = limeFbm(vec2(wallCoord * 2.8, vLimeWorldPos.y * 0.45));
        float drip2 = mix(0.5, limeNoise(vec2(wallCoord * 9.5, vLimeWorldPos.y * 1.1)), 1.0 - smoothstep(0.04, 0.11, wallFw));
        float dripMask = smoothstep(0.45, 0.96, hNorm) * smoothstep(0.44, 0.74, drip1 * 0.7 + drip2 * 0.3);
        limeBase = mix(limeBase, vec3(0.24, 0.23, 0.21), dripMask * 0.55);

        // Crisp anti-aliased fractured micro-chips exposing fired red-brown clay brick courses
        float chipFbm = limeFbm(vec2(wallCoord * 2.4 + 4.3, vLimeWorldPos.y * 3.2));
        float chipDetail = mix(0.5, limeFbm(vec2(wallCoord * 9.0, vLimeWorldPos.y * 11.0)), fineAa);
        float chipZone = smoothstep(0.08, 0.24, hNorm) * (1.0 - smoothstep(0.46, 0.72, hNorm));
        float isChipped = smoothstep(0.66, 0.70, chipFbm * 0.68 + chipDetail * 0.32) * chipZone;
        float brickRow = limeAaBrick(vLimeWorldPos.y * 13.0, 0.18);
        float brickCol = limeAaBrick(wallCoord * 5.2 + floor(vLimeWorldPos.y * 13.0) * 0.5, 0.10);
        vec3 exposedBrick = mix(vec3(0.22, 0.19, 0.16), vec3(0.32, 0.12, 0.07), brickRow * brickCol) * (0.85 + 0.3 * fineGrit);
        limeBase = mix(limeBase, exposedBrick, isChipped * 0.92);

        // Damp moss & post-rain splash concentrated stronger on shaded lower wall feet
        float shadeBoost = 1.0 + (1.0 - sunSide) * 0.35;
        float mossRise = (0.16 + 0.20 * limeFbm(wp * 0.9 + vec2(5.2, 1.3))) * shadeBoost;
        float mossMask = (1.0 - smoothstep(0.02, mossRise, hNorm)) * (0.55 + 0.45 * grit);
        vec3 dampMossCol = mix(vec3(0.14, 0.19, 0.10), vec3(0.20, 0.19, 0.14), fineGrit);
        limeBase = mix(limeBase, dampMossCol, clamp(mossMask * 0.86, 0.0, 0.86));

        diffuseColor.rgb = limeBase * (0.84 + 0.28 * diffuseColor.rgb);
        `
      );
  };

  // Vật liệu vôi cổ 100 năm chuyên biệt cho Cổng Nhà Bắc Bộ (dùng tọa độ cao độ per-pixel vGateLocalPos đồng bộ 1:1 vệt nước mưa đen rêu với nhà chính 3 gian!)
  const gateLimeArmPh = makePlaceholderTex(240, 240, 0, 1, 1, false);
  const ancientGateLimeMat = new THREE.MeshStandardMaterial({
    map: makePlaceholderTex(198, 195, 185, 1, 1, true),
    normalMap: makePlaceholderTex(128, 128, 255, 1, 1, false),
    roughnessMap: gateLimeArmPh,
    aoMap: gateLimeArmPh,
    aoMapIntensity: 0.88,
    color: 0xffffff,
    roughness: 0.96,
    metalness: 0.0,
  });
  ancientGateLimeMat.customProgramCacheKey = () => 'langvudai_ancient_gate_lime_v3';
  ancientGateLimeMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `varying vec3 vGateWorldPos;\nvarying vec3 vGateLocalPos;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\nvGateWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGateLocalPos = transformed;\n`
      );
    shader.fragmentShader =
      `varying vec3 vGateWorldPos;\nvarying vec3 vGateLocalPos;\n` +
      `float gHash(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 41.3); return fract(p.x * p.y); }\n` +
      `float gNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f); return mix(mix(gHash(i), gHash(i+vec2(1.0,0.0)), u.x), mix(gHash(i+vec2(0.0,1.0)), gHash(i+vec2(1.0,1.0)), u.x), u.y); }\n` +
      `float gFbm(vec2 p){ float s = 0.0; float a = 0.5; for(int i=0;i<4;i++){ s += a * gNoise(p); p *= 2.13; a *= 0.5; } return s; }\n` +
      `float gAaBrick(float c, float m){ float fw = clamp(fwidth(c), 0.0005, 0.5); float f = fract(c); float e = smoothstep(m - fw, m + fw, f) * (1.0 - smoothstep(1.0 - fw, 1.0, f)); return mix(e, 1.0 - m, smoothstep(0.26, 0.5, fw)); }\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 wp = vGateWorldPos.xz;
        float wallCoord = wp.x * 0.82 + wp.y * 0.68 + vGateLocalPos.z * 0.45;
        float gateFw = max(fwidth(wallCoord), fwidth(vGateLocalPos.y));
        float gateFineAa = 1.0 - smoothstep(0.018, 0.058, gateFw);
        float grit = gFbm(vec2(wallCoord * 4.5, vGateLocalPos.y * 4.8));
        float fineGrit = mix(0.5, gNoise(vec2(wallCoord * 16.0, vGateLocalPos.y * 17.0)), gateFineAa);
        float topRefH = abs(vGateLocalPos.x) > 1.84 ? 1.28 : 2.76;
        float hNorm = clamp(vGateLocalPos.y / topRefH, 0.0, 1.0);

        // Weathered century-old smoky ivory-ash lime matching nha_ngoi_gach_chinh_3gian.glb walls!
        vec3 agedIvory = vec3(0.42, 0.40, 0.36);
        vec3 smokyGrey = vec3(0.21, 0.20, 0.18);
        vec3 limeBase = mix(smokyGrey, agedIvory, smoothstep(0.20, 0.78, grit * 0.65 + fineGrit * 0.35));

        // Bold vertical charcoal-moss eave rainwater streaks hanging down from under roof eaves & cornices!
        float colStreakA = gFbm(vec2(wallCoord * 7.5, 1.7));
        float colStreakB = mix(0.5, gNoise(vec2(wallCoord * 19.0, 4.3)), gateFineAa);
        float fingerWave = 0.5 + 0.5 * sin(wallCoord * 21.0 + colStreakA * 4.2) * gateFineAa;
        float dripLen = 0.16 + 0.66 * clamp(colStreakA * 0.65 + fingerWave * 0.35 - 0.24, 0.0, 1.0);
        float verticalReach = smoothstep(1.0 - dripLen, 0.98, hNorm);
        float underEaveSoot = smoothstep(0.84, 0.99, hNorm) * 0.78;
        float streakMask = clamp(verticalReach * smoothstep(0.34, 0.60, colStreakA * 0.55 + fingerWave * 0.30 + colStreakB * 0.15) + underEaveSoot, 0.0, 1.0);
        limeBase = mix(limeBase, vec3(0.055, 0.06, 0.05), streakMask * 0.88);

        // Blotchy century-old lichen & damp soot stains mid-pillar
        float lichen = smoothstep(0.54, 0.74, gFbm(vec2(wallCoord * 2.2 + 5.4, vGateLocalPos.y * 2.4)));
        limeBase = mix(limeBase, vec3(0.12, 0.13, 0.095), lichen * 0.52);

        // Exposed dark-red fired brick courses with analytical mortar anti-aliasing
        float chipFbm = gFbm(vec2(wallCoord * 3.1 + 2.1, vGateLocalPos.y * 3.6));
        float isChipped = smoothstep(0.64, 0.69, chipFbm) * smoothstep(0.10, 0.24, hNorm) * (1.0 - smoothstep(0.58, 0.80, hNorm));
        float bRow = gAaBrick(vGateLocalPos.y * 13.5, 0.18);
        float bCol = gAaBrick(wallCoord * 5.4 + floor(vGateLocalPos.y * 13.5) * 0.5, 0.11);
        vec3 oldBrick = mix(vec3(0.14, 0.12, 0.10), vec3(0.25, 0.09, 0.05), bRow * bCol);
        limeBase = mix(limeBase, oldBrick, isChipped * 0.92);

        // Deep damp moss & mud splash creeping up from ground plinth
        float mossTop = 0.26 + 0.22 * gFbm(wp * 1.3 + vec2(4.1, 2.7));
        float mossMask = (1.0 - smoothstep(0.02, mossTop, hNorm)) * (0.65 + 0.35 * grit);
        vec3 darkMoss = mix(vec3(0.065, 0.105, 0.045), vec3(0.12, 0.12, 0.085), fineGrit);
        limeBase = mix(limeBase, darkMoss, clamp(mossMask * 0.94, 0.0, 0.94));

        diffuseColor.rgb = limeBase * (0.76 + 0.36 * diffuseColor.rgb);
        `
      );
  };

  // 5. MÁI RẠ XÁM TRO BẠC MƯA NẮNG (Canvas2D fallback deferred lazily)
  let _lazyThatchFallback = null;
  function getLazyThatchFallback() {
    if (_lazyThatchFallback) return _lazyThatchFallback;
    const thC = makeCanvas(256, 256);
    const thH = new Float32Array(256 * 256);
    const ctx = thC.getContext('2d');
    const img = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      const v = y / 256;
      for (let x = 0; x < 256; x++) {
        const u = x / 256;
        const straw = tileFbm(u * 7, v * 0.6, 16, 3);
        const tier = Math.sin(v * 20 + tileFbm(u, v, 8, 2) * 2.5) * 0.5 + 0.5;
        const weather = tileFbm(u + 0.4, v + 0.2, 6, 3);
        thH[y * 256 + x] = straw * 0.72 + tier * 0.28;
        const d = 0.58 + weather * 0.48;
        const idx = (y * 256 + x) * 4;
        img.data[idx] = clamp255((88 + straw * 36) * d);
        img.data[idx + 1] = clamp255((76 + straw * 32) * d);
        img.data[idx + 2] = clamp255((58 + straw * 22) * d);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    _lazyThatchFallback = {
      diff: toTexture(thC, 3, 2),
      nor: heightBufferToNormalTexture(thH, 256, 256, 4.0, 3, 2),
    };
    return _lazyThatchFallback;
  }

  const thatchArmPh = makePlaceholderTex(240, 245, 0, 2, 2, false);
  const thatchMat = new THREE.MeshStandardMaterial({
    map: makePlaceholderTex(98, 86, 64, 2, 2, true),
    normalMap: makePlaceholderTex(128, 128, 255, 2, 2, false),
    roughnessMap: thatchArmPh,
    aoMap: thatchArmPh,
    roughness: 0.96,
  });

  // 6. VÁCH BÙN NHÀO RƠM LỘ NAN TRE ĐAN MẮT CÁO (Wattle-and-daub mud-straw wall!)
  const mudC = makeCanvas(256, 256);
  const mudH = new Float32Array(256 * 256);
  {
    const ctx = mudC.getContext('2d');
    const img = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      const v = y / 256;
      for (let x = 0; x < 256; x++) {
        const u = x / 256;
        const crack = tileFbm(u, v, 6, 4);
        const micro = tileFbm(u, v, 24, 3);
        const damp = Math.max(0, (v - 0.68) * 2.8);
        let r, g, b, h;
        if (crack < 0.27) {
          // Exposed woven bamboo lath (cốt tre đan mắt cáo)!
          const weave = ((Math.floor(u * 36) + Math.floor(v * 36)) % 2) * 0.25;
          h = 0.25 + weave;
          r = 86 + weave * 45;
          g = 72 + weave * 36;
          b = 44 + weave * 20;
        } else {
          h = 0.7 + micro * 0.25;
          const sh = (0.76 + crack * 0.34) * (1 - damp * 0.38);
          r = (122 + micro * 24) * sh;
          g = (101 + micro * 20) * sh;
          b = (72 + micro * 14) * sh;
        }
        mudH[y * 256 + x] = h;
        const idx = (y * 256 + x) * 4;
        img.data[idx] = clamp255(r);
        img.data[idx + 1] = clamp255(g);
        img.data[idx + 2] = clamp255(b);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const mudWallMat = new THREE.MeshStandardMaterial({
    map: toTexture(mudC, 2, 1),
    normalMap: heightBufferToNormalTexture(mudH, 256, 256, 3.6, 2, 1),
    roughness: 0.95,
  });

  // 7. ĐÁ ONG HÀ NAM / XỨ ĐOÀI & ĐÁ XANH RÊU PHONG
  const latC = makeCanvas(256, 256);
  const latH = new Float32Array(256 * 256);
  {
    const ctx = latC.getContext('2d');
    const img = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      const v = y / 256;
      for (let x = 0; x < 256; x++) {
        const u = x / 256;
        const pores = tileFbm(u, v, 16, 4);
        const hole = pores < 0.37;
        const moss = Math.max(0, (tileFbm(u + 0.5, v + 0.2, 6, 3) - 0.6) * 2.5);
        latH[y * 256 + x] = hole ? pores * 0.42 : 0.68 + pores * 0.32;
        let r = hole ? 28 : 92 + pores * 34;
        let g = hole ? 18 : 54 + pores * 20;
        let b = hole ? 12 : 32 + pores * 12;
        if (moss > 0 && !hole) {
          const m = Math.min(0.75, moss);
          r = r * (1 - m) + 34 * m;
          g = g * (1 - m) + 54 * m;
          b = b * (1 - m) + 24 * m;
        }
        const idx = (y * 256 + x) * 4;
        img.data[idx] = clamp255(r);
        img.data[idx + 1] = clamp255(g);
        img.data[idx + 2] = clamp255(b);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const lateriteMat = new THREE.MeshStandardMaterial({
    map: toTexture(latC, 3, 2),
    normalMap: heightBufferToNormalTexture(latH, 256, 256, 4.4, 3, 2),
    roughness: 0.88,
  });

  const bluestoneArmPh = makePlaceholderTex(240, 174, 0, 1, 1, false);
  const bluestoneMat = new THREE.MeshStandardMaterial({
    map: makePlaceholderTex(112, 120, 118, 1, 1, true),
    normalMap: makePlaceholderTex(128, 128, 255, 1, 1, false),
    roughnessMap: bluestoneArmPh,
    aoMap: bluestoneArmPh,
    color: 0x525956,
    roughness: 0.58,
    metalness: 0.08,
  });

  const dirtArmPh = makePlaceholderTex(240, 210, 0, 1, 1, false);
  const dirtPathMat = new THREE.MeshStandardMaterial({
    map: makePlaceholderTex(116, 98, 74, 1, 1, true),
    normalMap: makePlaceholderTex(128, 128, 255, 1, 1, false),
    roughnessMap: dirtArmPh,
    aoMap: dirtArmPh,
    normalScale: new THREE.Vector2(0.56, 0.56),
    color: 0xc2aa88,
    roughness: 0.82,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  dirtPathMat.customProgramCacheKey = () => 'langvudai_feathered_dirt_road_v2';
  dirtPathMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `varying vec3 vDirtWorldPos;\nvarying vec2 vDirtRibbonUv;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\nvDirtWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvDirtRibbonUv = uv;\n`
      );
    shader.fragmentShader =
      `varying vec3 vDirtWorldPos;\nvarying vec2 vDirtRibbonUv;\n` +
      `float dirtHash(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }\n` +
      `float dirtNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f); return mix(mix(dirtHash(i), dirtHash(i+vec2(1.0,0.0)), u.x), mix(dirtHash(i+vec2(0.0,1.0)), dirtHash(i+vec2(1.0,1.0)), u.x), u.y); }\n` +
      `vec2 evalDirtRutAndPuddle(vec2 wp, float edgeAbs){\n  float rd = (edgeAbs - 0.30) * 5.0;\n  float rut = exp(-rd * rd);\n  float pN = dirtNoise(wp * 0.28) * 0.64 + dirtNoise(wp * 0.96 + vec2(4.1, 2.3)) * 0.36;\n  float puddle = smoothstep(0.57, 0.74, pN) * (0.42 + 0.58 * rut) * (1.0 - smoothstep(0.62, 0.86, edgeAbs));\n  return vec2(rut, puddle);\n}\n` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 dWp = vDirtWorldPos.xz;
          float edgeAbs = abs(vDirtRibbonUv.x - 0.5) * 2.0;
          // Soft organic mud-and-grass verge alpha feathering (eliminates razor-sharp ribbon cut-lines!)
          float vergeN = dirtNoise(dWp * 1.45) * 0.62 + dirtNoise(dWp * 4.8 + vec2(3.7, 1.9)) * 0.38;
          float vergeAlpha = 1.0 - smoothstep(0.60 + vergeN * 0.24, 0.95 + vergeN * 0.05, edgeAbs);
          diffuseColor.a *= vergeAlpha;
          if (diffuseColor.a < 0.015) discard;

          float dMacro = dirtNoise(dWp * 0.22);
          float dMicro = dirtNoise(dWp * 1.65);
          vec2 rp = evalDirtRutAndPuddle(dWp, edgeAbs);
          float postRainDamp = clamp((0.98 - vDirtWorldPos.y) * 2.6, 0.0, 0.62);
          vec3 loamyCol = diffuseColor.rgb * (0.80 + 0.26 * dMacro + 0.08 * dMicro) * (1.0 - postRainDamp * 0.28);
          // Blend damp mossy turf along outer shoulders + glossy dark mud in wheel/footpath ruts & puddles
          float turfShoulder = smoothstep(0.54, 0.88, edgeAbs);
          loamyCol = mix(loamyCol, loamyCol * vec3(0.56, 0.74, 0.44), turfShoulder * 0.58);
          loamyCol *= mix(1.0, 0.80, rp.x * 0.55);
          loamyCol *= mix(1.0, 0.50, rp.y);
          diffuseColor.rgb = loamyCol;
          `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          float nEdgeAbs = abs(vDirtRibbonUv.x - 0.5) * 2.0;
          vec2 nRp = evalDirtRutAndPuddle(vDirtWorldPos.xz, nEdgeAbs);
          vec3 dirtUpView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          // Smooth compacted footpaths & mirror-flat rainwater puddles so road never looks like uniform sandpaper!
          normal = normalize(mix(normal, dirtUpView, clamp(0.32 + nRp.x * 0.30 + nRp.y * 0.88, 0.0, 0.94)));
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float rEdgeAbs = abs(vDirtRibbonUv.x - 0.5) * 2.0;
          vec2 rRp = evalDirtRutAndPuddle(vDirtWorldPos.xz, rEdgeAbs);
          float dampRough = clamp((0.98 - vDirtWorldPos.y) * 2.6, 0.0, 0.62);
          float baseDirtRough = mix(0.84, 0.44, max(dampRough, rRp.x * 0.65));
          roughnessFactor = mix(baseDirtRough, 0.082, rRp.y * 0.94);
          `
        );
  };

  // Isotropic organic ripple heightmap for water (eliminates 16x4 rectangular wood-grain grid on ponds!)
  const watSz = 256;
  const watH = new Float32Array(watSz * watSz);
  for (let y = 0; y < watSz; y++) {
    const v = y / watSz;
    for (let x = 0; x < watSz; x++) {
      const u = x / watSz;
      const r1 = tileFbm(u, v, 6, 3);
      const r2 = tileFbm(u + 0.37, v + 0.61, 12, 3);
      watH[y * watSz + x] = r1 * 0.58 + r2 * 0.42;
    }
  }
  const waterNormal = heightBufferToNormalTexture(watH, watSz, watSz, 0.85, 5, 5);

  // Màu nước phù sa Sông Châu Giang trầm ấm tự nhiên (opaque depth-writing PBR + custom wave glint for Early-Z!)
  const riverWaterMat = injectNextGenWaterShader(
    new THREE.MeshStandardMaterial({
      color: 0x3b4a30,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      roughness: 0.16,
      metalness: 0.08,
      transparent: false,
      depthWrite: true,
      envMapIntensity: 0.62,
      side: THREE.FrontSide,
    }),
    { flowSpeed: 0.34, waveScale: 0.38, glintAmp: 1.22 }
  );

  // Màu nước xanh rêu ngọc Ao Làng sâu lắng phản chiếu dịu tự nhiên (opaque depth-writing PBR)
  const pondWaterMat = injectNextGenWaterShader(
    new THREE.MeshStandardMaterial({
      color: 0x16362a,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.09, 0.09),
      roughness: 0.13,
      metalness: 0.1,
      transparent: false,
      depthWrite: true,
      envMapIntensity: 0.68,
      side: THREE.FrontSide,
    }),
    { flowSpeed: 0.12, waveScale: 0.52, glintAmp: 1.02 }
  );

  const woodPlankArmPh = makePlaceholderTex(240, 214, 0, 2, 2, false);
  const woodPlanksMat = new THREE.MeshStandardMaterial({
    map: makePlaceholderTex(110, 88, 66, 2, 2, true),
    normalMap: makePlaceholderTex(128, 128, 255, 2, 2, false),
    roughnessMap: woodPlankArmPh,
    aoMap: woodPlankArmPh,
    color: 0x9c8468,
    roughness: 0.8,
    metalness: 0.02,
  });

  const gateWoodArmPh = makePlaceholderTex(240, 224, 0, 2, 2, false);
  const ancientGateWoodMat = new THREE.MeshStandardMaterial({
    map: makePlaceholderTex(92, 71, 53, 2, 2, true),
    normalMap: makePlaceholderTex(128, 128, 255, 2, 2, false),
    roughnessMap: gateWoodArmPh,
    aoMap: gateWoodArmPh,
    color: 0x5c4735,
    roughness: 0.88,
    metalness: 0.02,
  });

  const paddyWaterMat = new THREE.MeshStandardMaterial({
    color: 0x22382b,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.14, 0.14),
    roughness: 0.12,
    metalness: 0.55,
    transparent: true,
    opacity: 0.85,
    envMapIntensity: 1.45,
  });

  const crimsonLacquerMat = new THREE.MeshStandardMaterial({
    color: 0x611610,
    roughness: 0.26,
    metalness: 0.14,
  });

  const antiqueGoldMat = new THREE.MeshStandardMaterial({
    color: 0xcf9f44,
    roughness: 0.28,
    metalness: 0.86,
  });

  const agedBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x5c4a30,
    roughness: 0.36,
    metalness: 0.86,
  });

  const redSilkLanternMat = new THREE.MeshStandardMaterial({
    color: 0xb82218,
    emissive: 0xd93818,
    emissiveIntensity: 1.1,
    roughness: 0.55,
  });

  // Men gốm da lươn Phù Lãng (Glazed eel-skin brown stoneware!)
  const phuLangCeramicMat = new THREE.MeshStandardMaterial({
    color: 0x4a2916,
    roughness: 0.22,
    metalness: 0.1,
  });

  return {
    ironwoodMat,
    roofTileMat,
    courtyardBrickMat,
    redBrickWallMat,
    plasterWallMat,
    limePlasterWallMat,
    ancientGateLimeMat,
    lateriteMat,
    bluestoneMat,
    thatchMat,
    mudWallMat,
    dirtPathMat,
    riverWaterMat,
    pondWaterMat,
    paddyWaterMat,
    crimsonLacquerMat,
    antiqueGoldMat,
    agedBronzeMat,
    redSilkLanternMat,
    phuLangCeramicMat,
    woodPlanksMat,
    ancientGateWoodMat,
    waterNormal,
    _lazyFallbacks: {
      getLazyRoofTileFallback,
      getLazyBrickFallback,
      getLazyLimeFallback,
      getLazyThatchFallback,
      mudC,
      mudH,
      latH,
    },
  };
}

/**
 * Streams Photogrammetry PBR Scans (`/textures/pbr/*`, GPU-capped at crisp 1024×1024 with zero CPU bitmap retention)
 * onto architectural, road, courtyard, thatch, stone, and timber surfaces while preserving the horror-night environment map.
 */
export function upgradeMaterialsWithScannedPBR(mats, renderer, _scene, assetManager = null) {
  if (typeof Image === 'undefined' || !renderer) return Promise.resolve();

  const maxAniso = Math.min(8, renderer.capabilities?.getMaxAnisotropy?.() || 8);
  const texLoader = new THREE.TextureLoader();

  function loadScannedSet(prefix, rx, ry) {
    if (assetManager && typeof assetManager.loadKTX2 === 'function') {
      return Promise.all([
        assetManager.loadKTX2(`/textures/pbr/${prefix}_diff.ktx2`, rx, ry, true, 0),
        assetManager.loadKTX2(`/textures/pbr/${prefix}_nor.ktx2`, rx, ry, false, 0),
        assetManager.loadKTX2(`/textures/pbr/${prefix}_arm.ktx2`, rx, ry, false, 0),
      ])
        .then(([diff, nor, arm]) => ({ diff, nor, arm }))
        .catch(() => loadJpgFallback(prefix, rx, ry));
    }
    return loadJpgFallback(prefix, rx, ry);
  }

  function loadJpgFallback(prefix, rx, ry) {
    return Promise.all([
      texLoader.loadAsync(`/textures/pbr/${prefix}_diff.jpg`),
      texLoader.loadAsync(`/textures/pbr/${prefix}_nor.jpg`),
      texLoader.loadAsync(`/textures/pbr/${prefix}_arm.jpg`),
    ]).then(([diff, nor, arm]) => {
      diff.colorSpace = THREE.SRGBColorSpace;
      for (const t of [diff, nor, arm]) {
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rx, ry);
        t.anisotropy = maxAniso;
        t.needsUpdate = true;
      }
      return { diff, nor, arm };
    });
  }

  const fb = mats._lazyFallbacks;
  const jobs = [
    // 1. Courtyard & Village Brick Streets (`mossy_brick_floor` KTX2 + Night-Dew Wetness crevices!)
    loadScannedSet('courtyard_brick', 1, 1)
      .then(({ diff, nor, arm }) => {
        disposePlaceholderSlots(mats.courtyardBrickMat);
        mats.courtyardBrickMat.map = diff;
        mats.courtyardBrickMat.normalMap = nor;
        mats.courtyardBrickMat.normalScale = new THREE.Vector2(1.18, 1.18);
        mats.courtyardBrickMat.roughnessMap = arm;
        mats.courtyardBrickMat.aoMap = arm;
        mats.courtyardBrickMat.aoMapIntensity = 0.92;
        mats.courtyardBrickMat.color.setHex(0xc87f60);
        mats.courtyardBrickMat.roughness = 0.68;
        mats.courtyardBrickMat.needsUpdate = true;
      })
      .catch((err) => {
        console.warn('[PBR] courtyard_brick warning, generating procedural fallback:', err);
        if (fb?.getLazyBrickFallback) {
          const b = fb.getLazyBrickFallback();
          disposePlaceholderSlots(mats.courtyardBrickMat);
          mats.courtyardBrickMat.map = toTexture(b.brickC, 8, 6);
          mats.courtyardBrickMat.normalMap = heightBufferToNormalTexture(b.brickH, b.bSz, b.bSz, 3.4, 8, 6);
          mats.courtyardBrickMat.roughnessMap = toTexture(b.brickRoughC, 8, 6, false);
          mats.courtyardBrickMat.needsUpdate = true;
        }
      }),

    // 2. Ancient Red Brick Walls & Gates (`medieval_red_brick` KTX2 scan — high grazing relief)
    loadScannedSet('red_brick_wall', 1, 1)
      .then(({ diff, nor, arm }) => {
        disposePlaceholderSlots(mats.redBrickWallMat);
        mats.redBrickWallMat.map = diff;
        mats.redBrickWallMat.normalMap = nor;
        mats.redBrickWallMat.normalScale = new THREE.Vector2(1.48, 1.48);
        mats.redBrickWallMat.roughnessMap = arm;
        mats.redBrickWallMat.aoMap = arm;
        mats.redBrickWallMat.aoMapIntensity = 0.94;
        mats.redBrickWallMat.color.setHex(0xc98268);
        mats.redBrickWallMat.roughness = 0.92;
        mats.redBrickWallMat.needsUpdate = true;
      })
      .catch((err) => {
        console.warn('[PBR] red_brick_wall warning, generating procedural fallback:', err);
        if (fb?.getLazyBrickFallback) {
          const b = fb.getLazyBrickFallback();
          disposePlaceholderSlots(mats.redBrickWallMat);
          mats.redBrickWallMat.map = toTexture(b.brickC, 4, 2);
          mats.redBrickWallMat.normalMap = heightBufferToNormalTexture(b.brickH, b.bSz, b.bSz, 3.5, 4, 2);
          mats.redBrickWallMat.needsUpdate = true;
        }
      }),

    // 3. Aged Clay Roof Tiles (`clay_roof_tiles_02` KTX2 + night dew sheen)
    loadScannedSet('roof_tile', 3, 2)
      .then(({ diff, nor, arm }) => {
        disposePlaceholderSlots(mats.roofTileMat);
        mats.roofTileMat.map = diff;
        mats.roofTileMat.normalMap = nor;
        mats.roofTileMat.normalScale = new THREE.Vector2(1.32, 1.32);
        mats.roofTileMat.roughnessMap = arm;
        mats.roofTileMat.aoMap = arm;
        mats.roofTileMat.color.setHex(0x9a5c44);
        mats.roofTileMat.roughness = 0.82;
        mats.roofTileMat.needsUpdate = true;
        if (mats.onRoofTileUpgraded) mats.onRoofTileUpgraded({ diff, nor, arm });
      })
      .catch((err) => {
        console.warn('[PBR] roof_tile warning, generating procedural fallback:', err);
        if (fb?.getLazyRoofTileFallback) {
          const t = fb.getLazyRoofTileFallback();
          disposePlaceholderSlots(mats.roofTileMat);
          mats.roofTileMat.map = t.diff;
          mats.roofTileMat.normalMap = t.nor;
          mats.roofTileMat.roughnessMap = t.arm;
          mats.roofTileMat.aoMap = t.arm;
          mats.roofTileMat.needsUpdate = true;
          if (mats.onRoofTileUpgraded) mats.onRoofTileUpgraded(t);
        }
      }),

    // 4. Layered Thatch Straw Roofs & Hayricks (`thatch_roof_angled` KTX2 scan)
    loadScannedSet('thatch_straw', 2, 2)
      .then(({ diff, nor, arm }) => {
        disposePlaceholderSlots(mats.thatchMat);
        mats.thatchMat.map = diff;
        mats.thatchMat.normalMap = nor;
        mats.thatchMat.normalScale = new THREE.Vector2(1.42, 1.42);
        mats.thatchMat.roughnessMap = arm;
        mats.thatchMat.aoMap = arm;
        mats.thatchMat.color.setHex(0xc8b48a);
        mats.thatchMat.roughness = 0.96;
        mats.thatchMat.needsUpdate = true;
        if (mats.onThatchUpgraded) mats.onThatchUpgraded({ diff, nor, arm });
      })
      .catch((err) => {
        console.warn('[PBR] thatch_straw warning, generating procedural fallback:', err);
        if (fb?.getLazyThatchFallback) {
          const th = fb.getLazyThatchFallback();
          disposePlaceholderSlots(mats.thatchMat);
          mats.thatchMat.map = th.diff;
          mats.thatchMat.normalMap = th.nor;
          mats.thatchMat.needsUpdate = true;
        }
      }),

    // 5. Chiselled Thanh Hóa Bluestone Docks & Pillars (`cobblestone_large_01` KTX2 + wet night stone glint)
    loadScannedSet('bluestone', 1, 1)
      .then(({ diff, nor, arm }) => {
        disposePlaceholderSlots(mats.bluestoneMat);
        mats.bluestoneMat.map = diff;
        mats.bluestoneMat.normalMap = nor;
        mats.bluestoneMat.normalScale = new THREE.Vector2(1.38, 1.38);
        mats.bluestoneMat.roughnessMap = arm;
        mats.bluestoneMat.aoMap = arm;
        mats.bluestoneMat.color.setHex(0x7c8684);
        mats.bluestoneMat.roughness = 0.68;
        mats.bluestoneMat.needsUpdate = true;
      })
      .catch((err) => {
        console.warn('[PBR] bluestone warning, generating procedural fallback:', err);
        if (fb?.latH) {
          disposePlaceholderSlots(mats.bluestoneMat);
          mats.bluestoneMat.normalMap = heightBufferToNormalTexture(fb.latH, 256, 256, 2.4, 2, 2);
          mats.bluestoneMat.needsUpdate = true;
        }
      }),

    // 6. Packed Rural Dirt Paths with Fallen Leaves (`brown_mud_leaves_01` KTX2 — warm loamy earth, never black ink!)
    loadScannedSet('dirt_path', 1, 1)
      .then(({ diff, nor, arm }) => {
        disposePlaceholderSlots(mats.dirtPathMat);
        mats.dirtPathMat.map = diff;
        mats.dirtPathMat.normalMap = nor;
        mats.dirtPathMat.normalScale = new THREE.Vector2(0.56, 0.56);
        mats.dirtPathMat.roughnessMap = arm;
        mats.dirtPathMat.aoMap = arm;
        mats.dirtPathMat.color.setHex(0xe2ccb0);
        mats.dirtPathMat.roughness = 0.82;
        mats.dirtPathMat.needsUpdate = true;
      })
      .catch((err) => {
        console.warn('[PBR] dirt_path warning, generating procedural fallback:', err);
        if (fb?.mudC && fb?.mudH) {
          disposePlaceholderSlots(mats.dirtPathMat);
          mats.dirtPathMat.map = toTexture(fb.mudC, 12, 2);
          mats.dirtPathMat.normalMap = heightBufferToNormalTexture(fb.mudH, 256, 256, 1.35, 12, 2);
          mats.dirtPathMat.needsUpdate = true;
        }
      }),

    // 7. Weathered Brown Timber Planks (`weathered_brown_planks` KTX2 — sharp wood grain under lantern)
    loadScannedSet('wood_planks', 2, 2)
      .then(({ diff, nor, arm }) => {
        disposePlaceholderSlots(mats.woodPlanksMat);
        mats.woodPlanksMat.map = diff;
        mats.woodPlanksMat.normalMap = nor;
        mats.woodPlanksMat.normalScale = new THREE.Vector2(1.38, 1.38);
        mats.woodPlanksMat.roughnessMap = arm;
        mats.woodPlanksMat.aoMap = arm;
        mats.woodPlanksMat.color.setHex(0xb39a7d);
        mats.woodPlanksMat.roughness = 0.84;
        mats.woodPlanksMat.needsUpdate = true;
        if (mats.ancientGateWoodMat) {
          disposePlaceholderSlots(mats.ancientGateWoodMat);
          mats.ancientGateWoodMat.map = diff;
          mats.ancientGateWoodMat.normalMap = nor;
          mats.ancientGateWoodMat.normalScale = new THREE.Vector2(1.52, 1.52);
          mats.ancientGateWoodMat.roughnessMap = arm;
          mats.ancientGateWoodMat.aoMap = arm;
          mats.ancientGateWoodMat.color.setHex(0x634d3a);
          mats.ancientGateWoodMat.roughness = 0.88;
          mats.ancientGateWoodMat.needsUpdate = true;
        }
        if (mats.onWoodPlanksUpgraded) mats.onWoodPlanksUpgraded({ diff, nor, arm });
      })
      .catch((err) => {
        console.warn('[PBR] wood_planks warning, falling back to ironwood textures:', err);
        disposePlaceholderSlots(mats.woodPlanksMat);
        mats.woodPlanksMat.map = mats.ironwoodMat.map;
        mats.woodPlanksMat.normalMap = mats.ironwoodMat.normalMap;
        mats.woodPlanksMat.needsUpdate = true;
        if (mats.ancientGateWoodMat) {
          disposePlaceholderSlots(mats.ancientGateWoodMat);
          mats.ancientGateWoodMat.map = mats.ironwoodMat.map;
          mats.ancientGateWoodMat.normalMap = mats.ironwoodMat.normalMap;
          mats.ancientGateWoodMat.needsUpdate = true;
        }
      }),

    // 8. Poly Haven CC0 Weathered Rough Lime Plaster (`rough_plaster_03` KTX2 — high grazing relief)
    loadScannedSet('lime_plaster', 1, 1)
      .then(({ diff, nor, arm }) => {
        for (const targetLime of [mats.limePlasterWallMat, mats.ancientGateLimeMat]) {
          if (!targetLime) continue;
          disposePlaceholderSlots(targetLime);
          targetLime.map = diff;
          targetLime.normalMap = nor;
          targetLime.normalScale = new THREE.Vector2(1.48, 1.48);
          targetLime.roughnessMap = arm;
          targetLime.aoMap = arm;
          targetLime.aoMapIntensity = 0.88;
          targetLime.roughness = 0.93;
          targetLime.needsUpdate = true;
        }
        if (mats.onLimePlasterUpgraded) mats.onLimePlasterUpgraded({ diff, nor, arm });
      })
      .catch((err) => {
        console.warn('[PBR] lime_plaster warning, generating procedural fallback:', err);
        if (fb?.getLazyLimeFallback) {
          const lm = fb.getLazyLimeFallback();
          for (const targetLime of [mats.limePlasterWallMat, mats.ancientGateLimeMat]) {
            if (!targetLime) continue;
            disposePlaceholderSlots(targetLime);
            targetLime.map = toTexture(lm.limeC, 2, 1);
            targetLime.normalMap = heightBufferToNormalTexture(lm.limeH, 256, 256, 3.2, 2, 1);
            targetLime.needsUpdate = true;
          }
        }
      }),
  ];

  return Promise.allSettled(jobs);
}

export function createCalligraphyPlaqueMaterial({
  width = 512,
  height = 192,
  bgColor = '#3a0e0a',
  borderColor = '#c4963f',
  textColor = '#e6c267',
  lines = ['武 大 古 村'],
  subline = '',
  vertical = false,
}) {
  const c = makeCanvas(width, height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = Math.max(4, Math.min(width, height) * 0.036);
  ctx.strokeRect(10, 10, width - 20, height - 20);
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (vertical) {
    const chars = lines[0].split('');
    const fs = Math.floor(Math.min(width * 0.56, (height - 76) / Math.max(chars.length, 1)));
    ctx.font = `700 ${fs}px "Noto Serif", Georgia, serif`;
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, width / 2, 44 + ((height - 88) * (idx + 0.5)) / chars.length);
    });
  } else {
    const fs = Math.floor(height * (subline ? 0.36 : 0.46));
    ctx.font = `700 ${fs}px "Noto Serif", Georgia, serif`;
    ctx.fillText(lines[0], width / 2, subline ? height * 0.42 : height * 0.52);
    if (subline) {
      ctx.font = `600 ${Math.floor(height * 0.14)}px "Noto Serif", Georgia, serif`;
      ctx.fillStyle = '#d4be8c';
      ctx.fillText(subline, width / 2, height * 0.77);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.32,
    metalness: 0.44,
  });
}
