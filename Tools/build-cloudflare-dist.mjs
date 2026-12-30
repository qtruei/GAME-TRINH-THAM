import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { brotliCompressSync, constants as zlibConstants } from 'node:zlib';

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

const REGEX_PRECEDING_KEYWORDS = new Set([
  'return', 'typeof', 'void', 'delete', 'throw', 'case', 'in',
  'instanceof', 'of', 'new', 'else', 'do', 'yield', 'await',
]);
const REGEX_PRECEDING_PUNCT = new Set([
  '(', '[', '{', ',', ';', ':', '=', '!', '&', '|', '?', '~', '^', '+', '-', '*', '%', '<', '>',
]);

// Lossless, zero-dependency JS lexer that strips comments & redundant indentation/blank lines
// while preserving strings, template literals (nested ${...}), regex literals, and ASI newlines.
function minifyJsSafe(src) {
  const n = src.length;
  const out = [];
  let i = 0;
  let lastSigType = 'punct'; // 'ident' | 'number' | 'punct' | 'close' | 'regex'
  let lastWord = '';
  const templateBraceStack = [];

  const isIdentStart = (c) =>
    (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || c === '$' || c.charCodeAt(0) > 127;
  const isIdentPart = (c) => isIdentStart(c) || (c >= '0' && c <= '9');

  const canStartRegex = () => {
    if (lastSigType === 'punct') return true;
    if (lastSigType === 'ident' && REGEX_PRECEDING_KEYWORDS.has(lastWord)) return true;
    return false;
  };

  while (i < n) {
    const ch = src[i];
    const next = i + 1 < n ? src[i + 1] : '';

    // Template literal continuation after closing '}' of `${...}`
    if (ch === '}' && templateBraceStack.length > 0 && templateBraceStack[templateBraceStack.length - 1] === 0) {
      templateBraceStack.pop();
      out.push('}');
      i++;
      // Resume scanning template literal body
      while (i < n) {
        const tc = src[i];
        if (tc === '\\') {
          out.push(tc, i + 1 < n ? src[i + 1] : '');
          i += 2;
          continue;
        }
        if (tc === '`') {
          out.push('`');
          i++;
          lastSigType = 'close';
          lastWord = '';
          break;
        }
        if (tc === '$' && src[i + 1] === '{') {
          out.push('${');
          i += 2;
          templateBraceStack.push(0);
          lastSigType = 'punct';
          lastWord = '';
          break;
        }
        out.push(tc);
        i++;
      }
      continue;
    }

    // Track brace depth inside template `${ ... }`
    if (templateBraceStack.length > 0) {
      if (ch === '{') templateBraceStack[templateBraceStack.length - 1]++;
      else if (ch === '}') templateBraceStack[templateBraceStack.length - 1]--;
    }

    // Line comment
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && src[i] !== '\n' && src[i] !== '\r') i++;
      continue;
    }

    // Block comment
    if (ch === '/' && next === '*') {
      i += 2;
      let hadNewline = false;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n' || src[i] === '\r') hadNewline = true;
        i++;
      }
      i += 2;
      out.push(hadNewline ? '\n' : ' ');
      continue;
    }

    // String literals
    if (ch === '\'' || ch === '"') {
      const quote = ch;
      out.push(ch);
      i++;
      while (i < n) {
        const sc = src[i];
        if (sc === '\\') {
          out.push(sc, i + 1 < n ? src[i + 1] : '');
          i += 2;
          continue;
        }
        out.push(sc);
        i++;
        if (sc === quote) break;
      }
      lastSigType = 'close';
      lastWord = '';
      continue;
    }

    // Template literal start
    if (ch === '`') {
      out.push('`');
      i++;
      while (i < n) {
        const tc = src[i];
        if (tc === '\\') {
          out.push(tc, i + 1 < n ? src[i + 1] : '');
          i += 2;
          continue;
        }
        if (tc === '`') {
          out.push('`');
          i++;
          lastSigType = 'close';
          lastWord = '';
          break;
        }
        if (tc === '$' && src[i + 1] === '{') {
          out.push('${');
          i += 2;
          templateBraceStack.push(0);
          lastSigType = 'punct';
          lastWord = '';
          break;
        }
        out.push(tc);
        i++;
      }
      continue;
    }

    // Regex literal vs division operator
    if (ch === '/' && canStartRegex()) {
      out.push('/');
      i++;
      let inClass = false;
      while (i < n) {
        const rc = src[i];
        if (rc === '\\') {
          out.push(rc, i + 1 < n ? src[i + 1] : '');
          i += 2;
          continue;
        }
        if (rc === '[') inClass = true;
        else if (rc === ']') inClass = false;
        out.push(rc);
        i++;
        if (rc === '/' && !inClass) break;
      }
      while (i < n && /[a-z]/i.test(src[i])) {
        out.push(src[i]);
        i++;
      }
      lastSigType = 'regex';
      lastWord = '';
      continue;
    }

    // Identifier / keyword
    if (isIdentStart(ch)) {
      const start = i;
      i++;
      while (i < n && isIdentPart(src[i])) i++;
      const word = src.slice(start, i);
      out.push(word);
      lastSigType = 'ident';
      lastWord = word;
      continue;
    }

    // Number
    if (ch >= '0' && ch <= '9') {
      const start = i;
      i++;
      while (i < n && /[0-9a-fA-FxXoObBn_.eE]/.test(src[i])) {
        if ((src[i] === 'e' || src[i] === 'E') && (src[i + 1] === '+' || src[i + 1] === '-')) {
          i += 2;
          continue;
        }
        i++;
      }
      out.push(src.slice(start, i));
      lastSigType = 'number';
      lastWord = '';
      continue;
    }

    // Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      out.push(ch);
      i++;
      continue;
    }

    // Punctuation / operators
    out.push(ch);
    if (ch === ')' || ch === ']') {
      lastSigType = 'close';
    } else if ((ch === '+' && next === '+') || (ch === '-' && next === '-')) {
      out.push(next);
      i++;
      lastSigType = 'close';
    } else if (REGEX_PRECEDING_PUNCT.has(ch)) {
      lastSigType = 'punct';
    } else {
      lastSigType = 'close';
    }
    lastWord = '';
    i++;
  }

  // Safely strip leading/trailing horizontal whitespace & empty lines outside multiline template literals
  const commentFree = out.join('');
  const lines = commentFree.split(/\r?\n/);
  const trimmed = [];
  let inTemplate = false;
  let tmplDepth = 0;
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (inTemplate) {
      trimmed.push(line);
    } else {
      const t = line.trim();
      if (t.length > 0) trimmed.push(t);
    }
    // Lightweight scan to detect if this line leaves an open template literal
    for (let k = 0; k < line.length; k++) {
      const c = line[k];
      if (c === '\\') { k++; continue; }
      if (!inTemplate && (c === '\'' || c === '"')) {
        const q = c;
        k++;
        while (k < line.length) {
          if (line[k] === '\\') { k += 2; continue; }
          if (line[k] === q) break;
          k++;
        }
      } else if (!inTemplate && c === '`') {
        inTemplate = true;
        tmplDepth = 0;
      } else if (inTemplate) {
        if (c === '$' && line[k + 1] === '{') { tmplDepth++; k++; }
        else if (c === '}' && tmplDepth > 0) { tmplDepth--; }
        else if (c === '`' && tmplDepth === 0) { inTemplate = false; }
      }
    }
  }
  return trimmed.join('\n') + '\n';
}

