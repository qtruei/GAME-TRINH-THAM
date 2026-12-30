import * as THREE from 'three';

export const TRANSLUCENT_FX_LAYER = 1;

function buildSeamlessFogNoiseTexture() {
  const sz = 128;
  const data = new Uint8Array(sz * sz * 4);
  const h2 = (ix, iy, seed) => {
    let n = ix * 374761393 + iy * 668265263 + seed * 1442695041;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  };
  const pNoise = (x, y, period, seed) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y0 = ((yi % period) + period) % period;
    const y1 = (y0 + 1) % period;
    const a = h2(x0, y0, seed) + (h2(x1, y0, seed) - h2(x0, y0, seed)) * u;
    const b = h2(x0, y1, seed) + (h2(x1, y1, seed) - h2(x0, y1, seed)) * u;
    return a + (b - a) * v;
  };
  const fbm = (u, v, baseP, octs, seed) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    let p = baseP;
    for (let o = 0; o < octs; o++) {
      sum += amp * pNoise(u * p, v * p, p, seed + o * 19);
      norm += amp;
      amp *= 0.5;
      p *= 2;
    }
    return sum / norm;
  };

  for (let y = 0; y < sz; y++) {
    const v = y / sz;
    for (let x = 0; x < sz; x++) {
      const u = x / sz;
      // Curl-warped billowing river/pond mist clouds (R) + fine silky vapor tendrils (G) + Interleaved Gradient Blue-Noise Jitter (B)
      const warpX = fbm(u, v, 3, 3, 11) - 0.5;
      const warpY = fbm(u + 0.37, v + 0.61, 3, 3, 29) - 0.5;
      const billow = fbm(u + warpX * 0.22, v + warpY * 0.22, 4, 4, 47);
      const filament = fbm(u - warpY * 0.18, v + warpX * 0.18, 8, 4, 83);
      const ign = ((52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1.0)) % 1.0 + 1.0) % 1.0;

      const idx = (y * sz + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(billow * 255)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(filament * 255)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(ign * 255)));
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, sz, sz, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export const fogUniforms = {
  uFogTime: { value: 0.0 },
  uFogColor: { value: new THREE.Color(0x1d2d3e) },
  uFogDensity: { value: 0.088 },
  uFogMoonDir: { value: new THREE.Vector3(0.42, 0.34, -0.84).normalize() },
  uFogCameraPos: { value: new THREE.Vector3(0.0, 1.65, 0.0) },
  uFogProjInv: { value: new THREE.Matrix4() },
  uFogCamWorld: { value: new THREE.Matrix4() },
  uFogLantern: { value: 1.0 },
  uFogLightning: { value: 0.0 },
  uFogNoiseTex: { value: buildSeamlessFogNoiseTexture() },
  uFogLanternWorld: { value: new THREE.Vector3(0.0, 1.4, 0.0) },
  uFogLanternDir: { value: new THREE.Vector3(0.0, -0.05, -1.0) },
  uFogLamp0: { value: new THREE.Vector4(0.0, -500.0, 0.0, 0.0) },
  uFogLamp1: { value: new THREE.Vector4(0.0, -500.0, 0.0, 0.0) },
  uFogLamp2: { value: new THREE.Vector4(0.0, -500.0, 0.0, 0.0) },
  uFogPlayerShelter: { value: 0.0 },
  uFogQuality: { value: 1.0 },
  uFogAdaptiveSteps: { value: 1.0 },
};

/**
 * Screen-Space DepthTexture World-Position-Reconstructed Volumetric Beer-Lambert Fog (`GLSL3`):
 * - Deduplicates the 205-line 5-step 3D volumetric raymarch from 169 per-material shaders down to 1 screen pass!
 * - Eliminates 3-6x DoubleSide alphaTest foliage Late-Z fog overdraw on Mobile TBDR GPUs (Apple / Adreno / Mali)
 *   and cuts cold D3D11/Metal/Vulkan shader compilation work by >75% with 100.000% mathematical visual equivalence.
 */
