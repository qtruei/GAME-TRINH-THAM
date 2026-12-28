import * as THREE from 'three';
import { fogUniforms } from './volumetricFogShader.js';
import { createWaterWake } from '../waterWake.js';

export const waterWake = createWaterWake();

// The tail lags behind the feet. Blades between the two straighten gradually
// as the player leaves, without tracking or updating individual instances.
const feet = new THREE.Vector4();
const trail = new THREE.Vector4();
export const windUniforms = {
  uWindTime: { value: 0 },
  updateContact(dt, x, y, z, grounded, mobile) {
    if (!grounded || !Number.isFinite(x + y + z)) {
      feet.w = 0;
      return;
    }
    const dx = x - feet.x, dz = z - feet.z;
    let length = 0;
    if (feet.w === 0 || dx*dx + dz*dz > 4) {
      trail.set(0,0,0,0);
    } else {
      const lag = Math.exp(-Math.max(0,dt) * (mobile ? 7 : 5));
      let tx = (trail.x - dx)*lag, tz = (trail.y - dz)*lag;
      length = Math.sqrt(tx*tx + tz*tz);
      const limit = mobile ? .65 : 1.05;
      if (length > limit) {
        tx *= limit/length;
        tz *= limit/length;
        length = limit;
      }
      trail.set(tx,tz,1 / Math.max(.08,tx*tx + tz*tz),0);
    }
    const radius = mobile ? .62 : .73;
    feet.set(x,y,z,radius*radius);
    trail.w = (radius + length) ** 2;
  },
};

export const waterUniforms = {
  uWaterTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.42, 0.56, -0.71).normalize() },
  uSunColor: { value: new THREE.Color(0x7d9ab8) },
  uGlintStrength: { value: 0.28 },
};

