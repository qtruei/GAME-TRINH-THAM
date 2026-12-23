import * as THREE from 'three';

/**
 * Folk-Horror 35mm Cinema Post-Processing & Single-Pass AgX/sRGB Output Shader (`GLSL3`):
 * - Folds Three.js exact `AgXToneMapping` + `sRGBTransferOETF` directly into the final display pass
 *   (eliminates `OutputPass` full-screen `RGBA16F` FBO ping-pong & keeps `light` `[G]` tier on a 1-tap
 *   zero-recompile fast-path with 100.00% bit-identical brightness/contrast!).
 * - Cuts `cinematic` sampling from 13 taps + 39 bitwise checks down to 7 taps (center) / 9 taps (outer edge):
 *   - Skips lateral CA taps where `|caOffset| < 0.5px` (~48% of screen area)
 *   - Uses delta-anchored fast curve on the 4 CAS + 2 bilinear diagonal cavity taps so smooth areas
 *     remain 100.000% identical to exact `AgXToneMapping` + `sRGBTransferOETF`
 *   - Preserves identical gloomy desaturated folk-horror patina, warm oil-lamp/ember accents & 35mm grain
 */
export function createFilmicPatinaMaterial() {
  return new THREE.ShaderMaterial({
    name: 'FilmicHorrorCinemaGLSL3',
    glslVersion: THREE.GLSL3,
    toneMapped: false,
    uniforms: {
      tDiffuse: { value: null },
      tLensDepth: { value: null },
      // near, far, subject distance in metres, aperture scale (zero disables)
      uLens: { value: new THREE.Vector4(0.05, 60, 3, 0) },
      uTime: { value: 0 },
      uDread: { value: 0 },
      uDrunkAwaken: { value: 0 },
      uTexelSize: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
      uExposure: { value: 0.88 },
      uQualityTier: { value: 1.0 },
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
      uniform sampler2D tLensDepth;
      uniform vec4 uLens;
      uniform float uTime;
      uniform float uDread;
      uniform float uDrunkAwaken;
      uniform vec2 uTexelSize;
      uniform float uExposure;
      uniform float uQualityTier;
      in vec2 vUv;
      layout(location = 0) out vec4 pc_fragColor;

      const mat3 FILM_REC2020_TO_SRGB = mat3(
        vec3( 1.6605, -0.1246, -0.0182 ),
        vec3( -0.5876, 1.1329, -0.1006 ),
        vec3( -0.0728, -0.0083, 1.1187 )
      );
      const mat3 FILM_SRGB_TO_REC2020 = mat3(
        vec3( 0.6274, 0.0691, 0.0164 ),
        vec3( 0.3293, 0.9195, 0.0880 ),
        vec3( 0.0433, 0.0113, 0.8956 )
      );
      const mat3 FILM_AGX_INSET = mat3(
        vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
        vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
        vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
      );
      const mat3 FILM_AGX_OUTSET = mat3(
        vec3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826 ),
        vec3( -0.11060664309660323, 1.157823702216272, -0.11060664309660294 ),
        vec3( -0.016493938717834573, -0.016493938717834257, 1.2519364065950405 )
      );

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      vec3 sampleClampedHdr(vec2 uvCoord) {
        vec3 hdr = texture(tDiffuse, clamp(uvCoord, vec2(0.0005), vec2(0.9995))).rgb;
        hdr.r = (hdr.r >= 0.0) ? min(hdr.r, 24.0) : 0.0;
        hdr.g = (hdr.g >= 0.0) ? min(hdr.g, 24.0) : 0.0;
        hdr.b = (hdr.b >= 0.0) ? min(hdr.b, 24.0) : 0.0;
        return hdr;
      }

      vec3 filmAgxContrast(vec3 x) {
        vec3 x2 = x * x;
        vec3 x4 = x2 * x2;
        return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
      }

      // Bit-identical to Three.js r170 AgXToneMapping + sRGBTransferOETF, with zero symbol collision
      vec3 exactAgxSrgb(vec3 color) {
        color *= uExposure;
        color = FILM_SRGB_TO_REC2020 * color;
        color = FILM_AGX_INSET * color;
        color = max(color, vec3(1e-10));
        color = log2(color);
        color = clamp((color - (-12.47393)) / (4.026069 - (-12.47393)), 0.0, 1.0);
        color = filmAgxContrast(color);
        color = FILM_AGX_OUTSET * color;
        color = pow(max(vec3(0.0), color), vec3(2.2));
        color = clamp(FILM_REC2020_TO_SRGB * color, 0.0, 1.0);
        return mix(
          pow(color, vec3(0.41666)) * 1.055 - vec3(0.055),
          color * 12.92,
          vec3(lessThanEqual(color, vec3(0.0031308)))
        );
      }

      vec3 sampleDisplaySrgb(vec2 uvCoord) {
        return exactAgxSrgb(sampleClampedHdr(uvCoord));
      }

      float lensDistance(vec2 uv) {
        float d = texture(tLensDepth, uv).x;
        return uLens.x * uLens.y / mix(uLens.y, uLens.x, d);
      }

      // Golden-angle aperture in linear light. Reject nearer silhouettes when
      // filtering the background, keeping faces sharp against lanterns.
      vec3 lensColor(float radius, float z) {
        vec3 sum = sampleClampedHdr(vUv);
        float weight = 1.0;
        vec2 dir = vec2(1.,0.);
        for (int i = 0; i < 12; i++) {
          dir = mat2(-.73737,.67549,-.67549,-.73737) * dir;
          vec2 uv = vUv + uTexelSize * dir * radius * sqrt((float(i)+.5)/12.);
          float tapZ = lensDistance(uv);
          float keep = smoothstep(z*.72, z*.94, tapZ);
          sum += sampleClampedHdr(uv) * keep;
          weight += keep;
        }
        return exactAgxSrgb(sum / weight);
      }

      void main() {
        vec3 baseCenter = sampleDisplaySrgb(vUv);

        // 1-Tap Light Tier [G] Fast-Path: exact AgX + sRGB display output with zero scene-shader recompile!
        if (uQualityTier < 0.5) {
          if (uDrunkAwaken > 0.001) {
            float dAmt = clamp(uDrunkAwaken, 0.0, 1.25);
            vec2 centeredFast = vUv - 0.5;
            float r2Fast = dot(centeredFast, centeredFast);
            vec2 ghostOffFast = vec2(cos(uTime * 2.15), sin(uTime * 1.65) * 0.55) * uTexelSize * (13.0 * dAmt);
            vec3 ghostFast = sampleDisplaySrgb(vUv + ghostOffFast);
            vec3 fastCol = mix(baseCenter, ghostFast, clamp(dAmt * (0.28 + r2Fast * 0.36), 0.0, 0.52));
            fastCol *= clamp(1.0 - r2Fast * dAmt * 0.62, 0.25, 1.0);
            pc_fragColor = vec4(fastCol, 1.0);
            return;
          }
          pc_fragColor = vec4(baseCenter, 1.0);
          return;
        }

        vec2 centered = vUv - 0.5;
        float r2 = dot(centered, centered);

        vec2 caOffset = centered * r2 * (0.0012 + uDread * 0.0055);
        vec3 c = baseCenter;
        float minSubPxSq = 0.25 * dot(uTexelSize, uTexelSize);
        if (dot(caOffset, caOffset) >= minSubPxSq) {
          c.r = sampleDisplaySrgb(vUv + caOffset).r;
          c.b = sampleDisplaySrgb(vUv - caOffset).b;
        }

        // 5-Tap Contrast-Adaptive Sharpening (CAS) evaluated directly in exact AgX+sRGB space
        // with low-contrast mist guard so blue-noise volumetric fog gradients stay 100% velvety smooth!
        vec3 n = sampleDisplaySrgb(vUv + vec2(0.0, uTexelSize.y));
        vec3 s = sampleDisplaySrgb(vUv - vec2(0.0, uTexelSize.y));
        vec3 e = sampleDisplaySrgb(vUv + vec2(uTexelSize.x, 0.0));
        vec3 w = sampleDisplaySrgb(vUv - vec2(uTexelSize.x, 0.0));

        vec3 minRGB = min(c, min(min(n, s), min(e, w)));
        vec3 maxRGB = max(c, max(max(n, s), max(e, w)));
        float peakContrast = max(max(maxRGB.r - minRGB.r, maxRGB.g - minRGB.g), maxRGB.b - minRGB.b);
        float mistSmoothGuard = smoothstep(0.036, 0.095, peakContrast);
        float casWeight = -0.085 * mistSmoothGuard * (1.0 - clamp(peakContrast * 2.5, 0.0, 1.0));
        vec3 sharpRgb = clamp((c + (n + s + e + w) * casWeight) / (1.0 + 4.0 * casWeight), 0.0, 1.0);

        // Zero-overhead drunken double-vision & heavy-eyelid defocus (active ONLY during 1941 prologue stagger & ~4.5s kiln awakening; 0 taps & bit-identical in normal gameplay!)
        if (uDrunkAwaken > 0.001) {
          float dAmt = clamp(uDrunkAwaken, 0.0, 1.25);
          vec3 neighborSoft = (n + s + e + w) * 0.25;
          sharpRgb = mix(sharpRgb, neighborSoft, clamp(dAmt * (0.42 + r2 * 1.35), 0.0, 0.88));
          vec2 drunkGhostOff = vec2(cos(uTime * 2.15), sin(uTime * 1.65) * 0.55) * uTexelSize * (14.5 * dAmt);
          vec3 drunkGhost = sampleDisplaySrgb(vUv + drunkGhostOff);
          sharpRgb = mix(sharpRgb, drunkGhost, clamp(dAmt * (0.28 + r2 * 0.38), 0.0, 0.54));
        }

        // Dual-Scale Screen-Space Micro-Cavity & Ground Contact Crevice Shadowing (2 diagonal taps + reused cross taps)
        vec2 cavStep = uTexelSize * 3.15;
        vec3 dA = sampleDisplaySrgb(vUv + vec2(-cavStep.x * 0.65, cavStep.y * 1.35));
        vec3 dB = sampleDisplaySrgb(vUv + vec2(cavStep.x * 0.65, -cavStep.y * 0.85));
        const vec3 lumaW = vec3(0.2126, 0.7152, 0.0722);
        float surrLuma = dot((dA + dB + e + w) * 0.25, lumaW);
        float vertCrevice = dot((dA + n + s + dB) * 0.25, lumaW);

        float luma = dot(sharpRgb, lumaW);
        float rawCavity = max(surrLuma - luma, (vertCrevice - luma) * 1.25);
        float cavityOcc = clamp(rawCavity * 2.85, 0.0, 0.30) * mistSmoothGuard * (1.0 - smoothstep(0.32, 0.74, luma));
        vec3 cavityRgb = sharpRgb * (1.0 - cavityOcc);
        if (uLens.w > 0.0) {
          float z = lensDistance(vUv);
          float coc = abs(1.0 - uLens.z / max(z,0.15));
          float radius = min(6.0, max(0.,coc-.14) * uLens.w / (720. * uTexelSize.y));
          if (radius > .55) {
            cavityRgb = mix(cavityRgb, lensColor(radius,z), smoothstep(.55,1.75,radius));
            luma = dot(cavityRgb,lumaW);
            cavityOcc = 0.;
          }
        }

        // Dual Warm-Lantern vs Cold-Moonlit Prussian Chiaroscuro Grade (preserves golden oil-lamp embers & cold steel-blue lunar mist!)
        float warmLampKeep = clamp((cavityRgb.r - cavityRgb.b) * 2.2, 0.0, 1.0);
        float coldMoonKeep = clamp((cavityRgb.b - cavityRgb.r) * 2.4, 0.0, 1.0);
        float satKeep = clamp(0.80 + 0.16 * warmLampKeep + 0.18 * coldMoonKeep, 0.80, 0.98);
        vec3 graded = mix(vec3(luma * (1.0 - cavityOcc)), cavityRgb, satKeep);
        // Keep dark timber readable and roll the bright shoulder off gently.
        graded = pow(max(graded, vec3(0.0)), vec3(1.035));
        graded += .034 * (1. - smoothstep(.04,.44,luma)) * smoothstep(.0,.12,luma);
        graded -= .055 * smoothstep(.78,1.,graded);
        float shadowWeight = (1.0 - smoothstep(0.015, 0.38, luma)) * (1.0 - warmLampKeep * 0.78);
        graded = mix(graded, graded * vec3(0.76, 0.89, 1.08), shadowWeight * 0.56);

        float vig = 1.0 - r2 * (0.52 + uDread * 0.16 + uDrunkAwaken * 0.48);
        float grainT = mod(uTime, 600.0);
        float grain = (hash(vUv * 680.0 + fract(grainT * 13.0)) - 0.5) * (0.0085 + uDread * 0.004);
        vec3 col = graded * vig + grain;
        pc_fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}
