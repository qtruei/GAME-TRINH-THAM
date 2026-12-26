import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { encodeToKTX2 } from 'ktx2-encoder';
import sharp from 'sharp';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
});

export async function encode(rgba, width, height, normal = false) {
  return encodeToKTX2(rgba, {
    isKTX2File: true, isUASTC: normal, needSupercompression: true,
    qualityLevel: 220, compressionLevel: 2, isNormalMap: normal,
    isPerceptual: !normal, isSetKTX2SRGBTransferFunc: !normal, generateMipmap: true,
    imageDecoder: async () => ({ width, height, data: rgba }),
  });
}

export async function writePacked(doc, output) {
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(output, doc);
}

// The TRELLIS exporter supplies a single base-color image per material.
export async function packTrellis(input, output) {
  if (!output || !input || resolve(input) === resolve(output) || !output.endsWith('.glb')) {
    throw new Error('Usage: node pack.mjs raw.glb packed.glb (distinct paths)');
  }
  const doc = await io.read(input);
  const textures = doc.getRoot().listTextures();
  if (!textures.length) throw new Error('Expected a textured TRELLIS mesh');
  for (const texture of textures) {
    if (!doc.getRoot().listMaterials().some(m => m.getBaseColorTexture() === texture)) {
      throw new Error('Only raw TRELLIS base-color textures are supported');
    }
    const {data,info} = await sharp(texture.getImage()).resize(512,512,{fit:'inside'})
      .toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
    texture.setImage(await encode(data,info.width,info.height)).setMimeType('image/ktx2');
  }
  await writePacked(doc,output);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await packTrellis(...process.argv.slice(2));
}