export function injectNextGenWaterShader(
  mat,
  { flowSpeed = 0.28, waveScale = 0.42, glintAmp = 1.65 } = {}
) {
  const waterProgKey = `village_water_${flowSpeed.toFixed(3)}_${waveScale.toFixed(3)}_${glintAmp.toFixed(2)}_v3`;
  mat.customProgramCacheKey = () => waterProgKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterUniforms.uWaterTime;
    shader.uniforms.uWakeCount = waterWake.count;
    shader.uniforms.uWake = waterWake.waves;
    shader.uniforms.uSunDir = waterUniforms.uSunDir;
    shader.uniforms.uSunColor = waterUniforms.uSunColor;
    shader.uniforms.uGlintStrength = waterUniforms.uGlintStrength;
    shader.uniforms.uWaterLanternPos = fogUniforms.uFogLanternWorld;
    shader.uniforms.uWaterLanternOn = fogUniforms.uFogLantern;
    shader.uniforms.uWaterLamp0 = fogUniforms.uFogLamp0;
    shader.uniforms.uWaterLamp1 = fogUniforms.uFogLamp1;
    shader.uniforms.uWaterLamp2 = fogUniforms.uFogLamp2;

    shader.vertexShader =
      `varying vec3 vWaterWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        /* glsl */ `
        #include <worldpos_vertex>
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );

    shader.fragmentShader =
      `uniform float uWaterTime;\nuniform vec3 uSunDir;\nuniform vec3 uSunColor;\nuniform float uGlintStrength;\nuniform vec3 uWaterLanternPos;\nuniform float uWaterLanternOn;\nuniform vec4 uWaterLamp0;\nuniform vec4 uWaterLamp1;\nuniform vec4 uWaterLamp2;\nvarying vec3 vWaterWorldPos;\n` +
      /* glsl */ `
      uniform int uWakeCount;
      uniform vec4 uWake[6];
      vec3 wakeProfile(vec2 worldXZ) {
        vec3 result = vec3(0.0);
        if (uWakeCount == 0) return result;
        if (distance(cameraPosition.xz, worldXZ) > 16.0) return result;
        for (int i = 0; i < 6; i++) {
          if (i >= uWakeCount) break;
          vec4 wave = uWake[i];
          vec2 delta = worldXZ - wave.xy;
          if (dot(delta,delta) > 9.0) continue;
          float r = length(delta);
          if (abs(r - wave.z) > .33) continue;
          float d = r - wave.z + .025*sin(delta.x*16.0 + delta.y*9.0);
          float crest = 1.0 - smoothstep(0.0, 0.048, abs(d));
          float trough = 1.0 - smoothstep(0.0, 0.14, abs(d + 0.15));
          result.xy += delta / max(0.04, r) * (crest - 0.6 * trough) * wave.w;
          result.z += crest * wave.w * (.45 + .28*sin(33.0*delta.x) + .22*cos(24.0*delta.y));
        }
        return result;
      }
      vec2 waveGrad(vec2 p, float t, float filterW) {
        // Domain-warped 5-direction Golden-Angle ripple field with Nyquist band-limiting (zero distant sparkle!)
        vec2 wp = p + vec2(
          sin(p.y * 0.43 + t * 0.38) * 0.85 + cos(p.x * 0.29 - t * 0.24) * 0.55,
          cos(p.x * 0.39 - t * 0.33) * 0.85 + sin(p.y * 0.31 + t * 0.27) * 0.55
        );
        float a0 = 1.0 - smoothstep(0.55, 1.65, filterW * 1.45);
        float a1 = 1.0 - smoothstep(0.55, 1.65, filterW * 2.35);
        float a2 = 1.0 - smoothstep(0.55, 1.65, filterW * 3.85);
        float a3 = 1.0 - smoothstep(0.55, 1.65, filterW * 6.10);
        float a4 = 1.0 - smoothstep(0.55, 1.65, filterW * 9.40);
        vec2 g = vec2(0.0);
        vec2 d0 = vec2(0.94, 0.34);
        vec2 d1 = vec2(-0.52, 0.85);
        vec2 d2 = vec2(-0.68, -0.73);
        vec2 d3 = vec2(0.81, -0.58);
        vec2 d4 = vec2(0.12, 0.99);
        g += d0 * (cos(dot(wp, d0) * 1.45 + t * 1.65) * 0.52 * a0);
        g += d1 * (cos(dot(wp, d1) * 2.35 - t * 2.05) * 0.36 * a1);
        g += d2 * (cos(dot(wp, d2) * 3.85 + t * 2.65) * 0.24 * a2);
        g += d3 * (cos(dot(wp, d3) * 6.10 - t * 3.20) * 0.14 * a3);
        g += d4 * (cos(dot(wp, d4) * 9.40 + t * 3.85) * 0.08 * a4);
        return g;
      }
      float safePow32(float x) {
        float x2 = x * x;
        float x4 = x2 * x2;
        float x8 = x4 * x4;
        float x16 = x8 * x8;
        return x16 * x16;
      }
      vec3 evalLampWaterGlint(vec3 lampPos, float lampWeight, vec3 wPos, vec3 viewDirW, vec3 glintN) {
        if (lampWeight <= 0.005) return vec3(0.0);
        vec3 toL = lampPos - wPos;
        float d2 = dot(toL, toL);
        if (d2 > 784.0) return vec3(0.0);
        vec3 lDir = toL * inversesqrt(max(d2, 0.04));
        vec3 hV = normalize(lDir + viewDirW);
        float ndh = clamp(dot(glintN, hV), 0.0, 1.0);
        float spec = safePow32(ndh) * ndh;
        float atten = lampWeight / (1.0 + d2 * 0.038);
        return vec3(1.0, 0.56, 0.18) * clamp(spec * atten * 2.2, 0.0, 1.85);
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
          #include <normal_fragment_maps>
          float waterT = mod(uWaterTime, 3600.0);
          float waterFw = max(length(dFdx(vWaterWorldPos.xz)), length(dFdy(vWaterWorldPos.xz)));
          vec2 wUv = vWaterWorldPos.xz * ${waveScale.toFixed(3)} + vec2(waterT * ${flowSpeed.toFixed(3)}, -waterT * ${(flowSpeed * 0.65).toFixed(3)});
          vec3 wake = wakeProfile(vWaterWorldPos.xz);
          vec2 wg = waveGrad(wUv, waterT, waterFw * ${waveScale.toFixed(3)}) + 2.65 * wake.xy;
          vec3 rippleWorldN = normalize(vec3(-wg.x * 0.13, 1.0, -wg.y * 0.13));
          normal = normalize(mix(normal, normalize((viewMatrix * vec4(rippleWorldN, 0.0)).xyz), 0.82));
          `
        )
        .replace(
          '#include <dithering_fragment>',
          /* glsl */ `
          vec3 toCamW = cameraPosition - vWaterWorldPos;
          float waterDist = max(length(toCamW), 0.001);
          float groundFogCull = (1.0 - smoothstep(10.0, 20.0, cameraPosition.y)) * smoothstep(20.0, 25.0, waterDist);
          float waterGlintKeep = 1.0 - groundFogCull;
          if (waterGlintKeep > 0.005) {
            vec3 viewDirW = toCamW / waterDist;
            vec2 gUv = vWaterWorldPos.xz * ${(waveScale * 2.4).toFixed(3)};
            float glintFw = waterFw * ${(waveScale * 2.4).toFixed(3)};
            vec2 gg = waveGrad(gUv, mod(uWaterTime, 3600.0) * 1.35, glintFw);
            gg += 1.65 * wake.xy;
            // Toksvig-like specular anti-aliasing suppresses grazing & distant 1px water glint fireflies
            float glintAa = 1.0 / (1.0 + glintFw * glintFw * 3.2);
            gl_FragColor.rgb += vec3(0.024, 0.043, 0.055) * wake.z * waterGlintKeep;
            vec3 glintN = normalize(vec3(-gg.x * 0.24, 1.0, -gg.y * 0.24));
            vec3 halfV = normalize(normalize(uSunDir) + viewDirW);
            float ndhMoon = clamp(dot(glintN, halfV), 0.0, 1.0);
            float specMoon = safePow32(ndhMoon);
            specMoon = specMoon * specMoon * ${glintAmp.toFixed(2)} * uGlintStrength;
            float ndvW = 1.0 - clamp(dot(glintN, viewDirW), 0.0, 1.0);
            float fresnelRim = ndvW * ndvW * ndvW * ndvW;
            gl_FragColor.rgb += uSunColor * clamp(specMoon * glintAa, 0.0, 2.2) * waterGlintKeep;
            vec3 lampReflect = evalLampWaterGlint(uWaterLanternPos, uWaterLanternOn * 1.35, vWaterWorldPos, viewDirW, glintN)
                             + evalLampWaterGlint(uWaterLamp0.xyz, uWaterLamp0.w * 0.75, vWaterWorldPos, viewDirW, glintN)
                             + evalLampWaterGlint(uWaterLamp1.xyz, uWaterLamp1.w * 0.75, vWaterWorldPos, viewDirW, glintN)
                             + evalLampWaterGlint(uWaterLamp2.xyz, uWaterLamp2.w * 0.75, vWaterWorldPos, viewDirW, glintN);
            gl_FragColor.rgb += lampReflect * (waterGlintKeep * (0.35 + 0.65 * glintAa));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 1.14 + vec3(0.032, 0.044, 0.052), fresnelRim * 0.48 * waterGlintKeep);
          }
          #include <dithering_fragment>
          `
        );
  };
  mat.needsUpdate = true;
  return mat;
}