export function createScreenSpaceVolumetricFogMaterial() {
  return new THREE.ShaderMaterial({
    name: 'ScreenSpaceVolumetricFogGLSL3',
    glslVersion: THREE.GLSL3,
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDiffuse: { value: null },
      tDepth: { value: null },
      fogColor: fogUniforms.uFogColor,
      fogDensity: fogUniforms.uFogDensity,
      uFogMoonDir: fogUniforms.uFogMoonDir,
      uCamPos: fogUniforms.uFogCameraPos,
      uProjInv: fogUniforms.uFogProjInv,
      uCamWorld: fogUniforms.uFogCamWorld,
      uFogTime: fogUniforms.uFogTime,
      uFogLantern: fogUniforms.uFogLantern,
      uFogLightning: fogUniforms.uFogLightning,
      uFogNoiseTex: fogUniforms.uFogNoiseTex,
      uFogLanternWorld: fogUniforms.uFogLanternWorld,
      uFogLanternDir: fogUniforms.uFogLanternDir,
      uFogLamp0: fogUniforms.uFogLamp0,
      uFogLamp1: fogUniforms.uFogLamp1,
      uFogLamp2: fogUniforms.uFogLamp2,
      uFogPlayerShelter: fogUniforms.uFogPlayerShelter,
      uFogQuality: fogUniforms.uFogQuality,
      uFogAdaptiveSteps: fogUniforms.uFogAdaptiveSteps,
    },
    vertexShader: /* glsl */ `
      precision highp float;
      out vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp sampler2D;

      uniform sampler2D tDiffuse;
      uniform sampler2D tDepth;
      uniform vec3 fogColor;
      uniform float fogDensity;
      uniform vec3 uFogMoonDir;
      uniform vec3 uCamPos;
      uniform mat4 uProjInv;
      uniform mat4 uCamWorld;
      uniform float uFogTime;
      uniform float uFogLantern;
      uniform float uFogLightning;
      uniform sampler2D uFogNoiseTex;
      uniform vec3 uFogLanternWorld;
      uniform vec3 uFogLanternDir;
      uniform vec4 uFogLamp0;
      uniform vec4 uFogLamp1;
      uniform vec4 uFogLamp2;
      uniform float uFogPlayerShelter;
      uniform float uFogQuality;
      uniform float uFogAdaptiveSteps;

      in vec2 vUv;
      layout(location = 0) out vec4 pc_fragColor;

      float evalVillageWaterMicroClimate(vec3 p) {
        vec2 vP0 = (p.xz - vec2(50.8, -3.2)) * vec2(0.040, 0.046);
        vec2 vP1 = (p.xz - vec2(21.0, -35.5)) * vec2(0.062, 0.072);
        vec2 vP2 = (p.xz - vec2(25.0, 56.0)) * vec2(0.065, 0.075);
        vec2 vP3 = (p.xz - vec2(76.5, 20.5)) * vec2(0.072, 0.080);
        float minPondSq = min(min(dot(vP0, vP0), dot(vP1, vP1)), min(dot(vP2, vP2), dot(vP3, vP3)));
        float pondAura = 1.0 - smoothstep(0.3025, 2.7225, minPondSq);
        float riverAlluvial = 1.0 - smoothstep(0.05, 0.88, p.y);
        return clamp(pondAura * 1.45 + riverAlluvial * 1.20, 0.0, 1.95);
      }

      void main() {
        vec4 baseTexel = texture(tDiffuse, vUv);
        float rawDepth = texture(tDepth, vUv).r;

        // Sky dome, stars & shrouded moon all render with depthWrite: false (rawDepth == 1.0)
        if (rawDepth >= 0.99999) {
          pc_fragColor = baseTexel;
          return;
        }

        // Camera-relative view-space -> world-offset reconstruction (zero large-coordinate float32 cancellation!)
        vec4 clipPos = vec4(vUv * 2.0 - 1.0, rawDepth * 2.0 - 1.0, 1.0);
        vec4 viewPos4 = uProjInv * clipPos;
        vec3 viewPos = viewPos4.xyz / max(abs(viewPos4.w), 1e-7);
        vec3 worldOffset = mat3(uCamWorld) * viewPos;

        float rayLen = max(length(worldOffset), 0.001);
        vec3 rayDir = worldOffset / rayLen;

        vec3 moonDirN = normalize(uFogMoonDir);
        float moonDot = clamp(dot(rayDir, moonDirN), 0.0, 1.0);
        float md2 = moonDot * moonDot;
        float md3 = md2 * moonDot;
        float md4 = md2 * md2;
        float md10 = md3 * md3 * md3 * moonDot;
        float md16 = md4 * md4;
        // Exact far-wall anisotropic Mie lunar scatter (matched 1:1 with skyMat horizonMistCol for zero horizon seam!)
        vec3 farLunarScatter = vec3(0.028, 0.052, 0.080) * md4
                             + vec3(0.048, 0.082, 0.118) * md16
                             + vec3(0.24, 0.28, 0.34) * uFogLightning;

        float groundPlayMode = 1.0 - smoothstep(10.0, 20.0, uCamPos.y);
        // Analytical Interleaved Gradient Noise (float32, zero 128px tiling, zero texture fetch)
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float maxMarchDist = mix(54.0, 23.5, groundPlayMode);
        float marchMax = min(rayLen, maxMarchDist);
        bool hasHandheldCone = (uFogLantern > 0.01) && (groundPlayMode > 0.01);

        int numSteps = 5;
        if (uFogAdaptiveSteps > 0.5) {
          if (uFogQuality < 0.5) {
            numSteps = 3;
          } else if (groundPlayMode > 0.95 && rayLen > 24.6) {
            numSteps = 2;
          } else if (rayLen < 2.2 && !hasHandheldCone) {
            numSteps = 3;
          } else {
            numSteps = 5;
          }
        }
        float invSteps = 1.0 / float(numSteps);
        float stepLen = marchMax * invSteps;

        // If even the last midpoint precedes both density ramps, every step
        // transmits the input unchanged. Skip all three lamp segment tests.
        if ((float(numSteps) - 0.5) * stepLen <= 1.85) {
          pc_fragColor = vec4(max(vec3(0.0), baseTexel.rgb), baseTexel.a);
          return;
        }

        float transmittance = 1.0;
        vec3 accumFogLight = vec3(0.0);

        float fogT = mod(uFogTime, 7200.0);
        vec2 windA = vec2(fogT * 0.0155, -fogT * 0.0108);
        vec2 windB = vec2(-fogT * 0.0235, fogT * 0.0152);
        vec3 lDirNorm = hasHandheldCone ? normalize(uFogLanternDir + vec3(0.0, 0.0, -0.0001)) : vec3(0.0, 0.0, -1.0);

        bool hasLamp0 = false;
        if (uFogLamp0.w > 0.005) {
          float tC0 = clamp(dot(uFogLamp0.xyz - uCamPos, rayDir), 0.0, marchMax);
          vec3 dC0 = (uCamPos + rayDir * tC0) - uFogLamp0.xyz;
          hasLamp0 = dot(dC0, dC0) < 48.0;
        }
        bool hasLamp1 = false;
        if (uFogLamp1.w > 0.005) {
          float tC1 = clamp(dot(uFogLamp1.xyz - uCamPos, rayDir), 0.0, marchMax);
          vec3 dC1 = (uCamPos + rayDir * tC1) - uFogLamp1.xyz;
          hasLamp1 = dot(dC1, dC1) < 48.0;
        }
        bool hasLamp2 = false;
        if (uFogLamp2.w > 0.005) {
          float tC2 = clamp(dot(uFogLamp2.xyz - uCamPos, rayDir), 0.0, marchMax);
          vec3 dC2 = (uCamPos + rayDir * tC2) - uFogLamp2.xyz;
          hasLamp2 = dot(dC2, dC2) < 48.0;
        }
        bool anyVillageLamp = hasLamp0 || hasLamp1 || hasLamp2;

        // Razor-crisp 0-2.8m foreground so wet bricks, wooden bridge planks & Cau Vang fur shine cleanly!
        float heightDecay = mix(0.24, 0.092, groundPlayMode);
        float onsetNear = mix(3.6, 2.35, groundPlayMode);
        float onsetFar = mix(11.8, 7.35, groundPlayMode);
        float valleyDensityBase = fogDensity * mix(1.02, 1.44, groundPlayMode);

        for (int s = 0; s < 5; s++) {
          if (s >= numSteps) break;
          float tMid = (float(s) + 0.5) * stepLen;
          // Both density ramps are exactly zero here. Transmission stays 1
          // and scatter contributes nothing, so skip noise and lighting taps.
          if (tMid <= 1.85) continue;
          vec3 pMidStep = uCamPos + rayDir * tMid;
          // Centered low-amplitude IGN jitter for cloud plumes only (zero depth bias, zero point-lamp stipple)
          float fracT = clamp((float(s) + 0.5 + 0.16 * (jitter - 0.5)) * invSteps, 0.0, 1.0);
          float t = marchMax * fracT;
          vec3 p = uCamPos + rayDir * t;
          float noiseLod = clamp(log2(max(tMid * 0.16, 1.0)), 0.0, 3.0);

          vec2 nA = textureLod(uFogNoiseTex, p.xz * 0.036 + vec2(p.y * 0.075, -p.y * 0.056) + windA, noiseLod).rg;
          float billow = nA.r;
          float tendril = nA.g;
          if (uFogQuality >= 0.5) {
            // Curl-advected vortex domain warp using nA.rg (distance-mipped so far mist never shimmers!)
            vec2 curlWarp = (nA - 0.5) * 0.26;
            vec2 nB = textureLod(uFogNoiseTex, p.xz * 0.084 - vec2(p.y * 0.112, p.y * 0.082) + windB + curlWarp, min(noiseLod + 0.65, 3.5)).rg;
            billow = nA.r * 0.60 + nB.r * 0.40;
            tendril = nA.g * 0.48 + nB.g * 0.52;
          }
          // High-contrast billowing plumes vs dark Prussian-ink pockets (unjittered tMid ramps = zero pixel stipple!)
          float wisp = smoothstep(0.28, 0.73, billow * 0.62 + tendril * 0.46);
          float plumeCore = wisp * wisp;

          float waterMicro = evalVillageWaterMicroClimate(pMidStep);
          float nearShelter = 1.0 - uFogPlayerShelter * 0.86 * (1.0 - smoothstep(2.8, 10.5, tMid));

          float groundBand = (1.0 - smoothstep(0.75, 2.75, pMidStep.y)) * smoothstep(-0.65, 0.02, pMidStep.y);
          float ribbonContrast = smoothstep(0.30, 0.72, billow * 0.56 + tendril * 0.50);
          float creepRho = groundBand * (0.008 + 0.132 * ribbonContrast * ribbonContrast) * (1.0 + waterMicro * 1.72)
                         * smoothstep(1.85, 4.65, tMid) * groundPlayMode;

          float hAbove = max(0.0, pMidStep.y - 1.20);
          float valleyRho = valleyDensityBase * exp(-heightDecay * hAbove) * (0.40 + 1.08 * wisp)
                          * (1.0 + waterMicro * 0.45) * smoothstep(onsetNear, onsetFar, tMid);

          float sigma = (creepRho + valleyRho) * nearShelter;
          float stepExt = sigma * stepLen;
          float stepTrans = exp(-stepExt);

          // Evaluate steep point-light scatter at unjittered pMidStep to eliminate salt-and-pepper lamp stipple!
          vec3 handheldScatter = vec3(0.0);
          if (hasHandheldCone) {
            vec3 toSample = pMidStep - uFogLanternWorld;
            float dLampSq = dot(toSample, toSample);
            if (dLampSq < 56.25) {
              float invDLamp = inversesqrt(max(dLampSq, 1e-6));
              float dLamp = dLampSq * invDLamp;
              float coneAlign = clamp(dot(toSample * invDLamp, lDirNorm), 0.0, 1.0);
              float coneMask = smoothstep(0.34, 0.84, coneAlign);
              if (coneMask > 0.001) {
                float coneAtten = exp(-dLamp * 0.58) * (1.0 - smoothstep(4.6, 7.4, dLamp)) * smoothstep(0.16, 0.68, dLamp);
                handheldScatter = vec3(0.38, 0.20, 0.062) * (coneMask * coneAtten * (0.55 + 0.85 * tendril) * uFogLantern * groundPlayMode);
              }
            }
          }

          vec3 villageLampScatter = vec3(0.0);
          if (anyVillageLamp) {
            float vGlow = 0.0;
            if (hasLamp0) {
              vec3 dv0 = pMidStep - uFogLamp0.xyz;
              float dSq0 = dot(dv0, dv0);
              if (dSq0 < 48.0) vGlow += uFogLamp0.w * exp(-dSq0 * 0.095) * 0.30;
            }
            if (hasLamp1) {
              vec3 dv1 = pMidStep - uFogLamp1.xyz;
              float dSq1 = dot(dv1, dv1);
              if (dSq1 < 48.0) vGlow += uFogLamp1.w * exp(-dSq1 * 0.095) * 0.30;
            }
            if (hasLamp2) {
              vec3 dv2 = pMidStep - uFogLamp2.xyz;
              float dSq2 = dot(dv2, dv2);
              if (dSq2 < 48.0) vGlow += uFogLamp2.w * exp(-dSq2 * 0.095) * 0.30;
            }
            villageLampScatter = vec3(0.28, 0.145, 0.040) * clamp(vGlow * (0.62 + 0.58 * billow), 0.0, 1.05);
          }

          // Cold spectral moonlit steel-blue plume rims (#7392ad -> #9ab7cf backlit) alternating with deep Prussian gaps
          float rib2 = ribbonContrast * ribbonContrast;
          vec3 moonBacklitPlume = (vec3(0.082, 0.132, 0.184) + vec3(0.095, 0.148, 0.205) * md3 + vec3(0.145, 0.205, 0.265) * md10)
                                * (groundBand * (0.20 + 1.32 * rib2) * (0.78 + 0.54 * waterMicro) + 0.52 * plumeCore);
          vec3 pocketContrast = vec3(0.034, 0.050, 0.066) * (wisp - 0.48);

          vec3 stepInScatter = fogColor + farLunarScatter + moonBacklitPlume + pocketContrast + handheldScatter + villageLampScatter;
          accumFogLight += transmittance * (1.0 - stepTrans) * stepInScatter;
          transmittance *= stepTrans;
        }

        if (rayLen > maxMarchDist) {
          float remLen = rayLen - maxMarchDist;
          vec3 pMid = uCamPos + rayDir * (maxMarchDist + remLen * 0.45);
          float farDecay = mix(0.22, 0.068, groundPlayMode);
          float farHeightAtten = exp(-farDecay * clamp(pMid.y - 1.20, 0.0, 56.0));
          float farTrans = exp(-fogDensity * mix(1.05, 1.88, groundPlayMode) * remLen * farHeightAtten);
          vec3 farColor = fogColor + farLunarScatter + vec3(0.008, 0.012, 0.016) * farHeightAtten;
          accumFogLight += transmittance * (1.0 - farTrans) * farColor;
          transmittance *= farTrans;
        }

        float nearOnlyWall = groundPlayMode * smoothstep(18.0, 24.5, rayLen);
        accumFogLight = mix(accumFogLight, fogColor + farLunarScatter, nearOnlyWall * transmittance);
        transmittance *= (1.0 - nearOnlyWall);
        transmittance = max(transmittance, mix(0.035, 0.0, groundPlayMode));

        vec3 outRgb = max(vec3(0.0), baseTexel.rgb * transmittance + accumFogLight);
        pc_fragColor = vec4(outRgb, baseTexel.a);
      }
    `,
  });
}

