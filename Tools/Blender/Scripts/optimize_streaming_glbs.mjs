import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  flatten,
  join,
  weld,
  simplifyPrimitive,
  compactPrimitive,
  dequantize,
} from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { encodeToKTX2 } from 'ktx2-encoder';
import { read as readKtx2, write as writeKtx2 } from 'ktx-parse';
import sharp from 'sharp';

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;

const GAME_ROOT = 'c:/Users/long/Desktop/GAME';
const BACKUP_WAVE1_MODELS_DIR =
  'C:/Users/long/.gemini/antigravity/brain/0cea8c2c-ef6b-438b-b36f-8927df761488/scratch/_backup_pre_smoothness_opt/wwwroot/models';
const BACKUP_WAVE2_MODELS_DIR =
  'C:/Users/long/.gemini/antigravity/brain/0cea8c2c-ef6b-438b-b36f-8927df761488/scratch/_backup_mobile_pc_opt/wwwroot/models';
const MODELS_DIR = path.join(GAME_ROOT, 'wwwroot/models');
const CUSTOM_DIR = path.join(MODELS_DIR, 'custom');
const ASSET_READONLY_DIR = path.join(GAME_ROOT, 'asset');
const CONGLANG_PNG_DIR = path.join(GAME_ROOT, 'blender/textures_conglang');

function resolvePristineWave1Src(relFromModels) {
  const bk = path.join(BACKUP_WAVE1_MODELS_DIR, relFromModels);
  if (fs.existsSync(bk)) return bk;
  return path.join(MODELS_DIR, relFromModels);
}

function resolveWave2Src(relFromModels) {
  const bk = path.join(BACKUP_WAVE2_MODELS_DIR, relFromModels);
  if (fs.existsSync(bk)) return bk;
  return path.join(MODELS_DIR, relFromModels);
}

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });

const round4 = (n) => Math.max(4, Math.round(n / 4) * 4);

let _basisModulePromise = null;
async function getBasisTranscoder() {
  if (!_basisModulePromise) {
    const basisDir = path.join(GAME_ROOT, 'wwwroot/basis');
    const jsCode = fs.readFileSync(path.join(basisDir, 'basis_transcoder.js'), 'utf8');
    const wasmBinary = fs.readFileSync(path.join(basisDir, 'basis_transcoder.wasm'));
    const cjsRequire = createRequire(import.meta.url);
    const BASIS = new Function('require', '__dirname', `${jsCode}; return BASIS;`)(cjsRequire, basisDir);
    _basisModulePromise = BASIS({ wasmBinary }).then((mod) => {
      mod.initializeBasis();
      return mod;
    });
  }
  return _basisModulePromise;
}

/**
 * 100% Bit-Exact Lossless KTX2 Mip-0/1 Slicer for both UASTC+Zstd (`sc=2`) and BasisLZ/ETC1S (`sc=1`).
 * Drops top mip levels directly from the pre-baked Lanczos mip pyramid without re-encoding or generational loss.
 * @param {Uint8Array} ktx2U8
 * @param {number} maxDim
 * @returns {Uint8Array}
 */
function trimKtx2MipsLossless(ktx2U8, maxDim) {
  const container = readKtx2(ktx2U8);
  let w = container.pixelWidth;
  let h = container.pixelHeight;
  let drop = 0;

  while (Math.max(w, h) > maxDim && container.levels.length - drop > 1 && w >= 8 && h >= 8) {
    const nw = Math.max(1, w >> 1);
    const nh = Math.max(1, h >> 1);
    if (nw % 4 !== 0 || nh % 4 !== 0) break;
    w = nw;
    h = nh;
    drop++;
  }
  if (drop === 0) return ktx2U8;

  const layerFaces = Math.max(1, container.layerCount) * Math.max(1, container.faceCount);
  if (
    container.supercompressionScheme === 1 &&
    container.globalData &&
    Array.isArray(container.globalData.imageDescs)
  ) {
    container.globalData.imageDescs = container.globalData.imageDescs.slice(drop * layerFaces);
  }
  container.levels = container.levels.slice(drop);
  container.levelCount = container.levels.length;
  container.pixelWidth = w;
  container.pixelHeight = h;
  return writeKtx2(container);
}

/**
 * Validates a KTX2 buffer through Three.js's actual `basis_transcoder.wasm` across mip 0 and tail mip.
 * @param {Uint8Array} ktx2U8
 * @param {string} label
 */
async function assertValidKtx2WithBasisWasm(ktx2U8, label) {
  const BasisModule = await getBasisTranscoder();
  const kf = new BasisModule.KTX2File(ktx2U8);
  try {
    if (!kf.isValid() || !kf.startTranscoding()) {
      throw new Error(`Invalid KTX2 header or startTranscoding failed on ${label}`);
    }
    const levels = kf.getLevels();
    for (const lvl of levels > 1 ? [0, levels - 1] : [0]) {
      const dstBytes = kf.getImageTranscodedSizeInBytes(lvl, 0, 0, 13); // RGBA32 = 13
      const dst = new Uint8Array(dstBytes);
      if (!kf.transcodeImage(dst, lvl, 0, 0, 13, 0, -1, -1)) {
        throw new Error(`transcodeImage failed at level ${lvl}/${levels} on ${label}`);
      }
    }
  } finally {
    kf.close();
    kf.delete();
  }
}

/**
 * Decodes a specific mip level of an embedded KTX2 directly to RGBA32 via `basis_transcoder.wasm`.
 */
