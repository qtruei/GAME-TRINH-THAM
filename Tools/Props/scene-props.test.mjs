import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getBounds } from '@gltf-transform/core';
import { io } from './pack.mjs';

const props = [
  ['crate', 'wooden_crate_01', ['', '_lid', '_latch'], [0.825273, 0.349618, 0.408954], 6576],
  ['bucket', 'wooden_bucket_01', ['', '_handle'], [0.366971, 0.549862, 0.342221], 5116],
  ['lantern', 'Lantern_01', ['', '_glass'], [0.122086, 0.294247, 0.097183], 33902],
];

for (const [key, id, parts, size, count] of props) {
  test(key + ' is a complete, grounded, textured prop in metres', async () => {
    const file = new URL('../../wwwroot/models/web/web_case_' + key + '.glb', import.meta.url);
    const bytes = await readFile(file);
    assert.ok(bytes.length < 1.5e6);
    // Reading from memory requires self-contained buffers and images.
    const root = (await io.readBinary(bytes)).getRoot();
    assert.ok(root.listExtensionsRequired().some(e => e.extensionName === 'EXT_meshopt_compression'));
    const scene = root.getDefaultScene();
    assert.equal(scene.getExtras().source, 'https://polyhaven.com/a/' + id);
    assert.equal(scene.getExtras().license, 'CC0-1.0');
    assert.ok(scene.getExtras().artist);
    const { min, max } = getBounds(scene);
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(max[i] - min[i] - size[i]) < 1e-5);
      assert.ok(Math.abs(i === 1 ? min[i] : min[i] + max[i]) < 1e-6);
    }
    const nodes = scene.listChildren();
    assert.deepEqual(nodes.map(n => n.getName()).sort(), parts.map(p => id + p).sort());
    let triangles = 0;
    for (const node of nodes) {
      for (const primitive of node.getMesh().listPrimitives()) {
        const vertices = primitive.getAttribute('POSITION').getCount();
        assert.equal(primitive.getAttribute('NORMAL').getCount(), vertices);
        assert.equal(primitive.getAttribute('TEXCOORD_0').getCount(), vertices);
        const indices = primitive.getIndices().getArray();
        assert.ok(indices.every(i => i < vertices));
        triangles += indices.length / 3;
        const material = primitive.getMaterial();
        const arm = material.getMetallicRoughnessTexture();
        assert.equal(material.getOcclusionTexture(), arm);
        const maps = [material.getBaseColorTexture(), material.getNormalTexture(), arm];
        assert.equal(new Set(maps).size, 3);
        for (const image of maps) {
          assert.equal(image.getMimeType(), 'image/jpeg');
          assert.deepEqual(image.getSize(), [1024, 1024]);
        }
      }
    }
    assert.equal(triangles, count);
    assert.equal(root.listTextures().length, 3);
    if (key === 'crate') {
      const latch = nodes.find(n => n.getName() === id + '_latch');
      assert.ok(getBounds(latch).min[2] > 0, 'Latch faces +Z');
    }
    if (key === 'lantern') {
      const glass = root.listMaterials().find(m => m.getName() === id + '_glass');
      const brass = root.listMaterials().find(m => m.getName() === id + '_brass');
      assert.equal(glass.getAlphaMode(), 'BLEND');
      assert.ok(glass.getBaseColorFactor()[3] > 0 && glass.getBaseColorFactor()[3] < 0.5);
      assert.equal(glass.getMetallicFactor(), 0);
      assert.equal(brass.getAlphaMode(), 'OPAQUE');
      assert.ok(!brass.getExtension('KHR_materials_transmission'));
    }
  });
}