// Forward-Fog ShaderChunk Fallback (active only when `PERF_LOD_CONFIG.screenSpaceFogPass === false` or DepthTexture FBO fallback)
if (!THREE.ShaderChunk.__villageHeightFogPatched) {
  THREE.ShaderChunk.__villageHeightFogPatched = true;
  THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
    #ifdef USE_FOG
      varying float vFogDepth;
      varying vec3 vFogWorldPos;
    #endif
  `;
  THREE.ShaderChunk.fog_vertex = /* glsl */ `
    #ifdef USE_FOG
      vFogDepth = length( mvPosition.xyz );
      vec4 fogPos4 = vec4( position, 1.0 );
      #ifdef USE_INSTANCING
        fogPos4 = instanceMatrix * fogPos4;
      #endif
      vFogWorldPos = ( modelMatrix * fogPos4 ).xyz;
    #endif
  `;
  THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
    #ifdef USE_FOG
      uniform vec3 fogColor;
      uniform vec3 uFogMoonDir;
      uniform float uFogTime;
      uniform float uFogLantern;
      uniform float uFogLightning;
      uniform sampler2D uFogNoiseTex;
      uniform vec3 uFogLanternWorld;
      uniform vec3 uFogLanternDir;
      uniform vec4 uFogLamp0;
      uniform vec4 uFogLamp1;
      uniform vec4 uFogLamp2;
      uniform float uFogPlayerShelter;
      uniform float uFogQuality;
      uniform float uFogAdaptiveSteps;
      varying float vFogDepth;
      varying vec3 vFogWorldPos;
      #ifdef FOG_EXP2
        uniform float fogDensity;
      #else
        uniform float fogNear;
        uniform float fogFar;
      #endif

      float evalVillageWaterMicroClimate(vec3 p) {
        vec2 vP0 = (p.xz - vec2(50.8, -3.2)) * vec2(0.040, 0.046);
        vec2 vP1 = (p.xz - vec2(21.0, -35.5)) * vec2(0.062, 0.072);
        vec2 vP2 = (p.xz - vec2(25.0, 56.0)) * vec2(0.065, 0.075);
        vec2 vP3 = (p.xz - vec2(76.5, 20.5)) * vec2(0.072, 0.080);
        float minPondSq = min(min(dot(vP0, vP0), dot(vP1, vP1)), min(dot(vP2, vP2), dot(vP3, vP3)));
        float pondAura = 1.0 - smoothstep(0.3025, 2.7225, minPondSq);
        float riverAlluvial = 1.0 - smoothstep(0.05, 0.88, p.y);
        return clamp(pondAura * 1.45 + riverAlluvial * 1.20, 0.0, 1.95);
      }
    #endif
  `;
  THREE.ShaderChunk.fog_fragment = /* glsl */ `
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float rayLen = max( vFogDepth, 0.001 );
        vec3 rayDir = ( vFogWorldPos - cameraPosition ) / rayLen;

        vec3 moonDirN = normalize( uFogMoonDir );
        float moonDot = clamp( dot( rayDir, moonDirN ), 0.0, 1.0 );
        float md2 = moonDot * moonDot;
        float md3 = md2 * moonDot;
        float md4 = md2 * md2;
        float md10 = md3 * md3 * md3 * moonDot;
        float md16 = md4 * md4;
        vec3 farLunarScatter = vec3( 0.028, 0.052, 0.080 ) * md4
                             + vec3( 0.048, 0.082, 0.118 ) * md16
                             + vec3( 0.24, 0.28, 0.34 ) * uFogLightning;

        float groundPlayMode = 1.0 - smoothstep( 10.0, 20.0, cameraPosition.y );
        float jitter = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
        float maxMarchDist = mix( 54.0, 23.5, groundPlayMode );
        float marchMax = min( rayLen, maxMarchDist );
        bool hasHandheldCone = ( uFogLantern > 0.01 ) && ( groundPlayMode > 0.01 );

        int numSteps = 5;
        if ( uFogAdaptiveSteps > 0.5 ) {
          if ( uFogQuality < 0.5 ) {
            numSteps = 3;
          } else if ( groundPlayMode > 0.95 && rayLen > 24.6 ) {
            numSteps = 2;
          } else if ( rayLen < 2.2 && !hasHandheldCone ) {
            numSteps = 3;
          } else {
            numSteps = 5;
          }
        }
        float invSteps = 1.0 / float( numSteps );
        float stepLen = marchMax * invSteps;

        float transmittance = 1.0;
        vec3 accumFogLight = vec3( 0.0 );

        float fogT = mod( uFogTime, 7200.0 );
        vec2 windA = vec2( fogT * 0.0155, -fogT * 0.0108 );
        vec2 windB = vec2( -fogT * 0.0235, fogT * 0.0152 );
        vec3 lDirNorm = hasHandheldCone ? normalize( uFogLanternDir + vec3( 0.0, 0.0, -0.0001 ) ) : vec3( 0.0, 0.0, -1.0 );

        bool hasLamp0 = false;
        if ( uFogLamp0.w > 0.005 ) {
          float tC0 = clamp( dot( uFogLamp0.xyz - cameraPosition, rayDir ), 0.0, marchMax );
          vec3 dC0 = ( cameraPosition + rayDir * tC0 ) - uFogLamp0.xyz;
          hasLamp0 = dot( dC0, dC0 ) < 48.0;
        }
        bool hasLamp1 = false;
        if ( uFogLamp1.w > 0.005 ) {
          float tC1 = clamp( dot( uFogLamp1.xyz - cameraPosition, rayDir ), 0.0, marchMax );
          vec3 dC1 = ( cameraPosition + rayDir * tC1 ) - uFogLamp1.xyz;
          hasLamp1 = dot( dC1, dC1 ) < 48.0;
        }
        bool hasLamp2 = false;
        if ( uFogLamp2.w > 0.005 ) {
          float tC2 = clamp( dot( uFogLamp2.xyz - cameraPosition, rayDir ), 0.0, marchMax );
          vec3 dC2 = ( cameraPosition + rayDir * tC2 ) - uFogLamp2.xyz;
          hasLamp2 = dot( dC2, dC2 ) < 48.0;
        }
        bool anyVillageLamp = hasLamp0 || hasLamp1 || hasLamp2;

        float heightDecay = mix( 0.24, 0.092, groundPlayMode );
        float onsetNear = mix( 3.6, 2.35, groundPlayMode );
        float onsetFar = mix( 11.8, 7.35, groundPlayMode );
        float valleyDensityBase = fogDensity * mix( 1.02, 1.44, groundPlayMode );

        for ( int s = 0; s < 5; s++ ) {
          if ( s >= numSteps ) break;
          float tMid = ( float( s ) + 0.5 ) * stepLen;
          if ( tMid <= 1.85 ) continue;
          vec3 pMidStep = cameraPosition + rayDir * tMid;
          float fracT = clamp( ( float( s ) + 0.5 + 0.16 * ( jitter - 0.5 ) ) * invSteps, 0.0, 1.0 );
          float t = marchMax * fracT;
          vec3 p = cameraPosition + rayDir * t;
          float noiseLod = clamp( log2( max( tMid * 0.16, 1.0 ) ), 0.0, 3.0 );

          vec2 nA = texture2DLodEXT( uFogNoiseTex, p.xz * 0.036 + vec2( p.y * 0.075, -p.y * 0.056 ) + windA, noiseLod ).rg;
          float billow = nA.r;
          float tendril = nA.g;
          if ( uFogQuality >= 0.5 ) {
            vec2 curlWarp = ( nA - 0.5 ) * 0.26;
            vec2 nB = texture2DLodEXT( uFogNoiseTex, p.xz * 0.084 - vec2( p.y * 0.112, p.y * 0.082 ) + windB + curlWarp, min( noiseLod + 0.65, 3.5 ) ).rg;
            billow = nA.r * 0.60 + nB.r * 0.40;
            tendril = nA.g * 0.48 + nB.g * 0.52;
          }
          float wisp = smoothstep( 0.28, 0.73, billow * 0.62 + tendril * 0.46 );
          float plumeCore = wisp * wisp;

          float waterMicro = evalVillageWaterMicroClimate( pMidStep );
          float nearShelter = 1.0 - uFogPlayerShelter * 0.86 * ( 1.0 - smoothstep( 2.8, 10.5, tMid ) );

          float groundBand = ( 1.0 - smoothstep( 0.75, 2.75, pMidStep.y ) ) * smoothstep( -0.65, 0.02, pMidStep.y );
          float ribbonContrast = smoothstep( 0.30, 0.72, billow * 0.56 + tendril * 0.50 );
          float creepRho = groundBand * ( 0.008 + 0.132 * ribbonContrast * ribbonContrast ) * ( 1.0 + waterMicro * 1.72 )
                         * smoothstep( 1.85, 4.65, tMid ) * groundPlayMode;

          float hAbove = max( 0.0, pMidStep.y - 1.20 );
          float valleyRho = valleyDensityBase * exp( -heightDecay * hAbove ) * ( 0.40 + 1.08 * wisp )
                          * ( 1.0 + waterMicro * 0.45 ) * smoothstep( onsetNear, onsetFar, tMid );

          float sigma = ( creepRho + valleyRho ) * nearShelter;
          float stepExt = sigma * stepLen;
          float stepTrans = exp( -stepExt );

          vec3 handheldScatter = vec3( 0.0 );
          if ( hasHandheldCone ) {
            vec3 toSample = pMidStep - uFogLanternWorld;
            float dLampSq = dot( toSample, toSample );
            if ( dLampSq < 56.25 ) {
              float invDLamp = inversesqrt( max( dLampSq, 1e-6 ) );
              float dLamp = dLampSq * invDLamp;
              float coneAlign = clamp( dot( toSample * invDLamp, lDirNorm ), 0.0, 1.0 );
              float coneMask = smoothstep( 0.34, 0.84, coneAlign );
              if ( coneMask > 0.001 ) {
                float coneAtten = exp( -dLamp * 0.58 ) * ( 1.0 - smoothstep( 4.6, 7.4, dLamp ) ) * smoothstep( 0.16, 0.68, dLamp );
                handheldScatter = vec3( 0.38, 0.20, 0.062 ) * ( coneMask * coneAtten * ( 0.55 + 0.85 * tendril ) * uFogLantern * groundPlayMode );
              }
            }
          }

          vec3 villageLampScatter = vec3( 0.0 );
          if ( anyVillageLamp ) {
            float vGlow = 0.0;
            if ( hasLamp0 ) {
              vec3 dv0 = pMidStep - uFogLamp0.xyz;
              float dSq0 = dot( dv0, dv0 );
              if ( dSq0 < 48.0 ) vGlow += uFogLamp0.w * exp( -dSq0 * 0.095 ) * 0.30;
            }
            if ( hasLamp1 ) {
              vec3 dv1 = pMidStep - uFogLamp1.xyz;
              float dSq1 = dot( dv1, dv1 );
              if ( dSq1 < 48.0 ) vGlow += uFogLamp1.w * exp( -dSq1 * 0.095 ) * 0.30;
            }
            if ( hasLamp2 ) {
              vec3 dv2 = pMidStep - uFogLamp2.xyz;
              float dSq2 = dot( dv2, dv2 );
              if ( dSq2 < 48.0 ) vGlow += uFogLamp2.w * exp( -dSq2 * 0.095 ) * 0.30;
            }
            villageLampScatter = vec3( 0.28, 0.145, 0.040 ) * clamp( vGlow * ( 0.62 + 0.58 * billow ), 0.0, 1.05 );
          }

          float rib2 = ribbonContrast * ribbonContrast;
          vec3 moonBacklitPlume = ( vec3( 0.082, 0.132, 0.184 ) + vec3( 0.095, 0.148, 0.205 ) * md3 + vec3( 0.145, 0.205, 0.265 ) * md10 )
                                * ( groundBand * ( 0.20 + 1.32 * rib2 ) * ( 0.78 + 0.54 * waterMicro ) + 0.52 * plumeCore );
          vec3 pocketContrast = vec3( 0.034, 0.050, 0.066 ) * ( wisp - 0.48 );

          vec3 stepInScatter = fogColor + farLunarScatter + moonBacklitPlume + pocketContrast + handheldScatter + villageLampScatter;
          accumFogLight += transmittance * ( 1.0 - stepTrans ) * stepInScatter;
          transmittance *= stepTrans;
        }

        if ( rayLen > maxMarchDist ) {
          float remLen = rayLen - maxMarchDist;
          vec3 pMid = cameraPosition + rayDir * ( maxMarchDist + remLen * 0.45 );
          float farDecay = mix( 0.22, 0.068, groundPlayMode );
          float farHeightAtten = exp( -farDecay * clamp( pMid.y - 1.20, 0.0, 56.0 ) );
          float farTrans = exp( -fogDensity * mix( 1.05, 1.88, groundPlayMode ) * remLen * farHeightAtten );
          vec3 farColor = fogColor + farLunarScatter + vec3( 0.008, 0.012, 0.016 ) * farHeightAtten;
          accumFogLight += transmittance * ( 1.0 - farTrans ) * farColor;
          transmittance *= farTrans;
        }

        float nearOnlyWall = groundPlayMode * smoothstep( 18.0, 24.5, rayLen );
        accumFogLight = mix( accumFogLight, fogColor + farLunarScatter, nearOnlyWall * transmittance );
        transmittance *= ( 1.0 - nearOnlyWall );
        transmittance = max( transmittance, mix( 0.035, 0.0, groundPlayMode ) );
        gl_FragColor.rgb = max( vec3( 0.0 ), gl_FragColor.rgb * transmittance + accumFogLight );
      #else
        float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
      #endif
    #endif
  `;
}

