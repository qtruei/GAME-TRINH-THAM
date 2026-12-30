import * as THREE from 'three';

// One renderer and one set of textures. The village loop is asleep while the
// player examines the object. Only a gesture or resize requests another frame.
export function createPropViewer({ renderer, environment, requestFrame, resume, signal }) {
  const panel = document.createElement('dialog');
  panel.className = 'prop-lens';
  panel.setAttribute('aria-labelledby', 'prop-title');
  panel.innerHTML = `
    <div class="prop-stage" tabindex="0" role="group" aria-label="Xoay đồ vật bằng thao tác kéo hoặc phím mũi tên">
      <div class="prop-tools">
        <button type="button" data-view="out" aria-label="Thu nhỏ">−</button>
        <button type="button" data-view="reset">Đặt lại</button>
        <button type="button" data-view="in" aria-label="Phóng to">＋</button>
      </div>
    </div>
    <section class="prop-notes">
      <div class="prop-info">
        <p class="prop-location"></p>
        <h2 id="prop-title"></h2>
        <p class="prop-observation"></p>
        <p class="prop-tip">Kéo để xoay · Dùng − / ＋ để soi kỹ</p>
      </div>
      <button type="button" data-view="close" autofocus>Trở lại hiện trường</button>
    </section>`;
  document.body.append(panel);
  const stage = panel.querySelector('.prop-stage');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x33291f);
  scene.environment = environment;
  scene.environmentIntensity = .48;
  const lens = new THREE.PerspectiveCamera(32,1,.01,30);
  const pivot = new THREE.Group();
  const key = new THREE.DirectionalLight(0xffe4bd,3.35);
  key.position.set(-2,3,2);
  const rim = new THREE.DirectionalLight(0xe0eeff,3.4);
  rim.position.set(2,1,-2);
  scene.add(pivot,key,rim,new THREE.HemisphereLight(0xfff1d7,0xc8b49e,1.6));
  const zoomIn = panel.querySelector('[data-view=in]');
  const zoomOut = panel.querySelector('[data-view=out]');
  let target, pitch, yaw, zoom, drag;
  function adjust(turn, tilt, size) {
    const nextPitch = THREE.MathUtils.clamp(tilt, -Math.PI / 2, Math.PI / 2);
    const nextZoom = THREE.MathUtils.clamp(size,.75,2.6);
    // Repeated wheel or drag events at the limits need no extra WebGL frame.
    if (turn === yaw && nextPitch === pitch && nextZoom === zoom) return;
    yaw = turn;
    pitch = nextPitch;
    if (nextZoom !== zoom) {
      zoom = nextZoom;
      zoomIn.disabled = zoom >= 2.6;
      zoomOut.disabled = zoom <= .75;
    }
    pivot.rotation.set(pitch,yaw,0,'XYZ');
    requestFrame();
  }
  function reset() { adjust(target.turn,target.tilt,1); }
  function close() {
    if (!panel.open) return;
    panel.close();
    drag = target = null;
    pivot.clear();
    resume();
  }
  panel.addEventListener('cancel', e => { e.preventDefault(); close(); });
  panel.addEventListener('click', e => {
    switch(e.target.dataset.view) {
      case 'close': close(); break;
      case 'reset': reset(); break;
      case 'in': adjust(yaw,pitch,zoom * 1.25); break;
      case 'out': adjust(yaw,pitch,zoom / 1.25); break;
    }
  });
  panel.addEventListener('keydown', e => {
    e.stopPropagation();
    switch(e.key) {
      case 'q': case 'Q': case 'Escape': close(); break;
      case 'ArrowLeft': adjust(yaw - .18,pitch,zoom); break;
      case 'ArrowRight': adjust(yaw + .18,pitch,zoom); break;
      case 'ArrowUp': adjust(yaw,pitch + .15,zoom); break;
      case 'ArrowDown': adjust(yaw,pitch - .15,zoom); break;
      case '+': case '=': adjust(yaw,pitch,zoom * 1.25); break;
      case '-': adjust(yaw,pitch,zoom / 1.25); break;
      default: return;
    }
    e.preventDefault();
  });
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0 || drag || e.target.closest('button')) return;
    stage.setPointerCapture(e.pointerId);
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, yaw, pitch };
  });
  stage.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const unit = Math.PI * 2 / Math.max(260, stage.clientWidth);
    adjust(drag.yaw + (e.clientX-drag.x)*unit,drag.pitch + (e.clientY-drag.y)*unit,zoom);
  });
  stage.addEventListener('lostpointercapture', () => { drag = null; });
  stage.addEventListener('wheel', e => {
    e.preventDefault();
    adjust(yaw,pitch,zoom * (e.deltaY < 0 ? 1.12 : 1/1.12));
  }, { passive:false });
  const resize = new ResizeObserver(() => { if (panel.open) requestFrame(); });
  resize.observe(stage);
  signal.addEventListener('abort', () => {
    resize.disconnect();
    panel.remove();
    pivot.clear();
    scene.clear();
    scene.environment = null;
  }, {once:true});

  return {
    get active() { return panel.open; },
    setEnvironment(texture) { scene.environment = texture; },
    show(item) {
      target = item;
      panel.dataset.object = item.id;
      panel.querySelector('.prop-location').textContent = item.location;
      panel.querySelector('h2').textContent = item.title;
      panel.querySelector('.prop-observation').textContent = item.note;
      const object = item.model.clone(true);
      object.position.y = -item.height / 2;
      pivot.add(object);
      panel.showModal();
      zoom = undefined; // Always draw a newly opened model, even at the same pose.
      reset();
    },
    render() {
      // Offset the projection so the object stays centred in the unobscured
      // part of the actual game canvas, including short landscape phones.
      const box = stage.getBoundingClientRect();
      const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
      if (!w || !h || !box.width || !box.height) return;
      const available = Math.min(box.width * .85, (box.height - 60) * .89);
      const span = Math.hypot(target.width,target.height,target.depth);
      const fov = THREE.MathUtils.degToRad(lens.fov);
      lens.position.z = span * h / (2 * Math.max(1,available) * Math.tan(fov / 2));
      lens.zoom = zoom;
      lens.setViewOffset(w,h,(w-box.width)/2-box.x,(h-box.height)/2-box.y+21,w,h);
      renderer.setRenderTarget(null);
      renderer.render(scene,lens);
    },
  };
}
