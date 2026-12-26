// A hand-authored, Y-up coiled rim and twill-weave basket. No external textures.
import { Document } from '@gltf-transform/core';
import { fileURLToPath } from 'node:url';
import { encode, writePacked } from './pack.mjs';

const target = process.argv[2] || fileURLToPath(new URL('../../wwwroot/models/web/web_thung_may_sau.glb',import.meta.url));
const doc = new Document(), buffer = doc.createBuffer(), mesh = doc.createMesh('Thúng mây sâu lòng');
const turn = Math.PI * 2, slices = 36;
// Radial cross-section (radius, height, texture row). Foot, wall, lashings, lip, inner wall, floor.
const profile = [
  [0,.012,0],[.125,.012,12],[.130,0,15],[.143,0,19],[.146,.013,23],
  [.164,.041,42],[.185,.108,78],[.203,.208,138],[.211,.268,176],
  [.215,.271,181],[.215,.278,187],[.212,.281,192],[.216,.308,209],
  [.221,.310,214],[.225,.319,223],[.224,.332,234],[.218,.340,243],
  [.202,.340,256],[.196,.333,265],[.196,.319,277],[.201,.309,285],
  [.188,.207,352],[.169,.110,408],[.148,.052,443],[.126,.030,461],
  [.103,.027,471],[0,.027,511],
];
const pos = [], normals = [], uv = [], indices = [];
for (let i=0; i<profile.length; ++i) {
  const [radius,height,v] = profile[i];
  const prev = profile[Math.max(0,i-1)], next = profile[Math.min(profile.length-1,i+1)];
  const dr = next[0]-prev[0], dh = next[1]-prev[1], length = Math.hypot(dr,dh);
  for (let j=0; j<=slices; ++j) {
    const angle = (j%slices)*turn/slices, c = Math.cos(angle), s = Math.sin(angle);
    const radiusHere = radius*(1+.009*Math.cos(3*angle)+.006*Math.sin(5*angle));
    pos.push(radiusHere*c,height+.0018*Math.sin(angle*2+.4)*height/.34,-radiusHere*s);
    normals.push(dh*c/length,-dr/length,-dh*s/length);
    uv.push(j/slices,(v+.5)/512);
    if (i===0 || j===0) continue;
    const k = i*(slices+1)+j, base = k-slices-2;
    if (i>1) indices.push(base,base+1,k);
    if (i<profile.length-1) indices.push(base,k, k-1);
  }
}

// Cylindrical UVs. Coordinates wrap across the seam, including the warp's two-over-two repeat.
const width = 512, color = new Uint8Array(width*width*4), relief = new Float32Array(width*width);
const bump = new Uint8Array(color.length);
const frac = x => x-Math.floor(x);
const grain = (x,y) => frac(Math.sin(x*235.4+y*95.19)*4934.417);
for (let y=0; y<width; ++y) for (let x=0; x<width; ++x) {
  const i = y*width+x, u=x/width;
  const lip = y>=210 && y<285, tie = lip || y<23 || (y>=177 && y<192);
  const bottom = y>=463, a = u*(bottom?32:68)+.14*Math.sin(y*.092);
  const b = y/8+.18*Math.sin(4*turn*u);
  const over = ((Math.floor(a)-Math.floor(b))&3)<2;
  const t = tie ? u*(lip?108:80)+y*.061 : over ? a : b;
  const edge = Math.sin(Math.PI*frac(t))**.42;
  const fiber = Math.sin(t*turn*3)*.045+Math.cos(t*turn)*.025;
  const strand = grain(Math.floor(t),tie?1:over?2:3);
  const binding = lip && (Math.floor(t)%9<2);
  const trim = (y>=150 && y<=168) || (y>=295 && y<310);
  const dye = trim && ((Math.floor(a)+Math.floor(b))&3)<2;
  const pigment = binding ? [94,49,27] : dye ? [136,65,38] :
    tie ? [216,162,88] : over ? [193,139,76] : [224,177,111];
  const ao = y>285 ? 1-.34*Math.min((y-285)/160,1) : Math.min(.75+y/180,1);
  const light = ao*(.48+.52*edge+fiber+.16*(strand-.5)+.09*(grain(x,y)-.5));
  relief[i] = edge*.8+fiber;
  for (let j=0;j<3;j++) color[4*i+j] = Math.max(0,Math.min(255,Math.round(pigment[j]*light)));
  color[4*i+3] = 255;
}
for (let y=0; y<width; ++y) for (let x=0; x<width; ++x) {
  const i = y*width+x;
  const a = relief[y*width+((x+511)%512)]-relief[y*width+((x+1)%512)];
  const b = relief[Math.max(0,i-width)]-relief[Math.min(relief.length-1,i+width)];
  const len = Math.hypot(a,b,1);
  bump.set([128+127*a/len,128+127*b/len,128+127/len,255],4*i);
}
const texture = async (data, normal=false) => doc.createTexture()
  .setImage(await encode(data,width,width,normal)).setMimeType('image/ktx2');
const mat = doc.createMaterial('Mây hun khói').setMetallicFactor(0).setRoughnessFactor(.83)
  .setBaseColorTexture(await texture(color)).setNormalTexture(await texture(bump,true)).setNormalScale(.7);
const attr = (type,values) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(values);
mesh.addPrimitive(doc.createPrimitive().setMaterial(mat)
  .setAttribute('POSITION',attr('VEC3',new Float32Array(pos)))
  .setAttribute('NORMAL',attr('VEC3',new Float32Array(normals)))
  .setAttribute('TEXCOORD_0',attr('VEC2',new Float32Array(uv)))
  .setIndices(attr('SCALAR',new Uint16Array(indices))));
doc.createScene().addChild(doc.createNode().setMesh(mesh));
await writePacked(doc,target);
console.log(target, indices.length/3, 'triangles');
