import * as THREE from 'three';
import { PERF_LOD_CONFIG } from '../config/villageArtConfig.js';
import {
  TRANSLUCENT_FX_LAYER,
  fogUniforms,
  bindVolumetricFogToScene,
} from './shaders/volumetricFogShader.js';
import { waterUniforms } from './shaders/waterAndWindShaders.js';
import { brickRain, reducedMotion } from './shaders/weatherMotion.js';
import {
  makeSoftRadialTexture,
  ensureSpriteNormals,
  createPlayerLanternRig,
} from './systems/playerLanternRig.js';

export { createPlayerLanternRig };

function makeShroudedMoonTexture() {
  const sz = 256;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  const cx = 128;
  const cy = 128;
  const discR = 64;

  ctx.clearRect(0, 0, sz, sz);

  // Soft outer icy-silver atmospheric aureole around the lunar limb (zero square border)
  const corona = ctx.createRadialGradient(cx, cy, discR * 0.88, cx, cy, 126);
  corona.addColorStop(0.0, 'rgba(214, 234, 250, 0.58)');
  corona.addColorStop(0.26, 'rgba(154, 194, 226, 0.26)');
  corona.addColorStop(0.62, 'rgba(96, 138, 176, 0.08)');
  corona.addColorStop(1.0, 'rgba(38, 62, 88, 0.0)');
  ctx.fillStyle = corona;
  ctx.fillRect(0, 0, sz, sz);

  // Crisp luminous alabaster-silver full moon disc with subtle optical limb darkening
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, discR, 0, Math.PI * 2);
  ctx.clip();

  const discGrad = ctx.createRadialGradient(cx - 10, cy - 10, 6, cx, cy, discR);
  discGrad.addColorStop(0.0, 'rgba(250, 252, 248, 1.0)');
  discGrad.addColorStop(0.62, 'rgba(238, 244, 246, 0.99)');
  discGrad.addColorStop(0.88, 'rgba(212, 224, 233, 0.97)');
  discGrad.addColorStop(1.0, 'rgba(182, 200, 214, 0.92)');
  ctx.fillStyle = discGrad;
  ctx.fillRect(cx - discR, cy - discR, discR * 2, discR * 2);

  // Authentic lunar maria seas (Mare Imbrium, Serenitatis, Tranquillitatis, Procellarum — deepened contrast for HDR AgX!)
  const maria = [
    [cx - 18, cy - 14, 22, 0.48],
    [cx + 8, cy - 16, 16, 0.44],
    [cx + 21, cy + 1, 17, 0.46],
    [cx - 26, cy + 9, 20, 0.40],
    [cx - 6, cy + 8, 15, 0.36],
    [cx + 14, cy + 19, 13, 0.34],
    [cx + 30, cy - 11, 10, 0.38],
    [cx - 12, cy - 31, 12, 0.30],
  ];
  for (let i = 0; i < maria.length; i++) {
    const [mx, my, mr, ma] = maria[i];
    const mg = ctx.createRadialGradient(mx, my, mr * 0.14, mx, my, mr);
    mg.addColorStop(0.0, `rgba(62, 84, 108, ${ma})`);
    mg.addColorStop(0.62, `rgba(82, 104, 126, ${(ma * 0.65).toFixed(3)})`);
    mg.addColorStop(1.0, 'rgba(130, 152, 172, 0.0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle bright southern highland craters (Tycho / Copernicus ejecta hints)
  const craters = [
    [cx - 7, cy + 34, 5.5, 0.22],
    [cx - 20, cy + 2, 4.2, 0.18],
    [cx + 17, cy - 26, 3.8, 0.16],
  ];
  for (let i = 0; i < craters.length; i++) {
    const [qx, qy, qr, qa] = craters[i];
    ctx.strokeStyle = `rgba(255, 255, 252, ${qa})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(qx, qy, qr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Feather the 1.5px lunar limb softly into the corona
  ctx.strokeStyle = 'rgba(216, 232, 246, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, discR - 0.4, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildProceduralBatBaseGeometry() {
  // 22-triangle (66-vertex) gothic scalloped chiropteran bat silhouette (`Dơi đêm Bắc Bộ`):
  // Compact eared head + tapered body + left/right 4-panel cambered wings with 3 scalloped membrane arches!
  const positions = [];
  const wingCoords = [];
  const pushTri = (ax, ay, az, aw, bx, by, bz, bw, cx, cy, cz, cw) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    wingCoords.push(aw, bw, cw);
  };

  // Torso, head & twin pointed bat ears (|x| <= 0.075, wingCoord = 0)
  pushTri(0.0, 0.015, 0.20, 0.0, -0.068, 0.0, 0.05, 0.04, 0.068, 0.0, 0.05, 0.04);
  pushTri(-0.068, 0.0, 0.05, 0.04, 0.0, -0.01, -0.23, 0.0, 0.068, 0.0, 0.05, 0.04);
  // Left & right pointed ears
  pushTri(-0.042, 0.02, 0.17, 0.0, -0.014, 0.02, 0.19, 0.0, -0.036, 0.045, 0.27, 0.0);
  pushTri(0.014, 0.02, 0.19, 0.0, 0.042, 0.02, 0.17, 0.0, 0.036, 0.045, 0.27, 0.0);
  // Split tail membrane cusps
  pushTri(-0.048, 0.0, -0.08, 0.03, -0.095, -0.005, -0.21, 0.08, 0.0, -0.01, -0.24, 0.0);
  pushTri(0.0, -0.01, -0.24, 0.0, 0.095, -0.005, -0.21, 0.08, 0.048, 0.0, -0.08, 0.03);

  // Symmetric 4-panel scalloped bat wings (s = -1 left, s = +1 right)
  const panels = [
    // [x0, zLead0, zTrail0, w0,  x1, zLead1, zTrail1, w1, archLift]
    [0.065, 0.11, -0.14, 0.06, 0.24, 0.20, -0.05, 0.28, 0.018],
    [0.24, 0.20, -0.05, 0.28, 0.45, 0.23, -0.15, 0.54, 0.032],
    [0.45, 0.23, -0.15, 0.54, 0.65, 0.14, -0.06, 0.80, 0.026],
    [0.65, 0.14, -0.06, 0.80, 0.84, -0.07, -0.17, 1.00, 0.010],
  ];
  for (const s of [-1, 1]) {
    for (let i = 0; i < panels.length; i++) {
      const [x0, zl0, zt0, w0, x1, zl1, zt1, w1, lift] = panels[i];
      if (s > 0) {
        pushTri(x0, lift * 0.5, zl0, w0, x1, lift, zl1, w1, x1, 0.0, zt1, w1);
        pushTri(x0, lift * 0.5, zl0, w0, x1, 0.0, zt1, w1, x0, 0.0, zt0, w0);
      } else {
        pushTri(-x0, lift * 0.5, zl0, w0, -x1, 0.0, zt1, w1, -x1, lift, zl1, w1);
        pushTri(-x0, lift * 0.5, zl0, w0, -x0, 0.0, zt0, w0, -x1, 0.0, zt1, w1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('aWingCoord', new THREE.BufferAttribute(new Float32Array(wingCoords), 1));
  return geo;
}

/**
 * Dedicated Folk-Horror & Mystery Investigation Night Atmosphere ("Màn Đêm Sương Mù U Ám"):
 * - Storm-shrouded cold midnight sky & pale veiled moon (all daytime/dusk/rain presets removed)
 * - Oppressive cold slate ground fog (`FogExp2`) + 96 low-lying crawling mist wisps over alleys, ponds & kilns
 * - Dramatic warm-vs-cold chiaroscuro between flickering village oil lamps/hearths and cold moonlight
 * - Eerie pale-jade night fireflies / will-o'-the-wisps along bamboo banks & ponds
 */
export function createAtmosphereAndEffects(scene, registry, audio = null) {
  const root = new THREE.Group();
  root.name = 'Khi_Quyen_Dem_Suong_Mu_Pha_An';
  root.matrixAutoUpdate = false;
  scene.add(root);

  // Lowered ~19.9-deg cold full moon azimuth/elevation so the cratered lunar disc & Mie corona
  // frame Đình Làng's curved roofs, Cây Đa's crown, and Tháp Lò Gạch Cũ in normal 1st-person view!
  const moonDir = new THREE.Vector3(0.42, 0.34, -0.84).normalize();
  fogUniforms.uFogMoonDir.value.copy(moonDir);

  // 1. BROODING PRUSSIAN-INDIGO STORM-CLOUD SKY DOME & MULTI-LOBE SILVER MIE LUNAR CORONA
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x040a14) },
    uMidColor: { value: new THREE.Color(0x0b1a2c) },
    uHorizonColor: { value: new THREE.Color(0x1d2d3e) },
    uGroundColor: { value: new THREE.Color(0x111b26) },
    uSunDir: { value: moonDir.clone() },
    uSunGlowColor: { value: new THREE.Color(0xbce0fa) },
    uSunGlowStrength: { value: 0.42 },
    uCloudOpacity: { value: 0.94 },
    uCloudLitColor: { value: new THREE.Color(0x1a3048) },
    uCloudShadowColor: { value: new THREE.Color(0x050b14) },
    uTime: { value: 0 },
    uFogHorizonBlend: { value: 1.0 },
    uFogLightning: { value: 0.0 },
    uBoltDir: { value: new THREE.Vector3(-0.55, 0.36, -0.75).normalize() },
    uBoltSeed: { value: 17.3 },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthTest: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      precision highp float;
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlowColor;
      uniform float uSunGlowStrength;
      uniform float uCloudOpacity;
      uniform vec3 uCloudLitColor;
      uniform vec3 uCloudShadowColor;
      uniform float uTime;
      uniform float uFogHorizonBlend;
      uniform float uFogLightning;
      uniform vec3 uBoltDir;
      uniform float uBoltSeed;
      varying vec3 vWorldDir;

      float hashSky(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float noiseSky(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hashSky(i), hashSky(i + vec2(1.0, 0.0)), u.x),
          mix(hashSky(i + vec2(0.0, 1.0)), hashSky(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbmClouds(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noiseSky(p);
          p = rot * p * 2.07 + vec2(13.7, 7.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = d.y;
        vec3 sDir = normalize(uSunDir);
        vec3 col;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.30, h);
          float t2 = smoothstep(0.20, 0.88, h);
          col = mix(uHorizonColor, uMidColor, t1);
          col = mix(col, uTopColor, t2);
        } else {
          col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.28, h));
        }

        float sunDot = max(dot(d, sDir), 0.0);

        if (h > 0.02 && uCloudOpacity > 0.01) {
          float skyT = mod(uTime, 7200.0);
          vec2 skyUv = d.xz / (h + 0.16) * 1.45;
          vec2 wind = vec2(skyT * 0.0065, skyT * 0.0034);
          float baseC = fbmClouds(skyUv + wind);
          float billow = fbmClouds(skyUv * 2.35 - wind * 1.3 + vec2(baseC * 0.65));
          float density = smoothstep(0.32, 0.80, baseC * 0.66 + billow * 0.40);

          if (density > 0.005) {
            vec2 sunStep = sDir.xz * 0.14;
            float thicknessToSun = fbmClouds(skyUv + wind + sunStep);
            float selfLit = clamp(1.0 - (thicknessToSun - baseC) * 2.5 + h * 0.18, 0.05, 1.0);
            float sd14 = pow(sunDot, 14.0);
            float sd48 = pow(sunDot, 48.0);
            // Tight glowing cyan-silver cloud rim around the full moon while keeping >16-deg sky deep midnight Prussian blue!
            float thinEdge = (1.0 - density * 0.54) * (0.45 + 0.75 * billow);

            vec3 cloudCol = mix(uCloudShadowColor, uCloudLitColor, selfLit);
            cloudCol += (vec3(0.32, 0.56, 0.80) * sd14 * 0.55 + uSunGlowColor * sd48 * 1.35) * thinEdge * (0.55 + uSunGlowStrength);

            float horizonFade = smoothstep(0.05, 0.22, h);
            col = mix(col, cloudCol, density * horizonFade * uCloudOpacity);
          }
        }

        // Procedural Forked Sky Lightning Bolt & Internal Storm-Cloud Flash (Sam chop rach bau troi dem kinh di!)
        if (uFogLightning > 0.015 && h > 0.015) {
          vec2 bHoriz = normalize(uBoltDir.xz + vec2(0.0001, 0.0));
          vec2 dHoriz = normalize(d.xz + vec2(0.0001, 0.0));
          float bx = dHoriz.x * (-bHoriz.y) + dHoriz.y * bHoriz.x;
          float bForward = dot(dHoriz, bHoriz);

          // Wide eerie electric-blue thunderhead sheet glow around strike azimuth
          float sheetGlow = pow(max(dot(d, normalize(uBoltDir)), 0.0), 3.2);
          col += vec3(0.32, 0.46, 0.72) * sheetGlow * uFogLightning * 1.15;

          if (bForward > 0.35 && h < 0.80) {
            float zig1 = (noiseSky(vec2(h * 13.0, uBoltSeed)) - 0.5) * 0.13;
            float zig2 = (noiseSky(vec2(h * 37.0, uBoltSeed * 1.73)) - 0.5) * 0.046;
            float zig3 = (noiseSky(vec2(h * 89.0, uBoltSeed * 2.41)) - 0.5) * 0.016;
            float trunkX = zig1 + zig2 + zig3;
            float topMask = smoothstep(0.79, 0.66, h) * smoothstep(0.02, 0.10, h);
            float dMain = abs(bx - trunkX);
            float boltCore = exp(-dMain * 340.0) * topMask;
            float boltCorona = exp(-dMain * 46.0) * 0.55 * topMask;

            // Left & right forked lightning branches splitting below h = 0.54 and h = 0.40!
            float br1Mask = smoothstep(0.54, 0.49, h) * smoothstep(0.14, 0.26, h);
            float br1X = trunkX + (0.54 - h) * 0.42 + (noiseSky(vec2(h * 43.0, uBoltSeed + 9.1)) - 0.5) * 0.035;
            float dBr1 = abs(bx - br1X);
            float br1 = (exp(-dBr1 * 420.0) * 0.85 + exp(-dBr1 * 65.0) * 0.32) * br1Mask;

            float br2Mask = smoothstep(0.41, 0.36, h) * smoothstep(0.08, 0.18, h);
            float br2X = trunkX - (0.41 - h) * 0.48 + (noiseSky(vec2(h * 51.0, uBoltSeed + 21.7)) - 0.5) * 0.032;
            float dBr2 = abs(bx - br2X);
            float br2 = (exp(-dBr2 * 440.0) * 0.80 + exp(-dBr2 * 70.0) * 0.28) * br2Mask;

            float totalBolt = clamp(boltCore + boltCorona + br1 + br2, 0.0, 1.6);
            col += (vec3(1.15, 1.25, 1.40) * (boltCore + br1 + br2) + vec3(0.52, 0.68, 0.98) * boltCorona) * (uFogLightning * 1.85);
            col = mix(col, vec3(0.99, 0.995, 1.0), clamp(totalBolt * uFogLightning * 0.92, 0.0, 0.98));
          }
        }

        // Tight multi-lobe icy cyan-silver Mie lunar corona (keeps outer sky deep Prussian midnight blue!)
        vec3 mieHaloCol = vec3(0.18, 0.36, 0.56) * pow(sunDot, 12.0) * 0.22
                        + vec3(0.52, 0.76, 0.96) * pow(sunDot, 42.0) * 0.48
                        + vec3(0.88, 0.96, 1.00) * pow(sunDot, 140.0) * 0.65;
        col += mieHaloCol * (0.50 + uSunGlowStrength * 0.92);

        // 1:1 Seamless Horizon Mist Melt: matches volumetricFogShader farLunarScatter identically below h <= 0.14
        // while lowering mistCeiling to ~0.24 so the ~20-deg moon (h = 0.34), clouds & bats read with full contrast!
        float md2 = sunDot * sunDot;
        float md4 = md2 * md2;
        float md16 = md4 * md4;
        vec3 farLunarScatter = vec3(0.028, 0.052, 0.080) * md4
                             + vec3(0.048, 0.082, 0.118) * md16
                             + vec3(0.24, 0.28, 0.34) * uFogLightning;
        float azim = atan(d.z, d.x);
        float mistT = mod(uTime, 7200.0);
        float mistWave = noiseSky(vec2(azim * 2.4 + mistT * 0.025, h * 7.0 - mistT * 0.015));
        vec3 horizonMistCol = uHorizonColor + farLunarScatter
                            + vec3(0.008, 0.012, 0.016) * (mistWave - 0.48) * smoothstep(0.06, 0.18, h);
        float mistCeiling = mix(0.15, 0.245, uFogHorizonBlend) + 0.032 * mistWave;
        float horizonMelt = (1.0 - smoothstep(0.14, mistCeiling, h)) * uFogHorizonBlend;
        col = mix(col, horizonMistCol, clamp(horizonMelt, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(680, 40, 24), skyMat);
  skyDome.renderOrder = 500; // Render at end of opaque pass so Early-Z rejects 60–85% of terrain/house-occluded sky pixels!
  skyDome.userData.skipGTAO = true;
  skyDome.frustumCulled = false;
  root.add(skyDome);

  // 2. FAINT CLOUD-VEILED STARS & SHROUDED COLD MOON
  const starCount = 720;
  const starPos = new Float32Array(starCount * 3);
  const starSeed = new Float32Array(starCount);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.18 + Math.random() * 0.82);
    const r = 580;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    starSeed[i] = Math.random() * Math.PI * 2;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSeed', new THREE.BufferAttribute(starSeed, 1));

  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.16 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      precision highp float;
      attribute float aSeed;
      varying float vTwinkle;
      uniform float uTime;
      void main() {
        float starT = mod(uTime, 628.31853);
        vTwinkle = 0.45 + 0.55 * sin(starT * 1.7 + aSeed * 6.28);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = 1.6 + 1.1 * vTwinkle;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vTwinkle;
      uniform float uOpacity;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.05, d) * vTwinkle * uOpacity;
        gl_FragColor = vec4(0.78, 0.86, 0.96, a);
      }
    `,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.userData.skipGTAO = true;
  stars.frustumCulled = false;
  root.add(stars);

  // Luminous 256x256 Cratered Full Moon Billboard with Premultiplied Disc + Pure Additive Corona (`fog: false`)
  const moonGeo = new THREE.PlaneGeometry(1, 1);
  const moonMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: makeShroudedMoonTexture() },
      uTime: { value: 0 },
      uMoonScale: { value: 90.0 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      precision highp float;
      uniform float uMoonScale;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvCenter = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mvCenter.xy += position.xy * uMoonScale;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uMap;
      uniform float uTime;
      varying vec2 vUv;

      float hashM(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }
      float noiseM(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hashM(i), hashM(i + vec2(1.0, 0.0)), u.x),
          mix(hashM(i + vec2(0.0, 1.0)), hashM(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec4 texel = texture2D(uMap, vUv);
        if (texel.a < 0.004) discard;

        float mT = mod(uTime, 7200.0);
        vec2 cUv = (vUv - 0.5) * 3.1 + vec2(mT * 0.018, -mT * 0.009);
        float c1 = noiseM(cUv);
        float c2 = noiseM(cUv * 2.15 - vec2(mT * 0.026, mT * 0.014));
        float wisp = smoothstep(0.46, 0.86, c1 * 0.62 + c2 * 0.42);
        float rNorm = length(vUv - 0.5) * 2.0; // 0.50 at lunar limb

        // Crisp circular disc mask vs outer pure-additive corona (outer alpha = 0 -> never darkens sky corona!)
        float inDisc = 1.0 - smoothstep(0.482, 0.512, rNorm);
        float edgeBias = smoothstep(0.28, 0.54, rNorm + (0.5 - vUv.y) * 0.18);
        float cloudVeil = wisp * edgeBias * 0.42;

        // Luminous 2.35x HDR alabaster disc with rich Mare Imbrium craters + optical UnrealBloomPass aura
        vec3 discHdr = texel.rgb * 2.35;
        vec3 veiledDisc = mix(discHdr, vec3(0.16, 0.30, 0.46), cloudVeil * 0.62);
        float discAlpha = inDisc * (0.98 - cloudVeil * 0.24);

        float outerMask = (1.0 - inDisc) * texel.a;
        vec3 outerCorona = vec3(0.42, 0.68, 0.92) * outerMask * (0.68 - wisp * 0.22);

        vec3 premultRgb = veiledDisc * discAlpha + outerCorona;
        gl_FragColor = vec4(premultRgb, clamp(discAlpha, 0.0, 1.0));
      }
    `,
  });
  const moonSprite = new THREE.Mesh(moonGeo, moonMat);
  moonSprite.userData.skipGTAO = true;
  moonSprite.frustumCulled = false;
  moonSprite.renderOrder = 510;
  moonSprite.position.copy(moonDir).multiplyScalar(440);
  root.add(moonSprite);

  // 3. COLD PRUSSIAN HEMISPHERE FILL & LOW-ANGLE GRAZING MOONLIGHT RIM (Warm-vs-Cold Chiaroscuro!)
  const isMobileTouch =
    typeof window !== 'undefined' &&
    (Boolean(window.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches) ||
      /iPhone|iPad|iPod|Android/i.test(navigator?.userAgent || '') ||
      (navigator?.platform === 'MacIntel' && Number(navigator?.maxTouchPoints) > 1));
  const baseHemiIntensity = isMobileTouch ? 0.54 : 0.24;
  const hemiGroundHex = isMobileTouch ? 0x16202c : 0x080b10;
  const hemiLight = new THREE.HemisphereLight(0x3b5570, hemiGroundHex, baseHemiIntensity);
  root.add(hemiLight);

  const activeMoonOffset = moonDir.clone().multiplyScalar(96.0);
  const keyLight = new THREE.DirectionalLight(0x8dbbe0, 0.62);
  keyLight.position.copy(activeMoonOffset);
  // Single-Dynamic-Shadow-Caster Web Horror Architecture:
  // Overcast moon provides soft ambient directional rim while Baked Architectural AO + Contact Decals
  // handle static crevices, freeing 100% of dynamic shadow budget for the player's handheld oil lamp!
  keyLight.castShadow = false;
  root.add(keyLight);
  root.add(keyLight.target);

  // AAA 3-Light Dynamic Oil-Lamp Pool (`POOL_SIZE = 3`):
  // All 25+ village lamps keep flickering flames + warm halo sprites, while only the 3 closest lamps
  // bind real GPU PointLights (fixed light count = zero shader recompilations & -85% pixel BRDF cost!).
  const LAMP_POOL_SIZE = 3;
  const fogLampSlots = [fogUniforms.uFogLamp0, fogUniforms.uFogLamp1, fogUniforms.uFogLamp2];
  const pooledVillageLights = [];
  for (let i = 0; i < LAMP_POOL_SIZE; i++) {
    const pl = new THREE.PointLight(0xff9b38, 0.0, 18.0, 1.55);
    pl.castShadow = false;
    pl.position.set(0, -500, 0);
    root.add(pl);
    pooledVillageLights.push(pl);
  }
  const _lampWorldPos = new THREE.Vector3();
  const _bestLamps = [
    { dSq: Infinity, x: 0, y: -500, z: 0, intensity: 0, dist: 16 },
    { dSq: Infinity, x: 0, y: -500, z: 0, intensity: 0, dist: 16 },
    { dSq: Infinity, x: 0, y: -500, z: 0, intensity: 0, dist: 16 },
  ];

  // Sync water shader to cold steel-cyan moonlight shimmer
  waterUniforms.uSunDir.value.copy(moonDir);
  waterUniforms.uSunColor.value.setHex(0x8fb8dc);
  waterUniforms.uGlintStrength.value = 0.36;

  const BASE_HORROR_FOG_DENSITY = 0.088;
  const HIGH_CAM_FOG_DENSITY = 0.0038;
  const fogModel = new THREE.FogExp2(0x1d2d3e, BASE_HORROR_FOG_DENSITY);
  let screenSpaceFogEnabled = PERF_LOD_CONFIG.screenSpaceFogPass !== false;
  fogUniforms.uFogColor.value.copy(fogModel.color);
  fogUniforms.uFogDensity.value = fogModel.density;
  scene.fog = screenSpaceFogEnabled ? null : fogModel;
  scene.environmentIntensity = isMobileTouch ? 0.38 : 0.18;

  // 4. NORTHERN WINTER DRIZZLE / MIST MOTES (`Hạt sương đêm & mưa bụi Bắc Bộ lấp lánh trong chùm tia đèn bão`)
  // Replaces the old 94 giant 15m flat 2D billboard sprites (which caused razor-sharp ground intersection lines & indoor wall clipping!)
  const drizzleCount = 220;
  const drizzlePositions = new Float32Array(drizzleCount * 3);
  const drizzleSeeds = new Float32Array(drizzleCount);
  for (let i = 0; i < drizzleCount; i++) {
    drizzlePositions[i * 3] = (Math.random() - 0.5) * 14.0;
    drizzlePositions[i * 3 + 1] = Math.random() * 4.5;
    drizzlePositions[i * 3 + 2] = (Math.random() - 0.5) * 14.0;
    drizzleSeeds[i] = Math.random() * 100.0;
  }
  const drizzleGeo = new THREE.BufferGeometry();
  drizzleGeo.setAttribute('position', new THREE.BufferAttribute(drizzlePositions, 3));
  drizzleGeo.setAttribute('aSeed', new THREE.BufferAttribute(drizzleSeeds, 1));

  const drizzleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3() },
      uLanternActive: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      precision highp float;
      attribute float aSeed;
      uniform float uTime;
      uniform vec3 uPlayerPos;
      uniform float uLanternActive;
      varying float vAlpha;
      void main() {
        // Wrap particles seamlessly in a 12m x 4.2m x 12m local volume around the investigator
        float drT = mod(uTime, 3600.0);
        vec3 boxSize = vec3(12.0, 4.2, 12.0);
        vec3 drift = vec3(
          sin(drT * 0.45 + aSeed) * 0.65 + drT * 0.28,
          -drT * (0.32 + fract(aSeed * 0.37) * 0.24),
          cos(drT * 0.38 + aSeed * 1.3) * 0.55 - drT * 0.18
        );
        vec3 rel = mod(position + drift - uPlayerPos + boxSize * 0.5, boxSize) - boxSize * 0.5;
        vec3 worldP = uPlayerPos + rel;
        vec4 mv = viewMatrix * vec4(worldP, 1.0);
        float dist = length(mv.xyz);

        // Only illuminate mist motes inside or near the forward oil-lamp beam (0.55m .. 6.8m)
        vec3 viewDir = normalize(-mv.xyz);
        float inCone = smoothstep(0.45, 0.92, viewDir.z); // +z of -mv.xyz is straight ahead in view space
        float distFade = smoothstep(0.45, 1.35, dist) * (1.0 - smoothstep(4.2, 7.2, dist));
        float twinkle = 0.65 + 0.35 * sin(drT * 3.8 + aSeed * 7.1);
        vAlpha = inCone * distFade * twinkle * (0.14 + 0.52 * uLanternActive);

        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((16.0 / max(dist, 0.6)), 1.5, 5.5);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r2 = dot(c, c);
        if (r2 > 0.25 || vAlpha < 0.005) discard;
        float t = max(0.0, 1.0 - r2 * 4.0);
        float soft = t * t;
        gl_FragColor = vec4(vec3(1.0, 0.84, 0.58), soft * clamp(vAlpha, 0.0, 1.0));
      }
    `,
  });
  const drizzlePoints = new THREE.Points(drizzleGeo, drizzleMat);
  drizzlePoints.frustumCulled = false;
  drizzlePoints.userData.skipGTAO = true;
  drizzlePoints.layers.set(TRANSLUCENT_FX_LAYER);
  root.add(drizzlePoints);

  // 5. GLOOMY PALE-ASH NIGHT HEARTH & KILN SMOKE PLUMES (Single-Draw-Call GPU-Animated Instanced Billboard!)
  const smokeTex = makeSoftRadialTexture(
    'rgba(148, 154, 160, 0.34)',
    'rgba(108, 114, 120, 0.15)',
    'rgba(74, 80, 86, 0.0)',
    64
  );
  const puffsPerSource = 9;
  const maxSmokeSources = Math.max(24, registry.smokeSources.length + 12);
  const maxTotalPuffs = maxSmokeSources * puffsPerSource;
  const smokeBaseGeo = new THREE.PlaneGeometry(1, 1);
  const smokeInstGeo = new THREE.InstancedBufferGeometry();
  smokeInstGeo.index = smokeBaseGeo.index;
  smokeInstGeo.attributes.position = smokeBaseGeo.attributes.position;
  smokeInstGeo.attributes.uv = smokeBaseGeo.attributes.uv;

  const smokeSourceDataArr = new Float32Array(maxSmokeSources * 4); // x, y, z, activeIntensity
  const smokePuffMetaArr = new Float32Array(maxTotalPuffs * 2); // baseAge, driftSeed
  for (let s = 0; s < maxSmokeSources; s++) {
    for (let i = 0; i < puffsPerSource; i++) {
      const idx = s * puffsPerSource + i;
      smokePuffMetaArr[idx * 2] = i / puffsPerSource;
      smokePuffMetaArr[idx * 2 + 1] = ((idx * 2.399963) % (Math.PI * 2));
    }
  }
  const smokeSourceAttr = new THREE.InstancedBufferAttribute(smokeSourceDataArr, 4, false, puffsPerSource);
  const smokeMetaAttr = new THREE.InstancedBufferAttribute(smokePuffMetaArr, 2);
  smokeInstGeo.setAttribute('aSourceData', smokeSourceAttr);
  smokeInstGeo.setAttribute('aPuffMeta', smokeMetaAttr);
  smokeInstGeo.instanceCount = 0;

  const smokeMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: smokeTex },
      uTime: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3() },
      uSmokeLimitSq: { value: 784.0 },
      uOpacity: { value: 0.44 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      precision highp float;
      attribute vec4 aSourceData;
      attribute vec2 aPuffMeta;
      uniform float uTime;
      uniform vec3 uPlayerPos;
      uniform float uSmokeLimitSq;
      varying vec2 vUv;
      varying float vSmokeAlpha;
      void main() {
        vUv = uv;
        float intensity = aSourceData.w;
        vec2 dHoriz = aSourceData.xz - uPlayerPos.xz;
        if (intensity <= 0.001 || dot(dHoriz, dHoriz) > uSmokeLimitSq) {
          vSmokeAlpha = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        float smT = mod(uTime, 3600.0);
        float age = fract(aPuffMeta.x + smT * 0.12);
        float seed = aPuffMeta.y;
        float h = age * 7.2 * intensity;
        float swayX = sin(smT * 0.65 + seed + age * 3.0) * (0.45 + age * 1.9);
        float swayZ = cos(smT * 0.52 + seed) * (0.35 + age * 1.4);
        vec3 puffWorld = vec3(
          aSourceData.x + swayX + age * 1.4,
          aSourceData.y + h,
          aSourceData.z + swayZ
        );
        float s = (0.65 + age * 2.9) * intensity;
        vec4 mvCenter = viewMatrix * vec4(puffWorld, 1.0);
        mvCenter.xy += position.xy * s;
        vSmokeAlpha = smoothstep(0.0, 0.14, age) * (1.0 - smoothstep(0.68, 1.0, age));
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vSmokeAlpha;
      void main() {
        if (vSmokeAlpha <= 0.004) discard;
        vec4 texel = texture2D(uMap, vUv);
        float a = texel.a * uOpacity * vSmokeAlpha;
        if (a <= 0.004) discard;
        gl_FragColor = vec4(texel.rgb, a);
      }
    `,
  });
  const smokeMesh = new THREE.Mesh(smokeInstGeo, smokeMat);
  smokeMesh.frustumCulled = false;
  smokeMesh.userData.skipGTAO = true;
  smokeMesh.layers.set(TRANSLUCENT_FX_LAYER);
  root.add(smokeMesh);

  let cachedSmokeCount = -1;
  // One GPU record per hearth. Each group of nine instances shares that record.
  function syncSmokeSourcesIfNeeded(eye, limitSq) {
    let inRange = !eye;
    const srcs = registry.smokeSources;
    const count = Math.min(srcs.length, maxSmokeSources);
    let dirty = false;
    for (let i = 0; i < count; i++) {
      const src = srcs[i];
      // Compare at the same precision WebGL receives, including decimal coordinates.
      const x = Math.fround(src.pos.x);
      const y = Math.fround(src.pos.y);
      const z = Math.fround(src.pos.z);
      const intensity = src.disabled ? 0 : Math.fround(src.intensity);
      if (!inRange && intensity > 0) {
        const dx = x - eye.x, dz = z - eye.z;
        // Keep a margin for float32 rounding at the shader's cutoff.
        inRange = dx * dx + dz * dz <= limitSq + 1;
      }
      const b = i * 4;
      if (smokeSourceDataArr[b] === x && smokeSourceDataArr[b + 1] === y &&
          smokeSourceDataArr[b + 2] === z && smokeSourceDataArr[b + 3] === intensity) continue;
      smokeSourceDataArr[b] = x;
      smokeSourceDataArr[b + 1] = y;
      smokeSourceDataArr[b + 2] = z;
      smokeSourceDataArr[b + 3] = intensity;
      dirty = true;
    }
    if (count !== cachedSmokeCount) {
      cachedSmokeCount = count;
      smokeInstGeo.instanceCount = count * puffsPerSource;
    }
    if (dirty) smokeSourceAttr.needsUpdate = true;
    smokeMesh.visible = inRange && count > 0;
  }
  syncSmokeSourcesIfNeeded();

  // 6. EERIE PALE-JADE FIREFLIES / WILL-O'-THE-WISPS (`Đom đóm & lân tinh` — 100% GPU Vertex Animated, 0 CPU bufferSubData!)
  const fireflyCount = 170;
  const ffPositions = new Float32Array(fireflyCount * 3);
  const ffMotions = new Float32Array(fireflyCount * 2); // phase, speed
  const hubs = [
    new THREE.Vector3(51.0, 1.5, -3.0),
    new THREE.Vector3(-32.0, 1.6, 25.0),
    new THREE.Vector3(-61.5, 1.7, -7.3),
    new THREE.Vector3(16.0, 1.4, 62.0),
    new THREE.Vector3(46.0, 1.6, 36.0),
    new THREE.Vector3(-6.0, 1.5, -45.0),
    new THREE.Vector3(12.0, 1.6, -13.0),
  ];
  const ffSeeds = new Float32Array(fireflyCount);
  for (let i = 0; i < fireflyCount; i++) {
    const hub = hubs[i % hubs.length];
    const ox = hub.x + (Math.random() - 0.5) * 22;
    const oy = hub.y + Math.random() * 2.2;
    const oz = hub.z + (Math.random() - 0.5) * 22;
    ffPositions[i * 3] = ox;
    ffPositions[i * 3 + 1] = oy;
    ffPositions[i * 3 + 2] = oz;
    ffSeeds[i] = Math.random() * 100.0;
    ffMotions[i * 2] = Math.random() * Math.PI * 2;
    ffMotions[i * 2 + 1] = 0.45 + Math.random() * 0.75;
  }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPositions, 3));
  ffGeo.setAttribute('aSeed', new THREE.BufferAttribute(ffSeeds, 1));
  ffGeo.setAttribute('aMotion', new THREE.BufferAttribute(ffMotions, 2));
  // Biological Night Firefly Shader: crisp pinpoint lime-gold bioluminescence + GPU sinusoidal drift (zero per-frame VBO uploads!)
  const ffMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      precision highp float;
      attribute float aSeed;
      attribute vec2 aMotion;
      uniform float uTime;
      varying float vPulse;
      void main() {
        float ffT = mod(uTime, 3600.0);
        float t = ffT * aMotion.y + aMotion.x;
        vec3 driftedPos = position + vec3(
          sin(t) * 1.25,
          sin(t * 1.6) * 0.45,
          cos(t * 0.85) * 1.25
        );
        vec4 mv = modelViewMatrix * vec4(driftedPos, 1.0);
        float dist = max(length(mv.xyz), 0.5);
        // Biological flash rhythm: brief glowing pulse followed by dark rest, faded out > 52m or < 0.9m
        float cyc = sin(ffT * (1.5 + fract(aSeed * 0.31) * 1.4) + aSeed * 6.283);
        float flash = smoothstep(0.15, 0.96, cyc * 0.5 + 0.5);
        float distFade = smoothstep(0.85, 2.2, dist) * (1.0 - smoothstep(38.0, 56.0, dist));
        vPulse = (0.12 + 0.88 * flash * flash) * distFade;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((42.0 / max(dist, 1.8)) * (0.78 + 0.34 * flash), 1.8, 9.5);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vPulse;
      void main() {
        if (vPulse < 0.015) discard;
        vec2 c = gl_PointCoord - 0.5;
        float r2 = dot(c, c);
        if (r2 > 0.25) discard;
        float core = exp(-r2 * 46.0);
        float halo = max(0.0, 1.0 - r2 * 4.0);
        halo = halo * halo * 0.38;
        vec3 col = mix(vec3(0.56, 0.92, 0.42), vec3(0.98, 1.0, 0.76), core);
        float alpha = clamp((core + halo) * vPulse, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const fireflies = new THREE.Points(ffGeo, ffMat);
  fireflies.userData.skipGTAO = true;
  fireflies.frustumCulled = false;
  fireflies.layers.set(TRANSLUCENT_FX_LAYER);
  root.add(fireflies);

  // 7. SINGLE-DRAW-CALL GPU-ANIMATED NIGHT BATS (`Đàn dơi đêm lượn quanh mái Đình, Cây Đa & Tháp Lò Gạch Cũ` — 18 instances, 0.00ms CPU, 0 textures!)
  const batCount = 18;
  const batBaseGeo = buildProceduralBatBaseGeometry();
  const batInstGeo = new THREE.InstancedBufferGeometry();
  batInstGeo.attributes.position = batBaseGeo.attributes.position;
  batInstGeo.attributes.aWingCoord = batBaseGeo.attributes.aWingCoord;

  // 3 iconic Bắc Bộ folk-horror roost hubs: Đình Làng & Cây Đa Sân Đình (24, -12), Tháp Lò Gạch Cũ (-59, -6), Cây Đa Cổng Làng (15, 52)
  const batRoostHubs = [
    [24.0, 11.4, -12.0],
    [-59.0, 10.8, -6.0],
    [15.0, 11.6, 52.0],
  ];
  const batHubArr = new Float32Array(batCount * 4); // cx, baseY, cz, wingScale
  const batFlightArr = new Float32Array(batCount * 4); // orbitRadius, angSpeed, phase, flapSpeed
  for (let i = 0; i < batCount; i++) {
    const hub = batRoostHubs[i % batRoostHubs.length];
    const slot = Math.floor(i / batRoostHubs.length); // 0..5 per hub
    const dirSign = slot % 2 === 0 ? 1.0 : -1.0;
    batHubArr[i * 4] = hub[0] + ((slot % 3) - 1.0) * 2.2;
    batHubArr[i * 4 + 1] = hub[1] + slot * 0.72; // 8.8m .. 15.2m elevation against moonlit sky
    batHubArr[i * 4 + 2] = hub[2] + (slot < 3 ? -1.8 : 1.8);
    batHubArr[i * 4 + 3] = 0.62 + (slot % 3) * 0.14; // 0.62m .. 0.90m natural dơi quạ wingspan

    batFlightArr[i * 4] = 6.2 + slot * 1.45; // 6.2m .. 13.45m orbit radius
    batFlightArr[i * 4 + 1] = dirSign * (0.42 + (slot % 3) * 0.11); // signed angular velocity
    batFlightArr[i * 4 + 2] = (i * 2.399963) % (Math.PI * 2); // golden-angle phase spread
    batFlightArr[i * 4 + 3] = 10.5 + (i % 5) * 1.45; // 10.5 .. 16.3 rad/s crisp chiropteran wingbeat
  }
  batInstGeo.setAttribute('aBatHub', new THREE.InstancedBufferAttribute(batHubArr, 4));
  batInstGeo.setAttribute('aBatFlight', new THREE.InstancedBufferAttribute(batFlightArr, 4));
  batInstGeo.instanceCount = batCount;

  const batMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMoonDir: fogUniforms.uFogMoonDir,
      uFogLightning: fogUniforms.uFogLightning,
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      precision highp float;
      attribute float aWingCoord;
      attribute vec4 aBatHub;
      attribute vec4 aBatFlight;
      uniform float uTime;
      varying float vCamDist;
      varying float vWingRim;

      vec3 evalBatOrbitPos(float t, vec3 center, float radius, float angVel, float phase) {
        float ang = t * angVel + phase;
        float rMod = radius * (1.0 + 0.18 * sin(ang * 2.0 + phase));
        float swoopY = sin(ang * 1.5 + phase * 1.7) * 1.35 + cos(ang * 0.7 - phase) * 0.55;
        return vec3(
          center.x + cos(ang) * rMod,
          center.y + swoopY,
          center.z + sin(ang) * rMod * 0.86
        );
      }

      void main() {
        float batT = mod(uTime, 3600.0);
        vec3 hubCenter = aBatHub.xyz;
        float wingScale = aBatHub.w;
        float radius = aBatFlight.x;
        float angVel = aBatFlight.y;
        float phase = aBatFlight.z;
        float flapSpeed = aBatFlight.w;

        vec3 worldCenter = evalBatOrbitPos(batT, hubCenter, radius, angVel, phase);
        vec3 nextCenter = evalBatOrbitPos(batT + 0.035, hubCenter, radius, angVel, phase);
        vec3 fwd = normalize(nextCenter - worldCenter + vec3(1e-5, 0.0, 0.0));
        vec3 worldUp = vec3(0.0, 1.0, 0.0);
        vec3 right = normalize(cross(worldUp, fwd));
        vec3 up = cross(fwd, right);

        // Inward aerodynamic turn banking
        float bankAng = (angVel >= 0.0 ? -0.36 : 0.36);
        float cb = cos(bankAng);
        float sb = sin(bankAng);
        vec3 bankedRight = right * cb + up * sb;
        vec3 bankedUp = -right * sb + up * cb;

        // Articulated 2-joint chiropteran wingbeat + periodic brief 0.8s eerie glides
        vec3 localP = position;
        float w = clamp(aWingCoord, 0.0, 1.0);
        float glideEnv = 0.28 + 0.72 * smoothstep(-0.42, 0.38, sin(batT * 0.92 + phase * 2.1));
        float flap = sin(batT * flapSpeed + phase * 3.7) * glideEnv;
        localP.y += (w * 0.18 + w * w * 0.44) * flap;
        localP.x *= 1.0 - 0.15 * abs(flap) * w;
        localP *= wingScale;

        vec3 worldP = worldCenter + bankedRight * localP.x + bankedUp * localP.y + fwd * localP.z;
        vec4 mv = viewMatrix * vec4(worldP, 1.0);
        vCamDist = length(mv.xyz);
        vWingRim = w;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uFogLightning;
      varying float vCamDist;
      varying float vWingRim;
      void main() {
        float distVis = 1.0 - smoothstep(42.0, 88.0, vCamDist);
        if (distVis <= 0.01) discard;
        // Stark dark folk-horror silhouette across moonlit clouds & upper mist, with faint lunar membrane rim
        vec3 batCol = vec3(0.020, 0.032, 0.050)
                    + vec3(0.030, 0.048, 0.068) * (vWingRim * 0.65)
                    + vec3(0.14, 0.18, 0.24) * uFogLightning;
        gl_FragColor = vec4(batCol, 0.95 * distVis);
      }
    `,
  });
  const batMesh = new THREE.Mesh(batInstGeo, batMat);
  batMesh.frustumCulled = false;
  batMesh.castShadow = false;
  batMesh.receiveShadow = false;
  batMesh.userData.skipGTAO = true;
  batMesh.layers.set(TRANSLUCENT_FX_LAYER);
  root.add(batMesh);

  const currentPreset = 'horror_night';
  const lampMultiplier = 1.85;
  fogUniforms.uFogAdaptiveSteps.value = PERF_LOD_CONFIG.adaptiveFogSteps !== false ? 1.0 : 0.0;

  function setWeatherPreset() {
    return currentPreset;
  }

  function setQualityTier(tier = 'cinematic') {
    fogUniforms.uFogQuality.value = tier === 'light' ? 0.0 : 1.0;
    fogUniforms.uFogAdaptiveSteps.value = PERF_LOD_CONFIG.adaptiveFogSteps !== false ? 1.0 : 0.0;
  }

  // Randomized Folk-Horror Storm Lightning & Delayed Rolling Thunder State Machine
  let strikeStartElapsed = -99.0;
  let nextStrikeAt = 3.5 + Math.random() * 4.0;
  let boltAzimuth = -1.15;
  let strikePeakStrength = 1.0;
  let pendingThunderAt = Infinity;
  let lastPlayerPosForThunder = new THREE.Vector3();
  const baseKeyColor = new THREE.Color(0x8dbbe0);
  const flashKeyColor = new THREE.Color(0xd2e8ff);

  function triggerLightningStrike(forcedAzimuth = null, currentElapsed = fogUniforms.uFogTime.value) {
    boltAzimuth =
      typeof forcedAzimuth === 'number'
        ? forcedAzimuth
        : (Math.random() * 2.0 - 1.0) * Math.PI;
    strikePeakStrength = 0.88 + Math.random() * 0.24;
    strikeStartElapsed = currentElapsed;
    skyUniforms.uBoltDir.value
      .set(Math.cos(boltAzimuth), 0.34 + Math.random() * 0.12, Math.sin(boltAzimuth))
      .normalize();
    skyUniforms.uBoltSeed.value = 5.0 + Math.random() * 95.0;
    pendingThunderAt = currentElapsed + 0.38 + Math.random() * 0.55;
    nextStrikeAt = currentElapsed + 9.0 + Math.random() * 10.5;
  }

  function setScreenSpaceFogEnabled(enabled) {
    screenSpaceFogEnabled = Boolean(enabled);
    scene.fog = screenSpaceFogEnabled ? null : fogModel;
    if (!screenSpaceFogEnabled) {
      bindVolumetricFogToScene(scene);
    }
  }

  return {
    root,
    fogModel,
    setWeatherPreset,
    setQualityTier,
    setScreenSpaceFogEnabled,
    isScreenSpaceFogEnabled: () => screenSpaceFogEnabled,
    triggerLightningStrike,
    getWeatherPreset: () => currentPreset,
    update(elapsed, dt, playerPos) {
      lastPlayerPosForThunder.copy(playerPos);
      skyDome.position.set(playerPos.x, 0, playerPos.z);
      stars.position.set(playerPos.x, 0, playerPos.z);
      moonSprite.position.set(
        playerPos.x + moonDir.x * 440,
        moonDir.y * 440,
        playerPos.z + moonDir.z * 440
      );
      skyUniforms.uTime.value = elapsed;
      starMat.uniforms.uTime.value = elapsed;
      moonMat.uniforms.uTime.value = elapsed;
      batMat.uniforms.uTime.value = elapsed;
      fogUniforms.uFogTime.value = elapsed;

      if (elapsed >= nextStrikeAt) {
        triggerLightningStrike(null, elapsed);
      }
      if (elapsed >= pendingThunderAt) {
        pendingThunderAt = Infinity;
        audio?.playThunderRumble?.(
          {
            x: lastPlayerPosForThunder.x + Math.cos(boltAzimuth) * 135.0,
            y: 72.0,
            z: lastPlayerPosForThunder.z + Math.sin(boltAzimuth) * 135.0,
          },
          strikePeakStrength
        );
      }

      // Multi-pulse jagged storm flash envelope (sharp leader flash -> brief dark dip -> blinding main forked bolt -> trembling afterglow!)
      const strikeAge = elapsed - strikeStartElapsed;
      let lightning = 0.0;
      if (strikeAge >= 0.0 && strikeAge < 0.62) {
        const leader = Math.exp(-Math.pow((strikeAge - 0.045) / 0.032, 2.0)) * 0.86;
        const mainStroke = Math.exp(-Math.pow((strikeAge - 0.165) / 0.052, 2.0)) * 1.05;
        const afterFlicker =
          strikeAge > 0.18
            ? Math.exp(-(strikeAge - 0.18) * 7.8) *
              (0.42 + 0.28 * Math.sin(strikeAge * 88.0))
            : 0.0;
        lightning = Math.min(1.0, (leader + mainStroke + Math.max(0.0, afterFlicker)) * strikePeakStrength);
      }
      const calm = reducedMotion();
      // A single low-amplitude pulse replaces the fast multi-flash in reduced motion.
      if (calm) lightning = strikeAge >= 0 && strikeAge < 0.62
        ? 0.12 * Math.sin(Math.PI * strikeAge / 0.62) ** 2 : 0;
      fogUniforms.uFogLightning.value = lightning;
      skyUniforms.uFogLightning.value = lightning;
      skyUniforms.uSunGlowStrength.value = 0.44 + lightning * 0.58;

      const isHighCam = playerPos.y > 14.0;
      skyUniforms.uFogHorizonBlend.value = isHighCam ? 0.22 : 1.0;

      // Exact OBB indoor roof & hollow brick kiln shelter check: clears creeping near-field mist inside houses, Đình & kilns!
      let targetShelter = 0.0;
      const shelterList = registry.shelterFootprints || registry.footprints;
      if (!isHighCam && shelterList) {
        const px = playerPos.x;
        const pz = playerPos.z;
        for (let i = 0; i < shelterList.length; i++) {
          const fp = shelterList[i];
          if (!fp.enabled) continue;
          if (fp.tag === 'lo-gach') {
            if ((px - fp.cx) * (px - fp.cx) + (pz - fp.cz) * (pz - fp.cz) <= 4.35 * 4.35) {
              targetShelter = 1.0;
              break;
            }
            continue;
          }
          if (fp.tag === 'lo-gach-dong-lua') {
            if ((px - 90.0) * (px - 90.0) + (pz - -31.0) * (pz - -31.0) <= 2.45 * 2.45) {
              targetShelter = 1.0;
              break;
            }
            continue;
          }
          if (fp.tag !== 'house' && fp.tag !== 'building') continue;
          if (px < fp.minX || px > fp.maxX || pz < fp.minZ || pz > fp.maxZ) continue;
          const cR = fp._cosR !== undefined ? fp._cosR : Math.cos(fp.rotY || 0);
          const sR = fp._sinR !== undefined ? fp._sinR : Math.sin(fp.rotY || 0);
          const dx = px - fp.cx;
          const dz = pz - fp.cz;
          const lx = dx * cR - dz * sR;
          const lz = dx * sR + dz * cR;
          if (Math.abs(lx) <= fp.sx * 0.46 && Math.abs(lz) <= fp.sz * 0.46) {
            targetShelter = 1.0;
            break;
          }
        }
      }
      fogUniforms.uFogPlayerShelter.value +=
        (targetShelter - fogUniforms.uFogPlayerShelter.value) * Math.min(1.0, dt * 4.5 + 0.08);

      // Keep 1:1 ground exploration wrapped in dense claustrophobic 3D horror mist while keeping Sa Bàn 3D [B] / Aerial [V] readable!
      const targetFog = isHighCam ? HIGH_CAM_FOG_DENSITY : BASE_HORROR_FOG_DENSITY;
      fogModel.density += (targetFog - fogModel.density) * Math.min(1.0, dt * 6.0 + 0.18);
      fogUniforms.uFogDensity.value = fogModel.density;
      fogUniforms.uFogColor.value.copy(fogModel.color);
      if (scene.fog) scene.fog.density = fogModel.density;
      keyLight.color.copy(baseKeyColor).lerp(flashKeyColor, lightning);
      keyLight.intensity = (isHighCam ? 1.22 : 0.62) + lightning * 2.55;
      hemiLight.intensity = (isHighCam ? 0.64 : baseHemiIntensity) + lightning * 0.76;
      keyLight.target.position.set(playerPos.x, 0, playerPos.z);
      if (lightning > 0.05) {
        keyLight.position.set(
          playerPos.x + Math.cos(boltAzimuth) * 82.0,
          56.0,
          playerPos.z + Math.sin(boltAzimuth) * 82.0
        );
      } else {
        keyLight.position.set(
          playerPos.x + activeMoonOffset.x,
          activeMoonOffset.y,
          playerPos.z + activeMoonOffset.z
        );
      }

      drizzlePoints.visible = !isHighCam;
      brickRain.value = drizzlePoints.visible && !calm
        ? fogUniforms.uFogQuality.value * (1 - fogUniforms.uFogPlayerShelter.value) : 0;
      if (!isHighCam) {
        drizzleMat.uniforms.uTime.value = elapsed;
        drizzleMat.uniforms.uPlayerPos.value.copy(playerPos);
        drizzleMat.uniforms.uLanternActive.value = fogUniforms.uFogLantern.value;
      }

      // Unsteady flickering village oil lamps & 3-Light Nearest Pooling (`28m` smooth fade)
      for (let b = 0; b < LAMP_POOL_SIZE; b++) {
        _bestLamps[b].dSq = Infinity;
        _bestLamps[b].intensity = 0;
      }
      const maxLampCullSq = 28.0 * 28.0;
      for (let i = 0; i < registry.flickerLights.length; i++) {
        const fl = registry.flickerLights[i];
        if (fl.light) {
          const wave =
            0.84 +
            0.11 * Math.sin(elapsed * 9.1 + fl.phase) +
            0.06 * Math.cos(elapsed * 19.3 + fl.phase * 1.7);
          const effInt = fl.baseIntensity * lampMultiplier * wave;
          if (fl.flameMesh) fl.flameMesh.scale.y = 0.84 + 0.26 * wave;
          fl.light.intensity = effInt;
          continue;
        }
        if (isHighCam) {
          if (fl.flameMesh) {
            const wave =
              0.84 +
              0.11 * Math.sin(elapsed * 9.1 + fl.phase) +
              0.06 * Math.cos(elapsed * 19.3 + fl.phase * 1.7);
            fl.flameMesh.scale.y = 0.84 + 0.26 * wave;
          }
          continue;
        }
        if (!fl.anchor) continue;
        // O(1) direct matrixWorld translation read (zero recursive updateWorldMatrix ancestor walk!)
        if (!fl._worldInited) {
          fl.anchor.updateWorldMatrix(true, false);
          fl._worldInited = true;
        }
        const me = fl.anchor.matrixWorld.elements;
        const wx = me[12];
        const wy = me[13];
        const wz = me[14];
        const dx = wx - playerPos.x;
        const dz = wz - playerPos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > maxLampCullSq) continue;

        let p = fl.anchor.parent;
        let hidden = false;
        while (p) {
          if (p.visible === false) {
            hidden = true;
            break;
          }
          p = p.parent;
        }
        if (hidden) continue;

        const wave =
          0.84 +
          0.11 * Math.sin(elapsed * 9.1 + fl.phase) +
          0.06 * Math.cos(elapsed * 19.3 + fl.phase * 1.7);
        const effInt = fl.baseIntensity * lampMultiplier * wave;
        if (fl.flameMesh) {
          fl.flameMesh.scale.y = 0.84 + 0.26 * wave;
        }

        // Insert into top-3 nearest slots
        let slot = -1;
        if (dSq < _bestLamps[0].dSq) slot = 0;
        else if (dSq < _bestLamps[1].dSq) slot = 1;
        else if (dSq < _bestLamps[2].dSq) slot = 2;
        if (slot >= 0) {
          for (let k = LAMP_POOL_SIZE - 1; k > slot; k--) {
            _bestLamps[k].dSq = _bestLamps[k - 1].dSq;
            _bestLamps[k].x = _bestLamps[k - 1].x;
            _bestLamps[k].y = _bestLamps[k - 1].y;
            _bestLamps[k].z = _bestLamps[k - 1].z;
            _bestLamps[k].intensity = _bestLamps[k - 1].intensity;
            _bestLamps[k].dist = _bestLamps[k - 1].dist;
          }
          const fade = 1.0 - Math.max(0, (Math.sqrt(dSq) - 18.0) / 10.0);
          _bestLamps[slot].dSq = dSq;
          _bestLamps[slot].x = wx;
          _bestLamps[slot].y = wy;
          _bestLamps[slot].z = wz;
          _bestLamps[slot].intensity = effInt * fade;
          _bestLamps[slot].dist = fl.maxDistance || 16.0;
        }
      }
      for (let b = 0; b < LAMP_POOL_SIZE; b++) {
        const fogLamp = fogLampSlots[b].value;
        const pl = pooledVillageLights[b];
        const win = _bestLamps[b];
        if (win.intensity > 0.01) {
          pl.position.set(win.x, win.y, win.z);
          pl.intensity = win.intensity;
          pl.distance = win.dist;
          fogLamp.set(win.x, win.y, win.z, Math.min(2.4, win.intensity * 0.32));
        } else {
          pl.intensity = 0.0;
          pl.position.set(0, -500, 0);
          fogLamp.set(0, -500, 0, 0);
        }
      }

      // Update curling night hearth & kiln smoke (1 GPU instanced draw call + zero-alloc dirty sync)
      const smokeLimitSq =
        isHighCam
          ? 90000
          : PERF_LOD_CONFIG.smokeActiveMaxDist * PERF_LOD_CONFIG.smokeActiveMaxDist;
      syncSmokeSourcesIfNeeded(playerPos, smokeLimitSq);
      smokeMat.uniforms.uTime.value = elapsed;
      smokeMat.uniforms.uPlayerPos.value.copy(playerPos);
      smokeMat.uniforms.uSmokeLimitSq.value = smokeLimitSq;

      // Update eerie drifting biological fireflies (100% GPU vertex shader)
      // Highest possible point: hub 1.7 + scatter 2.2 + drift .45.
      // Above 61 m the entire batch is beyond the shader's 56 m fade.
      fireflies.visible = playerPos.y < 61;
      ffMat.uniforms.uTime.value = elapsed;
    },
    dispose() {
      keyLight.shadow?.map?.dispose?.();
      drizzleGeo.dispose();
      drizzleMat.dispose();
      smokeBaseGeo.dispose();
      smokeInstGeo.dispose();
      smokeTex.dispose();
      smokeMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      ffGeo.dispose();
      ffMat.map?.dispose?.();
      ffMat.dispose();
      skyDome.geometry?.dispose?.();
      skyMat.dispose();
      moonGeo.dispose();
      moonMat.uniforms.uMap.value?.dispose?.();
      moonMat.dispose();
      batBaseGeo.dispose();
      batInstGeo.dispose();
      batMat.dispose();
    },
  };
}