function minifyCssSafe(src) {
  // Strip /* ... */ comments while respecting single/double quoted strings
  const n = src.length;
  const out = [];
  let i = 0;
  while (i < n) {
    const ch = src[i];
    if (ch === '\'' || ch === '"') {
      const q = ch;
      out.push(ch);
      i++;
      while (i < n) {
        if (src[i] === '\\') {
          out.push(src[i], i + 1 < n ? src[i + 1] : '');
          i += 2;
          continue;
        }
        out.push(src[i]);
        if (src[i++] === q) break;
      }
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    out.push(ch);
    i++;
  }
  return out
    .join('')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .join('\n')
    .replace(/\s*([{};,])\s*/g, '$1')
    .replace(/;}/g, '}') + '\n';
}

function walkFiles(dir, ext) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, ext));
    else if (entry.isFile() && (!ext || entry.name.endsWith(ext))) out.push(full);
  }
  return out;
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

// Snapshot pre-minification source hashes so we still catch mid-build source mutations.
const sourcePreHashes = new Map();
for (const sub of ['js', 'css']) {
  for (const srcFile of walkFiles(path.join(WWW, sub))) {
    const rel = path.relative(WWW, srcFile).split(path.sep).join('/');
    sourcePreHashes.set(rel, createHash('sha256').update(fs.readFileSync(srcFile)).digest('hex'));
  }
}

// Losslessly minify shipped JS, CSS & JSON in dist-cf (zero external dependencies; syntax-checked).
const minifyStats = {
  js: { files: 0, rawBytes: 0, minBytes: 0, rawBrBytes: 0, minBrBytes: 0 },
  css: { files: 0, rawBytes: 0, minBytes: 0, rawBrBytes: 0, minBrBytes: 0 },
  json: { files: 0, rawBytes: 0, minBytes: 0 },
};
const brOpts = { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 } };

for (const jsFile of walkFiles(path.join(DIST, 'js'), '.js')) {
  const rawBuf = fs.readFileSync(jsFile);
  const minStr = minifyJsSafe(rawBuf.toString('utf8'));
  const minBuf = Buffer.from(minStr, 'utf8');
  fs.writeFileSync(jsFile, minBuf);
  execFileSync(process.execPath, ['--check', jsFile], { stdio: 'inherit' });
  minifyStats.js.files++;
  minifyStats.js.rawBytes += rawBuf.length;
  minifyStats.js.minBytes += minBuf.length;
  minifyStats.js.rawBrBytes += brotliCompressSync(rawBuf, brOpts).length;
  minifyStats.js.minBrBytes += brotliCompressSync(minBuf, brOpts).length;
}

