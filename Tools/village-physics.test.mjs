import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceBait, lureDogs } from '../wwwroot/js/gameplay/dogBait.js';
import {registerHooks} from 'node:module';

const three = new URL('../wwwroot/lib/three/three.module.min.js',import.meta.url).href;
const hooks = registerHooks({resolve(id,ctx,next) {
  return next(id === 'three' ? three : id,ctx);
}});
const THREE = await import(three);
const {WorldRegistry} = await import('../wwwroot/js/gameplay/worldRegistry.js');
const {PlayerCapsuleController} = await import('../wwwroot/js/gameplay/hybridPhysics.js');
const {createWaterWake} = await import('../wwwroot/js/world/waterWake.js');
const {createBreakableProps} = await import('../wwwroot/js/world/breakableProps.js');
const {createPropGrip} = await import('../wwwroot/js/gameplay/propGrip.js');
const {createSampanBoat} = await import('../wwwroot/js/world/systems/archMaterialEnhancers.js');
const {getSampanSpawn, WATER_LEVEL_RIVER} = await import('../wwwroot/js/config/villageConfig.js');
const {KHUNG_MAP_SKELETON} = await import('../wwwroot/js/config/khungMapSkeletonData.js');
const {getWaterSurfaceAt} = await import('../wwwroot/js/gameplay/hybridPhysics.js');
hooks.deregister();

test('Every sampan starts with river water under the hull in all headings', () => {
  KHUNG_MAP_SKELETON.boats.forEach((_, i) => {
    const {x, z} = getSampanSpawn(i);
    for (let j = 0; j < 16; j++) {
      const angle = j * Math.PI / 8;
      for (const r of [0, 2.1]) {
        assert.equal(getWaterSurfaceAt(x + r*Math.sin(angle), z + r*Math.cos(angle)), WATER_LEVEL_RIVER, 'boat ' + i);
      }
    }
  });
});

test('VD30: procedural and imported hulls follow the rowing axis',()=>{
  const mat=new THREE.MeshBasicMaterial();
  for (const proto of [null, new THREE.Mesh(new THREE.BoxGeometry(5.44,1,1.36),mat)]) {
    const boat=createSampanBoat(mat,mat,1,null,proto);
    const size=new THREE.Box3().setFromObject(boat).getSize(new THREE.Vector3());
    assert.ok(size.z>5 && size.x<2);
    boat.rotation.y=Math.PI/2;
    new THREE.Box3().setFromObject(boat).getSize(size);
    assert.ok(size.x>5 && size.z<2);
  }
});

test('VD30: swimming slides off a rotated hull but boarding height and deleted boats remain free',()=>{
  const r = new WorldRegistry();
  const boat = {x:5,z:7,rotY:Math.PI/2,scale:1,deckY:0.2,entry:{}};
  r.boats.push(boat);
  const side = {x:6,z:7.7};
  r.resolveSwimmerHull(side,-1.22,0.3);
  assert.equal(side.hit,true);
  assert.ok(Math.abs(side.z-8.04)<1e-6);
  assert.equal(side.x,6);
  const bow = {x:7.6,z:7};
  r.resolveSwimmerHull(bow,-1.22,0.3);
  assert.ok(Math.abs(bow.x-7.98)<1e-6);
  const deck = {x:5,z:7};
  r.resolveSwimmerHull(deck,0,0.3);
  assert.equal(deck.hit,undefined);
  assert.equal(r.getBoatDeckAt(5,7,0.68),boat);
  boat.entry.deleted = true;
  r.resolveSwimmerHull(deck,-1.22,0.3);
  assert.equal(deck.hit,undefined);
});

test('VD25: bait attracts only dogs in range with a clear route',()=>{
  const r=new WorldRegistry();
  const dogs=[1,5,16.5,16.6].map(x=>({x,y:0,z:0,baitEatTimer:0}));
  const wall=r.addOrientedBoxCollider(3,0,.4,3,0);
  assert.equal(lureDogs(dogs,r,0,0,0),1);
  assert.deepEqual(dogs.map(d=>d.baitEatTimer),[24,0,0,0]);
  wall.enabled=false;
  assert.equal(lureDogs(dogs,r,0,0,0),3);
  assert.deepEqual(dogs.map(d=>d.baitEatTimer),[24,24,24,0]);
});

