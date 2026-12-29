import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist-cf');

const UNUSED_LEGACY_GLBS = new Set([
  'babanrong.glb',
  'trecon(nam).glb',
  'laohac.glb',
  'thi no.glb',
  'onganxin.glb',
  'bakien.glb',
]);

const WWW = path.join(ROOT, 'wwwroot');
const layoutSrc = path.join(ROOT, 'Data', 'village-layout.json');
const vendor = path.join(WWW, 'lib', 'three', 'addons', 'libs');
// Only omit these exact runtimes. Keep license files, documentation and other decoders.
const optionalRuntime = /^(?:ammo\.wasm\.(?:js|wasm)|rhino3dm\/rhino3dm(?:\.module\.js|\.js|\.wasm)|draco\/(?:gltf\/)?draco_(?:decoder\.wasm|(?:decoder|encoder|wasm_wrapper)\.js))$/;

// Use CF_KEEP_VENDOR=1 for remote configs or fully computed runtime URLs.
function needsVendor(file) {
  if (file.endsWith('.glb')) {
    return fs.readFileSync(file).includes('KHR_draco_mesh_compression');
  }
  return /\.(?:m?js|html|json|gltf)$/i.test(file)
    && /draco|\bammo\b|rhino3dm|3dmloader/i.test(fs.readFileSync(file, 'utf8'));
}
const keepVendor = process.env.CF_KEEP_VENDOR === '1'
  || (fs.existsSync(layoutSrc) && needsVendor(layoutSrc))
  || [WWW, path.join(ROOT, 'Assets', 'Models')].some(dir =>
    fs.existsSync(dir) && fs.readdirSync(dir, { recursive: true, withFileTypes: true }).some(entry => {
      if (!entry.isFile() || (dir !== WWW && UNUSED_LEGACY_GLBS.has(entry.name))) return false;
      const file = path.join(entry.parentPath, entry.name);
      return !file.startsWith(path.join(WWW, 'lib') + path.sep) && needsVendor(file);
    }));

function copyDir(src, dst, filterFn = null) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, dstPath, filterFn);
    } else if (entry.isFile()) {
      if (filterFn && !filterFn(entry.name, srcPath)) continue;
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

copyDir(WWW, DIST, (_, file) => keepVendor
  || !optionalRuntime.test(path.relative(vendor, file).split(path.sep).join('/')));
copyDir(
  path.join(ROOT, 'Assets', 'Models'),
  path.join(DIST, 'asset'),
  (name) => !UNUSED_LEGACY_GLBS.has(name)
);
copyDir(
  path.join(ROOT, 'Assets', 'TerrainKtx2'),
  path.join(DIST, 'bg-grass')
);

if (fs.existsSync(layoutSrc)) {
  fs.mkdirSync(path.join(DIST, 'data'), { recursive: true });
  fs.copyFileSync(layoutSrc, path.join(DIST, 'data', 'village-layout.json'));
}

const headersContent = `/build-info.json
  Cache-Control: no-cache

/asset/*
  Cache-Control: public, max-age=604800, immutable

/bg-grass/*
  Cache-Control: public, max-age=604800, immutable

/lib/*
  Cache-Control: public, max-age=604800, immutable

/basis/*
  Cache-Control: public, max-age=604800, immutable

/fonts/*
  Cache-Control: public, max-age=604800, immutable

/models/*
  Cache-Control: public, max-age=604800, immutable

/textures/*
  Cache-Control: public, max-age=604800, immutable

/js/*
  Cache-Control: no-cache

/css/*
  Cache-Control: no-cache

/data/*
  Cache-Control: no-cache

/audio/voices/*
  Cache-Control: no-cache

/audio/foley/*
  Cache-Control: public, max-age=604800, immutable

/audio/music/*
  Cache-Control: public, max-age=604800, immutable
`;
fs.writeFileSync(path.join(DIST, '_headers'), headersContent, 'utf8');

// Fingerprint the actual files copied, including transitive modules and styles.
// Exclude generated build-info.json and the stamped HTML to avoid a circular hash.
const digest = createHash('sha256');
const shipped = fs.readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.relative(DIST, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .filter(name => name !== 'build-info.json')
  .sort();
for (const name of shipped) {
  const contents = fs.readFileSync(path.join(DIST, name));
  if (/^(js|css)\//.test(name) && !contents.equals(fs.readFileSync(path.join(WWW, name)))) {
    throw new Error('Source changed during build: ' + name);
  }
  digest.update(JSON.stringify([name, contents.length])).update(contents);
}
const buildId = digest.digest('hex').slice(0, 16);
const mainSha256 = createHash('sha256').update(fs.readFileSync(path.join(DIST, 'js/main.js'))).digest('hex');
fs.writeFileSync(path.join(DIST, 'build-info.json'), JSON.stringify({buildId, mainSha256}, null, 2));

// Only the standalone output has no MVC routes. Keep the source entry usable on MVC.
const entryPage = path.join(DIST, 'index.html');
if (fs.existsSync(entryPage)) {
  const html = fs.readFileSync(entryPage, 'utf8');
  fs.writeFileSync(entryPage, html.replace(/<html\b/i, `<html data-static-village data-build="${buildId}"`)
    .replaceAll('/js/main.js"', `/js/main.js?v=${buildId}"`));
}

// Count final files once, including generated headers and optional layout overrides.
const sizes = fs.readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => fs.statSync(path.join(entry.parentPath, entry.name)).size);
const totalBytes = sizes.reduce((sum, size) => sum + size, 0);
const totalMiB = (totalBytes / 1048576).toFixed(2);
const maxMiB = (Math.max(...sizes) / 1048576).toFixed(2);
console.log(JSON.stringify({ dist: DIST, totalFiles: sizes.length, totalBytes, totalMiB, maxMiB, keepVendor }, null, 2));

