import fs from 'node:fs';
import path from 'node:path';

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

function copyDir(src, dst, filterFn = null) {
  if (!fs.existsSync(src)) return { files: 0, bytes: 0, maxBytes: 0 };
  fs.mkdirSync(dst, { recursive: true });
  let files = 0;
  let bytes = 0;
  let maxBytes = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      const sub = copyDir(srcPath, dstPath, filterFn);
      files += sub.files;
      bytes += sub.bytes;
      if (sub.maxBytes > maxBytes) maxBytes = sub.maxBytes;
    } else if (entry.isFile()) {
      if (filterFn && !filterFn(entry.name, srcPath)) continue;
      fs.copyFileSync(srcPath, dstPath);
      const sz = fs.statSync(dstPath).size;
      files += 1;
      bytes += sz;
      if (sz > maxBytes) maxBytes = sz;
    }
  }
  return { files, bytes, maxBytes };
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

const sWww = copyDir(path.join(ROOT, 'wwwroot'), DIST);
const sGlb = copyDir(
  path.join(ROOT, 'Assets', 'Models'),
  path.join(DIST, 'asset'),
  (name) => !UNUSED_LEGACY_GLBS.has(name)
);
const sKtx = copyDir(
  path.join(ROOT, 'Assets', 'TerrainKtx2'),
  path.join(DIST, 'bg-grass')
);

const layoutSrc = path.join(ROOT, 'Data', 'village-layout.json');
if (fs.existsSync(layoutSrc)) {
  fs.mkdirSync(path.join(DIST, 'data'), { recursive: true });
  fs.copyFileSync(layoutSrc, path.join(DIST, 'data', 'village-layout.json'));
}

const headersContent = `/asset/*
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
`;
fs.writeFileSync(path.join(DIST, '_headers'), headersContent, 'utf8');

const totalFiles = sWww.files + sGlb.files + sKtx.files + 2;
const totalMB = ((sWww.bytes + sGlb.bytes + sKtx.bytes) / (1024 * 1024)).toFixed(2);
const maxMB = (Math.max(sWww.maxBytes, sGlb.maxBytes, sKtx.maxBytes) / (1024 * 1024)).toFixed(2);
console.log(JSON.stringify({ dist: DIST, totalFiles, totalMB, maxMB }, null, 2));

