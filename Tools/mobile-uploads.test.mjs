import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../wwwroot/lib/three/', import.meta.url);
const hooks = registerHooks({ resolve(id, context, next) {
  if (id === 'three') id = new URL('three.module.min.js', three).href;
  else if (id.startsWith('three/addons/')) id = new URL(id.slice(6), three).href;
  return next(id, context);
}});
const { VillageAssetManager } = await import('../wwwroot/js/infrastructure/assetLoader.js');
const { KTX2Loader } = await import('../wwwroot/lib/three/addons/loaders/KTX2Loader.js');
hooks.deregister();

test('KTX2 BasisWorker avoids ASTC/ETC2 on NPOT and uses ETC2_EAC for POT alpha UASTC on mobile while keeping Desktop BC7 untouched', () => {
  const workerSrc = KTX2Loader.BasisWorker.toString();
  const body = workerSrc.slice(workerSrc.indexOf('{') + 1, workerSrc.lastIndexOf('}'));
  const makePicker = (cfg) => {
    const fn = new Function(
      '_EngineFormat',
      '_EngineType',
      '_TranscoderFormat',
      '_BasisFormat',
      'self',
      `${body}\nconfig = arguments[5];\nreturn getTranscoderFormat;`
    );
    return fn(
      KTX2Loader.EngineFormat,
      KTX2Loader.EngineType,
      KTX2Loader.TranscoderFormat,
      KTX2Loader.BasisFormat,
      { addEventListener() {} },
      cfg
    );
  };

  // iPhone 14 Pro Max (iOS WebKit Metal) & modern Android WebGL2 profile
  const pickMobile = makePicker({
    astcSupported: true,
    etc2Supported: true,
    etc1Supported: false,
    bptcSupported: false,
    dxtSupported: false,
    pvrtcSupported: false,
  });

  // 1. 768x768 NPOT UASTC custom Vietnamese tree leaves -> uncompressed RGBA32 (zero ASTC/Metal NPOT mip-tail magenta blocks)
  const npotLeaf = pickMobile(KTX2Loader.BasisFormat.UASTC, 768, 768, true);
  assert.equal(npotLeaf.transcoderFormat, KTX2Loader.TranscoderFormat.RGBA32);
  assert.equal(npotLeaf.engineFormat, KTX2Loader.EngineFormat.RGBAFormat);

  // 2. 512x508 NPOT UASTC opaque -> uncompressed RGBA32
  const npotOpaque = pickMobile(KTX2Loader.BasisFormat.UASTC, 512, 508, false);
  assert.equal(npotOpaque.transcoderFormat, KTX2Loader.TranscoderFormat.RGBA32);

  // 3. 1024x1024 POT UASTC alpha foliage -> 8bpp ETC2_EAC (zero ASTC void-extent magenta blocks, identical VRAM)
  const potAlphaLeaf = pickMobile(KTX2Loader.BasisFormat.UASTC, 1024, 1024, true);
  assert.equal(potAlphaLeaf.transcoderFormat, KTX2Loader.TranscoderFormat.ETC2);
  assert.equal(potAlphaLeaf.engineFormat, KTX2Loader.EngineFormat.RGBA_ETC2_EAC_Format);

  // 4. 1024x1024 POT UASTC opaque PBR / normal maps -> native ASTC_4x4
  const potOpaquePbr = pickMobile(KTX2Loader.BasisFormat.UASTC, 1024, 1024, false);
  assert.equal(potOpaquePbr.transcoderFormat, KTX2Loader.TranscoderFormat.ASTC_4x4);
  assert.equal(potOpaquePbr.engineFormat, KTX2Loader.EngineFormat.RGBA_ASTC_4x4_Format);

  // Desktop PC profile -> 100% unchanged BC7_M5 for both NPOT and POT
  const pickDesktop = makePicker({
    astcSupported: false,
    etc2Supported: false,
    etc1Supported: false,
    bptcSupported: true,
    dxtSupported: true,
    pvrtcSupported: false,
  });
  assert.equal(
    pickDesktop(KTX2Loader.BasisFormat.UASTC, 768, 768, true).transcoderFormat,
    KTX2Loader.TranscoderFormat.BC7_M5
  );
  assert.equal(
    pickDesktop(KTX2Loader.BasisFormat.UASTC, 1024, 1024, true).transcoderFormat,
    KTX2Loader.TranscoderFormat.BC7_M5
  );
});