for (const cssFile of walkFiles(path.join(DIST, 'css'), '.css')) {
  const rawBuf = fs.readFileSync(cssFile);
  const minStr = minifyCssSafe(rawBuf.toString('utf8'));
  const open = (minStr.match(/\{/g) || []).length;
  const close = (minStr.match(/\}/g) || []).length;
  if (open !== close) {
    throw new Error(`Minified CSS brace mismatch in ${cssFile}: open=${open}, close=${close}`);
  }
  const minBuf = Buffer.from(minStr, 'utf8');
  fs.writeFileSync(cssFile, minBuf);
  minifyStats.css.files++;
  minifyStats.css.rawBytes += rawBuf.length;
  minifyStats.css.minBytes += minBuf.length;
  minifyStats.css.rawBrBytes += brotliCompressSync(rawBuf, brOpts).length;
  minifyStats.css.minBrBytes += brotliCompressSync(minBuf, brOpts).length;
}

for (const jsonFile of walkFiles(path.join(DIST, 'data'), '.json')) {
  const rawBuf = fs.readFileSync(jsonFile);
  const minBuf = Buffer.from(JSON.stringify(JSON.parse(rawBuf.toString('utf8'))), 'utf8');
  fs.writeFileSync(jsonFile, minBuf);
  minifyStats.json.files++;
  minifyStats.json.rawBytes += rawBuf.length;
  minifyStats.json.minBytes += minBuf.length;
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
  if (/^(js|css)\//.test(name)) {
    const curSrcHash = createHash('sha256').update(fs.readFileSync(path.join(WWW, name))).digest('hex');
    if (curSrcHash !== sourcePreHashes.get(name)) {
      throw new Error('Source changed during build: ' + name);
    }
  }
  digest.update(JSON.stringify([name, contents.length])).update(contents);
}
const buildId = digest.digest('hex').slice(0, 16);

// Stamp ?v=<buildId> onto all relative ES module specifiers inside dist-cf/js/**/*.js so mobile
// browsers, in-app WebViews, and intermediate caches never mix new main.js with stale submodules.
const relJsImportRe = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.\.?\/[^'"?#]+\.js)\2/g;
for (const jsFile of walkFiles(path.join(DIST, 'js'), '.js')) {
  const cur = fs.readFileSync(jsFile, 'utf8');
  const stamped = cur.replace(relJsImportRe, `$1$2$3?v=${buildId}$2`);
  if (stamped !== cur) {
    fs.writeFileSync(jsFile, stamped, 'utf8');
    execFileSync(process.execPath, ['--check', jsFile], { stdio: 'inherit' });
  }
}

const mainSha256 = createHash('sha256').update(fs.readFileSync(path.join(DIST, 'js/main.js'))).digest('hex');
fs.writeFileSync(path.join(DIST, 'build-info.json'), JSON.stringify({buildId, mainSha256}, null, 2));

// Only the standalone output has no MVC routes. Keep the source entry usable on MVC.
const entryPage = path.join(DIST, 'index.html');
if (fs.existsSync(entryPage)) {
  const html = fs.readFileSync(entryPage, 'utf8');
  fs.writeFileSync(entryPage, html.replace(/<html\b/i, `<html data-static-village data-build="${buildId}"`)
    .replace('</head>', process.env.VILLAGE_MONITOR === '1'
      ? `<script async src="/js/monitor.js?v=${buildId}"></script>\n</head>` : '</head>')
    .replaceAll('/js/main.js"', `/js/main.js?v=${buildId}"`)
    .replaceAll('/css/village.css"', `/css/village.css?v=${buildId}"`));
}

// Count final files once, including generated headers and optional layout overrides.
const sizes = fs.readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => fs.statSync(path.join(entry.parentPath, entry.name)).size);
const totalBytes = sizes.reduce((sum, size) => sum + size, 0);
const totalMiB = (totalBytes / 1048576).toFixed(2);
const maxMiB = (Math.max(...sizes) / 1048576).toFixed(2);
const fmtSaved = (raw, min) => `${(raw / 1024).toFixed(1)}KB -> ${(min / 1024).toFixed(1)}KB (-${((1 - min / Math.max(1, raw)) * 100).toFixed(1)}%)`;
console.log(JSON.stringify({
  dist: DIST,
  totalFiles: sizes.length,
  totalBytes,
  totalMiB,
  maxMiB,
  keepVendor,
  minified: {
    js: fmtSaved(minifyStats.js.rawBytes, minifyStats.js.minBytes),
    jsBrotli: fmtSaved(minifyStats.js.rawBrBytes, minifyStats.js.minBrBytes),
    css: fmtSaved(minifyStats.css.rawBytes, minifyStats.css.minBytes),
    cssBrotli: fmtSaved(minifyStats.css.rawBrBytes, minifyStats.css.minBrBytes),
    json: fmtSaved(minifyStats.json.rawBytes, minifyStats.json.minBytes),
  },
}, null, 2));

