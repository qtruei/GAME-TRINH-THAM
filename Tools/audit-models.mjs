// Read GLB metadata only. Counts refer to mesh definitions, not scene instances.
import { open, readdir } from 'node:fs/promises';
const root = new URL('../wwwroot/models/', import.meta.url);
async function inspect(folder, name) {
  const file = await open(new URL(folder + '/' + name, root));
  try {
    const header = Buffer.alloc(20);
    await file.read(header);
    const size = (await file.stat()).size;
    const length = header.readUInt32LE(12);
    if (header.toString('ascii',0,4) !== 'glTF' || header.readUInt32LE(4) !== 2 ||
        header.toString('ascii',16,20) !== 'JSON' || length > size - 20) throw Error(name);
    const json = Buffer.alloc(length);
    if ((await file.read(json)).bytesRead !== length) throw Error('Incomplete GLB ' + name);
    const doc = JSON.parse(json.toString());
    const parts = (doc.meshes || []).flatMap(m => m.primitives);
    const ext = doc.extensionsUsed || [];
    let triangles = 0;
    for (const p of parts) {
      const n = doc.accessors[p.indices ?? p.attributes.POSITION].count;
      const mode = p.mode ?? 4;
      if (mode === 4) triangles += Math.floor(n / 3);
      if (mode === 5 || mode === 6) triangles += Math.max(0, n - 2);
    }
    return {folder, name, bytes:size, triangles, primitives:parts.length,
      meshopt:ext.includes('EXT_meshopt_compression'), basisu:ext.includes('KHR_texture_basisu')};
  } finally { await file.close(); }
}
const rows = [];
for (const folder of ['custom','web']) {
  for (const name of (await readdir(new URL(folder + '/',root))).sort()) {
    if (name.endsWith('.glb')) rows.push(await inspect(folder,name));
  }
}
if (process.argv.includes('--json')) console.log(JSON.stringify(rows,null,2));
else for (const folder of ['custom','web']) {
  const items = rows.filter(r => r.folder === folder);
  console.log(folder, items.length, 'GLBs, meshopt', items.filter(r=>r.meshopt).length,
    'basisu', items.filter(r=>r.basisu).length);
  console.table(items.sort((a,b)=>b.triangles-a.triangles).slice(0,5));
}