export function enableWindSway(mat, amp = 0.06, heightScale = 0.25, groundcover = null, flexibility = 1) {
  if (groundcover && !groundcover.boundingBox) groundcover.computeBoundingBox();
  const bounds = groundcover?.boundingBox;
  const progKey = `village_wind_${amp.toFixed(3)}_${heightScale.toFixed(2)}${bounds ? '_contact' : ''}`;
  mat.customProgramCacheKey = () => progKey;
  mat.onBeforeCompile = (shader) => {
    if (bounds) {
      shader.uniforms.uFeet = { value: feet };
      shader.uniforms.uTrail = { value: trail };
      shader.uniforms.uBladeHeight = {
        value: new THREE.Vector3(bounds.min.y,1/Math.max(.001,bounds.max.y-bounds.min.y),flexibility)
      };
      shader.vertexShader = 'uniform vec4 uFeet, uTrail;\nuniform vec3 uBladeHeight;\n' + shader.vertexShader;
    }
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uSunDir = waterUniforms.uSunDir;
    shader.uniforms.uSunColor = waterUniforms.uSunColor;
    shader.uniforms.uGlintStrength = waterUniforms.uGlintStrength;

    shader.vertexShader =
      `uniform float uWindTime;\nvarying vec3 vFoliageWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        vec4 wPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wPos = instanceMatrix * wPos;
        #endif
        wPos = modelMatrix * wPos;
        float swayH = clamp(wPos.y * ${heightScale.toFixed(3)}, 0.0, 2.5);
        ${bounds ? /* glsl */ `
        // Pin the buried base, including small offsets between shared shrub meshes.
        float blade = smoothstep(.065,1.0,(position.y-uBladeHeight.x)*uBladeHeight.y);
        swayH *= blade;
        vec2 rel = wPos.xz - uFeet.xz;
        if (uFeet.w > 0.0 && blade > 0.0 && dot(rel,rel) < uTrail.w && abs(wPos.y-uFeet.y)<1.35) {
          float t = clamp(dot(rel,uTrail.xy)*uTrail.z,0.0,1.0);
          vec2 away = rel - t*uTrail.xy;
          float d2 = dot(away,away);
          float press = (1.0-smoothstep(.01,uFeet.w,d2))*(1.0-.8*t)*blade*uBladeHeight.z;
          // Convert the push back to model space using the scaled local axes.
          // The groundcover uses upright, yaw-rotated, non-sheared instances.
          #ifdef USE_INSTANCING
            vec2 axisX = (modelMatrix*instanceMatrix[0]).xz;
            vec2 axisZ = (modelMatrix*instanceMatrix[2]).xz;
          #else
            vec2 axisX = modelMatrix[0].xz, axisZ = modelMatrix[2].xz;
          #endif
          vec2 shift = away * (.20*press*inversesqrt(max(.018,d2)));
          transformed.xz += vec2(dot(shift,axisX),dot(shift,axisZ)) /
                            max(vec2(.0001),vec2(dot(axisX,axisX),dot(axisZ,axisZ)));
          transformed.y -= (position.y-uBladeHeight.x)*.68*press;
        }
        ` : ''}
        float windT = mod(uWindTime, 3600.0);
        float gust = sin(windT * 1.55 + wPos.x * 0.32 + wPos.z * 0.27)
                   + 0.4 * cos(windT * 2.9 + wPos.x * 0.75);
        transformed.x += gust * ${amp.toFixed(3)} * swayH;
        transformed.z += gust * ${(amp * 0.55).toFixed(3)} * swayH;
        vFoliageWorldPos = wPos.xyz;
        `
      );

    shader.fragmentShader =
      `uniform vec3 uSunDir;\nuniform vec3 uSunColor;\nuniform float uGlintStrength;\nvarying vec3 vFoliageWorldPos;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        vec3 viewRay = normalize(vFoliageWorldPos - cameraPosition);
        float backSun = pow(max(dot(viewRay, normalize(uSunDir)), 0.0), 3.0);
        vec3 sssTint = diffuseColor.rgb * vec3(1.18, 1.34, 0.68) * uSunColor;
        gl_FragColor.rgb += sssTint * backSun * 0.36 * clamp(uGlintStrength, 0.0, 1.3);
        #include <dithering_fragment>
        `
      );
  };
  mat.needsUpdate = true;
  return mat;
}

