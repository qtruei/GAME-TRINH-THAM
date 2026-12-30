import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js?v=mobile-ktx2-fix1';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { PERF_LOD_CONFIG } from '../config/villageArtConfig.js';

/**
 * Centralized GPU Asset Pipeline supporting:
 * - KTX2 Basis Universal GPU-compressed textures (`/bg-grass/` & `/textures/pbr/` KTX2 + zero-`Blob` `KHR_texture_basisu` deduplication)
 * - Post-upload `CompressedTexture.mipmaps` JS RAM release (`-512 MiB` unified RAM) & off-thread `MeshoptDecoder` Web Workers
 * - `EXT_meshopt_compression` & `KHR_mesh_quantization` GLBs (`/asset/` & `/models/` GLBs)
 * - Canonicalized `gltfCache` & priority-throttled `loadKTX2` / `loadGLTF` HTTP queue
 * - Off-main-thread `createImageBitmap` texture downscaling + adaptive `1.2–2.0ms/frame` time-sliced `renderer.initTexture` GPU uploads
 * - Automatic `Box3` metric normalization & cached `restPoseBox3` for rigged creatures/NPCs
 * - Automatic `InstancedMesh` sector batching with horizon-safe `25m` ground fog-wall culling, 2D behind-camera frustum culling, and 3D Aerial culling
 */
function sanitizeMeshNormals(geometry) {
  if (!geometry || geometry.userData?.normalsSanitized) return;
  geometry.userData = geometry.userData || {};
  geometry.userData.normalsSanitized = true;
  const nAttr = geometry.attributes.normal;
  if (!nAttr) {
    geometry.computeVertexNormals();
    return;
  }
  let patched = false;
  if (nAttr.isBufferAttribute && !nAttr.isInterleavedBufferAttribute && nAttr.itemSize === 3) {
    const arr = nAttr.array;
    const len = nAttr.count * 3;
    for (let i = 0; i < len; i += 3) {
      const nx = arr[i];
      const ny = arr[i + 1];
      const nz = arr[i + 2];
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (!(lenSq > 1e-6) || !Number.isFinite(lenSq)) {
        arr[i] = 0;
        arr[i + 1] = 1;
        arr[i + 2] = 0;
        patched = true;
      }
    }
  } else {
    for (let i = 0; i < nAttr.count; i++) {
      const nx = nAttr.getX(i);
      const ny = nAttr.getY(i);
      const nz = nAttr.getZ(i);
      const lenSq = nx * nx + ny * ny + nz * nz;
      if (!(lenSq > 1e-6) || !Number.isFinite(lenSq)) {
        nAttr.setXYZ(i, 0, 1, 0);
        patched = true;
      }
    }
  }
  if (patched) {
    nAttr.needsUpdate = true;
  }
}

function withAssetTimeout(promise, label, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout (${timeoutMs}ms) loading asset: ${label}`));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

const ASSET_OPT_REDIRECT_MAP = new Map([
  // Byte-identical stools share a download and mesh. Placement and height belong to each prefab.
  ['web_ghe_xep_go_moc.glb', '/models/web/web_ghe_dau_cho_que.glb'],
  ['mountain-ridge-v1-lod0.glb', '/models/custom/opt_mountain_ridge.glb'],
  ['harts-tongue-fern-v1-lod0.glb', '/models/custom/opt_harts_tongue_fern.glb'],
  ['bracken-fern-v1-lod0.glb', '/models/custom/opt_bracken_fern.glb'],
  ['produce-display-v2-lod0.glb', '/models/custom/opt_produce_display.glb'],
  ['tilled-vegetable-bed-v1-lod0.glb', '/models/custom/opt_tilled_vegetable_bed.glb'],
  ['juniper-shrub-v1-lod0.glb', '/models/custom/opt_juniper_shrub.glb'],
  ['bamboo-clump-v1-lod0.glb', '/models/custom/opt_bamboo_clump.glb'],
  ['bald-cypress-v1-lod0.glb', '/models/custom/opt_bald_cypress.glb'],
  ['apple-tree-v1-lod0.glb', '/models/custom/opt_apple_tree.glb'],
  ['strangler-fig-v1-lod0.glb', '/models/custom/opt_strangler_fig.glb'],
  ['nature-tree-broadleaf-kit.glb', '/models/custom/opt_broadleaf_tbi.glb'],
  ['nature-bamboo-kit.glb', '/models/custom/opt_bamboo_kit.glb'],
  ['domestic-water-buffalo.glb', '/models/custom/opt_water_buffalo.glb'],
  ['banana_clump.glb', '/models/custom/opt_banana_clump.glb'],
  ['scree-slope-v1-lod0.glb', '/models/custom/opt_scree_slope.glb'],
  ['rock-outcrop-v1-lod0.glb', '/models/custom/opt_rock_outcrop.glb'],
  ['road-cutting-v1-lod0.glb', '/models/custom/opt_road_cutting.glb'],
  ['scarecrow-v1-lod0.glb', '/models/custom/opt_scarecrow.glb'],
  ['pig-v1-lod0.glb', '/models/custom/opt_pig.glb'],
  ['erratic-boulder-v1-lod0.glb', '/models/custom/opt_erratic_boulder.glb'],
  ['tree-stump-v1-lod0.glb', '/models/custom/opt_tree_stump.glb'],
  ['fallen-log-v1-lod0.glb', '/models/custom/opt_fallen_log.glb'],
  ['log-pile-v1-lod0.glb', '/models/custom/opt_log_pile.glb'],
]);

const ROOT_LANDMARK_MODELS = new Set([
  'nha_ba_kien_dai_hoang.glb',
  'lo_gach_cu_dai_hoang.glb',
  'lo_gach_dong_lua_cau_go.glb',
  'nha_vach_dat_mai_ngoi.glb',
  'nha_ngoi_gach_chinh_3gian.glb',
  'nha_ngang_bep_gach_co.glb',
  'dinh_lang_vu_dai_co.glb',
  'cong_lang_cay_da_co.glb',
  'ancient_brick_shrine.glb',
]);

// Deterministic version tags for KTX2+Meshopt optimized writable GLBs under immutable HTTP caching
const OPTIMIZED_GLB_VERSION_MAP = new Map([
  ['/models/web/web_thung_may_sau.glb', 'deep-basket-1'],
  ['/models/nha_ba_kien_dai_hoang.glb', 'ktxopt1'],
  ['/models/lo_gach_cu_dai_hoang.glb', 'ktxopt1'],
  ['/models/lo_gach_dong_lua_cau_go.glb', 'ktxopt1'],
  ['/models/nha_vach_dat_mai_ngoi.glb', 'ktxopt1'],
  ['/models/nha_ngoi_gach_chinh_3gian.glb', 'ktxopt1'],
  ['/models/nha_ngang_bep_gach_co.glb', 'ktxopt1'],
  ['/models/dinh_lang_vu_dai_co.glb', 'ktxopt2'],
  ['/models/cong_lang_cay_da_co.glb', 'ktxopt2'],
  ['/models/ancient_brick_shrine.glb', 'ktxopt1'],
  ['/models/custom/canh_cua_buc_ban.glb', 'ktxopt1'],
  ['/models/custom/canh_cua_nha_ngang.glb', 'ktxopt1'],
  ['/models/custom/canh_cua_nha_vach_dat.glb', 'ktxopt1'],
  ['/models/custom/cho_co_lang_vu_dai_rigged.glb', 'ktxopt1'],
  ['/models/custom/cau_vang_cheems_sting.glb', 'ktxopt1'],
  ['/models/custom/opt_broadleaf_tbi.glb', 'ktxopt1'],
  ['/models/custom/opt_bamboo_kit.glb', 'ktxopt1'],
  ['/models/custom/opt_water_buffalo.glb', 'ktxopt1'],
  ['/models/custom/opt_banana_clump.glb', 'ktxopt1'],
  ['/models/custom/opt_harts_tongue_fern.glb', 'ktxopt2'],
  ['/models/custom/opt_produce_display.glb', 'ktxopt2'],
  ['/models/custom/opt_tilled_vegetable_bed.glb', 'ktxopt2'],
  ['/models/custom/opt_scree_slope.glb', 'ktxopt2'],
  ['/models/custom/opt_rock_outcrop.glb', 'ktxopt2'],
  ['/models/custom/opt_road_cutting.glb', 'ktxopt2'],
  ['/models/custom/opt_scarecrow.glb', 'ktxopt2'],
  ['/models/custom/opt_pig.glb', 'ktxopt2'],
  ['/models/custom/opt_erratic_boulder.glb', 'ktxopt2'],
  ['/models/custom/opt_tree_stump.glb', 'ktxopt2'],
  ['/models/custom/opt_fallen_log.glb', 'ktxopt2'],
  ['/models/custom/opt_log_pile.glb', 'ktxopt2'],
]);

const GLTF_WEBGL_FILTERS = {
  9728: THREE.NearestFilter,
  9729: THREE.LinearFilter,
  9984: THREE.NearestMipmapNearestFilter,
  9985: THREE.LinearMipmapNearestFilter,
  9986: THREE.NearestMipmapLinearFilter,
  9987: THREE.LinearMipmapLinearFilter,
};

const GLTF_WEBGL_WRAPPINGS = {
  33071: THREE.ClampToEdgeWrapping,
  33648: THREE.MirroredRepeatWrapping,
  10497: THREE.RepeatWrapping,
};

let _meshoptWorkersInitialized = false;

function ensureMeshoptWorkers(isMobileProfile) {
  if (_meshoptWorkersInitialized) return;
  _meshoptWorkersInitialized = true;
  try {
    if (typeof Worker !== 'undefined' && typeof MeshoptDecoder?.useWorkers === 'function') {
      const cores = (typeof navigator !== 'undefined' && Number(navigator.hardwareConcurrency)) || 4;
      const workerCount = isMobileProfile ? 2 : Math.min(4, Math.max(2, cores >> 1));
      MeshoptDecoder.useWorkers(workerCount);
    }
  } catch {
    // Fallback to synchronous WASM decode if Worker instantiation is restricted
  }
}

/**
 * Synchronous 64-bit dual-accumulator full-buffer hash safe on cleartext LAN (`http://192.168.x.x`
 * where `window.crypto.subtle` is unavailable). Verified 0 collisions across all 900 repo KTX2 textures.
 * @param {Uint8Array} u8
 * @returns {string}
 */
