import * as THREE from 'three';
import { fogUniforms } from './volumetricFogShader.js';

export const windUniforms = {
  uWindTime: { value: 0 },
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
  const waterProgKey = `village_water_${flowSpeed.toFixed(3)}_${waveScale.toFixed(3)}_${glintAmp.toFixed(2)}_v2`;
  mat.customProgramCacheKey = () => waterProgKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterUniforms.uWaterTime;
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
      vec2 waveGrad(vec2 p, float t) {
        // Domain-warped 5-direction Golden-Angle ripple field (zero orthogonal egg-crate checkerboard!)
        vec2 wp = p + vec2(
          sin(p.y * 0.43 + t * 0.38) * 0.85 + cos(p.x * 0.29 - t * 0.24) * 0.55,
          cos(p.x * 0.39 - t * 0.33) * 0.85 + sin(p.y * 0.31 + t * 0.27) * 0.55
        );
        vec2 g = vec2(0.0);
        vec2 d0 = vec2(0.94, 0.34);
        vec2 d1 = vec2(-0.52, 0.85);
        vec2 d2 = vec2(-0.68, -0.73);
        vec2 d3 = vec2(0.81, -0.58);
        vec2 d4 = vec2(0.12, 0.99);
        g += d0 * (cos(dot(wp, d0) * 1.45 + t * 1.65) * 0.52);
        g += d1 * (cos(dot(wp, d1) * 2.35 - t * 2.05) * 0.36);
        g += d2 * (cos(dot(wp, d2) * 3.85 + t * 2.65) * 0.24);
        g += d3 * (cos(dot(wp, d3) * 6.10 - t * 3.20) * 0.14);
        g += d4 * (cos(dot(wp, d4) * 9.40 + t * 3.85) * 0.08);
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
          vec2 wUv = vWaterWorldPos.xz * ${waveScale.toFixed(3)} + vec2(waterT * ${flowSpeed.toFixed(3)}, -waterT * ${(flowSpeed * 0.65).toFixed(3)});
          vec2 wg = waveGrad(wUv, waterT);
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
            vec2 gg = waveGrad(gUv, mod(uWaterTime, 3600.0) * 1.35);
            vec3 glintN = normalize(vec3(-gg.x * 0.24, 1.0, -gg.y * 0.24));
            vec3 halfV = normalize(normalize(uSunDir) + viewDirW);
            float ndhMoon = clamp(dot(glintN, halfV), 0.0, 1.0);
            float specMoon = safePow32(ndhMoon);
            specMoon = specMoon * specMoon * ${glintAmp.toFixed(2)} * uGlintStrength;
            float ndvW = 1.0 - clamp(dot(glintN, viewDirW), 0.0, 1.0);
            float fresnelRim = ndvW * ndvW * ndvW * ndvW;
            gl_FragColor.rgb += uSunColor * clamp(specMoon, 0.0, 2.2) * waterGlintKeep;
            vec3 lampReflect = evalLampWaterGlint(uWaterLanternPos, uWaterLanternOn * 1.35, vWaterWorldPos, viewDirW, glintN)
                             + evalLampWaterGlint(uWaterLamp0.xyz, uWaterLamp0.w * 0.75, vWaterWorldPos, viewDirW, glintN)
                             + evalLampWaterGlint(uWaterLamp1.xyz, uWaterLamp1.w * 0.75, vWaterWorldPos, viewDirW, glintN)
                             + evalLampWaterGlint(uWaterLamp2.xyz, uWaterLamp2.w * 0.75, vWaterWorldPos, viewDirW, glintN);
            gl_FragColor.rgb += lampReflect * waterGlintKeep;
            gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 1.14 + vec3(0.032, 0.044, 0.052), fresnelRim * 0.48 * waterGlintKeep);
          }
          #include <dithering_fragment>
          `
        );
  };
  mat.needsUpdate = true;
  return mat;
}

export function enableWindSway(mat, amp = 0.06, heightScale = 0.25) {
  const progKey = `village_wind_${amp.toFixed(3)}_${heightScale.toFixed(2)}`;
  mat.customProgramCacheKey = () => progKey;
  mat.onBeforeCompile = (shader) => {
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
        vec4 wPos = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wPos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        float swayH = clamp(wPos.y * ${heightScale.toFixed(3)}, 0.0, 2.5);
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

