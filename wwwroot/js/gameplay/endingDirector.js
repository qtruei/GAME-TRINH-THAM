import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createFilmLens, glow, makeFalloff, riverSurface } from './filmLighting.js';
import { endingScene } from './endingScenes.js';
import { createPropGrip } from './propGrip.js';

const ease = x => { x = Math.min(1, Math.max(0, x)); return x*x*(3-2*x); };
const beatSeconds = 5.2;

// Keep the live village, animation clocks and player camera untouched.
function castActor(source, stage, side, usesGrip) {
  if (!source?.holder) throw new Error('Không tìm thấy nhân vật trong cảnh kết');
  const actor = clone(source.holder);
  const mapping = new Map();
  function match(a, b) {
    mapping.set(a, b);
    a.children.forEach((child, i) => match(child, b.children[i]));
  }
  match(source.holder, actor);
  mapping.get(source.talkPin)?.removeFromParent();
  actor.visible = true;
  actor.position.set(side * 0.84, 0, 0);
  actor.rotation.set(0, -side * 0.91, 0);
  stage.add(actor);
  const root = mapping.get(source.mixer?.getRoot()) || actor;
  const mixer = new THREE.AnimationMixer(root);
  const idle = source.idleAction?.getClip();
  const talk = source.talkAction?.getClip();
  const idleAction = idle && mixer.clipAction(idle).play();
  const talkAction = talk && talk !== idle && mixer.clipAction(talk).setEffectiveWeight(0).play();
  mixer.update(0);
  const poses = [];
  function bind(node, pitch, yaw, roll) {
    const bone = mapping.get(node);
    if (bone) poses.push({ bone, base: bone.quaternion.clone(), pitch, yaw, roll });
  }
  bind(source.neckBone || source.bones?.neck, 0.38, 0.35, 0.2);
  bind(source.headBone || source.bones?.head, 0.62, 0.65, 0.5);
  bind(source.bones?.chest, 0.22, 0.15, 0.15);
  const euler = new THREE.Euler();
  const q = new THREE.Quaternion();
  const grip = side === 1 && ['seal','oar','paper'].includes(usesGrip) ? createPropGrip(actor, 'L') : null;
  const secondGrip = side === 1 && usesGrip === 'oar' ? createPropGrip(actor, 'R') : null;
  let voice = 0;
  return {
    actor,
    grip, secondGrip,
    update(t, dt, speaking, mood, beat, turn) {
      grip?.restore();
      secondGrip?.restore();
      for (const joint of poses) joint.bone.quaternion.copy(joint.base);
      voice += (Number(speaking) - voice) * (1 - Math.exp(-dt * 6));
      if (talkAction) {
        talkAction.setEffectiveWeight(voice);
        if (idleAction) idleAction.setEffectiveWeight(1 - voice);
      }
      mixer.update(dt);
      const nod = Math.sin(beat * 5) * Math.exp(-Math.max(0, beat - 0.6)) * voice;
      const pitch = 0.025 + 0.085 * nod + mood * (0.22 + turn * 0.23) + Math.sin(t*2.2)*0.016;
      const yaw = -side * (0.23 - 0.45 * turn + 0.06 * Math.sin(t*1.6));
      for (const j of poses) {
        j.base.copy(j.bone.quaternion);
        euler.set(j.pitch*pitch, j.yaw*yaw, j.roll * voice * Math.sin(t*3.2)*0.07, 'YXZ');
        j.bone.quaternion.multiply(q.setFromEuler(euler));
      }
      actor.rotation.y = -side * (0.91 - turn * 0.33);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      actor.traverse(node => node.skeleton?.dispose());
      actor.removeFromParent();
    },
  };
}