function fastFullHash64(u8) {
  const len = u8.byteLength;
  const dv = new DataView(u8.buffer, u8.byteOffset, len);
  let h1 = (0x811c9dc5 ^ len) >>> 0;
  let h2 = (0x9e3779b9 ^ (len * 2654435761)) >>> 0;
  const n4 = len & ~3;
  for (let i = 0; i < n4; i += 4) {
    const w = dv.getUint32(i, true);
    h1 = Math.imul(h1 ^ w, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((w << 13) | (w >>> 19)), 0x85ebca6b) >>> 0;
  }
  for (let i = n4; i < len; i++) {
    const b = u8[i];
    h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (b << 7), 0xc2b2ae35) >>> 0;
  }
  h1 ^= h1 >>> 16;
  h1 = Math.imul(h1, 0x85ebca6b) >>> 0;
  h2 ^= h2 >>> 13;
  h2 = Math.imul(h2, 0xc2b2ae35) >>> 0;
  return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}_${len.toString(36)}`;
}

function collectGltfSrgbTextureIndices(json) {
  const srgbSet = new Set();
  const materials = json?.materials;
  if (!Array.isArray(materials)) return srgbSet;
  for (let i = 0; i < materials.length; i++) {
    const mat = materials[i];
    if (!mat) continue;
    const pbr = mat.pbrMetallicRoughness;
    if (pbr?.baseColorTexture?.index !== undefined) srgbSet.add(pbr.baseColorTexture.index);
    if (mat.emissiveTexture?.index !== undefined) srgbSet.add(mat.emissiveTexture.index);
    const sheen = mat.extensions?.KHR_materials_sheen;
    if (sheen?.sheenColorTexture?.index !== undefined) srgbSet.add(sheen.sheenColorTexture.index);
    const spec = mat.extensions?.KHR_materials_specular;
    if (spec?.specularColorTexture?.index !== undefined) srgbSet.add(spec.specularColorTexture.index);
  }
  return srgbSet;
}

export class VillageAssetManager {
  constructor(renderer, { retainTextureSources = false } = {}) {
    this.renderer = renderer || null;
    this.isCoarseMobile = Boolean(
      typeof window !== 'undefined' && window.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches
    );
    const lowMem =
      typeof navigator !== 'undefined' &&
      Number(navigator.deviceMemory) > 0 &&
      Number(navigator.deviceMemory) <= 4;
    this.isMobileProfile = this.isCoarseMobile || lowMem;
    // A restored WebGL context has no textures. Three.js needs the original
    // mip data / decoded source again, including for clones streamed later.
    this.retainTextureSources = retainTextureSources || this.isCoarseMobile;
    this.recoveryTextures = new Map();
    this.contextGeneration = 0;

    const cores = (typeof navigator !== 'undefined' && Number(navigator.hardwareConcurrency)) || 4;
    ensureMeshoptWorkers(this.isMobileProfile);

    const maxAnisoCap = this.isCoarseMobile ? 4 : 8;
    this.maxAnisotropy = Math.min(maxAnisoCap, renderer?.capabilities?.getMaxAnisotropy?.() || maxAnisoCap);
    this._texUploadBudgetMs = this.isMobileProfile ? 1.2 : 2.0;
    this._mobileLivePacing = false;
    this._sharedCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    this._sharedCtx = this._sharedCanvas ? this._sharedCanvas.getContext('2d', { willReadFrequently: false }) : null;

    this._contextLost = false;
    this._onContextLost = () => {
      this._contextLost = true;
      this.contextGeneration++;
      this._uploadedTextures = new WeakSet();
    };
    this._onContextRestored = () => {
      this._contextLost = false;
      // A queued clone could otherwise upload empty mip levels and mark its
      // shared source as resident before the recovery worker has decoded it.
      this._restoringTextures = this.retainTextureSources;
      if (!this._restoringTextures) this._scheduleTexUploadPump();
    };
    if (renderer?.domElement && typeof renderer.domElement.addEventListener === 'function') {
      renderer.domElement.addEventListener('webglcontextlost', this._onContextLost, false);
      renderer.domElement.addEventListener('webglcontextrestored', this._onContextRestored, false);
    }

    this.ktx2Loader = new KTX2Loader();
    this.ktx2Loader.setTranscoderPath('/basis/');
    this.ktx2Loader.setWorkerLimit(this.isMobileProfile ? 2 : Math.min(6, Math.max(3, cores - 2)));
    if (renderer) {
      this.ktx2Loader.detectSupport(renderer);
    }

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setKTX2Loader(this.ktx2Loader);
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this._registerZeroBlobBasisuExtension();

    /** @type {Map<string, Promise<import('three/addons/loaders/GLTFLoader.js').GLTF>>} */
    this.gltfCache = new Map();
    /** @type {Map<string, Promise<THREE.CompressedTexture>>} */
    this.ktx2Cache = new Map();
    /** @type {Map<string, Promise<Uint8Array>>} */
    this._ktx2UrlBytesCache = new Map();
    /** @type {Map<string, Promise<THREE.CompressedTexture>>} */
    this._ktx2MasterCache = new Map();
    /** @type {WeakMap<THREE.Material, THREE.Material>} */
    this.windMatCache = new WeakMap();
    this.activeFetches = 0;
    this.maxConcurrentFetches = this.isMobileProfile ? 4 : 8;
    this.fetchQueue = [];

    /** @type {Array<{ textures: Iterable<THREE.Texture>, onUploaded?: (() => void) | null }>} */
    this._texUploadQueue = [];
    this._texUploadIdleWaiters = [];
    this._texUploadScheduled = false;
    this._texUploadRafId = 0;
    this._texUploadFallbackTimer = 0;
    this._uploadedTextures = new WeakSet();
    this._disposed = false;
  }

  setMobileLivePacing(enabled) {
    const next = Boolean(enabled);
    if (this._mobileLivePacing === next) return;
    this._mobileLivePacing = next;
    if (!next) {
      this._pumpFetchQueue();
    }
  }

  getUploadQueueStats() {
    return {
      queuedUploads: this._texUploadQueue.length,
      activeFetches: this.activeFetches,
      queuedFetches: this.fetchQueue.length,
      mobileLivePacing: Boolean(this._mobileLivePacing),
      recoveryTextureCount: this.recoveryTextures.size,
    };
  }

  _resolveTexUploadIdleWaiters() {
    const waiters = this._texUploadIdleWaiters;
    if (!waiters || waiters.length === 0) return;
    this._texUploadIdleWaiters = [];
    for (let i = 0; i < waiters.length; i++) {
      waiters[i]();
    }
  }

  waitForTextureUploads(maxWaitMs = 4000) {
    if (!this.renderer || this._disposed || this._texUploadQueue.length === 0) {
      return Promise.resolve();
    }
    if (!this._contextLost && !this._restoringTextures) {
      this._scheduleTexUploadPump();
    }
    return new Promise((resolve) => {
      let done = false;
      let timer = 0;
      const finish = () => {
        if (done) return;
        done = true;
        if (timer) {
          clearTimeout(timer);
          timer = 0;
        }
        resolve();
      };
      if (!this._texUploadIdleWaiters) this._texUploadIdleWaiters = [];
      this._texUploadIdleWaiters.push(finish);
      if (maxWaitMs > 0 && Number.isFinite(maxWaitMs)) {
        timer = setTimeout(() => {
          if (this._texUploadIdleWaiters) {
            const idx = this._texUploadIdleWaiters.indexOf(finish);
            if (idx >= 0) this._texUploadIdleWaiters.splice(idx, 1);
          }
          finish();
        }, maxWaitMs);
      }
    });
  }

  _cloneSharedCompressedTexture(masterTex, texName = '') {
    const prevSrcVersion = masterTex.source.version;
    const inst = masterTex.clone();
    // Preserve masterTex.source.version so cloning a shared Source never triggers redundant GPU re-uploads
    masterTex.source.version = prevSrcVersion;
    if (texName) inst.name = texName;
    inst.anisotropy = this.maxAnisotropy;
    return inst;
  }

  _releaseCompressedMipData(masterTex) {
    if (
      !this.renderer ||
      this._disposed ||
      this._contextLost ||
      (this.retainTextureSources && !this.recoveryTextures.has(masterTex)) ||
      PERF_LOD_CONFIG?.freeCpuMipData === false ||
      !masterTex?.isCompressedTexture ||
      !Array.isArray(masterTex.mipmaps)
    ) {
      return;
    }
    const src = masterTex.source;
    if (!src || src.userData?.cpuMipFreed) return;
    src.userData = src.userData || {};
    src.userData.cpuMipFreed = true;

    const uploadedVersion = src.version;
    try {
      Object.defineProperty(src, 'needsUpdate', {
        configurable: true,
        get() {
          return false;
        },
        set() {
          // GPU WebGLTexture for this Source + sampler state is already resident in VRAM
        },
      });
      src.version = uploadedVersion;
    } catch {
      // Safe guard if non-configurable
    }

    for (let i = 0; i < masterTex.mipmaps.length; i++) {
      const mip = masterTex.mipmaps[i];
      if (mip && mip.data) {
        mip.data = null;
      }
    }
  }

  async restoreMobileTextures() {
    // Transcode at most two sources at once. Clones share the master's Source
    // and mip descriptors, so one upload restores all matching samplers.
    const generation = this.contextGeneration;
    const pending = Array.from(this.recoveryTextures.entries());
    const active = () => !this._disposed && !this._contextLost && generation === this.contextGeneration;
    const worker = async () => {
      while (active() && pending.length) {
        const [texture, bytes] = pending.pop();
        const fresh = await this.ktx2Loader._createTexture(bytes.slice(0));
        if (!active()) return;
        const levels = texture.mipmaps;
        const offset = fresh.mipmaps.length - levels.length;
        if (offset < 0 || fresh.format !== texture.format || fresh.mipmaps[offset].width !== levels[0].width) {
          throw new Error('KTX2 restore format mismatch');
        }
        for (let i = 0; i < levels.length; i++) levels[i].data = fresh.mipmaps[i + offset].data;
        // Invalidate both caches even if a sampler was accessed early. The
        // source.needsUpdate setter is locked after releasing CPU mip data.
        texture.version++;
        texture.source.version++;
        this.renderer.initTexture(texture);
        this._uploadedTextures.add(texture);
        for (const level of levels) level.data = null;
      }
    };
    await Promise.all([worker(), worker()]);
    if (active() && this._restoringTextures) {
      this._restoringTextures = false;
      this._scheduleTexUploadPump();
    }
  }

  _acquireDeduplicatedKtx2(
    ktx2View,
    {
      wrapS = THREE.RepeatWrapping,
      wrapT = THREE.RepeatWrapping,
      magFilter = THREE.LinearFilter,
      minFilter = THREE.LinearMipmapLinearFilter,
      isSRGB = false,
      texName = '',
    } = {}
  ) {
    const contentHash = fastFullHash64(ktx2View);
    const masterKey = `${contentHash}|${wrapS}|${wrapT}|${magFilter}|${minFilter}|${isSRGB ? 1 : 0}`;
    let masterPromise = this._ktx2MasterCache.get(masterKey);

    if (!masterPromise) {
      // Copy only this single KTX2 bufferView once on cache miss so KTX2Loader can transfer it to its Web Worker
      const ab = ktx2View.buffer.slice(ktx2View.byteOffset, ktx2View.byteOffset + ktx2View.byteLength);
      const backup = this.retainTextureSources ? ab.slice(0) : null;
      masterPromise = this.ktx2Loader
        ._createTexture(ab)
        .then((masterTex) => {
          // Mobile Mip-0 slice: 2048 -> 1024 for block-compressed textures, and >= 768 -> 384 for
          // uncompressed RGBA32 NPOT fallbacks (keeps 384x384 RGBA8 at 0.75 MiB = +0 bytes VRAM vs 768x768 ASTC_4x4;
          // strictly coarse-pointer mobile only; 0.00% Desktop PC change).
          const maxBaseDim = Math.max(masterTex.image?.width || 0, masterTex.image?.height || 0);
          const mobileMipSliceMinDim = masterTex.format === THREE.RGBAFormat ? 768 : 2048;
          if (
            this.isCoarseMobile &&
            masterTex.isCompressedTexture &&
            Array.isArray(masterTex.mipmaps) &&
            masterTex.mipmaps.length > 1 &&
            maxBaseDim >= mobileMipSliceMinDim
          ) {
            masterTex.mipmaps = masterTex.mipmaps.slice(1);
            masterTex.image = {
              width: masterTex.mipmaps[0].width,
              height: masterTex.mipmaps[0].height,
            };
          }

          masterTex.flipY = false;
          masterTex.wrapS = wrapS;
          masterTex.wrapT = wrapT;
          masterTex.magFilter = magFilter;
          masterTex.minFilter =
            Array.isArray(masterTex.mipmaps) && masterTex.mipmaps.length <= 1
              ? THREE.LinearFilter
              : minFilter;
          masterTex.anisotropy = this.maxAnisotropy;
          masterTex.generateMipmaps = false;
          masterTex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          masterTex.source.userData = masterTex.source.userData || {};
          masterTex.source.userData.managedKtx2 = true;
          if (backup && masterTex.isCompressedTexture && PERF_LOD_CONFIG.freeCpuMipData !== false) {
            const decodedSize = masterTex.mipmaps.reduce((sum, mip) => sum + mip.data.byteLength, 0);
            if (backup.byteLength < decodedSize) this.recoveryTextures.set(masterTex, backup);
          }

          this._enqueueTextureUpload([masterTex], () => {
            this._releaseCompressedMipData(masterTex);
          });
          return masterTex;
        })
        .catch((err) => {
          this._ktx2MasterCache.delete(masterKey);
          throw err;
        });

      this._ktx2MasterCache.set(masterKey, masterPromise);
    }

    return masterPromise.then((masterTex) => this._cloneSharedCompressedTexture(masterTex, texName));
  }

  _registerZeroBlobBasisuExtension() {
    const manager = this;
    this.gltfLoader.register((parser) => ({
      name: 'KHR_texture_basisu',
      loadTexture(textureIndex) {
        const json = parser.json;
        const textureDef = json.textures?.[textureIndex];
        if (!textureDef?.extensions?.KHR_texture_basisu) return null;

        const loader = parser.options.ktx2Loader;
        if (!loader) {
          if (json.extensionsRequired && json.extensionsRequired.indexOf('KHR_texture_basisu') >= 0) {
            throw new Error('THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures');
          }
          return null;
        }

        const sourceIndex = textureDef.extensions.KHR_texture_basisu.source;
        const sourceDef = json.images?.[sourceIndex];
        const glbBody = parser.extensions?.KHR_binary_glTF?.body;

        if (!sourceDef || sourceDef.bufferView === undefined || !glbBody) {
          return parser.loadTextureImage(textureIndex, sourceIndex, loader);
        }

        const cacheKey = `${sourceDef.bufferView}:${textureDef.sampler ?? 'default'}`;
        if (parser.textureCache[cacheKey]) {
          return parser.textureCache[cacheKey];
        }

        if (!parser._srgbTexSet) {
          parser._srgbTexSet = collectGltfSrgbTextureIndices(json);
        }

        const bvDef = json.bufferViews[sourceDef.bufferView];
        const byteOffset = bvDef.byteOffset || 0;
        const byteLength = bvDef.byteLength;
        const ktx2View = new Uint8Array(glbBody, byteOffset, byteLength);

        const sampler = json.samplers?.[textureDef.sampler] || {};
        const wrapS = GLTF_WEBGL_WRAPPINGS[sampler.wrapS] || THREE.RepeatWrapping;
        const wrapT = GLTF_WEBGL_WRAPPINGS[sampler.wrapT] || THREE.RepeatWrapping;
        const magFilter = GLTF_WEBGL_FILTERS[sampler.magFilter] || THREE.LinearFilter;
        const minFilter = GLTF_WEBGL_FILTERS[sampler.minFilter] || THREE.LinearMipmapLinearFilter;
        const isSRGB = parser._srgbTexSet.has(textureIndex);
        const texName = textureDef.name || sourceDef.name || '';

        const promise = manager
          ._acquireDeduplicatedKtx2(ktx2View, {
            wrapS,
            wrapT,
            magFilter,
            minFilter,
            isSRGB,
            texName,
          })
          .then((texture) => {
            if (sourceDef.extras !== undefined) {
              texture.userData = texture.userData || {};
              texture.userData.gltfExtras = sourceDef.extras;
            }
            texture.userData.mimeType = sourceDef.mimeType || 'image/ktx2';
            parser.associations.set(texture, { textures: textureIndex });
            return texture;
          })
          .catch(() => null);

        parser.textureCache[cacheKey] = promise;
        return promise;
      },
    }));
  }

  _isTimeSlicedUploadEnabled() {
    return PERF_LOD_CONFIG?.timeSlicedTexUpload !== false;
  }

  _resolveModelTarget(rawInput) {
    const rawStr = String(rawInput || '').trim();
    const qIdx = rawStr.indexOf('?');
    const cleanInput = qIdx >= 0 ? rawStr.slice(0, qIdx) : rawStr;
    const origQuery = qIdx >= 0 ? rawStr.slice(qIdx + 1) : '';
    const baseName = cleanInput.split('/').pop() || cleanInput;

    const redirected =
      ASSET_OPT_REDIRECT_MAP.get(cleanInput) ||
      (!cleanInput.startsWith('/models/custom/opt_') ? ASSET_OPT_REDIRECT_MAP.get(baseName) : null) ||
      cleanInput;

    let canonicalPath;
    if (redirected.startsWith('/')) {
      canonicalPath = redirected;
    } else if (redirected.startsWith('web_')) {
      canonicalPath = `/models/web/${encodeURIComponent(redirected)}`;
    } else if (ROOT_LANDMARK_MODELS.has(redirected)) {
      canonicalPath = `/models/${encodeURIComponent(redirected)}`;
    } else {
      canonicalPath = `/asset/${encodeURIComponent(redirected)}`;
    }

    const forcedVer = OPTIMIZED_GLB_VERSION_MAP.get(canonicalPath);
    const fetchUrl = forcedVer
      ? `${canonicalPath}?v=${forcedVer}`
      : origQuery
        ? `${canonicalPath}?${origQuery}`
        : canonicalPath;

    return { cacheKey: canonicalPath, fetchUrl };
  }

  _pumpFetchQueue() {
    const limit = this.isCoarseMobile && this._mobileLivePacing ? 1 : this.maxConcurrentFetches;
    while (this.activeFetches < limit && this.fetchQueue.length > 0) {
      const next = this.fetchQueue.shift();
      this.activeFetches++;
      withAssetTimeout(Promise.resolve().then(next.taskFn), next.label, next.timeoutMs)
        .then(next.resolve, next.reject)
        .finally(() => {
          this.activeFetches--;
          this._pumpFetchQueue();
        });
    }
  }

  runThrottledLoad(taskFn, label, timeoutMs = 120000, priority = 1) {
    return new Promise((resolve, reject) => {
      // Ascending priority lanes: 0 = P0 (highest, terrain/scanned PBR KTX2), 1 = P1 (default GLBs), 2 = P2 (deferred props)
      const item = { taskFn, label, timeoutMs, priority, resolve, reject };
      if (this.fetchQueue.length === 0 || priority >= this.fetchQueue[this.fetchQueue.length - 1].priority) {
        this.fetchQueue.push(item);
      } else {
        let insertIdx = this.fetchQueue.length;
        for (let i = 0; i < this.fetchQueue.length; i++) {
          if (priority < this.fetchQueue[i].priority) {
            insertIdx = i;
            break;
          }
        }
        this.fetchQueue.splice(insertIdx, 0, item);
      }
      this._pumpFetchQueue();
    });
  }

  _enqueueTextureUpload(textures, onUploaded = null) {
    if (!this.renderer || this._disposed) {
      if (onUploaded) onUploaded();
      return;
    }

    if (!this._contextLost && !this._restoringTextures && !this._isTimeSlicedUploadEnabled()) {
      for (const tex of textures) {
        if (tex && !this._uploadedTextures.has(tex)) {
          this._uploadedTextures.add(tex);
          this.renderer.initTexture(tex);
        }
      }
      if (onUploaded) onUploaded();
      return;
    }

    // Check the mobile upload budget between textures of large GLB material sets.
    // Keep source cleanup on the last item, after every sampler has been initialized.
    const texCount =
      typeof textures?.size === 'number'
        ? textures.size
        : Array.isArray(textures)
          ? textures.length
          : 0;
    if (this.isCoarseMobile && texCount > 1) {
      for (const tex of textures) this._texUploadQueue.push({ textures: [tex], onUploaded: null });
      this._texUploadQueue[this._texUploadQueue.length - 1].onUploaded = onUploaded;
    } else {
      this._texUploadQueue.push({ textures, onUploaded });
    }
    this._scheduleTexUploadPump();
  }

  _scheduleTexUploadPump() {
    if (this._contextLost || this._restoringTextures || this._texUploadScheduled || this._disposed || this._texUploadQueue.length === 0) return;
    this._texUploadScheduled = true;

    const runBatch = () => {
      this._texUploadScheduled = false;
      if (this._texUploadRafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this._texUploadRafId);
        this._texUploadRafId = 0;
      }
      if (this._texUploadFallbackTimer) {
        clearTimeout(this._texUploadFallbackTimer);
        this._texUploadFallbackTimer = 0;
      }
      if (this._disposed || !this.renderer) {
        this._texUploadQueue.length = 0;
        this._resolveTexUploadIdleWaiters();
        return;
      }

      if (this._contextLost || this._restoringTextures) return;
      const tStart = typeof performance !== 'undefined' ? performance.now() : 0;
      // On coarse mobile (iOS Metal / ANGLE), gl.compressedTexImage2D returns in ~0.1ms while
      // queuing large async GPU staging blits. Enforce a strict per-frame upload cap on mobile
      // (1/frame during live gameplay, 2/frame during boot) while keeping Desktop PC unchanged.
      const maxUploadsPerBatch = this.isCoarseMobile ? (this._mobileLivePacing ? 1 : 2) : Infinity;
      let uploadedCount = 0;
      while (this._texUploadQueue.length > 0) {
        const entry = this._texUploadQueue.shift();
        for (const tex of entry.textures) {
          if (tex && !this._uploadedTextures.has(tex)) {
            this._uploadedTextures.add(tex);
            this.renderer.initTexture(tex);
            uploadedCount++;
          }
        }
        if (entry.onUploaded) {
          try {
            entry.onUploaded();
          } catch {
            // Safe cleanup guard
          }
        }
        if (uploadedCount >= maxUploadsPerBatch) {
          break;
        }
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : 0) - tStart;
        if (elapsed >= this._texUploadBudgetMs) {
          break;
        }
      }

      if (this._texUploadQueue.length > 0) {
        this._scheduleTexUploadPump();
      } else {
        this._resolveTexUploadIdleWaiters();
      }
    };

    const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    if (!isHidden && typeof requestAnimationFrame === 'function') {
      this._texUploadRafId = requestAnimationFrame(runBatch);
      // Watchdog fallback ensures background/headless tabs never stall texture uploads.
      // Use 180ms on coarse mobile so a 30-50ms gameplay frame never triggers a mid-frame double batch.
      this._texUploadFallbackTimer = setTimeout(runBatch, this.isCoarseMobile ? 180 : 28);
    } else {
      this._texUploadFallbackTimer = setTimeout(runBatch, 4);
    }
  }

  loadKTX2(url, repeatX = 1, repeatY = 1, isSRGB = true, priority = 0) {
    const cleanUrl = String(url || '').split('?')[0].trim();
    const cacheKey = `${cleanUrl}|${repeatX}|${repeatY}|${isSRGB ? 1 : 0}`;
    if (this.ktx2Cache.has(cacheKey)) return this.ktx2Cache.get(cacheKey);

    let bytesPromise = this._ktx2UrlBytesCache.get(cleanUrl);
    if (!bytesPromise) {
      bytesPromise = this.runThrottledLoad(
        () =>
          new Promise((resolve, reject) => {
            const fileLoader = new THREE.FileLoader(this.ktx2Loader.manager);
            fileLoader.setResponseType('arraybuffer');
            fileLoader.setWithCredentials(this.ktx2Loader.withCredentials);
            fileLoader.load(
              url,
              (buffer) => resolve(new Uint8Array(buffer)),
              undefined,
              (err) => {
                console.error(`[VillageAssetManager] Failed to load KTX2: ${url}`, err);
                reject(err);
              }
            );
          }),
        cleanUrl,
        120000,
        priority
      ).catch((err) => {
        this._ktx2UrlBytesCache.delete(cleanUrl);
        throw err;
      });
      this._ktx2UrlBytesCache.set(cleanUrl, bytesPromise);
    }

    const promise = bytesPromise
      .then((u8) =>
        this._acquireDeduplicatedKtx2(u8, {
          wrapS: THREE.RepeatWrapping,
          wrapT: THREE.RepeatWrapping,
          magFilter: THREE.LinearFilter,
          minFilter: THREE.LinearMipmapLinearFilter,
          isSRGB,
          texName: cleanUrl,
        })
      )
      .then((tex) => {
        // Release the temporary URL download buffer once Master KTX2 has been parsed/transcoded
        this._ktx2UrlBytesCache.delete(cleanUrl);
        tex.repeat.set(repeatX, repeatY);
        return tex;
      })
      .catch((err) => {
        this.ktx2Cache.delete(cacheKey);
        throw err;
      });

    this.ktx2Cache.set(cacheKey, promise);
    return promise;
  }

  _pickMaxTexDim(urlOrName) {
    const s = String(urlOrName || '').toLowerCase();
    // Close inspection uses the same material as the world instance.
    if (s.includes('web_case_')) return 1024;
    if (
      /web_(nai_chuoi|chum_vai|qua_chanh|cu_hanh|khoai_lang|gung_tuoi|qua_le|bat_go|khay_go|bo_am_tra|met_may|canh_cui|nam_ruou|riu_che|binh_tuoi|gau_go|chan_den|binh_dong)/.test(
        s
      )
    ) {
      return 256;
    }
    if (
      s.includes('web_') ||
      /canh_cua_|cum_|bo_cui|chieu_coi|fern|clover|moss|grass|wildflower|nettle|duckweed|water-lily|seagrass|pond-stone|taro|straw|corn|vegetable|juniper|heliconia|bird-of-paradise|elephant-ear/.test(
        s
      )
    ) {
      return 512;
    }
    return 1024;
  }

  async _downscaleImageOffThread(origImg, nw, nh) {
    if (this._isTimeSlicedUploadEnabled() && typeof createImageBitmap === 'function') {
      try {
        return await createImageBitmap(origImg, {
          resizeWidth: nw,
          resizeHeight: nh,
          resizeQuality: 'medium',
        });
      } catch {
        // Fallback for environments that reject resize options on specific image sources
      }
    }
    if (this._sharedCanvas && this._sharedCtx) {
      this._sharedCanvas.width = nw;
      this._sharedCanvas.height = nh;
      this._sharedCtx.clearRect(0, 0, nw, nh);
      this._sharedCtx.drawImage(origImg, 0, 0, nw, nh);
      if (this._isTimeSlicedUploadEnabled() && typeof createImageBitmap === 'function') {
        try {
          const bmp = await createImageBitmap(this._sharedCanvas);
          this._sharedCanvas.width = 1;
          this._sharedCanvas.height = 1;
          return bmp;
        } catch {
          // Fall through to canvas copy
        }
      }
      const copyCanvas = document.createElement('canvas');
      copyCanvas.width = nw;
      copyCanvas.height = nh;
      copyCanvas.getContext('2d')?.drawImage(this._sharedCanvas, 0, 0);
      this._sharedCanvas.width = 1;
      this._sharedCanvas.height = 1;
      return copyCanvas;
    }
    return origImg;
  }

  async _optimizeSceneTextures(rootObj, maxDim = 1024, filterOpts = null) {
    const sourceMap = new Map();
    const compressedTexSet = new Set();
    const texSlots = ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap', 'emissiveMap', 'alphaMap'];
    const includePat = filterOpts?.includeNodePattern || null;
    const hidePat = filterOpts?.hideNodePattern || null;

    rootObj.traverse((obj) => {
      if (!obj.isMesh) return;
      if (obj.visible === false) return;
      if (includePat) {
        const fullNm = `${obj.name || ''} ${obj.parent?.name || ''}`;
        if (!includePat.test(fullNm)) return;
      }
      if (hidePat) {
        if ((obj.name && hidePat.test(obj.name)) || (obj.parent?.name && hidePat.test(obj.parent.name))) {
          return;
        }
      }

      sanitizeMeshNormals(obj.geometry);
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        for (const texKey of texSlots) {
          const t = mat[texKey];
          if (!t) continue;
          t.anisotropy = this.maxAnisotropy;
          if (t.isCompressedTexture) {
            if (!t.source?.userData?.managedKtx2) {
              compressedTexSet.add(t);
            }
          } else if (!t.isDataTexture) {
            t.minFilter = THREE.LinearMipmapLinearFilter;
            t.magFilter = THREE.LinearFilter;
            t.generateMipmaps = true;
            if (t.source && !t.isCanvasTexture) {
              let bucket = sourceMap.get(t.source);
              if (!bucket) {
                bucket = new Set();
                sourceMap.set(t.source, bucket);
              }
              bucket.add(t);
            }
          }
        }
        if (mat.alphaMap || (mat.transparent && mat.opacity >= 0.95)) {
          mat.alphaTest = Math.max(mat.alphaTest || 0, 0.20);
          if (mat.map && !mat.transmission) {
            mat.transparent = false;
            mat.depthWrite = true;
            mat.side = THREE.DoubleSide;
          }
        }
        if (mat.alphaTest > 0) {
          mat.alphaTest = mat.alphaTest < 0.35 ? 0.20 : 0.50;
        }
        mat.envMapIntensity = 1.0;
        mat.needsUpdate = true;
      }
    });

    if (compressedTexSet.size > 0) {
      this._enqueueTextureUpload(compressedTexSet);
    }

    if (!this.renderer || sourceMap.size === 0) return;

    for (const [source, texSet] of sourceMap.entries()) {
      if (!source || !source.data || source.userData?.gpuOptimized) continue;
      const origImg = source.data;
      const isBitmap = typeof ImageBitmap !== 'undefined' && origImg instanceof ImageBitmap;
      const isHtmlImg = typeof HTMLImageElement !== 'undefined' && origImg instanceof HTMLImageElement;
      if (!isBitmap && !isHtmlImg) continue;

      const origW = origImg.naturalWidth || origImg.width || 0;
      const origH = origImg.naturalHeight || origImg.height || 0;
      if (origW <= 0 || origH <= 0) continue;

      source.userData = source.userData || {};
      source.userData.gpuOptimized = true;

      let nw = origW;
      let nh = origH;
      let activeData = origImg;
      const maxOrig = Math.max(origW, origH);
      if (maxOrig > maxDim) {
        const scale = maxDim / maxOrig;
        nw = Math.max(4, Math.round(origW * scale));
        nh = Math.max(4, Math.round(origH * scale));
        activeData = await this._downscaleImageOffThread(origImg, nw, nh);
        source.data = activeData;
        source.needsUpdate = true;

        if (activeData !== origImg) {
          if (isBitmap && typeof origImg.close === 'function') {
            try {
              origImg.close();
            } catch {
              // Ignore already-closed ImageBitmap
            }
          } else if (isHtmlImg) {
            origImg.src = '';
          }
        }
      }

      for (const tex of texSet) {
        tex.needsUpdate = true;
      }

      this._enqueueTextureUpload(texSet, this.retainTextureSources ? null : () => {
        if (source.userData?.cpuReleased) return;
        source.userData.cpuReleased = true;
        if (typeof ImageBitmap !== 'undefined' && activeData instanceof ImageBitmap) {
          try {
            activeData.close();
          } catch {
            // Ignore already-closed ImageBitmap
          }
        } else if (typeof HTMLImageElement !== 'undefined' && activeData instanceof HTMLImageElement) {
          activeData.src = '';
        } else if (typeof HTMLCanvasElement !== 'undefined' && activeData instanceof HTMLCanvasElement) {
          activeData.width = 1;
          activeData.height = 1;
        }
        source.data = { width: nw, height: nh };
      });
    }
  }

  _releaseGltfParser(gltf) {
    if (!gltf) return gltf;
    try {
      gltf.parser?.cache?.removeAll?.();
    } catch {}
    gltf.parser = null;
    gltf.scenes = null;
    gltf.asset = null;
    return gltf;
  }

  loadCustomModel(url, opts = {}) {
    const { cacheKey, fetchUrl } = this._resolveModelTarget(url);
    if (this.gltfCache.has(cacheKey)) return this.gltfCache.get(cacheKey);

    const maxDim = this._pickMaxTexDim(cacheKey);
    const priority = opts?.priority ?? 1;
    const guarded = this.runThrottledLoad(
      () =>
        new Promise((resolve, reject) => {
          this.gltfLoader.load(
            fetchUrl,
            (gltf) => {
              gltf.scene.updateMatrixWorld(true);
              this._optimizeSceneTextures(gltf.scene, maxDim, opts).then(
                () => resolve(this._releaseGltfParser(gltf)),
                () => resolve(this._releaseGltfParser(gltf))
              );
            },
            undefined,
            (err) => {
              console.error(`[VillageAssetManager] Failed to load custom GLB: ${fetchUrl}`, err);
              reject(err);
            }
          );
        }),
      cacheKey,
      120000,
      priority
    ).catch((err) => {
      this.gltfCache.delete(cacheKey);
      throw err;
    });
    this.gltfCache.set(cacheKey, guarded);
    return guarded;
  }

  loadGLTF(fileName, opts = {}) {
    const { cacheKey, fetchUrl } = this._resolveModelTarget(fileName);
    if (this.gltfCache.has(cacheKey)) return this.gltfCache.get(cacheKey);

    const maxDim = this._pickMaxTexDim(cacheKey);
    const priority = opts?.priority ?? 1;
    const guarded = this.runThrottledLoad(
      () =>
        new Promise((resolve, reject) => {
          this.gltfLoader.load(
            fetchUrl,
            (gltf) => {
              gltf.scene.updateMatrixWorld(true);
              this._optimizeSceneTextures(gltf.scene, maxDim, opts).then(
                () => resolve(this._releaseGltfParser(gltf)),
                () => resolve(this._releaseGltfParser(gltf))
              );
            },
            undefined,
            (err) => {
              console.error(`[VillageAssetManager] Failed to load GLB: ${fetchUrl}`, err);
              reject(err);
            }
          );
        }),
      cacheKey,
      120000,
      priority
    ).catch((err) => {
      this.gltfCache.delete(cacheKey);
      throw err;
    });
    this.gltfCache.set(cacheKey, guarded);
    return guarded;
  }

  /**
   * Clones a static GLTF scene, optionally filters/hides unwanted nodes (e.g. Western apples/roofs),
   * scales it to an exact target height in meters (if specified), and shifts its lowest point flush to y = 0.
   */
  async createGroundedClone(fileName, { targetHeight = null, hideNodePattern = null, includeNodePattern = null, priority = 1 } = {}) {
    const gltf = await this.loadGLTF(fileName, { priority });
    const clone = gltf.scene.clone(true);

    if (includeNodePattern) {
      clone.traverse((node) => {
        if (node.isMesh) {
          const nm = `${node.name || ''} ${node.parent?.name || ''}`;
          if (!includeNodePattern.test(nm)) {
            node.visible = false;
          }
        }
      });
    }

    if (hideNodePattern) {
      clone.traverse((node) => {
        if (node.name && hideNodePattern.test(node.name)) {
          node.visible = false;
        }
      });
    }

    let box;
    if (!includeNodePattern && !hideNodePattern) {
      gltf.userData = gltf.userData || {};
      if (!gltf.userData.unfilteredBox3) {
        gltf.scene.updateMatrixWorld(true);
        const cachedBox = new THREE.Box3();
        gltf.scene.traverse((child) => {
          if (child.isMesh && child.visible) {
            cachedBox.expandByObject(child);
          }
        });
        gltf.userData.unfilteredBox3 = cachedBox;
      }
      box = gltf.userData.unfilteredBox3;
    } else {
      clone.updateMatrixWorld(true);
      box = new THREE.Box3();
      clone.traverse((child) => {
        if (child.isMesh && child.visible) {
          box.expandByObject(child);
        }
      });
    }

    const wrapper = new THREE.Group();
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = targetHeight && size.y > 0.001 ? targetHeight / size.y : 1.0;
      clone.scale.multiplyScalar(scale);
      clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
      clone.updateMatrix();

      // Small decorative tabletop/ground props (<0.82m) receive shadows & use Contact AO decals instead of expensive 4K shadow-map projection
      if (size.y * scale < 0.82) {
        clone.traverse((child) => {
          if (child.isMesh) child.castShadow = false;
        });
      }
    }

    wrapper.add(clone);
    return wrapper;
  }

  /**
   * Clones a rigged/skinned animated GLTF (`pig-v1-lod0.glb`, `npc_ba_kien_rigged.glb`, `npc_thi_no_rigged.glb`)
   * preserving bones & returning its clips and look-at bone references, while caching `restPoseBox3` per prototype.
   */
  async createAnimatedClone(fileName, { targetHeight = null, priority = 1 } = {}) {
    const gltf = await this.loadGLTF(fileName, { priority });
    gltf.userData = gltf.userData || {};
    if (!gltf.userData.restPoseBox3) {
      gltf.scene.updateMatrixWorld(true);
      gltf.userData.restPoseBox3 = new THREE.Box3().setFromObject(gltf.scene);
    }

    const skinnedClone = SkeletonUtils.clone(gltf.scene);
    skinnedClone.updateMatrixWorld(true);

    const bones = {
      hips: null,
      spine: null,
      chest: null,
      neck: null,
      head: null,
      shoulderL: null,
      upperArmL: null,
      foreArmL: null,
      handL: null,
      shoulderR: null,
      upperArmR: null,
      foreArmR: null,
      handR: null,
      thighL: null,
      shinL: null,
      footL: null,
      thighR: null,
      shinR: null,
      footR: null,
    };
    let neckBone = null;
    let headBone = null;
    let rightHandBone = null;
    let leftHandBone = null;
    skinnedClone.traverse((child) => {
      if (child.isBone) {
        const bName = child.name || '';
        if (!bones.hips && /^hips$/i.test(bName)) bones.hips = child;
        else if (!bones.spine && /^spine$/i.test(bName)) bones.spine = child;
        else if (!bones.chest && /^chest$/i.test(bName)) bones.chest = child;
        else if (!bones.neck && /^neck$/i.test(bName)) {
          bones.neck = child;
          neckBone = child;
        } else if (!bones.head && /^head$/i.test(bName)) {
          bones.head = child;
          headBone = child;
        } else if (!bones.shoulderL && /^shoulder[._]?l$/i.test(bName)) bones.shoulderL = child;
        else if (!bones.upperArmL && /^upperarm[._]?l$/i.test(bName)) bones.upperArmL = child;
        else if (!bones.foreArmL && /^forearm[._]?l$/i.test(bName)) bones.foreArmL = child;
        else if (!bones.handL && /^hand[._]?l$/i.test(bName)) {
          bones.handL = child;
          leftHandBone = child;
        } else if (!bones.shoulderR && /^shoulder[._]?r$/i.test(bName)) bones.shoulderR = child;
        else if (!bones.upperArmR && /^upperarm[._]?r$/i.test(bName)) bones.upperArmR = child;
        else if (!bones.foreArmR && /^forearm[._]?r$/i.test(bName)) bones.foreArmR = child;
        else if (!bones.handR && /^hand[._]?r$/i.test(bName)) {
          bones.handR = child;
          rightHandBone = child;
        } else if (!bones.thighL && /^thigh[._]?l$/i.test(bName)) bones.thighL = child;
        else if (!bones.shinL && /^shin[._]?l$/i.test(bName)) bones.shinL = child;
        else if (!bones.footL && /^foot[._]?l$/i.test(bName)) bones.footL = child;
        else if (!bones.thighR && /^thigh[._]?r$/i.test(bName)) bones.thighR = child;
        else if (!bones.shinR && /^shin[._]?r$/i.test(bName)) bones.shinR = child;
        else if (!bones.footR && /^foot[._]?r$/i.test(bName)) bones.footR = child;
      }
      if (child.isSkinnedMesh && child.geometry) {
        if (child.skeleton) {
          child.skeleton.update();
        }
        child.castShadow = true;
        child.receiveShadow = true;

        // Inject Pre-Integrated Subsurface Skin-Wrap for human NPCs OR Anisotropic Velvet Micro-Fur Sheen for photorealistic dogs!
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of mats) {
          if (!mat || !mat.isMeshStandardMaterial) continue;
          const matName = String(mat.name || '');
          if (/Photoreal_Eyes/i.test(matName)) {
            if (!mat.userData?.eyeMatPatched) {
              mat.userData = mat.userData || {};
              mat.userData.eyeMatPatched = true;
              mat.roughness = 0.05;
              mat.metalness = 0.0;
              mat.envMapIntensity = 1.25;
              mat.needsUpdate = true;
            }
            continue;
          }
          if (/ChaiStingDauDo/i.test(matName)) {
            if (!mat.userData?.bottleMatPatched) {
              mat.userData = mat.userData || {};
              mat.userData.bottleMatPatched = true;
              mat.metalness = 0.0;
              mat.envMapIntensity = 1.15;
              mat.needsUpdate = true;
            }
            continue;
          }
          if (/PhotorealFur/i.test(matName)) {
            if (!mat.userData?.furVelvetPatched) {
              mat.userData = mat.userData || {};
              mat.userData.furVelvetPatched = true;
              mat.metalness = 0.0;
              mat.envMapIntensity = 0.26;
              if (mat.normalScale) mat.normalScale.set(1.38, 1.38);
              const prevCompile = mat.onBeforeCompile;
              const prevKey = mat.customProgramCacheKey;
              mat.onBeforeCompile = function (shader, renderer) {
                if (prevCompile) prevCompile.call(this, shader, renderer);
                shader.fragmentShader = shader.fragmentShader.replace(
                  '#include <opaque_fragment>',
                  /* glsl */ `
                  vec3 furViewDir = normalize( vViewPosition );
                  float furNdotV = clamp( abs( dot( normal, furViewDir ) ), 0.0, 1.0 );
                  float furGraze = pow( 1.0 - furNdotV, 3.1 );
                  float hairLuma = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
                  float dryCoatMask = smoothstep( 0.04, 0.14, hairLuma );
                  vec3 velvetFuzz = ( diffuseColor.rgb * 0.72 + vec3( 0.14, 0.135, 0.125 ) ) * furGraze * dryCoatMask;
                  float lightEnergy = clamp( length( outgoingLight ) * 0.95 + 0.08, 0.06, 0.62 );
                  outgoingLight = outgoingLight * ( 0.94 + 0.10 * ( 1.0 - furNdotV ) * dryCoatMask ) + velvetFuzz * lightEnergy * 0.42;
                  #include <opaque_fragment>
                  `
                );
              };
              mat.customProgramCacheKey = function () {
                return `${prevKey ? prevKey.call(this) : 'fur_std'}_canine_velvet_v4`;
              };
              mat.needsUpdate = true;
            }
            continue;
          }
          if (!mat.userData?.charSssPatched) {
            mat.userData = mat.userData || {};
            mat.userData.charSssPatched = true;
            const prevCompile = mat.onBeforeCompile;
            const prevKey = mat.customProgramCacheKey;
            mat.onBeforeCompile = function (shader, renderer) {
              if (prevCompile) prevCompile.call(this, shader, renderer);
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <opaque_fragment>',
                /* glsl */ `
                vec3 charViewDir = normalize( vViewPosition );
                float charNdotV = clamp( dot( normal, charViewDir ), 0.0, 1.0 );
                float rimOne = max( 0.0, 1.0 - charNdotV );
                float rimSq = rimOne * rimOne;
                float lunarRim = rimSq * rimSq * smoothstep( -0.25, 0.55, normal.y );
                float skinMask = clamp( ( diffuseColor.r - diffuseColor.b ) * 2.5, 0.0, 1.0 );
                vec3 sssWarmth = diffuseColor.rgb * vec3( 0.24, 0.078, 0.036 ) * skinMask * ( 1.0 - charNdotV * 0.55 );
                outgoingLight += sssWarmth * clamp( length( outgoingLight ) * 0.85, 0.015, 0.42 ) + vec3( 0.052, 0.078, 0.115 ) * lunarRim;
                #include <opaque_fragment>
                `
              );
            };
            mat.customProgramCacheKey = function () {
              return `${prevKey ? prevKey.call(this) : 'char_std'}_sss_rim_v1`;
            };
            mat.needsUpdate = true;
          }
        }
        if (!child.geometry.boundingSphere) {
          child.geometry.computeBoundingSphere();
        }
        if (child.geometry.boundingSphere && !child.geometry.userData?.paddedSkinnedSphere) {
          child.geometry.boundingSphere = child.geometry.boundingSphere.clone();
          child.geometry.boundingSphere.radius *= 1.35;
          child.geometry.userData = child.geometry.userData || {};
          child.geometry.userData.paddedSkinnedSphere = true;
        }
      }
    });

    const box = gltf.userData.restPoseBox3;
    const wrapper = new THREE.Group();
    if (!box.isEmpty()) {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const scale = targetHeight && size.y > 0.001 ? targetHeight / size.y : 1.0;
      skinnedClone.scale.multiplyScalar(scale);
      skinnedClone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    }
    wrapper.add(skinnedClone);
    wrapper.userData.rigBones = bones;
    return {
      wrapper,
      animations: gltf.animations || [],
      root: skinnedClone,
      bones,
      neckBone,
      headBone,
      rightHandBone,
      leftHandBone,
    };
  }

  /**
   * Extracts all visible sub-meshes of a GLB (baking each sub-mesh's internal dequantization/local transform)
   * and builds one `InstancedMesh` per primitive so hundreds of placements draw at native GPU speed!
   */
  async createInstancedGroup(
    fileName,
    transforms,
    {
      targetHeight = null,
      hideNodePattern = null,
      includeNodePattern = null,
      castShadow = true,
      receiveShadow = true,
      windHook = null,
      chunkSize = 48.0,
      maxVisibleDist = Infinity,
      shadowMaxDist = 54.0,
      priority = 1,
    } = {}
  ) {
    if (!transforms || transforms.length === 0) return new THREE.Group();
    const gltf = await this.loadGLTF(fileName, { priority });
    gltf.scene.updateMatrixWorld(true);

    // Compute overall visible bounding box in gltf.scene space
    const rootInverse = new THREE.Matrix4().copy(gltf.scene.matrixWorld).invert();
    const subParts = [];
    const totalBox = new THREE.Box3();

    gltf.scene.traverse((child) => {
      if (!child.isMesh) return;
      if (includeNodePattern) {
        const fullNm = `${child.name || ''} ${child.parent?.name || ''}`;
        if (!includeNodePattern.test(fullNm)) return;
      }
      if (hideNodePattern && child.name && hideNodePattern.test(child.name)) return;
      if (
        hideNodePattern &&
        child.parent &&
        child.parent.name &&
        hideNodePattern.test(child.parent.name)
      ) {
        return;
      }

      const relMat = new THREE.Matrix4().multiplyMatrices(rootInverse, child.matrixWorld);
      if (!child.geometry.boundingBox) {
        child.geometry.computeBoundingBox();
      }
      const geoBox = child.geometry.boundingBox.clone();
      geoBox.applyMatrix4(relMat);
      totalBox.union(geoBox);

      let mat = child.material;
      if (windHook && mat) {
        let cached = this.windMatCache.get(mat);
        if (!cached) {
          cached = mat.clone();
          windHook(cached, child.geometry);
          this.windMatCache.set(mat, cached);
        }
        mat = cached;
      }

      subParts.push({ geometry: child.geometry, material: mat, relMat });
    });

    if (subParts.length === 0 || totalBox.isEmpty()) return new THREE.Group();

    return this.buildInstancedSectorBundle(fileName, subParts, totalBox, transforms, {
      targetHeight,
      castShadow,
      receiveShadow,
      chunkSize,
      maxVisibleDist,
      shadowMaxDist,
    });
  }

  buildInstancedSectorBundle(
    fileName,
    subParts,
    totalBox,
    transforms,
    {
      targetHeight = null,
      castShadow = true,
      receiveShadow = true,
      chunkSize = 48.0,
      maxVisibleDist = Infinity,
      shadowMaxDist = 38.0,
    } = {}
  ) {
    if (!transforms || transforms.length === 0 || !subParts || subParts.length === 0) {
      return new THREE.Group();
    }
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    totalBox.getSize(size);
    totalBox.getCenter(center);

    const normScale = targetHeight && size.y > 0.001 ? targetHeight / size.y : 1.0;
    const effectiveHeight = size.y * normScale;
    const effectiveCastShadow = castShadow && effectiveHeight >= 1.05;

    const normOffset = new THREE.Matrix4().makeTranslation(
      -center.x * normScale,
      -totalBox.min.y * normScale,
      -center.z * normScale
    );
    const normScaleMat = new THREE.Matrix4().makeScale(normScale, normScale, normScale);
    const normBase = new THREE.Matrix4().multiplyMatrices(normOffset, normScaleMat);

    const group = new THREE.Group();
    const instMat = new THREE.Matrix4();
    const finalMat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const euler = new THREE.Euler();

    const useSectorChunks =
      transforms.length >= 2 &&
      chunkSize > 0 &&
      Math.hypot(transforms[0].x, transforms[0].z) < 260;

    const sectorMap = new Map();
    if (useSectorChunks) {
      for (let i = 0; i < transforms.length; i++) {
        const t = transforms[i];
        const kx = Math.floor(t.x / chunkSize);
        const kz = Math.floor(t.z / chunkSize);
        const key = `${kx}|${kz}`;
        let bucket = sectorMap.get(key);
        if (!bucket) {
          bucket = [];
          sectorMap.set(key, bucket);
        }
        bucket.push(i);
      }
    } else {
      sectorMap.set('all', transforms.map((_, idx) => idx));
    }

    const instancedParts = [];
    const sectors = [];
    const indexLocator = new Array(transforms.length);
    const padR = Math.min(4.2, Math.max(1.2, effectiveHeight * 0.55));

    for (const globalIndices of sectorMap.values()) {
      let sumX = 0;
      let sumY = 0;
      let sumZ = 0;
      let maxTopY = -Infinity;
      for (let k = 0; k < globalIndices.length; k++) {
        const t = transforms[globalIndices[k]];
        const ty = t.y || 0;
        sumX += t.x;
        sumY += ty;
        sumZ += t.z;
        const instScaleY = (t.scale ?? 1.0) * (t.sy ?? 1.0);
        const topY = ty + effectiveHeight * instScaleY;
        if (topY > maxTopY) maxTopY = topY;
      }
      const cx = sumX / globalIndices.length;
      const cy = sumY / globalIndices.length;
      const cz = sumZ / globalIndices.length;
      let maxR = padR;
      for (let k = 0; k < globalIndices.length; k++) {
        const t = transforms[globalIndices[k]];
        const d = Math.hypot(t.x - cx, t.z - cz);
        if (d + padR > maxR) maxR = d + padR;
      }

      const sectorMeshes = [];
      const hasColors = globalIndices.some((gi) => transforms[gi]?.color !== undefined);
      const tmpInstCol = hasColors ? new THREE.Color() : null;
      for (const part of subParts) {
        const partLocal = new THREE.Matrix4().multiplyMatrices(normBase, part.relMat);
        const instMesh = new THREE.InstancedMesh(part.geometry, part.material, globalIndices.length);
        instMesh.castShadow = effectiveCastShadow;
        instMesh.receiveShadow = receiveShadow;
        instMesh.userData.globalIndices = globalIndices;

        group.add(instMesh);
        const entry = { instMesh, partLocal };
        instancedParts.push(entry);
        sectorMeshes.push(entry);
      }

      // All submeshes share the transform of this instance. Compose it once.
      for (let localIdx = 0; localIdx < globalIndices.length; localIdx++) {
        const t = transforms[globalIndices[localIdx]];
        pos.set(t.x, t.y, t.z);
        euler.set(t.rx || 0, t.ry || 0, t.rz || 0);
        quat.setFromEuler(euler);
        const s = t.scale ?? 1.0;
        scl.set(s * (t.sx ?? 1), s * (t.sy ?? 1), s * (t.sz ?? 1));
        instMat.compose(pos, quat, scl);
        if (tmpInstCol) tmpInstCol.set(t.color !== undefined ? t.color : 0xffffff);
        for (const { instMesh, partLocal } of sectorMeshes) {
          finalMat.multiplyMatrices(instMat, partLocal);
          instMesh.setMatrixAt(localIdx, finalMat);
          if (tmpInstCol) instMesh.setColorAt(localIdx, tmpInstCol);
        }
      }
      for (const { instMesh } of sectorMeshes) {
        instMesh.instanceMatrix.needsUpdate = true;
        if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
        instMesh.computeBoundingSphere();
        instMesh.matrixAutoUpdate = false;
        instMesh.updateMatrix();
      }

      const sectorObj = {
        cx,
        cy,
        cz,
        maxTopY: Number.isFinite(maxTopY) ? maxTopY : effectiveHeight,
        radius: maxR,
        globalIndices,
        meshes: sectorMeshes,
        baseCastShadow: effectiveCastShadow,
      };
      sectors.push(sectorObj);
      for (let localIdx = 0; localIdx < globalIndices.length; localIdx++) {
        indexLocator[globalIndices[localIdx]] = { sector: sectorObj, localIdx };
      }
    }

    const isAlwaysAerialVisible =
      /paddy|rice|mountain/i.test(String(fileName || '')) || effectiveHeight >= 4.4;
    const isSubHorizonUnit = !isAlwaysAerialVisible && effectiveHeight <= 3.6;

    const bundle = {
      fileName,
      unitSize: new THREE.Vector3(size.x * normScale, size.y * normScale, size.z * normScale),
      transforms: transforms.map((t) => ({ ...t })),
      instancedParts,
      sectors,
      maxVisibleDist,
      shadowMaxDist,
      updateDistanceLOD(camX, camZ, camY = 1.65, camDirX = 0, camDirZ = 0) {
        if (camY > 500.0) {
          // Startup shader pre-warm (camY = 999): force 100% visibility so pre-warm links every instanced program
          for (let s = 0; s < this.sectors.length; s++) {
            const sec = this.sectors[s];
            for (let m = 0; m < sec.meshes.length; m++) {
              const im = sec.meshes[m].instMesh;
              if (!im.visible) im.visible = true;
              if (im.castShadow !== sec.baseCastShadow) im.castShadow = sec.baseCastShadow;
            }
          }
          return;
        }

        const isAerialOrSaban = camY > 14.0;
        if (isAerialOrSaban) {
          const use3DCull = !isAlwaysAerialVisible && this.maxVisibleDist < 60.0;
          const aerialMax3D = use3DCull ? Math.max(50.0, this.maxVisibleDist * 2.2) : Infinity;
          for (let s = 0; s < this.sectors.length; s++) {
            const sec = this.sectors[s];
            const dx = camX - sec.cx;
            const dz = camZ - sec.cz;
            let vis;
            let shd;
            if (use3DCull) {
              const dy = camY - sec.cy;
              const dist3D = Math.hypot(dx, dy, dz) - sec.radius;
              vis = dist3D <= aerialMax3D;
              shd = false;
            } else {
              vis = true;
              const dist2D = Math.hypot(dx, dz) - sec.radius;
              shd = sec.baseCastShadow && effectiveHeight >= 3.2 && dist2D <= 125.0;
            }
            for (let m = 0; m < sec.meshes.length; m++) {
              const im = sec.meshes[m].instMesh;
              if (im.visible !== vis) im.visible = vis;
              if (im.castShadow !== shd) im.castShadow = shd;
            }
          }
          return;
        }

        const useHorizonCull = camY <= 9.5 && PERF_LOD_CONFIG?.horizonSafe25mCull !== false;
        const hasCamDir = useHorizonCull && camDirX * camDirX + camDirZ * camDirZ > 0.5;
        const baseMaxVis = this.maxVisibleDist;
        const subHorizonVis = Math.min(baseMaxVis, 25.0);
        const effShdDist = this.shadowMaxDist;

        for (let s = 0; s < this.sectors.length; s++) {
          const sec = this.sectors[s];
          const toX = sec.cx - camX;
          const toZ = sec.cz - camZ;
          const dist = Math.hypot(toX, toZ) - sec.radius;
          const secMaxVis =
            useHorizonCull && isSubHorizonUnit && sec.maxTopY <= 3.6 ? subHorizonVis : baseMaxVis;
          let vis = dist <= secMaxVis;
          if (vis && hasCamDir && dist > 15.5) {
            if (toX * camDirX + toZ * camDirZ < -(sec.radius + 3.0)) {
              vis = false;
            }
          }
          const shd = vis && sec.baseCastShadow && dist <= effShdDist;
          for (let m = 0; m < sec.meshes.length; m++) {
            const im = sec.meshes[m].instMesh;
            if (im.visible !== vis) im.visible = vis;
            if (im.castShadow !== shd) im.castShadow = shd;
          }
        }
      },
      updateInstance(index, x, y, z, ry, scale, deleted = false) {
        const t = this.transforms[index];
        const loc = indexLocator[index];
        if (!t || !loc) return;
        t.x = x;
        t.y = y;
        t.z = z;
        t.ry = ry;
        t.scale = scale;
        t.deleted = deleted;

        // A distant sentinel expands the entire sector's culling sphere.
        // Collapse deleted geometry inside its sector, retaining the slot for undo.
        if (deleted) pos.set(loc.sector.cx, loc.sector.cy, loc.sector.cz);
        else pos.set(x, y, z);
        euler.set(t.rx || 0, ry || 0, t.rz || 0);
        quat.setFromEuler(euler);
        const effScale = deleted ? 0 : (scale ?? 1.0);
        scl.set(effScale * (t.sx ?? 1), effScale * (t.sy ?? 1), effScale * (t.sz ?? 1));
        instMat.compose(pos, quat, scl);

        for (const { instMesh, partLocal } of loc.sector.meshes) {
          finalMat.multiplyMatrices(instMat, partLocal);
          instMesh.setMatrixAt(loc.localIdx, finalMat);
          instMesh.instanceMatrix.needsUpdate = true;
          instMesh.computeBoundingSphere();
        }
      },
    };
    group.userData.instancedBundle = bundle;
    for (const { instMesh } of instancedParts) {
      instMesh.userData.instancedBundle = bundle;
    }

    return group;
  }

  dispose() {
    this._disposed = true;
    this._texUploadQueue.length = 0;
    this._resolveTexUploadIdleWaiters();
    if (this._texUploadRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._texUploadRafId);
      this._texUploadRafId = 0;
    }
    if (this._texUploadFallbackTimer) {
      clearTimeout(this._texUploadFallbackTimer);
      this._texUploadFallbackTimer = 0;
    }
    if (this._sharedCanvas) {
      this._sharedCanvas.width = 1;
      this._sharedCanvas.height = 1;
    }
    if (
      this.renderer?.domElement &&
      this._onContextLost &&
      typeof this.renderer.domElement.removeEventListener === 'function'
    ) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this._onContextLost, false);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this._onContextRestored, false);
    }
    this.gltfCache.clear();
    this.ktx2Cache.clear();
    this._ktx2UrlBytesCache.clear();
    this._ktx2MasterCache.clear();
    this.recoveryTextures.clear();
    this.ktx2Loader.dispose();
  }
}