async function decodeKtx2LevelToRgba(ktx2U8, targetMaxDim = 512) {
  const BasisModule = await getBasisTranscoder();
  const kf = new BasisModule.KTX2File(ktx2U8);
  try {
    if (!kf.isValid() || !kf.startTranscoding()) {
      throw new Error('Failed to start KTX2 transcoding for ORM pack');
    }
    const levels = kf.getLevels();
    let chosenLvl = 0;
    for (let lvl = 0; lvl < levels; lvl++) {
      const info = kf.getImageLevelInfo(lvl, 0, 0);
      chosenLvl = lvl;
      if (Math.max(info.origWidth, info.origHeight) <= targetMaxDim) {
        break;
      }
    }
    const info = kf.getImageLevelInfo(chosenLvl, 0, 0);
    const dst = new Uint8Array(kf.getImageTranscodedSizeInBytes(chosenLvl, 0, 0, 13));
    if (!kf.transcodeImage(dst, chosenLvl, 0, 0, 13, 0, -1, -1)) {
      throw new Error(`Failed to decode KTX2 level ${chosenLvl}`);
    }
    return { width: info.origWidth, height: info.origHeight, rgba: dst };
  } finally {
    kf.close();
    kf.delete();
  }
}

async function encodePngToEtc1sKtx2(pngPath, maxDim = 1024, isSRGB = true) {
  const meta = await sharp(pngPath).metadata();
  const origW = meta.width || maxDim;
  const origH = meta.height || maxDim;
  const scale = Math.max(origW, origH) > maxDim ? maxDim / Math.max(origW, origH) : 1.0;
  const w = round4(origW * scale);
  const h = round4(origH * scale);
  const { data, info } = await sharp(pngPath)
    .resize(w, h, { fit: 'fill', kernel: 'lanczos3' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const rgba = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return encodeToKTX2(rgba, {
    isKTX2File: true,
    isUASTC: false,
    needSupercompression: true,
    qualityLevel: 232,
    compressionLevel: 2,
    isNormalMap: false,
    isPerceptual: Boolean(isSRGB),
    isSetKTX2SRGBTransferFunc: Boolean(isSRGB),
    generateMipmap: true,
    imageDecoder: async () => ({ width: info.width, height: info.height, data: rgba }),
  });
}

async function packEmbeddedRoughAoToOrmEtc1s(ktx2U8, maxDim = 512) {
  const { width, height, rgba } = await decodeKtx2LevelToRgba(ktx2U8, maxDim);
  // Preserve baked R (AO) & G (Roughness), zero out B (Metalness = 0 for non-metallic masonry/bark), A = 255
  for (let i = 0; i < rgba.byteLength; i += 4) {
    rgba[i + 2] = 0;
    rgba[i + 3] = 255;
  }
  return encodeToKTX2(rgba, {
    isKTX2File: true,
    isUASTC: false,
    needSupercompression: true,
    qualityLevel: 232,
    compressionLevel: 2,
    isNormalMap: false,
    isPerceptual: false,
    isSetKTX2SRGBTransferFunc: false,
    generateMipmap: true,
    imageDecoder: async () => ({ width, height, data: rgba }),
  });
}

function estimateKtx2VramBytes(ktx2U8) {
  const c = readKtx2(ktx2U8);
  const isUastc = c.supercompressionScheme === 2 || c.dataFormatDescriptor?.[0]?.colorModel === 166;
  const blockBytes = isUastc ? 16 : 8; // Desktop BC7 (16B/4x4) vs BC1 (8B/4x4); Mobile ASTC 4x4 vs ETC2 RGB
  let total = 0;
  let w = c.pixelWidth;
  let h = c.pixelHeight;
  for (let i = 0; i < c.levels.length; i++) {
    const bw = Math.max(1, Math.ceil(w / 4));
    const bh = Math.max(1, Math.ceil(h / 4));
    total += bw * bh * blockBytes;
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
  }
  return total;
}

/**
 * Surgically updates ONLY `image/ktx2` `bufferView` payloads inside a GLB 2.0 binary file while keeping
 * 100.000000% of geometry, `EXT_meshopt_compression` packets, `KHR_mesh_quantization`, skins, animations,
 * nodes, materials, and material extensions bit-for-bit untouched (`0` vertex/triangle/primitive edits!).
 */
async function repackGlbTexturesZeroGeometryEdit(srcPath, dstPath, transformImageFn) {
  const srcBuf = fs.readFileSync(srcPath);
  const magic = srcBuf.readUInt32LE(0);
  if (magic !== 0x46546c67) {
    throw new Error(`Not a valid GLB file: ${srcPath}`);
  }
  const jsonChunkLen = srcBuf.readUInt32LE(12);
  const jsonStr = srcBuf.slice(20, 20 + jsonChunkLen).toString('utf8');
  const json = JSON.parse(jsonStr);

  const binHeaderOffset = 20 + jsonChunkLen;
  const binChunkLen = srcBuf.readUInt32LE(binHeaderOffset);
  const binDataOffset = binHeaderOffset + 8;
  const binSlice = new Uint8Array(srcBuf.buffer, srcBuf.byteOffset + binDataOffset, binChunkLen);

  // Map image bufferView index -> list of image indices & metadata
  const imageByBv = new Map();
  const images = json.images || [];
  for (let imgIdx = 0; imgIdx < images.length; imgIdx++) {
    const im = images[imgIdx];
    if (im.bufferView !== undefined && im.mimeType === 'image/ktx2') {
      imageByBv.set(im.bufferView, { imgIdx, im });
    }
  }

  // Collect all disjoint slices pointing into buffer 0
  const refs = [];
  const bvs = json.bufferViews || [];
  for (let bvIdx = 0; bvIdx < bvs.length; bvIdx++) {
    const bv = bvs[bvIdx];
    if ((bv.buffer ?? 0) === 0) {
      refs.push({
        kind: 'bv',
        bvIdx,
        targetObj: bv,
        oldOffset: bv.byteOffset || 0,
        oldLength: bv.byteLength,
      });
    }
    const ext = bv.extensions?.EXT_meshopt_compression;
    if (ext && (ext.buffer ?? 0) === 0) {
      refs.push({
        kind: 'meshopt',
        bvIdx,
        targetObj: ext,
        oldOffset: ext.byteOffset || 0,
        oldLength: ext.byteLength,
      });
    }
  }

  refs.sort((a, b) => a.oldOffset - b.oldOffset);
  for (let i = 1; i < refs.length; i++) {
    if (refs[i].oldOffset < refs[i - 1].oldOffset + refs[i - 1].oldLength) {
      throw new Error(`Overlapping buffer[0] views in ${srcPath} at ref ${i}`);
    }
  }

  let beforeVram = 0;
  let afterVram = 0;
  const chunks = [];
  let cursor = 0;

  for (const ref of refs) {
    let payload = binSlice.subarray(ref.oldOffset, ref.oldOffset + ref.oldLength);
    if (ref.kind === 'bv' && imageByBv.has(ref.bvIdx)) {
      const { imgIdx, im } = imageByBv.get(ref.bvIdx);
      beforeVram += estimateKtx2VramBytes(payload);
      const nextPayload = await transformImageFn({
        imgIdx,
        name: im.name || `img_${imgIdx}`,
        ktx2U8: payload,
        json,
      });
      if (nextPayload && nextPayload !== payload) {
        await assertValidKtx2WithBasisWasm(nextPayload, `${path.basename(dstPath)}:${im.name || imgIdx}`);
        payload = nextPayload;
      } else {
        await assertValidKtx2WithBasisWasm(payload, `${path.basename(dstPath)}:${im.name || imgIdx}`);
      }
      afterVram += estimateKtx2VramBytes(payload);
    }

    // Align every slice to 4 bytes (and 4-byte align Meshopt / image slices)
    const padBefore = (4 - (cursor % 4)) % 4;
    if (padBefore > 0) {
      chunks.push(new Uint8Array(padBefore));
      cursor += padBefore;
    }

    ref.targetObj.byteOffset = cursor;
    ref.targetObj.byteLength = payload.byteLength;
    chunks.push(payload);
    cursor += payload.byteLength;
  }

  const binPadEnd = (4 - (cursor % 4)) % 4;
  if (binPadEnd > 0) {
    chunks.push(new Uint8Array(binPadEnd));
  }
  const newBinChunkLen = cursor + binPadEnd;
  json.buffers[0].byteLength = cursor;

  const newJsonBufRaw = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPadEnd = (4 - (newJsonBufRaw.length % 4)) % 4;
  const newJsonChunkLen = newJsonBufRaw.length + jsonPadEnd;

  const totalGlbLen = 12 + 8 + newJsonChunkLen + 8 + newBinChunkLen;
  const outBuf = Buffer.allocUnsafe(totalGlbLen);

  // 12-byte GLB header
  outBuf.writeUInt32LE(0x46546c67, 0);
  outBuf.writeUInt32LE(2, 4);
  outBuf.writeUInt32LE(totalGlbLen, 8);

  // JSON chunk
  outBuf.writeUInt32LE(newJsonChunkLen, 12);
  outBuf.writeUInt32LE(0x4e4f534a, 16);
  newJsonBufRaw.copy(outBuf, 20);
  for (let p = 0; p < jsonPadEnd; p++) {
    outBuf[20 + newJsonBufRaw.length + p] = 0x20;
  }

  // BIN chunk
  const newBinHeaderOff = 20 + newJsonChunkLen;
  outBuf.writeUInt32LE(newBinChunkLen, newBinHeaderOff);
  outBuf.writeUInt32LE(0x004e4942, newBinHeaderOff + 4);
  let writePos = newBinHeaderOff + 8;
  for (const ch of chunks) {
    outBuf.set(ch, writePos);
    writePos += ch.byteLength;
  }

  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  fs.writeFileSync(dstPath, outBuf);

  // Verify output GLB parses cleanly via @gltf-transform NodeIO with 100% unchanged mesh/prim/tri counts
  const srcDoc = await io.read(srcPath);
  const dstDoc = await io.read(dstPath);
  const sStats = countStats(srcDoc);
  const dStats = countStats(dstDoc);
  if (
    sStats.tris !== dStats.tris ||
    sStats.verts !== dStats.verts ||
    sStats.prims !== dStats.prims ||
    sStats.meshes !== dStats.meshes
  ) {
    throw new Error(
      `Geometry invariant violated on ${dstPath}: ${JSON.stringify(sStats)} vs ${JSON.stringify(dStats)}`
    );
  }

  return {
    beforeBytes: srcBuf.byteLength,
    afterBytes: outBuf.byteLength,
    beforeVramMiB: +(beforeVram / 1048576).toFixed(2),
    afterVramMiB: +(afterVram / 1048576).toFixed(2),
    tris: dStats.tris,
    prims: dStats.prims,
  };
}

function extractEmbeddedImagesFromGlb(glbPath) {
  const buf = fs.readFileSync(glbPath);
  const jLen = buf.readUInt32LE(12);
  const j = JSON.parse(buf.slice(20, 20 + jLen).toString('utf8'));
  const binOff = 20 + jLen + 8;
  const map = new Map();
  for (const im of j.images || []) {
    if (im.name && im.bufferView !== undefined) {
      const bv = j.bufferViews[im.bufferView];
      const slice = buf.subarray(binOff + (bv.byteOffset || 0), binOff + (bv.byteOffset || 0) + bv.byteLength);
      map.set(im.name, new Uint8Array(slice.buffer, slice.byteOffset, slice.byteLength));
    }
  }
  return map;
}

function listTextureSlots(doc, tex) {
  const root = doc.getRoot();
  return tex
    .getGraph()
    .listParentEdges(tex)
    .filter((e) => e.getParent() !== root)
    .map((e) => e.getName());
}

function countStats(doc) {
  let tris = 0;
  let verts = 0;
  let prims = 0;
  for (const m of doc.getRoot().listMeshes()) {
    for (const p of m.listPrimitives()) {
      prims++;
      const idx = p.getIndices();
      const pos = p.getAttribute('POSITION');
      if (pos) verts += pos.getCount();
      if (idx) tris += Math.floor(idx.getCount() / 3);
      else if (pos) tris += Math.floor(pos.getCount() / 3);
    }
  }
  return { tris, verts, prims, meshes: doc.getRoot().listMeshes().length };
}

// ============================================================================
// WAVE 2 JOBS — Zero-Geometry-Edit Nyquist `opt_*.glb` Redirects, Trims & ORM Packing
// ============================================================================
const broadleafSharedImgs = fs.existsSync(path.join(CUSTOM_DIR, 'opt_broadleaf_tbi.glb'))
  ? extractEmbeddedImagesFromGlb(path.join(CUSTOM_DIR, 'opt_broadleaf_tbi.glb'))
  : new Map();

const WAVE2_JOBS = [
  // 0. Đình Làng Vũ Đại Cổ (0 geometry edits! Lossless 1024->512 Mip-0 trim on 8 UASTC normals & 8 ETC1S rough maps; 8 albedos stay 1024px)
  {
    label: 'dinh_lang_vu_dai_co.glb',
    src: resolveWave2Src('dinh_lang_vu_dai_co.glb'),
    dst: path.join(MODELS_DIR, 'dinh_lang_vu_dai_co.glb'),
    transformImage: async ({ name, ktx2U8 }) => {
      if (/_normal$/i.test(name) || /_rough$/i.test(name)) {
        return trimKtx2MipsLossless(ktx2U8, 512);
      }
      return ktx2U8;
    },
  },
  // 1. Cổng Làng Cây Đa Cổ (0 geometry edits! Pack 3 rough/AO -> 512px ETC1S ORM, encode 5 opaque masonry/bark albedos -> 1024px sRGB ETC1S, share byte-identical opt_broadleaf_tbi leaf-atlas Normal+ORM, lossless 512px normals)
  {
    label: 'cong_lang_cay_da_co.glb',
    src: resolveWave2Src('cong_lang_cay_da_co.glb'),
    dst: path.join(MODELS_DIR, 'cong_lang_cay_da_co.glb'),
    transformImage: async ({ name, ktx2U8 }) => {
      if (broadleafSharedImgs.has(name) && !/BaseColor$/i.test(name)) {
        return broadleafSharedImgs.get(name);
      }
      if (/^(gate_brick_2k_albedo|gate_mortar_bed_albedo|beard_root_albedo|banyan_bark_2k_albedo|gate_plaster_albedo)$/i.test(name)) {
        const pngPath = path.join(CONGLANG_PNG_DIR, `${name}.png`);
        if (fs.existsSync(pngPath)) {
          return encodePngToEtc1sKtx2(pngPath, 1024, true);
        }
      }
      if (/_rough$/i.test(name)) {
        return packEmbeddedRoughAoToOrmEtc1s(ktx2U8, 512);
      }
      if (/_normal$/i.test(name) || /_Metallic$/i.test(name)) {
        return trimKtx2MipsLossless(ktx2U8, 512);
      }
      return ktx2U8;
    },
  },
  // 2–4. 3 Existing Sub-Meter `opt_*.glb` Trims (0 geometry edits, 100% lossless KTX2 mip-slicing!)
  {
    label: 'opt_harts_tongue_fern.glb',
    src: resolveWave2Src('custom/opt_harts_tongue_fern.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_harts_tongue_fern.glb'),
    transformImage: async ({ ktx2U8 }) => trimKtx2MipsLossless(ktx2U8, 512),
  },
  {
    label: 'opt_produce_display.glb',
    src: resolveWave2Src('custom/opt_produce_display.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_produce_display.glb'),
    transformImage: async ({ ktx2U8 }) => trimKtx2MipsLossless(ktx2U8, 512),
  },
  {
    label: 'opt_tilled_vegetable_bed.glb',
    src: resolveWave2Src('custom/opt_tilled_vegetable_bed.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_tilled_vegetable_bed.glb'),
    transformImage: async ({ name, ktx2U8 }) =>
      /normal/i.test(name) ? trimKtx2MipsLossless(ktx2U8, 512) : trimKtx2MipsLossless(ktx2U8, 1024),
  },
  // 5–13. 9 New Nyquist-Oversampled `opt_*.glb` Redirects (`asset/` stays 100.00% untouched, 0 geometry/rig/animation edits!)
  {
    label: 'opt_scree_slope.glb',
    src: path.join(ASSET_READONLY_DIR, 'scree-slope-v1-lod0.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_scree_slope.glb'),
    transformImage: async ({ name, ktx2U8 }) =>
      /normal|orm/i.test(name) ? trimKtx2MipsLossless(ktx2U8, 512) : trimKtx2MipsLossless(ktx2U8, 1024),
  },
  {
    label: 'opt_rock_outcrop.glb',
    src: path.join(ASSET_READONLY_DIR, 'rock-outcrop-v1-lod0.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_rock_outcrop.glb'),
    transformImage: async ({ name, ktx2U8 }) =>
      /normal|orm/i.test(name) ? trimKtx2MipsLossless(ktx2U8, 512) : trimKtx2MipsLossless(ktx2U8, 1024),
  },
  {
    label: 'opt_road_cutting.glb',
    src: path.join(ASSET_READONLY_DIR, 'road-cutting-v1-lod0.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_road_cutting.glb'),
    transformImage: async ({ name, ktx2U8 }) =>
      /normal|orm/i.test(name) ? trimKtx2MipsLossless(ktx2U8, 512) : trimKtx2MipsLossless(ktx2U8, 1024),
  },
  {
    label: 'opt_scarecrow.glb',
    src: path.join(ASSET_READONLY_DIR, 'scarecrow-v1-lod0.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_scarecrow.glb'),
    transformImage: async ({ name, ktx2U8 }) =>
      /normal|orm/i.test(name) ? trimKtx2MipsLossless(ktx2U8, 512) : trimKtx2MipsLossless(ktx2U8, 1024),
  },
  {
    label: 'opt_pig.glb',
    src: path.join(ASSET_READONLY_DIR, 'pig-v1-lod0.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_pig.glb'),
    transformImage: async ({ name, ktx2U8 }) =>
      /rough/i.test(name) ? trimKtx2MipsLossless(ktx2U8, 256) : trimKtx2MipsLossless(ktx2U8, 512),
  },
  {
    label: 'opt_erratic_boulder.glb',
    src: path.join(ASSET_READONLY_DIR, 'erratic-boulder-v1-lod0.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_erratic_boulder.glb'),
    transformImage: async ({ name, ktx2U8 }) =>
      /normal|orm/i.test(name) ? trimKtx2MipsLossless(ktx2U8, 512) : trimKtx2MipsLossless(ktx2U8, 1024),
  },
  {
    label: 'opt_tree_stump.glb',
    src: path.join(ASSET_READONLY_DIR, 'tree-stump-v1-lod0.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_tree_stump.glb'),
    transformImage: async ({ ktx2U8 }) => trimKtx2MipsLossless(ktx2U8, 512),
  },
  {
    label: 'opt_fallen_log.glb',
    src: path.join(ASSET_READONLY_DIR, 'fallen-log-v1-lod0.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_fallen_log.glb'),
    transformImage: async ({ name, ktx2U8 }) =>
      /normal|orm/i.test(name) ? trimKtx2MipsLossless(ktx2U8, 512) : trimKtx2MipsLossless(ktx2U8, 1024),
  },
  {
    label: 'opt_log_pile.glb',
    src: path.join(ASSET_READONLY_DIR, 'log-pile-v1-lod0.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_log_pile.glb'),
    transformImage: async ({ ktx2U8 }) => trimKtx2MipsLossless(ktx2U8, 512),
  },
];

// ============================================================================
// WAVE 1 JOBS (Retained for reproducible full-pipeline builds via `--mode=wave1`)
// ============================================================================
async function detectSignificantAlpha(imgBuf) {
  const meta = await sharp(imgBuf).metadata();
  if (!meta.hasAlpha) return false;
  const { data } = await sharp(imgBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += 16) {
    if (data[i] < 245) return true;
  }
  return false;
}

async function encodeTextureToKtx2(
  inputBuf,
  { maxDim = 1024, normalMaxDim = 512, ormMaxDim = 512, isSRGB = true, isNormal = false, forceUASTC = false } = {}
) {
  const meta = await sharp(inputBuf).metadata();
  const origW = meta.width || 512;
  const origH = meta.height || 512;
  const hasAlpha = await detectSignificantAlpha(inputBuf);
  const useUASTC = Boolean(forceUASTC || isNormal || hasAlpha);

  const effCap = isNormal ? normalMaxDim : isSRGB || hasAlpha ? maxDim : ormMaxDim;
  const scale = Math.max(origW, origH) > effCap ? effCap / Math.max(origW, origH) : 1.0;
  const w = round4(origW * scale);
  const h = round4(origH * scale);

  const { data, info } = await sharp(inputBuf)
    .resize(w, h, { fit: 'fill', kernel: 'lanczos3' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rgba = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

  return encodeToKTX2(rgba, {
    isKTX2File: true,
    isUASTC: useUASTC,
    uastcLDRQualityLevel: 0,
    enableRDO: false,
    needSupercompression: true,
    qualityLevel: 192,
    compressionLevel: 1,
    isNormalMap: Boolean(isNormal),
    isPerceptual: Boolean(isSRGB && !isNormal),
    isSetKTX2SRGBTransferFunc: Boolean(isSRGB && !isNormal),
    generateMipmap: true,
    imageDecoder: async () => ({ width: info.width, height: info.height, data: rgba }),
  });
}

async function convertTexturesToKtx2(
  doc,
  { maxDim = 1024, normalMaxDim = 512, ormMaxDim = 512, forceUASTCBaseColor = false } = {}
) {
  let anyKtx = false;
  for (const tex of doc.getRoot().listTextures()) {
    const mime = tex.getMimeType();
    if (mime === 'image/ktx2') {
      anyKtx = true;
      continue;
    }
    if (mime !== 'image/jpeg' && mime !== 'image/png' && mime !== 'image/webp') continue;
    const img = tex.getImage();
    if (!img || img.byteLength === 0) continue;

    const slots = listTextureSlots(doc, tex);
    const isNormal = slots.some((s) => /normal/i.test(s));
    const isSRGB = !isNormal && (slots.length === 0 || slots.some((s) => /baseColor|emissive/i.test(s)));
    const forceUASTC = forceUASTCBaseColor && isSRGB;

    const ktxBuf = await encodeTextureToKtx2(Buffer.from(img), {
      maxDim,
      normalMaxDim,
      ormMaxDim,
      isSRGB,
      isNormal,
      forceUASTC,
    });
    tex.setImage(ktxBuf);
    tex.setMimeType('image/ktx2');
    anyKtx = true;
  }
  if (anyKtx) {
    doc.createExtension(KHRTextureBasisu).setRequired(true);
  }
}

function pruneUnmatchedKitNodes(doc, keepRegex) {
  for (const scene of doc.getRoot().listScenes()) {
    for (const child of [...scene.listChildren()]) {
      const nm = `${child.getName() || ''} ${child.getMesh()?.getName() || ''}`;
      if (!keepRegex.test(nm)) {
        child.traverse((n) => {
          if (n !== child) n.dispose();
        });
        child.dispose();
      }
    }
  }
}

function cullOccludedBrickOrTileFaces(prim, mode) {
  const posAcc = prim.getAttribute('POSITION');
  const idxAcc = prim.getIndices();
  if (!posAcc || !idxAcc) return;
  const pos = posAcc.getArray();
  const idx = idxAcc.getArray();
  if (!pos || !idx || idx.length < 300) return;

  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 1; i < pos.length; i += 3) {
    if (pos[i] < minY) minY = pos[i];
    if (pos[i] > maxY) maxY = pos[i];
  }
  const spanY = Math.max(0.5, maxY - minY);

  const kept = [];
  for (let t = 0; t < idx.length; t += 3) {
    const i0 = idx[t];
    const i1 = idx[t + 1];
    const i2 = idx[t + 2];
    const ax = pos[i0 * 3], ay = pos[i0 * 3 + 1], az = pos[i0 * 3 + 2];
    const bx = pos[i1 * 3], by = pos[i1 * 3 + 1], bz = pos[i1 * 3 + 2];
    const cx = pos[i2 * 3], cy = pos[i2 * 3 + 1], cz = pos[i2 * 3 + 2];

    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen < 1e-10) continue;
    const fny = ny / nLen;

    let drop = false;
    if (mode === 'roofTiles') {
      if (fny < -0.35) drop = true;
    } else if (mode === 'kilnBricks') {
      const my = (ay + by + cy) / 3;
      if (my > 2.18 && my < maxY - 0.45) {
        const mx = (ax + bx + cx) / 3;
        const mz = (az + bz + cz) / 3;
        const rLen = Math.hypot(mx, mz) || 1;
        const radDot = (mx * nx + mz * nz) / (rLen * nLen);
        if (radDot < -0.25 || Math.abs(fny) > 0.88) {
          drop = true;
        }
      }
    } else if (mode === 'masonryBricks') {
      const my = (ay + by + cy) / 3;
      const relY = (my - minY) / spanY;
      if (relY > 0.14 && relY < 0.88 && Math.abs(fny) > 0.88) {
        drop = true;
      }
    }

    if (!drop) {
      kept.push(i0, i1, i2);
    }
  }

  if (kept.length > 0 && kept.length < idx.length) {
    const out = posAcc.getCount() <= 65534 ? new Uint16Array(kept) : new Uint32Array(kept);
    idxAcc.setArray(out);
    compactPrimitive(prim);
  }
}

const WAVE1_JOBS = [
  {
    label: 'nha_ba_kien_dai_hoang.glb',
    src: resolvePristineWave1Src('nha_ba_kien_dai_hoang.glb'),
    dst: path.join(MODELS_DIR, 'nha_ba_kien_dai_hoang.glb'),
    flattenAndJoin: true,
    useFilterMethod: true,
    maxDim: 1024,
    normalMaxDim: 512,
    ormMaxDim: 512,
    primOps: [{ match: /NgoiMuiHai/i, cullMode: 'roofTiles' }],
  },
  {
    label: 'lo_gach_cu_dai_hoang.glb',
    src: resolvePristineWave1Src('lo_gach_cu_dai_hoang.glb'),
    dst: path.join(MODELS_DIR, 'lo_gach_cu_dai_hoang.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 1024,
    normalMaxDim: 512,
    ormMaxDim: 512,
    primOps: [
      { match: /Than_Lo_9200_Vien_Gach/i, cullMode: 'kilnBricks' },
      { match: /Co_Dai_Xanh_Bam_Lo|Co_Chay_Nau_Bam_Lo/i, simplify: { ratio: 0.14, error: 0.12, lockBorder: false } },
    ],
  },
  {
    label: 'lo_gach_dong_lua_cau_go.glb',
    src: resolvePristineWave1Src('lo_gach_dong_lua_cau_go.glb'),
    dst: path.join(MODELS_DIR, 'lo_gach_dong_lua_cau_go.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 1024,
    normalMaxDim: 512,
    ormMaxDim: 512,
    primOps: [{ minTris: 12000, simplify: { ratio: 0.45, error: 0.05, lockBorder: false } }],
  },
  {
    label: 'nha_vach_dat_mai_ngoi.glb',
    src: resolvePristineWave1Src('nha_vach_dat_mai_ngoi.glb'),
    dst: path.join(MODELS_DIR, 'nha_vach_dat_mai_ngoi.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 1024,
    normalMaxDim: 512,
    ormMaxDim: 512,
  },
  {
    label: 'nha_ngoi_gach_chinh_3gian.glb',
    src: resolvePristineWave1Src('nha_ngoi_gach_chinh_3gian.glb'),
    dst: path.join(MODELS_DIR, 'nha_ngoi_gach_chinh_3gian.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 1024,
    normalMaxDim: 512,
    ormMaxDim: 512,
  },
  {
    label: 'nha_ngang_bep_gach_co.glb',
    src: resolvePristineWave1Src('nha_ngang_bep_gach_co.glb'),
    dst: path.join(MODELS_DIR, 'nha_ngang_bep_gach_co.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 1024,
    normalMaxDim: 512,
    ormMaxDim: 512,
  },
  {
    label: 'ancient_brick_shrine.glb',
    src: resolvePristineWave1Src('ancient_brick_shrine.glb'),
    dst: path.join(MODELS_DIR, 'ancient_brick_shrine.glb'),
    dequantizeFirst: true,
    flattenAndJoin: false,
    useFilterMethod: false,
    maxDim: 1024,
    primOps: [{ minTris: 50000, cullMode: 'masonryBricks' }],
  },
  {
    label: 'canh_cua_buc_ban.glb',
    src: resolvePristineWave1Src('custom/canh_cua_buc_ban.glb'),
    dst: path.join(CUSTOM_DIR, 'canh_cua_buc_ban.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 512,
    normalMaxDim: 512,
    ormMaxDim: 256,
  },
  {
    label: 'canh_cua_nha_ngang.glb',
    src: resolvePristineWave1Src('custom/canh_cua_nha_ngang.glb'),
    dst: path.join(CUSTOM_DIR, 'canh_cua_nha_ngang.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 512,
    normalMaxDim: 512,
    ormMaxDim: 256,
  },
  {
    label: 'canh_cua_nha_vach_dat.glb',
    src: resolvePristineWave1Src('custom/canh_cua_nha_vach_dat.glb'),
    dst: path.join(CUSTOM_DIR, 'canh_cua_nha_vach_dat.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 512,
    normalMaxDim: 512,
    ormMaxDim: 256,
  },
  {
    label: 'cho_co_lang_vu_dai_rigged.glb',
    src: resolvePristineWave1Src('custom/cho_co_lang_vu_dai_rigged.glb'),
    dst: path.join(CUSTOM_DIR, 'cho_co_lang_vu_dai_rigged.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 512,
    normalMaxDim: 512,
    ormMaxDim: 256,
    forceUASTCBaseColor: true,
  },
  {
    label: 'cau_vang_cheems_sting.glb',
    src: resolvePristineWave1Src('custom/cau_vang_cheems_sting.glb'),
    dst: path.join(CUSTOM_DIR, 'cau_vang_cheems_sting.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 512,
    normalMaxDim: 512,
    ormMaxDim: 256,
    forceUASTCBaseColor: true,
  },
  {
    label: 'opt_broadleaf_tbi.glb',
    src: path.join(ASSET_READONLY_DIR, 'nature-tree-broadleaf-kit.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_broadleaf_tbi.glb'),
    keepNodeRegex: /^TBI_/i,
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 1024,
    normalMaxDim: 512,
    ormMaxDim: 512,
  },
  {
    label: 'opt_bamboo_kit.glb',
    src: path.join(ASSET_READONLY_DIR, 'nature-bamboo-kit.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_bamboo_kit.glb'),
    keepNodeRegex: /^BC[NT]_/i,
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 1024,
    normalMaxDim: 512,
    ormMaxDim: 512,
  },
  {
    label: 'opt_water_buffalo.glb',
    src: path.join(ASSET_READONLY_DIR, 'domestic-water-buffalo.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_water_buffalo.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 1024,
    normalMaxDim: 512,
    ormMaxDim: 512,
    primOps: [{ minTris: 10000, simplify: { ratio: 0.45, error: 0.03, lockBorder: true } }],
  },
  {
    label: 'opt_banana_clump.glb',
    src: path.join(ASSET_READONLY_DIR, 'banana_clump.glb'),
    dst: path.join(CUSTOM_DIR, 'opt_banana_clump.glb'),
    flattenAndJoin: false,
    useFilterMethod: true,
    maxDim: 512,
    normalMaxDim: 512,
    ormMaxDim: 256,
    primOps: [{ minTris: 3500, simplify: { ratio: 0.48, error: 0.04, lockBorder: true } }],
  },
];

async function runWave1Job(jobIdx) {
  const job = WAVE1_JOBS[jobIdx];
  if (!job || !fs.existsSync(job.src)) return;
  const beforeBytes = fs.statSync(job.src).size;
  const doc = await io.read(job.src);
  const beforeStats = countStats(doc);

  if (job.dequantizeFirst) await doc.transform(dequantize());
  if (job.keepNodeRegex) pruneUnmatchedKitNodes(doc, job.keepNodeRegex);
  await doc.transform(
    dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE, PropertyType.MATERIAL] }),
    prune()
  );
  if (job.flattenAndJoin) await doc.transform(flatten(), join({ keepNamed: false }));

  if (job.primOps) {
    if (job.primOps.some((op) => Boolean(op.simplify))) {
      await doc.transform(weld({ overwrite: false }));
    }
    for (const mesh of doc.getRoot().listMeshes()) {
      const mName = mesh.getName() || '';
      for (const prim of mesh.listPrimitives()) {
        const matName = prim.getMaterial()?.getName() || '';
        const tag = `${mName} ${matName}`;
        const pTris = Math.floor((prim.getIndices()?.getCount() || prim.getAttribute('POSITION')?.getCount() || 0) / 3);
        for (const op of job.primOps) {
          const matches = op.match ? op.match.test(tag) : op.minTris ? pTris >= op.minTris : false;
          if (!matches) continue;
          if (op.cullMode) cullOccludedBrickOrTileFaces(prim, op.cullMode);
          if (op.simplify) {
            simplifyPrimitive(prim, {
              simplifier: MeshoptSimplifier,
              ratio: op.simplify.ratio,
              error: op.simplify.error,
              lockBorder: op.simplify.lockBorder ?? false,
            });
          }
        }
      }
    }
    await doc.transform(prune());
  }

  await convertTexturesToKtx2(doc, {
    maxDim: job.maxDim ?? 1024,
    normalMaxDim: job.normalMaxDim ?? 512,
    ormMaxDim: job.ormMaxDim ?? 512,
    forceUASTCBaseColor: Boolean(job.forceUASTCBaseColor),
  });

  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({
      method: job.useFilterMethod
        ? EXTMeshoptCompression.EncoderMethod.FILTER
        : EXTMeshoptCompression.EncoderMethod.QUANTIZE,
    });

  await io.write(job.dst, doc);
  const afterBytes = fs.statSync(job.dst).size;
  const afterStats = countStats(doc);
  console.log(
    JSON.stringify({
      tag: 'JOB_DONE',
      idx: jobIdx,
      label: job.label,
      beforeBytes,
      afterBytes,
      beforeTris: beforeStats.tris,
      afterTris: afterStats.tris,
      beforePrims: beforeStats.prims,
      afterPrims: afterStats.prims,
    })
  );
}

async function runWave2All() {
  let totBefore = 0;
  let totAfter = 0;
  let totVramBefore = 0;
  let totVramAfter = 0;

  for (let i = 0; i < WAVE2_JOBS.length; i++) {
    const job = WAVE2_JOBS[i];
    if (!fs.existsSync(job.src)) {
      throw new Error(`Missing Wave-2 source GLB: ${job.src}`);
    }
    const res = await repackGlbTexturesZeroGeometryEdit(job.src, job.dst, job.transformImage);
    totBefore += res.beforeBytes;
    totAfter += res.afterBytes;
    totVramBefore += res.beforeVramMiB;
    totVramAfter += res.afterVramMiB;
    console.log(
      `[OK ${i + 1}/${WAVE2_JOBS.length}] ${job.label}: ${(res.beforeBytes / 1048576).toFixed(2)} MiB -> ${(res.afterBytes / 1048576).toFixed(2)} MiB (-${((res.beforeBytes - res.afterBytes) / 1048576).toFixed(2)} MiB wire) | VRAM ${res.beforeVramMiB.toFixed(2)} -> ${res.afterVramMiB.toFixed(2)} MiB (-${(res.beforeVramMiB - res.afterVramMiB).toFixed(2)} MiB) | tris=${res.tris} prims=${res.prims} (0 geom edits)`
    );
  }

  console.log(
    `\n=== WAVE-2 TOTAL ACROSS ${WAVE2_JOBS.length} GLBS: ${(totBefore / 1048576).toFixed(2)} MiB -> ${(totAfter / 1048576).toFixed(2)} MiB (SAVED ${((totBefore - totAfter) / 1048576).toFixed(2)} MiB WIRE) | VRAM ${totVramBefore.toFixed(2)} -> ${totVramAfter.toFixed(2)} MiB (SAVED ${(totVramBefore - totVramAfter).toFixed(2)} MiB VRAM) ===`
  );
}

const modeArg = process.argv.find((a) => a.startsWith('--mode='))?.split('=')[1] || 'wave2';
const argJob = process.argv.find((a) => a.startsWith('--job='));

if (modeArg === 'wave1') {
  if (argJob) {
    await runWave1Job(Number(argJob.split('=')[1]));
  } else {
    const selfPath = fileURLToPath(import.meta.url);
    const CONCURRENCY = 6;
    let cursor = 0;
    async function workerLoop() {
      while (cursor < WAVE1_JOBS.length) {
        const idx = cursor++;
        await new Promise((resolve, reject) => {
          const child = spawn(process.execPath, [selfPath, '--mode=wave1', `--job=${idx}`], {
            stdio: 'inherit',
          });
          child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`Wave1 job ${idx} failed`))));
        });
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, () => workerLoop()));
  }
} else {
  await runWave2All();
}
