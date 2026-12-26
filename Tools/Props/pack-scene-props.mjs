import { getBounds } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { io } from './pack.mjs';

const output = fileURLToPath(new URL('../../wwwroot/models/web/', import.meta.url));
const sources = [
  ['crate', 'wooden_crate_01', 'James Ray Cock'],
  ['bucket', 'wooden_bucket_01', 'James Ray Cock'],
  ['lantern', 'Lantern_01', 'Rajil Jose Macatangay'],
];

function fixLantern(root) {
  // The source exports transmission on the brass and reuses the same opaque
  // JPEG for glass. Alpha blending keeps the flame visible without a refraction pass.
  const glass = root.listMaterials().find(m => m.getName() === 'Lantern_01_glass');
  const brass = root.listMaterials().find(m => m.getName() === 'Lantern_01_brass');
  const duplicate = glass.getBaseColorTexture();
  if (duplicate.getURI() !== brass.getBaseColorTexture().getURI()) {
    throw new Error('Unexpected glass map in Lantern_01');
  }
  const transmission = root.listExtensionsUsed().find(e => e.extensionName === 'KHR_materials_transmission');
  transmission?.dispose();
  glass.setBaseColorTexture(brass.getBaseColorTexture())
    .setAlphaMode('BLEND').setBaseColorFactor([1, 1, 1, 0.24])
    .setMetallicFactor(0).setRoughnessFactor(0.35);
  if (duplicate !== brass.getBaseColorTexture()) duplicate.dispose();
}

async function pack(directory, key, id, artist) {
  const doc = await io.read(join(directory, id, id + '_2k.gltf'));
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const { min, max } = getBounds(scene);
  // Shift top-level parts together. Preserve source pivots and relative offsets.
  const origin = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
  for (const part of scene.listChildren()) {
    part.setTranslation(part.getTranslation().map((v, i) => v - origin[i]));
  }
  scene.setName('case_' + key);
  scene.setExtras({ artist, source: 'https://polyhaven.com/a/' + id, license: 'CC0-1.0' });
  if (key === 'lantern') fixLantern(root);
  for (const material of root.listMaterials()) {
    // Poly Haven's packed ARM image also contains occlusion in red.
    material.setOcclusionTexture(material.getMetallicRoughnessTexture());
  }
  for (const texture of root.listTextures()) {
    const color = texture.getURI().endsWith('_diff_2k.jpg');
    const jpeg = await sharp(texture.getImage()).resize(1024, 1024)
      .jpeg({ quality: color ? 90 : 88, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer();
    texture.setURI('').setImage(jpeg).setMimeType('image/jpeg');
  }
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  const bytes = await io.writeBinary(doc);
  const file = join(output, 'web_case_' + key + '.glb');
  // Never replace an artist's local revision on a second run.
  try {
    await writeFile(file, bytes, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST' || !(await readFile(file)).equals(bytes)) throw error;
  }
  console.log(file, bytes.length, 'bytes');
}

if (!process.argv[2]) throw new Error('Usage: node pack-scene-props.mjs <VuDai-Props-2K directory>');
for (const source of sources) await pack(resolve(process.argv[2]), ...source);
