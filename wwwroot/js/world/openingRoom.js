import * as THREE from 'three';
import { buildVictim } from './systems/npcCharacterSystem.js';
import { furnishRoom, createVietnameseOilLamp } from './vietnameseArchitecture.js';
import { createArchMaterialEnhancerSuite } from './systems/archMaterialEnhancers.js';

export async function loadOpeningRoom({ assetManager, mats, world, fov, floor, draw, signal, sheet, enter, resize }) {
  const scene = new THREE.Scene();
  scene.environment = world.environment;
  scene.environmentIntensity = world.environmentIntensity;
  // A solid scene background would clear the shared translucent pass.
  const angle = 155 * Math.PI / 180;
  const hut = new THREE.Group();
  hut.position.set(-52.4, floor, -13.6);
  hut.rotation.y = angle;
  hut.scale.setScalar(1.04);
  scene.add(hut);
  const victim = buildVictim(scene, { x: -52.15, z: -13.45 }, floor + .208, angle + .42, assetManager);
  const assets = Promise.all([
    assetManager.loadCustomModel('/models/nha_ngang_bep_gach_co.glb?v=hollow2'),
    victim.load(),
  ]);
  furnishRoom(hut, mats);
  scene.traverse(node => {
    if (node.isMesh) node.receiveShadow = node.castShadow = true;
  });
  const hearth = createVietnameseOilLamp(mats, {
    addFlickerLight(anchor, intensity, flame, range) {
      anchor.add(new THREE.PointLight(0xff993a, intensity, range));
    },
  }, new THREE.Vector3(-1.78, .66, -.85), 2, 11);
  hut.add(hearth);
  const camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, .16, 680);
  camera.position.set(-52.68, floor + 1.228, -13.96);
  camera.rotation.set(-.79, -2.337, 0, 'YXZ');
  const lamp = new THREE.PointLight(0xffbd72, 4, 7, 2);
  lamp.position.set(.28, .1, -.24);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.normalBias = .014;
  lamp.shadow.camera.near = .05;
  camera.add(lamp);
  scene.add(camera, new THREE.HemisphereLight(0xa4bbe3, 0x56301a, .48));
  const view = { scene, camera };
  // Compile the room lighting, procedural props, fog, bloom and patina
  // behind the loading overlay while the two GLBs are in transit.
  draw(view);
  const [house] = await assets;
  if (signal.aborted) return;
  createArchMaterialEnhancerSuite(mats).upgradeHeroHouseMaterials(house.scene);
  const shell = house.scene.clone(true);
  hut.add(shell);
  for (const root of [shell, victim.holder]) root.traverse(node => {
    if (node.isMesh) node.receiveShadow = node.castShadow = true;
  });
  sheet.prime();
  let door;
  let disposed = false;
  assetManager.loadCustomModel('/models/custom/canh_cua_nha_ngang.glb').then(model => {
    if (disposed) return;
    door = new THREE.Group();
    door.add(model.scene.clone(true));
    door.position.set(-.81, .20, 1.70);
    door.rotation.y = .04;
    hut.add(door);
  }).catch(error => console.warn('Opening door unavailable', error));
  const ui = document.createElement('div');
  ui.id = 'opening-room';
  ui.innerHTML = `<button data-start>Vào Nhà Ngang · 3D</button>
    <div hidden><button data-exit>Trở lại</button><button data-world disabled>Đang tải làng</button>
    <small>WASD đi · Kéo để nhìn · F đèn</small>
    <button data-use></button><aside><button data-key="KeyW">↑</button><br><button data-key="KeyA">←</button><button data-key="KeyS">↓</button><button data-key="KeyD">→</button></aside></div>`;
  const get = s => ui.querySelector(s);
  const start = get('[data-start]'), panel = get('div'), use = get('[data-use]'), next = get('[data-world]');
  const keys = new Set();
  const controls = new AbortController();
  const listen = (target, type, fn) => target.addEventListener(type, fn, { capture: true, signal: controls.signal });
  let active = false, frame, then, drag, target, complete = false;
  const point = new THREE.Vector3(), dir = new THREE.Vector3(), delta = new THREE.Vector3();
  const clues = [
    ['clue-vet-dao-nguc', 'Chuôi dao', new THREE.Vector3(-52.15, floor+.55, -13.45)],
    ['clue-vet-mau-ao-chi', 'Vạt áo và chén rượu', new THREE.Vector3(-52.85, floor+.45, -14.05)],
  ];
  function update(now) {
    if (!active) return;
    const dt = Math.min(.05, (now-then)/1000);
    then = now;
    frame = requestAnimationFrame(update);
    if (document.hidden || sheet.open) return;
    const x = +keys.has('KeyD') - keys.has('KeyA');
    const z = +keys.has('KeyS') - keys.has('KeyW');
    if (x || z) {
      delta.set(x,0,z).normalize().multiplyScalar(dt*1.65).applyAxisAngle(THREE.Object3D.DEFAULT_UP, camera.rotation.y);
      hut.worldToLocal(point.copy(camera.position).add(delta));
      point.x = THREE.MathUtils.clamp(point.x,-2.2,2.2);
      // Keep clear of the rear cupboards, bed and the closed exterior door.
      point.z = THREE.MathUtils.clamp(point.z,-.06,1.3);
      camera.position.copy(hut.localToWorld(point));
    }
    camera.getWorldDirection(dir);
    let best = .62;
    target = null;
    for (const clue of clues) {
      delta.subVectors(clue[2],camera.position);
      if (delta.length() > 1.75) continue;
      const score = dir.dot(delta.normalize());
      if (score > best) { target = clue; best = score; }
    }
    const text = target ? 'E · ' + target[1] : 'Nhìn về phía vật chứng';
    if (use.textContent !== text) use.textContent = text;
    use.disabled = !target;
    draw(view);
  }
  function stop() {
    active = false;
    cancelAnimationFrame(frame);
    keys.clear();
    drag = null;
    document.body.classList.remove('inside-opening');
    panel.hidden = true;
    start.hidden = false;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener('abort', dispose);
    stop();
    controls.abort();
    ui.remove();
    lamp.shadow.dispose();
    // The cloned GLB meshes share buffers and textures with the permanent map.
    hut.remove(shell, hearth);
    if (door) hut.remove(door);
    scene.traverse(obj => {
      if (!obj.isMesh || obj.isSkinnedMesh) return;
      if (obj.parent === victim.holder || obj.parent?.parent === victim.holder || hut.getObjectById(obj.id)) {
        obj.geometry.dispose();
      }
    });
  }
  function transfer() {
    const pose = { lanternMode: lamp.intensity === 4 ? 2 : lamp.intensity ? 1 : 0, x: camera.position.x, z: camera.position.z, y: floor+.208, yaw: camera.rotation.y, pitch: camera.rotation.x, crouch: true };
    dispose();
    sheet.dispose();
    enter(pose);
  }
  start.onclick = () => {
    active = true;
    start.hidden = true;
    panel.hidden = false;
    document.body.classList.add('inside-opening');
    then = performance.now();
    update(then);
  };
  next.onclick = transfer;
  get('[data-exit]').onclick = () => {
    stop();
    if (complete) { dispose(); sheet.dispose(); }
  };
  use.onclick = () => { if (target) { keys.clear(); sheet.inspect(target[0]); } };
  listen(window,'keydown', e => {
    if (!active || sheet.open) return;
    e.stopImmediatePropagation();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyE') use.click();
    if (e.code === 'KeyF') lamp.intensity = lamp.intensity === 4 ? 0 : lamp.intensity === 0 ? 1.6 : 4;
    if (e.code === 'Escape') get('[data-exit]').click();
  });
  listen(window,'keyup', e => keys.delete(e.code));
  listen(window,'blur', () => { keys.clear(); drag = null; });
  listen(window,'resize', () => {
    resize(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  });
  for (const b of ui.querySelectorAll('[data-key]')) {
    b.onpointerdown = e => { b.setPointerCapture(e.pointerId); keys.add(b.dataset.key); };
    b.onlostpointercapture = () => keys.delete(b.dataset.key);
  }
  panel.onpointerdown = e => {
    if (e.target !== panel) return;
    panel.setPointerCapture(e.pointerId);
    drag = e;
  };
  panel.onlostpointercapture = () => { drag = null; };
  panel.onpointermove = e => {
    if (drag?.pointerId !== e.pointerId) return;
    camera.rotation.y -= (e.clientX - drag.clientX)*.005;
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - (e.clientY - drag.clientY)*.005,-1.45,1.3);
    drag = e;
  };
  signal.addEventListener('abort', dispose, {once:true});
  document.body.append(ui);
  return {
    get active() { return active; },
    progress(p) { next.textContent = 'Đang tải làng · ' + p + '%'; },
    ready() {
      if (!active) return dispose();
      complete = true;
      sheet.roomReady(transfer);
      next.disabled = false;
      next.textContent = 'Tiếp tục vào làng';
    },
  };
}