function makeStage(scene, script, mats, high, actors) {
  const river = script.set === 'river';
  const hut = script.set === 'hut';
  const dawn = river && script.prop === 'coins';
  const dark = 0x251815, wood = hut ? 0x704626 : 0x59261b;
  const sky = dawn ? 0xb88b74 : river ? 0x284157 : 0x203344;
  scene.background = new THREE.Color(sky);
  // The village fog chunk requires terrain and weather uniforms absent on this stage.
  scene.fog = null;
  const stage = new THREE.Group();
  scene.add(stage);
  const falloff = makeFalloff();
  const lamps = [];
  const materials = new Map();
  const timber = new Set([wood, dark, 0x46291b, 0x64402a, 0x422519, 0x453226, 0x684126, 0x433224]);
  // Clone only the UV transforms. The village retains ownership of its PBR textures.
  const filmMaps = new Set();
  function surface(color, lit) {
    if (!lit) return new THREE.MeshBasicMaterial({color, fog:false});
    const floor = color === 0x56372d;
    const source = floor ? mats.courtyardBrickMat : timber.has(color) ? mats.woodPlanksMat : null;
    const mat = new THREE.MeshStandardMaterial({color, roughness:0.84});
    if (source?.map) {
      mat.color.set(floor ? 0xbfa08f : 0xbf8766);
      for (const slot of ['map','normalMap','roughnessMap']) {
        if (!source[slot]) continue;
        const map = source[slot].clone();
        map.repeat.set(floor ? 8 : 1, floor ? 7 : 1);
        map.needsUpdate = true;
        mat[slot] = map;
        filmMaps.add(map);
      }
      mat.normalScale.setScalar(floor ? .68 : .42);
    }
    if (color === 0xddd4be || color === 0xc98526) {
      mat.metalness = .65;
      mat.roughness = .27;
    }
    return mat;
  }
  const cube = new THREE.BoxGeometry(), ball = new THREE.SphereGeometry(1, 20, 12);
  const leafShape = new THREE.OctahedronGeometry(1);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);
  const mesh = (parent, geo, color, x, y, z, w, h, d, lit = true) => {
    const key = color + ':' + lit;
    if (!materials.has(key)) materials.set(key, surface(color,lit));
    const o = new THREE.Mesh(geo, materials.get(key));
    o.position.set(x,y,z);
    o.scale.set(w,h,d);
    parent.add(o);
    return o;
  };
  const box = (...args) => mesh(stage, cube, ...args);
  const pole = (x,y,z,r,h,color=wood) => mesh(stage,cylinder,color,x,y,z,r,h,r);
  if (river) {
    mesh(scene,ball,0x192520,0,-0.82,-12,21,1.25,6.4);
    mesh(scene,ball,0x182821,-6,-0.56,-11,7,1.37,2.8);
  }
  const moon = mesh(scene,ball, dawn ? 0xffe2a4 : 0xfff2d7, -4.7,3.4,-14,0.91,0.91,0.91,false);
  const moonHaze = glow(scene, falloff, dawn ? 0xffb263 : 0xaad6ff, -4.7,3.4,-13.2,9,.34);
  scene.add(new THREE.HemisphereLight(0xd2e8ff, 0x9c7056, 1.18));
  const rim = new THREE.DirectionalLight(0xb2dcff, 2.7);
  rim.position.set(-2,4,-4);
  scene.add(rim);
  if (high) {
    rim.castShadow = true;
    Object.assign(rim.shadow.camera, {left:-4,right:4,top:4,bottom:-4,near:.1,far:14});
    rim.shadow.camera.updateProjectionMatrix();
    rim.shadow.mapSize.set(1024,1024);
    rim.shadow.normalBias = .025;
    rim.shadow.bias = -.0004;
  }
  const key = new THREE.PointLight(0xffbd74, 8, 7);
  key.position.set(0.25,2.02,1.65);
  stage.add(key);
  const flame = new THREE.PointLight(0xff8739, 2, 4);
  flame.position.set(0,1.0,0.64);
  stage.add(flame);
  // Distant bamboo, each clump with staggered culms and narrow leaves.
  for (let i=0;i<38;i++) {
    const x = (i*13%38) * 0.48 - 9 + Math.sin(i*17)*0.9;
    const z = -(river ? 10 : 5) - i%4;
    const height = 3.4 + Math.sin(i*17)*1.5;
    const lean = .1 * Math.cos(i);
    const trunk = mesh(scene,cylinder,0x182920,x,height/2-.72,z,.035,height+.9,.035);
    trunk.rotation.z = lean;
    for (let j=0;j<5;j++) {
      const side = j%2 ? -1 : 1;
      const angle = .7*Math.sin(i+j*2);
      const y = height-.29-j*.19;
      const anchor = x - (y-trunk.position.y)*Math.tan(lean);
      const leaf = mesh(scene,leafShape,0x112620,anchor+side*.22*Math.cos(angle),
        y+side*.22*Math.sin(angle),z,.38,.048,.13);
      leaf.rotation.z = angle;
    }
  }
  const flow = river ? riverSurface(scene, dawn) : null;
  if (river) {

    // Taper the planking towards both ends of the boat.
    for (let i=-18;i<=18;i++) {
      const u=i/19, width=0.94*(1-u*u*0.91);
      box(0x64402a,i*0.16,-0.07+0.35*u**6,0,0.158,0.14,width*2);
    }
    // Continuous bent planks with a raised bow and a rounded gunwale.
    for (const side of [-1,1]) {
      const hull = new THREE.BoxGeometry(2,1,1,48,4,1);
      const points = hull.attributes.position;
      const rail = [];
      for (let k=0;k<points.count;k++) {
        const u = points.getX(k), v = points.getY(k);
        const width = .94*(1-.965*u*u);
        points.setXYZ(k, u*3.08, -.13+.78*v+.54*u**4,
          side*width*(.93+.14*v) + .065*points.getZ(k));
      }
      hull.computeVertexNormals();
      mesh(stage,hull,0x422519,0,0,0,1,1,1).receiveShadow = high;
      for(let i=-24;i<=24;i++) {
        const u=i/24;
        rail.push(new THREE.Vector3(u*3.08,.26+.54*u**4,side*.94*(1-.965*u*u)));
      }
      const railGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail),48,.043,8,false);
      mesh(stage,railGeo,0x946b3e,0,0,0,1,1,1);
    }
    for(const x of [-3.7,-3.35,3.6,4.5]) mesh(scene,cylinder,0x392923,x,0.36,-3.5,0.09,1.62,0.09);
    mesh(scene,cube,0x453226,0,.28,-3.5,10,.14,.8);
    for (let i=-20;i<=20;i++)
      mesh(scene,cube,0x64402a,i*.244,.39,-3.5,.239,.09,1.1+.03*Math.cos(i));
  } else {
    const floor = box(0x56372d,0,-0.09,0,20,0.17,17);
    floor.receiveShadow = high;
    for (const side of [-1,1]) {
      pole(side*1.96,1.8,-1.84,0.15,3.6);
      pole(side*1.96,0.18,-1.84,0.23,0.36,0x665751);
      box(wood,side*3.37,1.44,-2.09,2.6,2.86,0.25);
      for(let j=0;j<13;j++) box(dark,side*(2.1+j*0.19),1.42,-1.88,0.067,2.85,0.12);
      box(0x46291b,side*1.5,2.68,-1.84,1.06,0.12,0.17).rotation.z=-side*0.67;
    }
    box(wood,0,3.05,-1.85,9.6,0.29,0.4);
    for(let j=-40;j<=40;j++) pole(j*0.122,3.45,-1.96,0.088,2.25,hut?0x795634:0x2c2628).rotation.x=-1.12;
    if (hut) {
      for (let i=0; i<18; i++) {
        const x = 0.93+i*0.083;
        box(0x946b3e,x,1.26,-1.67,0.079,2.42,0.06);
      }
      for(let j=0;j<3;j++) box(dark,1.64,0.42+j*0.72,-1.62,1.48,0.046,0.04);
    }
    if (script.set === 'court') {
      for (const side of [-1,1]) {
        box(0x881b15,side*1.48,1.53,-2.68,0.36,2.82,0.06);
        for(let j=0;j<5;j++) box(0xd89f50,side*1.48,0.64+j*0.42,-2.64,0.134,0.134,0.014).rotation.z=Math.PI/4;
      }
    }
    if (script.set !== 'gate') {
      for(let j=-9;j<=9;j++) box(j%2 ? wood : dark,j*0.2,1.42,-3.6,0.196,2.9,0.13);
      for(let j=0;j<4;j++) box(0x3d2318,0,j*0.7+0.18,-3.48,3.8,0.095,0.16);
    }
  }

  for (const side of [-1,1]) {
    const x=side*(river ? 2.04 : 2.22), y=river?1.24:2.22, z=river?-0.47:-1.47;
    pole(x,river?0.63:2.55,z,0.022,1.3);
    mesh(stage,ball,side===1 || hut ? 0xffb653 : 0xf05429,x,y,z,0.176,0.246,0.176,false);
    for(const dy of [-0.23,0.23]) pole(x,y+dy,z,0.086,0.06,dark);
    for(let j=-2;j<=2;j++) pole(x,y+j*0.075,z,0.178*Math.sqrt(1-(j*0.31)**2),0.008,0x963611);
    pole(x,y-0.33,z,0.022,0.18,0xb2321a);
    const light=new THREE.PointLight(0xff7433, 2.2, 3);
    light.position.set(x,y-0.15,z+0.18);
    stage.add(light);
    const halo = glow(stage, falloff, 0xff8435, x,y,z+.21,1.5,.38);
    lamps.push({halo,light,side});
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(1.36,.94),
      new THREE.MeshBasicMaterial({map:falloff, color:0x090601, transparent:true, opacity:.74, depthWrite:false}));
    contact.position.set(side*.84,.012,0);
    contact.rotation.x = -Math.PI/2;
    stage.add(contact);
  }

  // Only batch fixed scenery, before any animated props or actors are attached.
  for (const parent of [scene, stage]) {
    const groups = new Map();
    for (const item of parent.children) {
      if (![cube, cylinder, leafShape].includes(item.geometry) || item.receiveShadow) continue;
      const key = item.geometry.id + ':' + item.material.id;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    for (const items of groups.values()) {
      if (items.length < 4) continue;
      const batch = new THREE.InstancedMesh(items[0].geometry, items[0].material, items.length);
      items.forEach((item, index) => {
        item.updateMatrix();
        batch.setMatrixAt(index, item.matrix);
        item.removeFromParent();
      });
      parent.add(batch);
    }
  }
  const prop=script.prop;
  const paper = new THREE.Group();
  stage.add(paper);
  paper.position.set(0,0.77,0.46);
  const paperEdge = prop === 'paper' ? new THREE.Object3D() : null;
  if (paperEdge) {
    // Bà Ba's shorter fingers curl further back toward the wrist.
    if (script.cast[1] === 'ba-ba') paperEdge.position.set(.20,.055,-.016);
    else paperEdge.position.set(.22,.065,-.075);
    paper.add(paperEdge);
  }
  if (!['stocks','oar','fire'].includes(prop)) {
    box(wood,0,0.71,0.45,1.1,0.09,0.61);
    for(const x of [-0.43,0.43]) for(const z of [0.24,0.67]) box(dark,x,0.35,z,0.076,0.7,0.076);
  }
  if (['seal','paper','fire'].includes(prop)) {
    mesh(paper,cube,0x692611,0,0,0,0.51,0.04,0.34);
    const sheet = mesh(paper,cube,0xd6ae73,0,0.027,0,0.48,0.02,0.31);
    const page = document.createElement('canvas');
    page.width = 512;
    page.height = 320;
    const ink = page.getContext('2d');
    ink.fillStyle = '#fff6e0';
    ink.fillRect(0,0,512,320);
    ink.strokeStyle = '#945538';
    ink.strokeRect(14,14,484,292);
    ink.strokeRect(18,18,476,284);
    ink.textAlign = 'center';
    ink.fillStyle = '#41251e';
    ink.font = 'bold 32px serif';
    ink.fillText(prop === 'fire' ? 'SỔ NỢ' : 'CÁO TRẠNG',256,70);
    ink.font = 'italic 21px serif';
    ink.fillText('Làng Vũ Đại',256,104);
    ink.textAlign = 'left';
    if (prop === 'fire') {
      ink.fillText('Tháng giêng      Tiền thóc',48,155);
      ink.fillText('Tháng hai          Tiền giống',48,193);
      ink.fillText('Tháng ba           Lãi cũ',48,231);
    } else {
      ink.fillText('Kính trình các vị hương lý,',48,155);
      ink.fillText('Xin đem những chứng cứ này',48,193);
      ink.fillText('ra đối chất trước dân làng.',48,231);
    }
    const map = new THREE.CanvasTexture(page);
    map.colorSpace = THREE.SRGBColorSpace;
    filmMaps.add(map);
    sheet.material.map = map;
    const imprint = new THREE.Group();
    paper.add(imprint);
    imprint.position.set(0.16,0.038,0.05);
    imprint.rotation.y = -0.09;
    for (const side of [-1,1]) {
      mesh(imprint,cube,0x982217,side*.034,0,0,.004,.001,.072);
      mesh(imprint,cube,0x982217,0,0,side*.034,.065,.001,.004);
      mesh(imprint,cube,0x982217,side*.012,0,0,.005,.001,.05);
      mesh(imprint,cube,0x982217,0,0,side*.012,.05,.001,.005);
    }
    imprint.visible = prop === 'paper' && script.set !== 'court';
    paper.userData.imprint = imprint;
  }
  const stamp = new THREE.Group();
  stage.add(stamp);
  if (prop==='seal') {
    stamp.position.set(0.39,0.79,0.42);
    mesh(stamp,cube,0x842510,0,0,0,0.095,0.07,0.095);
    mesh(stamp,ball,0xc98526,0,0.07,0,0.038,0.055,0.038);
  }
  if (prop==='coins') {
    const cloth = box(0x742219,0,0.759,0.44,0.45,0.008,0.32);
    cloth.rotation.y = -0.16;
    const rim = new THREE.TorusGeometry(.035,.0018,5,32);
    for (const [x,z,count] of [[-.107,.38,3],[.017,.405,2],[.111,.49,1],[-.066,.506,1]]) {
      pole(x,0.763+count*.003,z,.039,count*.006,0xddd4be);
      mesh(stage,rim,0x938061,x,0.763+count*.006,z,1,1,1).rotation.x = -Math.PI/2;
    }
  }
  if (prop==='bowl') {
    const profile = [[0,0],[.058,0],[.06,.016],[.1,.035],[.13,.07],[.153,.135],
      [.154,.145],[.146,.145],[.139,.12],[.118,.067],[.08,.035],[0,.032]];
    const bowl = new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),40);
    mesh(stage,bowl,0xc7c5b7,0,.755,.48,1,1,1);
    const band = new THREE.TorusGeometry(.152,.003,6,40);
    mesh(stage,band,0x23445e,0,.89,.48,1,1,1).rotation.x = -Math.PI/2;
    pole(0,.864,.48,.139,.008,0xe1cda2);
    const rice = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
      surface(0xeee1c4,true),380);
    const grain = new THREE.Object3D();
    for (let i=0;i<rice.count;i++) {
      const r = .132*Math.sqrt(i/rice.count);
      grain.position.set(r*Math.cos(i*2.4),.87+.025*(1-r/.132),.48+r*Math.sin(i*2.4));
      grain.rotation.y=i*1.7;
      grain.scale.set(.012,.005,.007);
      grain.updateMatrix();
      rice.setMatrixAt(i,grain.matrix);
    }
    stage.add(rice);
    const onion = new THREE.InstancedMesh(new THREE.TorusGeometry(.008,.002,4,9),
      surface(0x56701f,true),18);
    const sprig = new THREE.Object3D();
    for (let i=0;i<onion.count;i++) {
      const x=.091*Math.sin(7*i), z=.078*Math.cos(5*i);
      sprig.position.set(x,.875+.025*(1-Math.hypot(x,z)/.132),.48+z);
      sprig.rotation.set(-Math.PI/2,i*.03,i);
      sprig.scale.set(1,.72,1);
      sprig.updateMatrix();
      onion.setMatrixAt(i,sprig.matrix);
    }
    stage.add(onion);
    for (const i of [0,1]) box(0x391a10,0,0.906,0.41+i*0.026,0.48,0.012,0.012).rotation.y=0.35;
  }
  const bars = new THREE.Group();
  stage.add(bars);
  if (prop==='stocks') {
    for (const z of [-0.19,0.19]) mesh(bars,cube,0x684126,0,0,z,1.05,0.088,0.19);
    for (const x of [-0.41,0.41]) mesh(bars,cube,0x433224,x,0,0,0.18,0.105,0.57);
    for (const x of [-0.41,0.41]) mesh(bars,cylinder,0x251917,x,0.065,0,0.035,0.032,0.035);
  }
  const oar = prop==='oar' ? new THREE.Group() : null;
  if (oar) {
    stage.add(oar);
    mesh(oar,cylinder,wood,0,.18,0,.024,1.92,.024);
    mesh(oar,ball,wood,0,-.87,0,.115,.49,.028);
  }
  const fire = [];
  const fireTime = {value:0};
  if (prop==='fire') {
    pole(0,0.25,0.51,0.25,0.5,0x332722);
    pole(0,0.52,0.51,0.43,0.12,0x523322);
    const material = new THREE.ShaderMaterial({
      transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
      uniforms:{time:fireTime},
      vertexShader: 'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `
        varying vec2 v;
        uniform float time;
        void main(){
          float y=v.y;
          float x=v.x*2.-1.+y*(.21*sin(9.*y-6.*time)+.13*sin(16.*y-9.*time));
          float edge=1.-y-abs(x)+.1*sin(12.*x+time*5.-y*11.);
          float intensity=smoothstep(0.,.62,edge)*(1.-smoothstep(.74,1.,y));
          vec3 color=mix(vec3(1.,.19,.02),vec3(1.,.89,.32),intensity*(1.-y));
          gl_FragColor=vec4(color,intensity*.87);
        }`
    });
    const sheet = new THREE.PlaneGeometry(1,1);
    for(let i=0;i<11;i++) {
      const tongue = new THREE.Mesh(sheet,material);
      tongue.position.set(0.25*Math.sin(i*2),0.62,0.5+0.17*Math.cos(i*2));
      tongue.rotation.y = 0.3*Math.sin(i);
      stage.add(tongue);
      fire.push(tongue);
    }
  }
  const dust = new Float32Array(90*3);
  const particles = new THREE.BufferGeometry();
  particles.setAttribute('position', new THREE.BufferAttribute(dust,3));
  const motes = new THREE.Points(particles,new THREE.PointsMaterial({
    color:fire.length?0xffaa43:0xf4d3a1,size:0.019,transparent:true,opacity:0.68,depthWrite:false
  }));
  motes.frustumCulled=false;
  scene.add(motes);
  return { stage, dispose() {
    falloff.dispose();
    rim.shadow.dispose();
    for (const map of filmMaps) map.dispose();
  }, move(t, strikeTime) {
    for (const {halo, light, side} of lamps) {
      const pulse = 1 + .055*Math.sin(5*t+side) + .035*Math.cos(11*t+side*3);
      light.intensity = 2.4*pulse;
      halo.material.opacity = .36*pulse;
    }
    moonHaze.position.y = moon.position.y;
    if (river) {
      stage.position.y=0.04*Math.sin(1.4*t);
      stage.rotation.z=0.012*Math.sin(t);
      stage.position.x=-0.08*t;
      moon.position.y=3.4+t*0.034;
      flow(t,stage.position.x);
    }
    if (oar) {
      // A fixed gunwale pivot, tilted with the boat.
      oar.rotation.z=.39 + .09*Math.sin(t*1.4);
      oar.rotation.x=-.41 + .11*Math.cos(t*1.4);
      oar.position.set(1.22,0.34,0.78);
      actors[1].actor.rotation.y = -.28 + .12*Math.sin(t*1.4);
      actors[1].grip?.reach(oar,.86,1);
      actors[1].secondGrip?.reach(oar,1.09,1);
    }
    if (prop==='stocks') {
      bars.position.set(-0.84,1.46-ease((t-2.45)/0.42)*0.12,0);
      bars.rotation.y=actors[0].actor.rotation.y;
    }
    if (prop === 'seal') {
      const s = t-strikeTime;
      const carry = ease((s+.85)/.55) - ease((s-.36)/.56);
      const lift = ease((s+.94)/.36) - ease((s+.2)/.2)
        + ease((s-.16)/.22) - ease((s-.73)/.29);
      const contact = ease((s+1.55)/.57) - ease((s-1.03)/.56);
      const judge = actors[1];
      if (judge.grip) {
        judge.actor.position.set(.72,0,.13);
        stamp.position.set(.39-.23*carry,.79+.056*carry+.155*lift,.42+.09*carry);
        judge.grip.reach(stamp,.103,contact,contact*(.38+.39*carry-.18*lift));
      }
      paper.userData.imprint.visible = s >= 0;
    }
    if (paperEdge) {
      // Follow the last line of dialogue, including any voice extension.
      const s = t - strikeTime;
      const push = ease(s/.56);
      const contact = ease((s+.76)/.69) - ease((s-.55)/.72);
      paper.rotation.y = -.18*push;
      paper.position.x = .16-.19*push;
      const presenter = actors[1];
      if (presenter.grip) {
        presenter.actor.position.set(.69,0,.13);
        presenter.grip.reach(paperEdge,0,contact,contact*(.81+.21*push));
      }
    }
    const burn = ease((t-9.6)/2.8);
    if (fire.length) {
      paper.position.y=0.68-0.14*burn;
      paper.scale.setScalar(1-0.97*burn);
      fireTime.value=t;
      fire.forEach((o,i)=>{
        o.scale.x=0.22+0.09*burn;
        o.scale.y=(0.13+0.22*burn)*(1.3+0.57*Math.sin(t*9+i));
        o.position.y=0.57+o.scale.y*0.5;
        o.rotation.z=Math.sin(t*7+i)*0.23;
      });
    }
    flame.intensity=(fire.length ? 2+3*burn : 0.64)*(1+0.09*Math.sin(t*11));
    for(let i=0;i<90;i++) {
      const u=(i*0.618+t*(fire.length?0.34:0.085))%1;
      dust[3*i]=fire.length?0.28*Math.sin(i*12)+u*u:4*Math.sin(i*17+t*0.062);
      dust[3*i+1]=fire.length?0.62+u*1.66:u*3.4;
      dust[3*i+2]=fire.length?0.5+Math.cos(i)*0.28:Math.sin(i*8)*2;
    }
    particles.attributes.position.needsUpdate=true;
  }};
}

const ENDING_VOICE_LINE_MAP = {
  'ending-1-true': 'narrator-ending-1',
  'ending-2-secret': 'narrator-ending-2',
  'ending-3-bad': 'narrator-ending-3',
  'ending-4-muon-dao': 'narrator-ending-4',
  'ending-5-xom-ngheo': 'narrator-ending-5',
  'ending-6-the-mang': 'narrator-ending-6',
  'ending-7-escape': 'narrator-ending-7',
};

export function createEndingDirector(renderer, audio, signal, mats, useHighQuality, voice = null) {
  let live = null;
  const overlay = document.createElement('section');
  overlay.id = 'ending-film';
  overlay.hidden = true;
  overlay.innerHTML = '<header><small></small><strong></strong></header><button type="button">Bỏ qua ›</button>' +
    '<footer aria-live="polite"><b></b><p></p></footer><i></i>';
  const style = document.createElement('style');
  style.textContent = `
    #ending-film {position:fixed;inset:0;z-index:999998;pointer-events:auto;touch-action:none;
      color:#fff1d8;font-family:var(--font-serif);text-shadow:0 2px 6px #000;background:
      linear-gradient(#060708 0 5%,#0505087a 5%,transparent 27%,transparent 61%,#080705e8 94%,#060708 94%),
      radial-gradient(ellipse at center,transparent 45%,#04070a80)}
    #ending-film[hidden]{display:none}
    #ending-film:after{content:"";position:absolute;inset:0;background:black;opacity:var(--fade);pointer-events:none}
    #ending-film header{position:absolute;top:8%;left:5%;display:grid;gap:.22em}
    #ending-film strong{font:700 clamp(17px,2.85vw,32px)/1.35 var(--font-serif)}
    #ending-film small,#ending-film b{font:600 clamp(10px,1.4vw,13px) var(--font-sans);letter-spacing:.14em;text-transform:uppercase;color:#f2c080}
    #ending-film button{position:absolute;top:8%;right:4%;z-index:1;color:#fff2d7;background:#14100d94;border:1px solid #d5ba8766;
      padding:10px 18px;cursor:pointer;font:14px var(--font-sans);border-radius:18px}
    #ending-film footer{position:absolute;bottom:9%;left:9%;width:82%;text-align:center}
    #ending-film p{margin:.32em auto 0;max-width:39em;font:500 clamp(14px,1.85vw,23px)/1.5 var(--font-serif)}
    #ending-film i{position:absolute;bottom:5.8%;height:2px;left:0;background:#dbad69;width:100%;transform-origin:left}
  `;
  document.head.append(style);
  document.body.append(overlay);
  const get = selector => overlay.querySelector(selector);
  function stop(reveal = true) {
    if (!live) return;
    const film = live;
    live = null;
    voice?.stop?.();
    overlay.hidden = true;
    // Remove the borrowed model resources before disposing the stage.
    for (const actor of film.actors) actor.dispose();
    film.lens?.dispose();
    film.set?.dispose();
    const resources = new Set();
    film.scene.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry) resources.add(o.geometry);
      if (o.material) resources.add(o.material);
    });
    for (const resource of resources) resource.dispose();
    film.scene.clear();
    if (reveal) film.finish();
  }
  get('button').onclick = () => stop();
  window.addEventListener('keydown', (e) => {
    if (!live) return;
    if (e.code === 'Space' || e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      stop();
    }
  }, { capture: true, signal });
  signal.addEventListener('abort', () => {
    stop(false);
    overlay.remove();
    style.remove();
  }, {once:true});
  document.addEventListener('visibilitychange', () => { if (live) live.last = null; }, {signal});

  function resolveBeatVoice(script, id, beat) {
    const pair = Array.isArray(script?.voiceLines?.[beat]) ? script.voiceLines[beat] : null;
    const text = script?.lines?.[beat]?.[1] || '';
    if (pair && pair[0]) {
      return { lineId: pair[0], speakerId: pair[1] || 'narrator', text };
    }
    if (beat === 2) {
      const fallbackId = ENDING_VOICE_LINE_MAP[id] || null;
      if (fallbackId) return { lineId: fallbackId, speakerId: 'narrator', text };
    }
    return null;
  }

  function resolveBeatDuration(script, id, beat, baseDur = beatSeconds) {
    const bv = resolveBeatVoice(script, id, beat);
    if (!bv || !bv.lineId || !voice?.getLineTiming) return baseDur;
    const timing = voice.getLineTiming(bv.lineId, { speakerId: bv.speakerId, text: bv.text });
    if (!timing || !Number.isFinite(timing.durationSec) || timing.durationSec <= 0) {
      return baseDur;
    }
    const pauseSec = Number.isFinite(timing.pauseAfterMs) ? timing.pauseAfterMs / 1000 : 0.45;
    return Math.max(baseDur, timing.durationSec + pauseSec);
  }

  function play(id, run, npc, finish) {
    if (live) return;
    const script = endingScene(id, run.story, run.trial.accusedSuspectId || run.indictmentDraft.culprit);
    if (!script || !npc) return finish();
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36,1,0.05,60);
    const actors = [];
    const isTrialIntro = id === 'public-trial' || id === 'trial-wrong-rebuttal';
    const baseB0 = isTrialIntro ? 2.7 : beatSeconds;
    const baseB1 = isTrialIntro ? 3.5 : beatSeconds;
    const baseB2 = isTrialIntro ? 3.1 : 4.4;
    const lineId = resolveBeatVoice(script, id, 2)?.lineId || ENDING_VOICE_LINE_MAP[id] || null;
    const beat0Dur = resolveBeatDuration(script, id, 0, baseB0);
    const beat1Dur = resolveBeatDuration(script, id, 1, baseB1);
    const beat2Dur = resolveBeatDuration(script, id, 2, baseB2);
    const film = { id, lineId, scene, camera, actors, script, finish, time:0, beat:-1, last:null, locked:false,
      baseB0, baseB1, baseB2,
      beat0Dur, beat1Dur, beat2Dur,
      activeVoiceBeat: -1, beatVoicePending: false, voiceHoldCap: 6.0, voiceReqToken: 0,
      reduced:matchMedia('(prefers-reduced-motion: reduce)').matches };
    live = film;
    if (typeof voice?.loadManifest === 'function') {
      Promise.race([
        voice.loadManifest().catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 350)),
      ]).then((loaded) => {
        if (!loaded || live !== film) return;
        if (film.beat < 1) film.beat0Dur = Math.max(film.beat0Dur, resolveBeatDuration(script, id, 0, film.baseB0));
        if (film.beat < 2) film.beat1Dur = Math.max(film.beat1Dur, resolveBeatDuration(script, id, 1, film.baseB1));
        film.beat2Dur = Math.max(film.beat2Dur, resolveBeatDuration(script, id, 2, film.baseB2));
      });
    }
    try {
      const high = useHighQuality();
      live.set = makeStage(scene, script, mats, high, actors);
      if (high) live.lens = createFilmLens(renderer);
      for (const [i, role] of script.cast.entries()) {
        const source = role === 'chi' ? npc.getPrologueSceneData().chiPheoActor :
          npc.riggedStoryNpcs.find(r => r.entityId === 'eco:npc-'+role || r.npcRef?.id === 'npc-'+role);
        const actor = castActor(source, live.set.stage, i ? 1 : -1, script.prop);
        if (high) actor.actor.traverse(node => { if (node.isMesh) node.castShadow = true; });
        actors.push(actor);
      }
      get('small').textContent = script.place;
      get('strong').textContent = script.title;
      overlay.dataset.ending = id;
      overlay.style.setProperty('--fade', '1');
      overlay.hidden = false;
      get('button').focus({preventScroll:true});
    } catch (error) {
      console.warn('Không dựng được cảnh kết', id, error);
      stop();
    }
  }

  function render(now) {
    if (!live || document.hidden) return;
    try {
      const f = live;
      const { actors, camera, script, scene, set } = f;
      const dt = f.last === null ? 0 : Math.max(0, Math.min(0.4,(now-f.last)/1000));
      f.last = now;
      f.time += dt;
      const t = f.time;
      let b0End = f.beat0Dur;
      let b1End = b0End + f.beat1Dur;
      if (f.beatVoicePending && !voice?.isMuted?.() && f.voiceHoldCap > 0) {
        if (f.activeVoiceBeat === 0 && t >= b0End - 0.08) {
          f.beat0Dur += dt;
          f.voiceHoldCap = Math.max(0, f.voiceHoldCap - dt);
        } else if (f.activeVoiceBeat === 1 && t >= b1End - 0.08) {
          f.beat1Dur += dt;
          f.voiceHoldCap = Math.max(0, f.voiceHoldCap - dt);
        } else if (f.activeVoiceBeat === 2 && t >= b1End + f.beat2Dur - 0.12) {
          f.beat2Dur += dt;
          f.voiceHoldCap = Math.max(0, f.voiceHoldCap - dt);
        }
        b0End = f.beat0Dur;
        b1End = b0End + f.beat1Dur;
      }
      const totalDuration = b1End + f.beat2Dur;
      if (t >= totalDuration) return stop();
      const beat = t < b0End ? 0 : t < b1End ? 1 : 2;
      if (f.beat !== beat) {
        f.beat = beat;
        overlay.dataset.shot = String(beat);
        get('b').textContent = script.lines[beat][0];
        get('p').textContent = script.lines[beat][1];
        if ((f.id === 'public-trial' || f.id === 'trial-wrong-rebuttal') && beat === 0) audio.playVictoryCommunalDrum?.();
        else if (f.id === 'trial-wrong-rebuttal' && beat === 2) audio.playCaptureClubThud?.();
        else if (script.set === 'river') audio.playWaterSplash?.(0.42);
        else if (beat === 0) audio.playBambooMoAlarm?.();
        else if (beat === 2 && script.prop === 'seal') audio.playCaptureClubThud?.();
        else if (beat === 2 && script.prop === 'fire') audio.playVictoryCommunalDrum?.();
        else if (beat === 2 && script.prop === 'bowl') audio.playBambooMoAlarm?.();
        else audio.playPaperRustle?.();
        const bv = resolveBeatVoice(script, f.id, beat);
        f.voiceReqToken += 1;
        const reqToken = f.voiceReqToken;
        if (bv && bv.lineId && voice && typeof voice.speakLine === 'function') {
          f.activeVoiceBeat = beat;
          f.beatVoicePending = true;
          f.voiceHoldCap = 6.0;
          const beatStartAt = beat === 0 ? 0 : beat === 1 ? b0End : b1End;
          const minDur = beat === 0 ? f.baseB0 : beat === 1 ? f.baseB1 : f.baseB2;
          Promise.resolve(
            voice.speakLine(bv.lineId, {
              speakerId: bv.speakerId,
              text: bv.text,
              priority: 2,
              includePause: true,
            })
          )
            .then((handle) => {
              if (live !== f || f.voiceReqToken !== reqToken) return;
              if (!handle || !handle.played) {
                f.beatVoicePending = false;
                return;
              }
              const dur = Number.isFinite(handle.durationSec) ? handle.durationSec : 0;
              const pauseSec = Number.isFinite(handle.pauseAfterMs) ? handle.pauseAfterMs / 1000 : 0.45;
              if (dur > 0) {
                const syncedDur = Math.max(minDur, dur + pauseSec);
                const elapsedInBeat = Math.max(0, f.time - beatStartAt);
                const targetDur = Math.max(elapsedInBeat + 0.6, syncedDur);
                if (beat === 0) f.beat0Dur = Math.max(f.beat0Dur, targetDur);
                else if (beat === 1) f.beat1Dur = Math.max(f.beat1Dur, targetDur);
                else f.beat2Dur = Math.max(f.beat2Dur, targetDur);
              }
              if (handle.finished && typeof handle.finished.then === 'function') {
                handle.finished.then(() => {
                  if (live === f && f.voiceReqToken === reqToken) f.beatVoicePending = false;
                });
              } else {
                f.beatVoicePending = false;
              }
            })
            .catch(() => {
              if (live === f && f.voiceReqToken === reqToken) f.beatVoicePending = false;
            });
        } else {
          f.activeVoiceBeat = -1;
          f.beatVoicePending = false;
        }
      }
      if (!f.locked && script.prop === 'stocks' && t>=2.66) {
        f.locked=true;
        audio.playCangueNeckLock?.();
      }
      const u =
        beat === 0
          ? t / Math.max(0.5, f.beat0Dur)
          : beat === 1
            ? (t - b0End) / Math.max(0.5, f.beat1Dur)
            : (t - b1End) / Math.max(0.5, f.beat2Dur);
      const fade = Math.max(1-ease(t/0.58),ease((t-(totalDuration-0.9))/0.9));
      overlay.style.setProperty('--fade',String(fade));
      get('i').style.transform='scaleX('+Math.min(1, t/Math.max(0.5, totalDuration))+')';
      for (let i=0;i<actors.length;i++) {
        const mood = ['ba-kien','truong-tuan','doi-tao'].includes(script.cast[i]) ? -0.23 :
          (script.prop === 'fire' || script.prop === 'coins') ? 0.21 : 0.91;
        actors[i].update(t,dt,beat===1-i,(f.id === 'public-trial' || f.id === 'trial-wrong-rebuttal') ? 0.08 : mood,
          t - (beat === 0 ? 0 : beat === 1 ? b0End : b1End), ease((t-b1End)/3));
      }
      set.move(t,b1End);
      const aspect = renderer.domElement.clientWidth / Math.max(1,renderer.domElement.clientHeight);
      const fit = Math.max(1,1.68/aspect);
      get('header').style.opacity=String(1-ease((t-3.6)/1.3));
      camera.aspect=aspect;
      const offset = set.stage.position.x;
      const reduced = f.reduced;
      const pan = reduced ? 0.5 : ease(u);
      // Cut on the action, keeping the original dialogue and narrator timeline.
      const insert = !reduced && (
        ((f.id === 'public-trial' || f.id === 'trial-wrong-rebuttal') && beat === 2) ||
        (script.prop === 'stocks' && t >= 2.2 && t < 3.85) ||
        (script.prop === 'seal' && t >= b1End && t < b1End+1.8) ||
        (['coins','bowl','paper','fire'].includes(script.prop) && beat === 2 && u < 0.29)
      );
      const rowing = !reduced && script.prop === 'oar' && beat === 2 && u < 0.32;
      if (rowing) {
        camera.position.set(offset+2.35,0.64,3.04*fit);
        camera.lookAt(offset+1.61,-0.06,1.27);
      } else if (insert && script.prop === 'stocks') {
        camera.position.set(offset+0.17,1.64,1.21*fit);
        camera.lookAt(offset-0.84,1.42,0);
      } else if (insert) {
        const x = offset + (script.prop === 'paper' ? -0.12 : 0);
        camera.position.set(x-0.32,1.55,0.46+0.85*fit);
        camera.lookAt(x,0.79,0.46);
      } else if (beat===0) {
        camera.position.set(offset-1.25+0.63*pan,1.56,(3.48-0.68*pan)*fit);
        camera.lookAt(offset+0.08+0.14*pan,1.24+0.1*pan,0);
      } else if (beat===1) {
        camera.position.set(offset+0.23-0.53*pan,1.58-0.24*pan,(1.92-0.18*pan)*fit);
        camera.lookAt(offset-0.77,1.35,0);
      } else {
        const wide = script.set==='river' ? 6.4 : 4.75;
        camera.position.set(offset+0.58+(script.set==='river'?1.76:0.53)*pan,1.74+0.78*pan,(3.58+(wide-3.58)*pan)*fit);
        camera.lookAt(offset,1.04+0.06*pan,0.12);
      }
      camera.fov = beat === 1 ? 35 - pan : beat === 2 ? 36 + 3*pan : 36;
      camera.updateProjectionMatrix();
      renderer.setRenderTarget(null);
      if (f.lens) {
        const actorX = offset + (beat === 0 ? .84 : beat === 1 ? -.84 : 0);
        const focus = rowing ? Math.hypot(0.74,0.70,3.04*fit-1.27) : insert
          ? script.prop === 'stocks' ? Math.hypot(1.01,0.22,1.21*fit) : Math.hypot(0.32,0.76,0.85*fit)
          : Math.hypot(camera.position.x-actorX,camera.position.z,camera.position.y-1.42);
        f.lens.render(scene,camera,t,focus,beat === 1 ? 8 : beat === 0 ? 5 : 2);
      } else renderer.render(scene,camera);
    } catch (error) {
      console.warn('Không thể tiếp tục cảnh kết',error);
      stop();
    }
  }
  return { play, render, stop, get active(){return !!live;} };
}
