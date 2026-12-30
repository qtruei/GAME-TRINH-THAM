import * as THREE from 'three';
import { reducedMotion, wickIntensity } from '../shaders/weatherMotion.js';
import { TRANSLUCENT_FX_LAYER, fogUniforms } from '../shaders/volumetricFogShader.js';

export function makeSoftRadialTexture(innerRgba, midRgba, outerRgba, size = 64) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, size * 0.04, half, half, half * 0.96);
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.45, midRgba);
  g.addColorStop(1, outerRgba);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeOilLampCookieTexture() {
  if (typeof document === 'undefined') return null;
  const sz = 256;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, sz, sz);

  const half = sz * 0.5;
  // Warm glass chimney radial projection with realistic refraction ring & soft smoky vignette
  const g = ctx.createRadialGradient(half, half, 6, half, half, half * 0.97);
  g.addColorStop(0.0, 'rgba(255, 250, 236, 1.0)');
  g.addColorStop(0.38, 'rgba(255, 234, 198, 0.92)');
  g.addColorStop(0.56, 'rgba(218, 184, 140, 0.64)');
  g.addColorStop(0.70, 'rgba(252, 224, 178, 0.78)'); // subtle glass bulb caustic ring!
  g.addColorStop(0.86, 'rgba(148, 112, 76, 0.28)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, sz, sz);

  // Twin soft vertical shadows cast by the antique hurricane lamp's protective wire struts
  for (const sx of [38, sz - 38]) {
    const wg = ctx.createLinearGradient(sx - 15, 0, sx + 15, 0);
    wg.addColorStop(0.0, 'rgba(0, 0, 0, 0.0)');
    wg.addColorStop(0.5, 'rgba(18, 10, 4, 0.34)');
    wg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = wg;
    ctx.fillRect(sx - 15, 0, 30, sz);
  }

  // Subtle organic soot & aged-glass mottling (`vết ố muội khói bóng thông phong`)
  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed & 0xfffffff) / 0x10000000;
  };
  for (let i = 0; i < 34; i++) {
    const ang = rand() * Math.PI * 2;
    const rad = 28 + rand() * 82;
    const bx = half + Math.cos(ang) * rad;
    const by = half + Math.sin(ang) * rad;
    const br = 8 + rand() * 18;
    const sg = ctx.createRadialGradient(bx, by, 1, bx, by, br);
    sg.addColorStop(0.0, 'rgba(24, 14, 6, 0.16)');
    sg.addColorStop(1.0, 'rgba(24, 14, 6, 0.0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

export function ensureSpriteNormals(sp) {
  if (sp.geometry && !sp.geometry.attributes.normal) {
    const count = sp.geometry.attributes.position?.count || 4;
    const normals = new Float32Array(count * 3);
    for (let k = 0; k < count; k++) {
      normals[k * 3 + 2] = 1.0;
    }
    sp.geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  }
}

/**
 * Handheld Vietnamese Hurricane Oil Lantern (`Đèn bão / Đèn dầu hỏa cầm tay`)
 * attached to the first-person camera with shadow-casting SpotLight cutting through the night fog.
 */
export function createPlayerLanternRig(camera, mats, assetManager = null, registry = null) {
  let wallExposure = 1;
  const lightProbe = new THREE.Vector3();
  const wickLight = { value: 0.92 };
  const flameMotion = { value: 1 };
  const rig = new THREE.Group();
  rig.userData.skipGTAO = true;
  rig.position.set(0.30, -0.285, -0.46);
  camera.add(rig);

  // Permanently-visible light anchor sibling on `camera`: keeps `NUM_SPOT_LIGHTS`,
  // `NUM_SPOT_LIGHT_SHADOWS`, and `NUM_POINT_LIGHTS` 100% invariant across [F], [G], [V] & [B]
  // (eliminating the 72ms [F] and multi-second [G]/[V] shader recompile hitches!).
  const lightAnchor = new THREE.Group();
  lightAnchor.userData.skipGTAO = true;
  lightAnchor.position.copy(rig.position);
  camera.add(lightAnchor);

  const lanternGroup = new THREE.Group();
  lanternGroup.userData.skipGTAO = true;
  rig.add(lanternGroup);

  const fallbackParts = new THREE.Group();
  lanternGroup.add(fallbackParts);

  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.044, 0.072, 16),
    mats.agedBronzeMat
  );
  tank.position.y = 0.04;
  fallbackParts.add(tank);

  // Antique patinated brass burner gallery collar nested flush onto the scanned brass neck
  const burnerBrassMat = new THREE.MeshStandardMaterial({
    color: 0x5c3e18,
    roughness: 0.34,
    metalness: 0.68,
  });
  const galleryCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0172, 0.0188, 0.008, 18),
    burnerBrassMat
  );
  galleryCollar.position.y = 0.102;
  lanternGroup.add(galleryCollar);

  const wickSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.009, 0.008, 0.004),
    burnerBrassMat
  );
  wickSlot.position.y = 0.107;
  lanternGroup.add(wickSlot);

  // Charred woven cotton wick tip (`Bấc đèn sợi bông cháy đỏ mép`)
  const charredWickMat = new THREE.ShaderMaterial({
    uniforms: { uWick: wickLight },
    vertexShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uWick;
      varying vec2 vUv;
      void main() {
        float ember = smoothstep(0.55, 0.98, vUv.y) * clamp(0.75 + 3.0 * (uWick - 0.92), 0.0, 1.0);
        vec3 col = mix(vec3(0.07, 0.05, 0.04), vec3(0.95, 0.28, 0.04), ember);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const charredWick = new THREE.Mesh(new THREE.BoxGeometry(0.0068, 0.008, 0.0025), charredWickMat);
  charredWick.position.y = 0.112;
  lanternGroup.add(charredWick);

  // Authentic Bulged Pear-Shaped Vietnamese "Đèn Dầu Hoa Kỳ" Clear Blown-Glass Chimney (`LatheGeometry`)
  const chimneyProfile = [
    new THREE.Vector2(0.0168, 0.102),
    new THREE.Vector2(0.0184, 0.110),
    new THREE.Vector2(0.0298, 0.125),
    new THREE.Vector2(0.0328, 0.138),
    new THREE.Vector2(0.0298, 0.154),
    new THREE.Vector2(0.0208, 0.175),
    new THREE.Vector2(0.0156, 0.197),
    new THREE.Vector2(0.0152, 0.217),
    new THREE.Vector2(0.0172, 0.230),
  ];
  const chimneyGeo = new THREE.LatheGeometry(chimneyProfile, 26);
  const chimneyGlassMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uWick: wickLight,
      uLit: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      varying vec3 vViewNorm;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        vViewNorm = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uWick;
      uniform float uLit;
      varying vec2 vUv;
      varying vec3 vViewNorm;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vec3 n = normalize(vViewNorm);
        if (!gl_FrontFacing) n = -n;
        float ndv = clamp(dot(n, normalize(vViewDir)), 0.0, 1.0);
        float fresnel = 1.0 - ndv;
        float fres2 = fresnel * fresnel;

        // Height normalized along chimney (0 at collar -> 1 at top rolled lip)
        float hNorm = clamp((vLocalPos.y - 0.102) / 0.128, 0.0, 1.0);
        float fres3 = fres2 * fresnel;

        // Crystal-clear blown glass center with crisp golden-amber Fresnel rim reflection & vertical specular glint
        float bellyProx = exp(-pow((hNorm - 0.26) * 3.2, 2.0));
        float flick = 0.90 + (uWick - 0.92);
        vec3 warmGlassRim = vec3(1.0, 0.56, 0.16) * (bellyProx * (0.06 + 1.15 * fres3) * uLit * flick);

        float specStreakL = pow(max(0.0, -n.x * 0.82 + n.y * 0.16 + 0.18), 18.0) * 0.72;
        float specStreakR = pow(max(0.0, n.x * 0.78 - n.y * 0.12 + 0.14), 22.0) * 0.48;
        vec3 clearGlassSpec = vec3(1.0, 0.86, 0.66) * (specStreakL + specStreakR) * (0.35 + 0.65 * uLit)
                            + vec3(0.70, 0.80, 0.92) * (0.32 * fres3);

        // Authentic kerosene soot darkening near the upper glass rim
        float soot = smoothstep(0.74, 0.98, hNorm) * (0.54 + 0.24 * sin(vUv.x * 18.85));
        vec3 glassCol = mix(clearGlassSpec + warmGlassRim, vec3(0.03, 0.025, 0.02), soot * 0.84);

        float lipRim = smoothstep(0.95, 1.0, hNorm) * 0.36 + (1.0 - smoothstep(0.0, 0.05, hNorm)) * 0.24;
        float alpha = clamp(0.028 + fres3 * 0.62 + (specStreakL + specStreakR) * 0.35 + soot * 0.42 + lipRim, 0.025, 0.84);
        gl_FragColor = vec4(glassCol, alpha);
      }
    `,
  });
  const chimneyGlass = new THREE.Mesh(chimneyGeo, chimneyGlassMat);
  chimneyGlass.renderOrder = 12;
  chimneyGlass.userData.skipGTAO = true;
  chimneyGlass.layers.set(TRANSLUCENT_FX_LAYER);
  lanternGroup.add(chimneyGlass);

  if (assetManager) {
    assetManager
      .createGroundedClone('web_den_dau_co.glb', { targetHeight: 0.27 })
      .then((scannedLamp) => {
        scannedLamp.traverse((n) => {
          n.userData.skipGTAO = true;
          if (n.isMesh) {
            n.castShadow = false;
            const ident = `${n.name || ''} ${n.material?.name || ''}`.toLowerCase();
            // Hide the opaque 15mm skinny scanned pipe & static plane so our bulged smoky glass & living 3D flame shine!
            if (ident.includes('glass') || ident.includes('flame') || ident.includes('plane')) {
              n.visible = false;
              return;
            }
            const lMats = Array.isArray(n.material) ? n.material : [n.material];
            for (const lm of lMats) {
              if (lm && typeof lm.roughness === 'number') {
                lm.roughness = 0.22; // Glossy hand-painted floral porcelain glaze
              }
            }
          }
        });
        scannedLamp.position.y = -0.04;
        lanternGroup.add(scannedLamp);
        fallbackParts.visible = false;
      })
      .catch(() => {});
  }

  // Living Multi-Layer 3D Teardrop Kerosene Wick Flame (`Ngọn lửa bấc đèn 3D uốn theo quán tính`)
  const flameGeo = new THREE.SphereGeometry(0.0115, 16, 18);
  {
    const fp = flameGeo.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i);
      const y = fp.getY(i);
      const z = fp.getZ(i);
      const ny = (y / 0.0115) * 0.5 + 0.5; // 0..1 bottom to top
      const taper = ny < 0.35 ? 0.72 + ny * 0.8 : Math.max(0.06, 1.0 - (ny - 0.35) * 1.42);
      fp.setXYZ(i, x * taper, ny * 0.044, z * taper * 0.72);
    }
    flameGeo.computeVertexNormals();
  }
  const flameMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uWick: wickLight,
      uMotion: flameMotion,
      uLean: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uWick;
      uniform float uMotion;
      uniform vec2 uLean;
      varying float vH;
      varying vec3 vViewN;
      varying vec3 vViewV;
      void main() {
        vec3 p = position;
        vH = clamp(p.y / 0.044, 0.0, 1.0);
        float bend = vH * vH;
        float flT = mod(uTime, 628.31853);
        float flutterX = sin(flT * 23.0 + vH * 5.5) * 0.0018 + cos(flT * 37.0) * 0.0009;
        float flutterZ = cos(flT * 19.0 + vH * 4.8) * 0.0014;
        p.x += (uLean.x + flutterX * uMotion) * bend;
        p.z += (uLean.y + flutterZ * uMotion) * bend;
        p.y *= 0.92 + 1.65 * (uWick - 0.92);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vViewV = normalize(-mv.xyz);
        vViewN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying float vH;
      varying vec3 vViewN;
      varying vec3 vViewV;
      void main() {
        float ndv = clamp(abs(dot(normalize(vViewN), normalize(vViewV))), 0.0, 1.0);
        // AgX-calibrated kerosene flame: cobalt-blue oxygen root -> warm golden-ivory inner core -> rich amber-crimson outer tongue!
        vec3 blueBase = vec3(0.10, 0.34, 0.98);
        vec3 warmCore = vec3(1.32, 0.92, 0.34);
        vec3 amberMantle = vec3(1.12, 0.34, 0.035);
        vec3 crimsonTip = vec3(0.76, 0.14, 0.012);
        vec3 centerCol = mix(blueBase, warmCore, smoothstep(0.04, 0.28, vH));
        centerCol = mix(centerCol, amberMantle, smoothstep(0.42, 0.82, vH));
        centerCol = mix(centerCol, crimsonTip, smoothstep(0.76, 0.98, vH));
        vec3 rimCol = mix(blueBase * 0.7, amberMantle, smoothstep(0.08, 0.32, vH));
        vec3 flameCol = mix(rimCol, centerCol, ndv * ndv);
        float alpha = smoothstep(0.0, 0.09, vH) * (1.0 - smoothstep(0.74, 1.0, vH)) * (0.28 + 0.72 * ndv);
        gl_FragColor = vec4(flameCol, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.position.y = 0.115;
  flame.renderOrder = 10;
  flame.userData.skipGTAO = true;
  flame.layers.set(TRANSLUCENT_FX_LAYER);
  lanternGroup.add(flame);

  // Subtle high-res soft atmospheric flame bloom (128px smooth falloff — zero circular 32px sticker border!)
  const burnerGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeSoftRadialTexture(
        'rgba(255, 224, 150, 0.52)',
        'rgba(255, 152, 48, 0.16)',
        'rgba(255, 98, 16, 0.0)',
        128
      ),
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    })
  );
  ensureSpriteNormals(burnerGlow);
  burnerGlow.userData.skipGTAO = true;
  burnerGlow.scale.set(0.14, 0.16, 1);
  burnerGlow.position.set(0, 0.142, 0);
  burnerGlow.renderOrder = 11;
  burnerGlow.layers.set(TRANSLUCENT_FX_LAYER);
  lanternGroup.add(burnerGlow);

  const cookieTex = makeOilLampCookieTexture();
  const spotLight = new THREE.SpotLight(0xffb158, 9.0, 7.6, Math.PI * 0.44, 0.78, 2.0);
  spotLight.position.set(0, 0.142, -0.04);
  if (cookieTex) spotLight.map = cookieTex;
  spotLight.castShadow = true;
  spotLight.shadow.mapSize.set(1024, 1024);
  spotLight.shadow.radius = 2.2;
  spotLight.shadow.camera.near = 0.20;
  spotLight.shadow.camera.far = 8.0;
  spotLight.shadow.bias = -0.00035;
  spotLight.shadow.normalBias = 0.014;
  spotLight.shadow.autoUpdate = false;
  spotLight.shadow.needsUpdate = true;
  lightAnchor.add(spotLight);

  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(-0.12, -0.10, -3.5);
  lightAnchor.add(spotTarget);
  spotLight.target = spotTarget;

  // Soft 1.75m Kerosene Glass-Chimney Mist Aura modulated by 3D scrolling vapor noise (no flashlight beam!)
  const volBeamGeo = new THREE.ConeGeometry(0.92, 1.75, 20, 1, true);
  volBeamGeo.translate(0, -0.875, 0);
  volBeamGeo.rotateX(Math.PI * 0.5);
  const volBeamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.036 },
      uColor: { value: new THREE.Color(0xffbd6e) },
      uNoiseTex: fogUniforms.uFogNoiseTex,
    },
    vertexShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      varying vec3 vViewNorm;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vViewNorm = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      uniform sampler2D uNoiseTex;
      varying vec2 vUv;
      varying vec3 vViewNorm;
      varying vec3 vViewPos;
      void main() {
        float tAx = max(0.0, 1.0 - vUv.y);
        float axialFade = smoothstep(0.0, 0.18, vUv.y) * (tAx * tAx);
        float ndv = clamp(abs(dot(normalize(vViewNorm), normalize(vViewPos))), 0.0, 1.0);
        float edgeSoft = ndv * sqrt(ndv);
        float bmT = mod(uTime, 3600.0);
        vec2 vaporUv = vec2(vUv.x * 2.2 + bmT * 0.032, vUv.y * 1.4 - bmT * 0.048);
        float vapor = texture2D(uNoiseTex, vaporUv).g;
        float wisp = 0.58 + 0.72 * vapor;
        float alpha = clamp(axialFade * edgeSoft * wisp * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const volBeamMesh = new THREE.Mesh(volBeamGeo, volBeamMat);
  volBeamMesh.position.set(0, 0.142, -0.12);
  volBeamMesh.lookAt(-0.12, -0.10, -3.5);
  volBeamMesh.frustumCulled = false;
  volBeamMesh.layers.set(TRANSLUCENT_FX_LAYER);
  rig.add(volBeamMesh);

  // 6 Tiny Night Moths fluttering around the warm hurricane lamp glass (100% GPU Vertex Animated, 0 VBO uploads!)
  const mothCount = 6;
  const mothPosArr = new Float32Array(mothCount * 3);
  const mothIdxArr = new Float32Array(mothCount);
  for (let m = 0; m < mothCount; m++) {
    mothIdxArr[m] = m;
  }
  const mothGeo = new THREE.BufferGeometry();
  mothGeo.setAttribute('position', new THREE.BufferAttribute(mothPosArr, 3));
  mothGeo.setAttribute('aMothIdx', new THREE.BufferAttribute(mothIdxArr, 1));
  const mothTex = makeSoftRadialTexture(
    'rgba(255, 236, 186, 0.92)',
    'rgba(232, 178, 96, 0.45)',
    'rgba(180, 110, 40, 0.0)',
    16
  );
  const mothMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: mothTex },
      uTime: { value: 0 },
      uOpacity: { value: 0.74 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      precision highp float;
      attribute float aMothIdx;
      uniform float uTime;
      void main() {
        float mT = mod(uTime, 628.31853);
        float mod3 = mod(aMothIdx, 3.0);
        float ph = aMothIdx * 1.047 + mT * (4.2 + mod3 * 1.15);
        float rad = 0.12 + mod3 * 0.05 + sin(mT * 2.7 + aMothIdx) * 0.025;
        vec3 localP = vec3(
          cos(ph) * rad,
          0.15 + sin(mT * 7.5 + aMothIdx * 1.9) * 0.048,
          -0.06 + sin(ph * 0.9) * rad
        );
        vec4 mv = modelViewMatrix * vec4(localP, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(14.0 / max(length(mv.xyz), 0.18), 2.0, 26.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uMap;
      uniform float uOpacity;
      void main() {
        vec4 texel = texture2D(uMap, gl_PointCoord);
        if (texel.a * uOpacity < 0.01) discard;
        gl_FragColor = vec4(texel.rgb, texel.a * uOpacity);
      }
    `,
  });
  const mothPoints = new THREE.Points(mothGeo, mothMat);
  mothPoints.frustumCulled = false;
  mothPoints.layers.set(TRANSLUCENT_FX_LAYER);
  lanternGroup.add(mothPoints);

  const fillLight = new THREE.PointLight(0xff9432, 1.25, 3.8, 2.0);
  fillLight.position.set(0, 0.145, 0.05);
  lightAnchor.add(fillLight);

  let mode = 1; // 2 = 'bright' (7.5m), 1 = 'shrouded' (2.4m), 0 = 'off' (0m)
  let isOn = true;
  let tremorIntensity = 0.0;
  let shadowAllowed = true;
  let lastEffectiveShadowState = null;
  let lastShadowUpdateAt = -1;
  let shadowDirty = true;
  let shadowUpdateCount = 0;
  let prevCamX = NaN;
  let prevCamY = NaN;
  let prevCamZ = NaN;
  let prevTime = 0;
  let prevCamYaw = 0;
  let prevCamPitch = 0;
  let inertiaInitialized = false;
  let wristLagX = 0;
  let wristLagY = 0;
  let flameLeanX = 0;
  let flameLeanZ = 0;
  const _camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _targetWorldTmp = new THREE.Vector3();

  function parseLanternMode(m) {
    if (m === 2 || m === 'bright') return 2;
    if (m === 1 || m === 'shrouded') return 1;
    if (m === 0 || m === 'off' || m === false) return 0;
    if (m === true) return 2;
    return 1;
  }

  function syncShadowFrustumState(activeShadow) {
    if (lastEffectiveShadowState === activeShadow) return;
    lastEffectiveShadowState = activeShadow;
    spotLight.shadow.intensity = activeShadow ? 1.0 : 0.0;
    if (activeShadow) {
      spotLight.shadow.camera.near = 0.20;
      spotLight.shadow.camera.far = 8.0;
      spotLight.shadow.camera.updateProjectionMatrix();
      spotLight.shadow.needsUpdate = true;
      shadowDirty = false;
      shadowUpdateCount++;
    } else {
      // Collapse shadow frustum to a 5cm empty far-slice for 1 frame so depth map clears to 1.0 (zero ghost shadows, 0ms recompile!)
      spotLight.shadow.camera.near = 7.95;
      spotLight.shadow.camera.far = 8.0;
      spotLight.shadow.camera.updateProjectionMatrix();
      spotLight.shadow.needsUpdate = true;
      shadowDirty = false;
      shadowUpdateCount++;
    }
  }

  function applyState() {
    isOn = mode > 0;
    shadowDirty = true;
    lanternGroup.visible = true; // Keep porcelain & glass lamp visible in hand across all 3 tiers
    // Never mutate spotLight.visible, fillLight.visible, or spotLight.castShadow (+0 runtime shader compiles!)
    spotLight.visible = true;
    fillLight.visible = true;
    spotLight.castShadow = true;
    const effectivelyLit = isOn && rig.visible;
    if (!effectivelyLit) wickLight.value = 0;
    if (!effectivelyLit) {
      spotLight.intensity = 0.0;
      fillLight.intensity = 0.0;
      spotLight.shadow.needsUpdate = false;
      fogUniforms.uFogLantern.value = 0.0;
    } else if (mode === 1) {
      // Tier 1 — Shrouded under coat hem (2.4m pool aimed downward)
      spotLight.distance = 2.45;
      fillLight.distance = 1.85;
      spotTarget.position.set(-0.08, -0.78, -1.85);
      syncShadowFrustumState(shadowAllowed);
      fogUniforms.uFogLantern.value = 0.36;
    } else {
      // Tier 2 — Bright full wick (7.5m micro-forensic inspection beam)
      spotLight.distance = 7.6;
      fillLight.distance = 3.8;
      spotTarget.position.set(-0.12, -0.10, -3.5);
      syncShadowFrustumState(shadowAllowed);
      fogUniforms.uFogLantern.value = 1.0;
    }
    volBeamMesh.visible = mode === 2;
    mothPoints.visible = mode === 2;
    flame.visible = isOn;
    flame.scale.setScalar(mode === 1 ? 0.58 : 1.0);
    burnerGlow.visible = isOn;
    burnerGlow.scale.set(mode === 1 ? 0.085 : 0.14, mode === 1 ? 0.095 : 0.16, 1);
    chimneyGlassMat.uniforms.uLit.value = mode === 2 ? 1.0 : mode === 1 ? 0.45 : 0.0;
  }

  applyState();

  return {
    rig,
    lightAnchor,
    spotLight,
    fillLight,
    cookieTex,
    isOn: () => mode > 0,
    getMode: () => mode,
    getModeName: () => (mode === 2 ? 'bright' : mode === 1 ? 'shrouded' : 'off'),
    setMode(nextMode) {
      mode = parseLanternMode(nextMode);
      applyState();
      return mode;
    },
    cycleMode() {
      // 2 (Bright) -> 1 (Shrouded) -> 0 (Off) -> 2 (Bright)
      mode = mode === 2 ? 1 : mode === 1 ? 0 : 2;
      applyState();
      return mode;
    },
    setTremorIntensity(val) {
      tremorIntensity = Math.max(0, Math.min(1, Number(val) || 0));
      return tremorIntensity;
    },
    getTremorIntensity: () => tremorIntensity,
    setEnabled(val) {
      if (val === 0 || val === 1 || val === 2 || typeof val === 'string') {
        mode = parseLanternMode(val);
      } else {
        mode = val ? 2 : 0;
      }
      applyState();
      return isOn;
    },
    setShadowEnabled(val) {
      shadowAllowed = Boolean(val);
      if (isOn && rig.visible) {
        syncShadowFrustumState(shadowAllowed);
      } else {
        lastEffectiveShadowState = null;
      }
    },
    requestShadowRefresh() {
      shadowDirty = true;
      if (isOn && rig.visible && shadowAllowed) {
        spotLight.shadow.needsUpdate = true;
      }
    },
    getShadowUpdateCount: () => shadowUpdateCount,
    toggle() {
      mode = mode === 2 ? 1 : mode === 1 ? 0 : 2;
      applyState();
      return mode > 0;
    },
    dispose() {
      camera.remove(lightAnchor);
      spotLight.shadow?.map?.dispose?.();
      cookieTex?.dispose?.();
      volBeamGeo.dispose();
      volBeamMat.dispose();
      mothGeo.dispose();
      mothTex?.dispose?.();
      mothMat.dispose();
      burnerGlow.material?.map?.dispose?.();
      burnerGlow.material?.dispose?.();
      burnerBrassMat.dispose();
      chimneyGeo.dispose();
      chimneyGlassMat.dispose();
      charredWickMat.dispose();
      flameGeo.dispose();
      flameMat.dispose();
    },
    update(elapsed, moveSpeedRatio, nearbyMotion = false, swimming = false) {
      lanternGroup.visible = !swimming;
      const motion = reducedMotion() ? 0.15 : 1;
      const dt = Math.max(0.001, Math.min(0.08, elapsed - prevTime || 0.016));
      prevTime = elapsed;

      // Measure camera angular rotation for realistic wrist-lag inertia & buoyant flame tilt
      _camEuler.setFromQuaternion(camera.quaternion, 'YXZ');
      if (!inertiaInitialized) {
        prevCamYaw = _camEuler.y;
        prevCamPitch = _camEuler.x;
        inertiaInitialized = true;
      }
      let dYaw = _camEuler.y - prevCamYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const dPitch = _camEuler.x - prevCamPitch;
      prevCamYaw = _camEuler.y;
      prevCamPitch = _camEuler.x;

      const targetLagX = Math.max(-0.042, Math.min(0.042, dYaw * 0.55));
      const targetLagY = Math.max(-0.032, Math.min(0.032, -dPitch * 0.45));
      const damp = 1.0 - Math.exp(-dt * 11.5);
      wristLagX += (targetLagX - wristLagX) * damp;
      wristLagY += (targetLagY - wristLagY) * damp;

      const bobX = Math.cos(elapsed * 6.8) * 0.011 * moveSpeedRatio * motion;
      const bobY = Math.abs(Math.sin(elapsed * 6.8)) * 0.014 * moveSpeedRatio * motion;
      const breathY = Math.sin(elapsed * 1.9) * 0.0028 * motion;

      // Alcohol-withdrawal hand tremor (`sobriety < 26` -> dual-sine organic hand jitter)
      let tremX = 0;
      let tremY = 0;
      let tremRotZ = 0;
      let tremRotX = 0;
      if (tremorIntensity > 0.001) {
        const tr = tremorIntensity * motion;
        tremX = (Math.sin(elapsed * 29.0) * 0.0085 + Math.cos(elapsed * 43.0) * 0.0055) * tr;
        tremY = (Math.cos(elapsed * 33.0) * 0.0075 + Math.sin(elapsed * 51.0) * 0.0045) * tr;
        tremRotZ = Math.sin(elapsed * 37.0) * 0.075 * tr;
        tremRotX = Math.cos(elapsed * 31.0) * 0.055 * tr;
      }

      const shroudDropY = mode === 1 ? -0.035 : 0.0;
      rig.position.set(
        0.30 + bobX + wristLagX + tremX,
        -0.285 - bobY + wristLagY + tremY + shroudDropY,
        -0.46
      );
      // Keep the light behind the glass to limit near-field glare on walls.
      lightAnchor.position.copy(rig.position).multiplyScalar(0.48);
      // Preserve apparent size while keeping the handheld model inside the player radius.
      rig.position.multiplyScalar(0.5);
      rig.scale.setScalar(0.5);
      lanternGroup.position.y = breathY;
      lanternGroup.rotation.z =
        Math.sin(elapsed * 3.4) * 0.028 * (0.25 + moveSpeedRatio) * motion - wristLagX * 2.4 + tremRotZ;
      lanternGroup.rotation.x =
        wristLagY * 1.8 - moveSpeedRatio * 0.035 + (mode === 1 ? -0.18 : 0.0) + tremRotX;

      // Flame leans against rapid turns & walking breeze inside the glass belly
      const targetLeanX = Math.max(-0.009, Math.min(0.009, wristLagX * 0.22 - bobX * 0.18 + tremX * 0.4));
      const targetLeanZ = Math.max(-0.008, Math.min(0.008, moveSpeedRatio * 0.0045));
      flameLeanX += (targetLeanX - flameLeanX) * (1.0 - Math.exp(-dt * 15.0));
      flameLeanZ += (targetLeanZ - flameLeanZ) * (1.0 - Math.exp(-dt * 15.0));

      const effectivelyLit = isOn && rig.visible && !swimming;
      fogUniforms.uFogLantern.value = !effectivelyLit ? 0.0 : mode === 1 ? 0.36 : 1.0;
      if (!effectivelyLit) {
        spotLight.intensity = 0.0;
        fillLight.intensity = 0.0;
        spotLight.shadow.needsUpdate = false;
        return;
      }

      syncShadowFrustumState(shadowAllowed);
      const flick = wickIntensity(elapsed, motion);
      wickLight.value = flick;
      // Lower exposure when inspecting pale objects on the floor.
      const inspection = THREE.MathUtils.smoothstep(-_camEuler.x, 0.25, 0.95);
      // Probe toward the lamp side, smoothing the transition past door frames.
      const eye = camera.position;
      lightProbe.set(0.32, -0.18, -0.95).applyQuaternion(camera.quaternion).add(eye);
      const nearWall = registry && !registry.hasLineOfSight(
        eye.x, eye.y, eye.z, lightProbe.x, lightProbe.y, lightProbe.z
      );
      wallExposure = THREE.MathUtils.damp(wallExposure, nearWall ? 0.12 : 1, 16, dt);
      const lightLevel = flick * Math.min(1 - inspection * 0.62, wallExposure);
      flameMotion.value = motion;
      burnerGlow.material.opacity = flick;
      if (mode === 1) {
        spotLight.intensity = 2.9 * lightLevel;
        fillLight.intensity = 0.52 * lightLevel;
        volBeamMat.uniforms.uOpacity.value = 0.0;
      } else {
        spotLight.intensity = 9.0 * lightLevel;
        fillLight.intensity = 1.25 * lightLevel;
        volBeamMat.uniforms.uOpacity.value = 0.036 * flick;
      }
      volBeamMat.uniforms.uTime.value = elapsed;
      flameMat.uniforms.uTime.value = elapsed;
      flameMat.uniforms.uLean.value.set(flameLeanX, flameLeanZ);
      mothMat.uniforms.uTime.value = elapsed;

      // Fast 2-matrix transform instead of recursive `camera.updateMatrixWorld(true)` over 22+ scanned lamp nodes
      camera.updateMatrix();
      if (camera.parent && camera.parent.matrixWorld) {
        camera.matrixWorld.multiplyMatrices(camera.parent.matrixWorld, camera.matrix);
      } else {
        camera.matrixWorld.copy(camera.matrix);
      }
      lightAnchor.updateMatrix();
      lightAnchor.matrixWorld.multiplyMatrices(camera.matrixWorld, lightAnchor.matrix);
      fogUniforms.uFogLanternWorld.value.copy(spotLight.position).applyMatrix4(lightAnchor.matrixWorld);
      _targetWorldTmp.copy(spotTarget.position).applyMatrix4(lightAnchor.matrixWorld);
      fogUniforms.uFogLanternDir.value
        .subVectors(_targetWorldTmp, fogUniforms.uFogLanternWorld.value)
        .normalize();

      if (shadowAllowed) {
        const camMoved =
          !Number.isFinite(prevCamX) ||
          Math.abs(eye.x - prevCamX) > 0.012 ||
          Math.abs(eye.y - prevCamY) > 0.012 ||
          Math.abs(eye.z - prevCamZ) > 0.012;
        if (camMoved) {
          prevCamX = eye.x;
          prevCamY = eye.y;
          prevCamZ = eye.z;
        }
        const isCameraOrHandMoving =
          camMoved ||
          moveSpeedRatio > 0.015 ||
          Math.abs(dYaw) > 0.0008 ||
          Math.abs(dPitch) > 0.0008 ||
          Math.abs(wristLagX) > 0.0022 ||
          Math.abs(wristLagY) > 0.0022 ||
          tremorIntensity > 0.001;
        // On-demand shadow updates:
        // - Dirty/teleport/mode-change: update immediately (0-frame latency)
        // - Camera/hand/door swinging: smooth 60Hz cap (0.016s — prevents 180Hz triple shadow redraws!)
        // - Actively walking NPC/watchman/dog in lantern cone (nearbyMotion === 2): 20Hz (0.05s)
        // - Stationary idle NPC in lantern cone (nearbyMotion === 1): 6Hz (0.16s) for gentle breathing/gesture sway
        // - Completely idle static scene: 0 shadow passes/sec!
        const dtShadow = elapsed - lastShadowUpdateAt;
        const shouldRefreshShadow =
          shadowDirty ||
          ((isCameraOrHandMoving || nearbyMotion === 3) && dtShadow >= 0.016) ||
          (nearbyMotion === 2 && dtShadow >= 0.05) ||
          (nearbyMotion === 1 && dtShadow >= 0.16);
        if (shouldRefreshShadow) {
          spotLight.shadow.needsUpdate = true;
          shadowDirty = false;
          lastShadowUpdateAt = elapsed;
          shadowUpdateCount++;
        }
      }
    },
  };
}