test('two context restores reuse original bytes and upload the mobile mip range', async () => {
  const loader = Object.create(VillageAssetManager.prototype);
  const texture = {version: 1, source: {version: 1}, format: 1, mipmaps: [{width: 2, data: null}, {width: 1, data: null}]};
  const bytes = new Uint8Array([42]).buffer;
  let uploads = 0;
  Object.assign(loader, {
    recoveryTextures: new Map([[texture, bytes]]), contextGeneration: 1,
    _uploadedTextures: new WeakSet(),
    ktx2Loader: {async _createTexture(copy) {
      assert.notEqual(copy, bytes);
      assert.equal(new Uint8Array(copy)[0], 42);
      return {format: 1, mipmaps: [4, 2, 1].map(width => ({width, data: width}))};
    }},
    renderer: {initTexture(t) {
      assert.equal(t, texture);
      assert.equal(t.version, uploads + 2);
      assert.equal(t.source.version, uploads + 2);
      assert.deepEqual(t.mipmaps.map(m => m.data), [2, 1]);
      uploads++;
    }},
  });
  for (let i = 1; i <= 2; i++) {
    await loader.restoreMobileTextures();
    assert.equal(uploads, i);
    assert.deepEqual(texture.mipmaps.map(m => m.data), [null, null]);
    loader.contextGeneration++;
  }
  const pending = loader.restoreMobileTextures();
  loader.contextGeneration++;
  await pending;
  assert.equal(uploads, 2);
});

test('queued clones wait until the restored master has valid mip data', async () => {
  const loader = Object.create(VillageAssetManager.prototype);
  const order = [];
  Object.assign(loader, {
    _restoringTextures: true, _texUploadQueue: [], _uploadedTextures: new WeakSet(),
    _isTimeSlicedUploadEnabled: () => false, recoveryTextures: new Map(),
    renderer: {initTexture() { order.push('early upload'); }},
  });
  loader._enqueueTextureUpload([{}]);
  assert.equal(loader._texUploadQueue.length, 1);
  assert.equal(loader._texUploadScheduled, undefined);
  loader._scheduleTexUploadPump = () => order.push('resume');
  await loader.restoreMobileTextures();
  assert.deepEqual(order, ['resume']);
  assert.equal(loader._restoringTextures, false);
});

for (const mobile of [true, false]) {
  test(`texture upload order, budget and shared-source cleanup on ${mobile ? 'touch' : 'desktop'}`, t => {
    const events = [], frames = [];
    const loader = Object.create(VillageAssetManager.prototype);
    Object.assign(loader, {
      isCoarseMobile: mobile, _isTimeSlicedUploadEnabled: () => true,
      _texUploadQueue: [], _uploadedTextures: new WeakSet(), _texUploadBudgetMs: 0,
      renderer: { initTexture: tex => events.push(tex.id) },
    });
    const a = { id: 1 }, b = { id: 2 };
    t.mock.method(globalThis, 'setTimeout', fn => frames.push(fn));
    loader._enqueueTextureUpload(new Set([a, b]), () => events.push('released'));
    loader._enqueueTextureUpload([b], () => events.push('cached'));
    frames.shift()();
    assert.deepEqual(events, mobile ? [1] : [1, 2, 'released']);
    while (frames.length) frames.shift()();
    assert.deepEqual(events, [1, 2, 'released', 'cached']);
  });
}
