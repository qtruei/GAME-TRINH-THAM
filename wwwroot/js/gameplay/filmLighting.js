import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { createFilmicPatinaMaterial } from '../world/shaders/filmicPostShader.js';

// The film owns its buffers. The main scene's depth and render targets stay intact.
export function createFilmLens(renderer) {
  const size = new THREE.Vector2();
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthTexture: new THREE.DepthTexture(1, 1),
    samples: Math.min(2, renderer.capabilities.maxSamples),
  });
  const material = createFilmicPatinaMaterial();
  const quad = new FullScreenQuad(material);
  const u = material.uniforms;
  u.tDiffuse.value = target.texture;
  u.tLensDepth.value = target.depthTexture;
  u.uExposure.value = 1.04;
  return {
    render(scene, camera, time, focus, aperture) {
      renderer.getDrawingBufferSize(size);
      const scale = Math.min(1, 1600 / Math.max(size.x, size.y));
      const w = Math.max(1, Math.round(size.x * scale)), h = Math.max(1, Math.round(size.y * scale));
      target.setSize(w,h);
      u.uTexelSize.value.set(1/w, 1/h);
      u.uTime.value = time;
      u.uLens.value.set(camera.near, camera.far, focus, aperture);
      renderer.setRenderTarget(target);
      try { renderer.render(scene, camera); }
      finally { renderer.setRenderTarget(null); }
      quad.render(renderer);
    },
    dispose() {
      target.dispose();
      quad.dispose();
      material.dispose();
    },
  };
}

// A single radial falloff texture for warm lamp halos, moon haze and foot contact.
export function makeFalloff() {
  const pixels = new Uint8Array(128*128*4);
  for (let i = 0; i < pixels.length; i += 4) {
    const x = (i/4 % 128 - 63.5)/64, y = ((i/512 | 0) - 63.5)/64;
    pixels[i] = pixels[i+1] = pixels[i+2] = 255;
    pixels[i+3] = 255 * Math.max(0, 1-x*x-y*y)**3;
  }
  const map = new THREE.DataTexture(pixels,128,128);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function glow(parent, map, color, x,y,z, width, opacity) {
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    color, map, transparent:true, opacity, depthWrite:false, fog:false,
    blending:THREE.AdditiveBlending,
  }));
  halo.position.set(x,y,z);
  halo.scale.set(width,width,1);
  parent.add(halo);
  return halo;
}

// Short crossing on the Châu Giang. Reflect point lights across the water
// plane, then distort their reflection with the same waves that lift the hull.
export function riverSurface(scene, dawn) {
  const uniforms = { clock: {value:0}, hullX:{value:0}, sunrise:{value:dawn ? 1 : 0} };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 world;
      uniform float clock;
      void main(){
        world = (modelMatrix*vec4(position,1.)).xyz;
        world.y += .024*sin(world.z*3.4+world.x*.76+clock*1.4)
                  +.009*sin(world.x*5.-world.z*4.8+clock*2.1);
        gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      varying vec3 world;
      uniform float clock, hullX, sunrise;
      float glint(vec3 light, vec3 view, vec2 wave) {
        vec3 halfway = normalize(normalize(light-world)+view);
        vec2 slope = halfway.xz + wave;
        return exp(-dot(slope*slope,vec2(240.,45.)));
      }
      void main(){
        vec3 eye = normalize(cameraPosition-world);
        vec2 p = world.xz;
        float fw = max(length(dFdx(p)), length(dFdy(p)));
        float fa = 1.0 - smoothstep(0.04, 0.14, fw);
        float fb = 1.0 - smoothstep(0.02, 0.075, fw);
        float fc = 1.0 - smoothstep(0.012, 0.042, fw);
        float a = sin(p.y*14.+sin(p.x*4.+clock)+clock*1.7) * fa;
        float b = sin(p.x*5.-p.y*27.+clock*2.1) * fb;
        float c = sin(p.x*13.+p.y*49.+clock*3.2) * fc;
        vec2 wave = vec2(.027*b+.015*c,.087*a+.036*b+.027*c);
        float fresnel = pow(1.-clamp(eye.y+wave.y,0.,1.),3.);
        vec3 sky = mix(vec3(.06,.12,.19),vec3(.42,.24,.14),sunrise);
        vec3 water = mix(vec3(.006,.026,.032),sky,.08+.56*fresnel);
        water += glint(vec3(-4.7,3.4,-14.),eye,wave)*mix(vec3(.7,.89,1.),vec3(1.,.6,.24),sunrise);
        for(int i=0;i<2;i++) {
          vec3 lamp = vec3(hullX + (i==0 ? -2.04 : 2.04),1.24,-.47);
          water += vec3(1.8,.58,.12)*glint(lamp,eye,wave);
        }
        gl_FragColor = vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(40,32,96,100),material);
  surface.rotation.x = -Math.PI/2;
  surface.position.set(0,-.42,-4);
  scene.add(surface);
  return (time,x) => { uniforms.clock.value=time; uniforms.hullX.value=x; };
}
