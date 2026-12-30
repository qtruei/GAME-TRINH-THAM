import * as THREE from 'three';
import { getTerrainElevation } from '../../config/villageConfig.js';

// Scenery has its own interaction list. It must never enter the 19-clue
// registry, checkpoint, trial, clue radar or the player's evidence board.
const props = [
  {
    id: 'lantern', title: 'Đèn bão', location: 'Nhà Ngang · Dinh Bá Kiến',
    note: 'Quai xách cong ôm lấy chụp kính. Ánh đồng chỉ còn hắt lên ở những gờ nổi quanh bầu dầu.',
    width: .122, height: .294, depth: .097, yaw: Math.PI, reach: 2.1, cutoff: 11,
    tilt: .12, turn: -.35,
  },
  {
    id: 'bucket', title: 'Xô gỗ', location: 'Sau bếp · Dinh Bá Kiến',
    note: 'Từng thanh gỗ khép thành lòng xô. Mép thùng đã mòn, thớ gỗ sẫm lại dưới đai sắt.',
    x: -55.16, z: -10.93, width: .367, height: .55, depth: .342,
    yaw: -.48, reach: 2.25, cutoff: 18, tilt: .38, turn: -.55,
  },
  {
    id: 'crate', title: 'Hòm gỗ', location: 'Bến đò chính',
    note: 'Chốt sắt nằm giữa hai tấm ván. Những cạnh gỗ nhô ra đã bạc màu, còn trong kẽ ván vẫn sẫm nâu.',
    x: 14.57, z: 61.22, width: .825, height: .35, depth: .409,
    yaw: Math.PI + .18, reach: 2.4, cutoff: 23, tilt: .32, turn: -.5,
  },
];

function contactShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0, 'rgba(0,0,0,.85)');
  g.addColorStop(.62, 'rgba(0,0,0,.57)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0,0,64,64);
  const mat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(), mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .003;
  return shadow;
}

const propFile = spec => 'web_case_' + spec.id + '.glb?v=1';

// Populate the GLTF promise cache only. World placement still needs the restored layout.
export function preloadCaseProps(assets) {
  return Promise.allSettled(props.map(spec => assets.loadGLTF(propFile(spec), {priority: 1})));
}

export async function placeCaseProps(scene, assets, registry, signal) {
  const items = [];
  let shadow;
  await Promise.all(props.map(async spec => {
    let model;
    try {
      model = await assets.createGroundedClone(propFile(spec));
    } catch (error) {
      if (!signal.aborted) console.warn('Không nạp được ' + spec.title, error);
      return;
    }
    if (signal.aborted) return;
    const lod = new THREE.LOD();
    lod.name = 'case-' + spec.id;
    if (spec.id === 'lantern') {
      // The bed is part of a saved, rotated, scaled house. Attach only after
      // layout restoration, with the base exactly on the top of the planks.
      const bed = scene.getObjectByName('Phan_Go_Lim_3_Tam_Nha_Ngang');
      if (!bed) return;
      lod.position.copy(bed.localToWorld(new THREE.Vector3(-.118, .366, .4)));
    } else {
      const { x, z, width, depth, height, yaw } = spec;
      // The brick landing has a raised crown over the terrain grid.
      const y = registry.getSurfaceElevation(x, z, getTerrainElevation(x, z)) +
        (spec.id === 'crate' ? .055 : 0);
      lod.position.set(x, y, z);
      registry.addBoxCollider(x,z,width * .93,depth * .93,true,lod.name,yaw,y,y + height * .8);
    }
    const near = new THREE.Group();
    const shade = (shadow ??= contactShadow()).clone();
    shade.scale.set(spec.width * 1.42, spec.depth * 1.42, 1);
    near.add(model,shade);
    lod.rotation.y = spec.yaw;
    lod.addLevel(near, 0);
    lod.addLevel(new THREE.Group(), spec.cutoff, .1);
    scene.add(lod);
    const pos = lod.position.clone();
    pos.y += spec.height * .48;
    items.push({ ...spec, model, pos, label: 'Soi ' + spec.title.toLowerCase() });
  }));
  return items;
}

// Require a deliberate look and a clear path. Stop the ray just above the
// object to avoid intersecting its own low collision box.
export function visibleProp(item, eye, alignment, registry) {
  if (alignment < .97) return false;
  const {x,y,z} = item.pos;
  return registry.hasLineOfSight(eye.x, eye.y, eye.z, x, y + item.height * .42, z);
}
