import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();

function walk(dir, extFilter) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, extFilter));
    else if (entry.isFile() && extFilter(entry.name)) out.push(full);
  }
  return out;
}

// 1. JS syntax check across wwwroot/js
const jsFiles = walk(path.join(ROOT, 'wwwroot', 'js'), (n) => n.endsWith('.js'));
for (const file of jsFiles) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}
console.log(`✓ JS syntax OK (${jsFiles.length} modules)`);

// 2. CSS brace balance across wwwroot/css
const cssFiles = walk(path.join(ROOT, 'wwwroot', 'css'), (n) => n.endsWith('.css'));
for (const file of cssFiles) {
  const txt = fs.readFileSync(file, 'utf8');
  const open = (txt.match(/\{/g) || []).length;
  const close = (txt.match(/\}/g) || []).length;
  if (open !== close) {
    throw new Error(`CSS brace mismatch in ${path.relative(ROOT, file)}: open=${open}, close=${close}`);
  }
}
console.log(`✓ CSS brace balance OK (${cssFiles.length} stylesheets)`);

// 3. JSON data integrity check
const jsonTargets = [
  ...walk(path.join(ROOT, 'wwwroot', 'data'), (n) => n.endsWith('.json')),
  path.join(ROOT, 'Data', 'village-layout.json'),
].filter((f) => fs.existsSync(f));

for (const file of jsonTargets) {
  JSON.parse(fs.readFileSync(file, 'utf8'));
}
console.log(`✓ JSON data files valid (${jsonTargets.length} files)`);

// 4. Verify dist-cf respects Cloudflare 25 MiB per-file limit (if built)
const distDir = path.join(ROOT, 'dist-cf');
if (fs.existsSync(distDir)) {
  const MAX_BYTES = 25 * 1024 * 1024;
  const distFiles = walk(distDir, () => true);
  let largest = { file: '', bytes: 0 };
  for (const file of distFiles) {
    const bytes = fs.statSync(file).size;
    if (bytes > largest.bytes) largest = { file: path.relative(distDir, file), bytes };
    if (bytes > MAX_BYTES) {
      throw new Error(`File exceeds Cloudflare 25 MiB limit: ${file} (${(bytes / 1048576).toFixed(2)} MiB)`);
    }
  }
  console.log(
    `✓ dist-cf verified (${distFiles.length} files, largest: ${largest.file} ${(largest.bytes / 1048576).toFixed(2)} MiB < 25 MiB)`
  );
}

