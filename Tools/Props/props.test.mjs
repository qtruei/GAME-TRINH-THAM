import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, stat, mkdtemp, unlink, rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {io,packTrellis} from './pack.mjs';

const models = fileURLToPath(new URL('../../wwwroot/models/web/',import.meta.url));
const basket = join(models,'web_thung_may_sau.glb');

test('Deep basket has a hollow interior, valid winding, compressed color and normal maps',async()=>{
  const root = (await io.read(basket)).getRoot();
  const mesh = root.listMeshes()[0];
  const parts = mesh.listPrimitives();
  assert.equal(parts.length,1);
  const part = parts[0], pos = part.getAttribute('POSITION'), normal = part.getAttribute('NORMAL');
  const idx = part.getIndices().getArray();
  assert.ok(idx.length / 3 <= 2000);
  assert.ok((await stat(basket)).size < 500496);
  const sub = (a,b) => a.map((v,i)=>v-b[i]);
  for (let i=0;i<idx.length;i+=3) {
    const [a,b,c] = Array.from(idx.slice(i,i+3),j=>pos.getElement(j,[]));
    const [x,y,z] = sub(b,a), [u,v,w] = sub(c,a);
    const n = normal.getElement(idx[i],[]);
    assert.ok((y*w-z*v)*n[0]+(z*u-x*w)*n[1]+(x*v-y*u)*n[2] > 0);
    assert.ok(a[1]<.04 || Math.hypot(a[0],a[2])>.14);
    assert.ok(a[1]>=0 && a[1]<.35);
  }
  assert.ok(pos.getMax([])[1]>.33);
  for (const texture of [part.getMaterial().getBaseColorTexture(),part.getMaterial().getNormalTexture()]) {
    assert.equal(texture.getMimeType(),'image/ktx2');
    assert.deepEqual(texture.getSize(),[512,512]);
  }
  assert.ok(root.listExtensionsRequired().some(x=>x.extensionName==='EXT_meshopt_compression'));
});

test('The shared stool alias points to identical data',async()=>{
  assert.deepEqual(await readFile(join(models,'web_ghe_dau_cho_que.glb')),
    await readFile(join(models,'web_ghe_xep_go_moc.glb')));
});

test('A raw GLB with TRELLIS-like color texture can round-trip through the asset packer',async()=>{
  const dir = await mkdtemp(join(tmpdir(),'vudai-pack-'));
  const src = join(dir,'raw.glb'), dest = join(dir,'out.glb');
  try {
    const doc = await io.read(basket);
    const mat = doc.getRoot().listMaterials()[0];
    mat.getNormalTexture().dispose();
    const png = await sharp({create:{width:32,height:32,channels:3,background:'#bc9966'}}).png().toBuffer();
    mat.getBaseColorTexture().setMimeType('image/png').setImage(png);
    for (const ext of doc.getRoot().listExtensionsUsed()) ext.dispose();
    await io.write(src,doc);
    await packTrellis(src,dest);
    const result = await io.read(dest);
    assert.equal(result.getRoot().listTextures()[0].getMimeType(),'image/ktx2');
  } finally {
    for (const file of [src,dest]) await unlink(file).catch(e=>{ if(e.code!=='ENOENT') throw e; });
    await rmdir(dir);
  }
});