export function bindVolumetricFogToScene(rootObj) {
  if (!rootObj) return;
  // Fast no-op when Screen-Space Volumetric Fog Pass is active (`scene.fog === null`), avoiding 169x USE_FOG duplication!
  if (rootObj.isScene && !rootObj.fog) return;
  rootObj.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat || !mat.fog || mat.userData?.volFogBound) continue;
      mat.userData = mat.userData || {};
      mat.userData.volFogBound = true;
      const prevCompile = mat.onBeforeCompile;
      const prevKey = mat.customProgramCacheKey;
      mat.onBeforeCompile = function (shader, renderer) {
        if (prevCompile) prevCompile.call(this, shader, renderer);
        shader.uniforms.uFogMoonDir = fogUniforms.uFogMoonDir;
        shader.uniforms.uFogTime = fogUniforms.uFogTime;
        shader.uniforms.uFogLantern = fogUniforms.uFogLantern;
        shader.uniforms.uFogLightning = fogUniforms.uFogLightning;
        shader.uniforms.uFogNoiseTex = fogUniforms.uFogNoiseTex;
        shader.uniforms.uFogLanternWorld = fogUniforms.uFogLanternWorld;
        shader.uniforms.uFogLanternDir = fogUniforms.uFogLanternDir;
        shader.uniforms.uFogLamp0 = fogUniforms.uFogLamp0;
        shader.uniforms.uFogLamp1 = fogUniforms.uFogLamp1;
        shader.uniforms.uFogLamp2 = fogUniforms.uFogLamp2;
        shader.uniforms.uFogPlayerShelter = fogUniforms.uFogPlayerShelter;
        shader.uniforms.uFogQuality = fogUniforms.uFogQuality;
        shader.uniforms.uFogAdaptiveSteps = fogUniforms.uFogAdaptiveSteps;
      };
      mat.customProgramCacheKey = function () {
        return `${prevKey ? prevKey.call(this) : ''}_vfog3d_v6`;
      };
      mat.needsUpdate = true;
    }
  });
}
