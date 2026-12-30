import test from 'node:test';
import assert from 'node:assert/strict';
import {createInteractionHint, shortHotspot, shortConversation} from '../wwwroot/js/ui/interactionHint.js';

test('stationary focus waits 300 ms, appears once for 2 s and ignores short exits',()=>{
  const hint=createInteractionHint();
  const door={item:{},label:'Mở cửa'};
  for(const t of [0,100,299]) assert.equal(hint.visible(door,t),false);
  for(const t of [300,2299]) assert.equal(hint.visible(door,t),true);
  for(const t of [2300,10000]) assert.equal(hint.visible(door,t),false);
  hint.visible(null,10100);
  assert.equal(hint.visible(door,10499),false);
  assert.equal(hint.visible(door,11000),false);
  hint.visible(null,11100);
  assert.equal(hint.visible(door,11500),false);
  assert.equal(hint.visible(door,11800),true);
});

test('brief sweeps, reused picker objects and open/close actions restart dwell',()=>{
  const h=createInteractionHint();
  const c={item:{},label:'Mở cửa'};
  h.visible(c,0);
  h.visible(null,250);
  assert.equal(h.visible(c,330),false);
  assert.equal(h.visible(c,630),true);
  c.item={};
  assert.equal(h.visible(c,680),false);
  assert.equal(h.visible(c,980),true);
  c.label='Đóng cửa';
  assert.equal(h.visible(c,990),false);
  h.reset();
  assert.equal(h.visible(c,1400),false);
});

test('kiln actions and long speaker titles stay compact',()=>{
  assert.deepEqual(['kiln-crime-wall','kiln-chao-hanh-pot','kiln-straw-bed'].map(id=>shortHotspot({id})),
    ['Xem tường','Ăn cháo','Nghỉ 6 giờ']);
  assert.equal(shortConversation({speaker:'Cụ Bá Kiến (Tiên Chỉ Làng Vũ Đại)'}),'Hỏi Cụ Bá Kiến');
});