test('VD26: bait, dogs and HUD share the same clock through pause and restart',()=>{
  const dogs=[{baitEatTimer:24},{baitEatTimer:0}], bait={timer:24};
  for(const dt of [4,0,3,0,16]){
    const hud=advanceBait(bait,dogs,dt);
    assert.equal(dogs[0].baitEatTimer,hud);
    assert.equal(dogs[1].baitEatTimer,0);
  }
  assert.equal(bait.timer,1);
  assert.equal(advanceBait(bait,dogs,Infinity),0);
  assert.equal(dogs[0].baitEatTimer,0);
  assert.equal(dogs[0].lastBrainState,'calm');
});

test('VD20: targeting a closed door ignores only the target itself',()=>{
  const r=new WorldRegistry();
  const door=r.addOrientedBoxCollider(0,0,2,.34,0);
  assert.equal(r.hasLineOfSight(0,1,2,0,1,0),false);
  assert.equal(r.hasLineOfSight(0,1,2,0,1,0,door),true);
  r.addOrientedBoxCollider(0,1,1,.3,0);
  assert.equal(r.hasLineOfSight(0,1,2,0,1,0,door),false);
});

for (const hz of [30,60,120,180]) {
  test('VD24: double door holds until both panels clear the aisle at '+hz+' Hz',()=>{
    const r=new WorldRegistry();
    const colliderBox=r.addOrientedBoxCollider(0,0,2.72,.48,1.13);
    const d=r.addDoor({id:'hall',pivot:new THREE.Group(),pivot2:new THREE.Group(),
      worldPos:new THREE.Vector3(0,2,0),colliderBox,passableFraction:.82,
      closedRotY:.05,openRotY:1.48,closedRotY2:-.05,openRotY2:-1.48});
    d.isOpen=true;
    let checked=false;
    for(let i=0;i<hz*2;i++){
      r.updateDoors(1/hz,5,5);
      const progress=(d.currentRotY-.05)/1.43;
      if(progress>.45 && progress<.82){
        checked=true;
        assert.equal(colliderBox.enabled,true);
      }
    }
    assert.ok(checked && !colliderBox.enabled);
  });
  test('Pottery contact, shard cap and restart at '+hz+' Hz',()=>{
    for (const mobile of [false,true]) {
      const yard=new THREE.Group();
      yard.rotation.y=65*Math.PI/180;
      yard.position.set(-36.5,1,-22.5);
      const pots=createBreakableProps(yard,mobile,new WorldRegistry());
      const shards=pots.group.getObjectByName('BaKien_Sherds');
      const impacts=[];
      function walk(x,z,speed) {
        pots.update(0,null,false);
        for(let i=0;i<hz*2;i++){
          const w=yard.localToWorld(new THREE.Vector3(x,.08,z+Math.min(3,i*speed/hz)));
          pots.update(1/hz,{x:w.x,footY:w.y,z:w.z,onGround:true},true,
            (_,strength,broken)=>impacts.push(broken));
        }
      }
      walk(3.3,9.2,4);
      assert.equal(shards.count,0);
      assert.ok(impacts.includes(false));
      pots.reset();
      walk(3.3,9.2,9);
      assert.equal(shards.count,mobile?7:12);
      walk(-4.10,6.7,3);
      assert.equal(shards.count,mobile?14:24);
      assert.equal(impacts.filter(Boolean).length,2);
      pots.reset();
      assert.equal(shards.count,0);
      pots.dispose();
      assert.equal(yard.children.length,0);
    }
  });
  test('Jump and landing at '+hz+' Hz',()=>{
    const registry = new WorldRegistry();
    registry.getSurfaceElevation = () => 8;
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0,9.68,0);
    const player = new PlayerCapsuleController(registry,null);
    player.syncFromCamera(camera);
    player.requestJump();
    let apex=0, dip=0;
    for(let i=0;i<hz*2;i++){
      player.update(1/hz,{forward:false,backward:false,left:false,right:false},camera);
      apex=Math.max(apex,player.footY-8);
      dip=Math.max(dip,player.landingDip);
    }
    assert.ok(Math.abs(apex-.7)<.01,String(apex));
    assert.ok(dip>.02 && player.onGround && player.landingDip===0);
  });
  test('Door reopens on obstruction at '+hz+' Hz',()=>{
    const r=new WorldRegistry();
    const colliderBox=r.addOrientedBoxCollider(2,3,2,.24,.72);
    const door=r.addDoor({id:'test',pivot:new THREE.Group(),worldPos:new THREE.Vector3(2,1,3),colliderBox,initiallyOpen:true});
    door.isOpen=false;
    r.updateDoors(1/hz,2,3);
    assert.ok(door.isOpen && !colliderBox.enabled);
    door.isOpen=false;
    for(let i=0;i<2*hz;i++)r.updateDoors(1/hz,6,6);
    assert.ok(!door.isOpen && colliderBox.enabled);
  });
  test('Wake budgets and expiry at '+hz+' Hz',()=>{
    for (const mobile of [false,true]) for(const mode of ['boat','swim','wade']){
      const w=createWaterWake();
      for(let i=0;i<2*hz;i++) w.update(i/hz,5,mode,5*i/hz,0,mobile);
      assert.ok(w.count.value>1 && w.count.value<=(mobile?3:6));
      assert.ok(w.waves.value[0].x>5);
      w.update(4,0,'dry',10,0,mobile);
      assert.equal(w.count.value,0);
    }
  });
}

test('Prop grip restores animated joints and preserves bone lengths',()=>{
  const actor=new THREE.Group();
  assert.equal(createPropGrip(actor,'L'),null);
  let parent=actor;
  const bones=['Spine','UpperArmL','ForeArmL','HandL'].map(name=>{
    const b=new THREE.Bone();
    b.name=name;
    b.position.y=.28;
    parent.add(b);
    parent=b;
    return b;
  });
  const handle=new THREE.Group();
  handle.position.set(-.24,.16,.14);
  const grip=createPropGrip(actor,'L');
  for(let i=0;i<90;i++){
    grip.reach(handle,.1,1,.2);
    const wrist=bones[3].getWorldPosition(new THREE.Vector3());
    assert.ok(Math.abs(wrist.distanceTo(bones[2].getWorldPosition(new THREE.Vector3()))-.28)<1e-6);
    assert.ok(wrist.distanceTo(new THREE.Vector3(-.24,.26,.14))<.11);
    grip.restore();
    for (const b of bones) assert.equal(b.quaternion.w,1);
  }
});

test('A heavier cart resists impact and cannot roll through a wall',()=>{
  function contact(mass) {
    const r=new WorldRegistry();
    const entry={id:'cart',x:0,z:0,y:0,scale:1};
    r.addOrientedBoxCollider(0,0,1,2,0,true,entry.id);
    const cart=r.registerDynamicProp(entry,.95,mass);
    assert.ok(cart.box);
    r.applyPlayerPropImpulses(-.91,.35,2,0);
    assert.equal(cart.vz,0);
    assert.ok(cart.vx>0);
    r.addOrientedBoxCollider(.8,0,.2,2,0,true,'wall');
    assert.equal(r.isPropBlocked(cart,.1,0),false);
    assert.equal(r.isPropBlocked(cart,.25,0),true);
    return cart.vx;
  }
  assert.ok(contact(40)>contact(120));
});

test('A cart at the threshold holds the door open',()=>{
  const r=new WorldRegistry();
  const colliderBox=r.addOrientedBoxCollider(0,0,2,.2,.72);
  const d=r.addDoor({id:'door',pivot:new THREE.Group(),worldPos:new THREE.Vector3(),colliderBox,initiallyOpen:true});
  r.addOrientedBoxCollider(0,0,1,2,.42,true,'cart');
  const cart=r.registerDynamicProp({id:'cart',x:0,z:0,y:0,scale:1});
  d.isOpen=false;
  r.updateDoors(.02,3,3);
  assert.ok(d.isOpen);
  cart.entry.deleted=true;
  d.isOpen=false;
  r.updateDoors(.02,3,3);
  assert.ok(!d.isOpen);
});

