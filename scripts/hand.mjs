// Macht aus dem Handmodell zwei kleine Module: gelenke.js (Ruhelage der Knochen, reine Zahlen) und netz.js (Netz und Texturen).
// Aufruf: node scripts/hand.mjs [datei.glb]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { gzipSync } from 'node:zlib';

process.chdir(import.meta.dirname + '/..');
// Diese Reihenfolge gilt für gelenke.js, für die Hautmatrizen aus src/handpose.js und für die Knochennummern im Netz.
const JOINTS = ['wrist', ...['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'].map((part) => `thumb-${part}`),
  ...['index', 'middle', 'ring', 'pinky'].flatMap((finger) => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((part) => `${finger}-finger-${part}`)), 'forearm'];
const source = process.argv[2] ?? (existsSync('modell/hand/hand.glb') ? 'modell/hand/hand.glb' : 'vorlage/right.glb'), glb = readFileSync(source);
if (glb.toString('latin1', 0, 4) !== 'glTF') throw Error(`${source} ist keine GLB-Datei.`);
const long = glb.readUInt32LE(12), { accessors, bufferViews, meshes, materials = [], nodes, skins } = JSON.parse(glb.subarray(20, 20 + long)), raw = glb.subarray(28 + long);
const KIND = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 1], 5126: [Float32Array, 1] }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

// Liest eine Zahlenreihe als Liste von Zeilen.
function rows(index) {
  const { bufferView, byteOffset = 0, componentType, normalized, count, type, sparse } = accessors[index], view = bufferViews[bufferView], [Kind, full] = KIND[componentType], wide = WIDE[type], step = view.byteStride ?? wide * Kind.BYTES_PER_ELEMENT;
  if (sparse) throw Error('Lückenhafte Zahlenreihen kann das Skript nicht lesen.');
  return Array.from({ length: count }, (_, i) => {
    const from = raw.byteOffset + (view.byteOffset ?? 0) + byteOffset + i * step;
    return Array.from(new Kind(raw.buffer.slice(from, from + wide * Kind.BYTES_PER_ELEMENT)), (v) => (normalized ? v / full : v));
  });
}

// Wo jedes Gelenk in der Ruhelage steht. Die Umkehrung einer starren Bindematrix braucht nur ihre Drehung und Verschiebung.
const rest = {}, places = skins.map((skin) => rows(skin.inverseBindMatrices).map((m, i) => {
  const { name } = nodes[skin.joints[i]], size = [0, 1, 2].map((r) => m[r] ** 2 + m[r + 4] ** 2 + m[r + 8] ** 2), place = JOINTS.indexOf(name);
  rest[name] = [0, 1, 2].map((axis) => -[0, 1, 2].reduce((sum, r) => sum + m[axis * 4 + r] * m[12 + r] / size[r], 0));
  return place;
}));
const missing = JOINTS.filter((name) => !rest[name] && name !== 'forearm');
if (missing.length) throw Error(`Dem Modell fehlen Gelenke: ${missing.join(', ')}`);
rest.forearm ??= rest.wrist;

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const points = [], groups = { skin: [], sleeve: [] };
for (const node of nodes) if (node.mesh !== undefined && node.skin !== undefined) for (const { attributes: a, indices, material } of meshes[node.mesh].primitives) {
  const first = points.length, spots = rows(a.POSITION), normals = rows(a.NORMAL), uvs = a.TEXCOORD_0 === undefined ? spots.map(() => [0, 0]) : rows(a.TEXCOORD_0), joints = rows(a.JOINTS_0), weights = rows(a.WEIGHTS_0), tangents = a.TANGENT === undefined ? null : rows(a.TANGENT);
  if (a.JOINTS_1 !== undefined && rows(a.WEIGHTS_1).some((w) => w[0] > 0.02)) throw Error('Höchstens vier Knochen je Punkt.');
  spots.forEach((p, i) => {
    const near = weights[i].map((w, k) => [w, places[node.skin][joints[i][k]]]).filter(([w]) => w > 0), all = near.reduce((sum, [w]) => sum + w, 0);
    if (!near.length || near.some(([, j]) => j < 0)) throw Error('Ein Punkt hängt an keinem bekannten Knochen.');
    points.push({ p, n: unit(normals[i]), uv: uvs[i], t: tangents?.[i] ?? null, bones: near.map(([w, j]) => [w / all, j]), along: [0, 0, 0], across: [0, 0, 0] });
  });
  const list = rows(indices).map(([i]) => i + first);
  groups[/sleeve/i.test(materials[material]?.name) ? 'sleeve' : 'skin'].push(...list);
  // Ohne Tangenten in der Datei kommen sie aus dem Verlauf der Texturstellen über jedes Dreieck.
  if (!tangents) for (let i = 0; i < list.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => points[list[i + k]]), e = sub(b.p, a.p), f = sub(c.p, a.p), u = sub(b.uv, a.uv), v = sub(c.uv, a.uv), area = Math.sign(u[0] * v[1] - v[0] * u[1]);
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) { q.along[k] += (e[k] * v[1] - f[k] * u[1]) * area; q.across[k] += (f[k] * u[0] - e[k] * v[0]) * area; }
  }
}
if (!points.length || points.length > 65535) throw Error(`${points.length} Punkte passen nicht.`);
for (const q of points) q.t ??= (() => { const side = unit(sub(q.along, q.n.map((v) => v * dot(q.along, q.n)))); return [...side, -Math.sign(dot(cross(q.n, side), q.across)) || 1]; })(); // Grün zeigt im Bild nach oben, die Texturstelle zählt nach unten

// 28 Byte je Punkt: Ort und Texturstelle mit 16 Bit, Normale, Tangente, Knochen und Gewichte mit 8 Bit.
const low = [0, 1, 2].map((k) => Math.min(...points.map((q) => q.p[k]))), size = Math.max(...[0, 1, 2].map((k) => Math.max(...points.map((q) => q.p[k])) - low[k]));
if (points.some((q) => q.uv.some((v) => v < -0.001 || v > 1.001))) throw Error('Texturstellen außerhalb des Bilds.');
const order = [...groups.skin, ...groups.sleeve], data = Buffer.alloc(points.length * 28 + order.length * 2);
points.forEach(({ p, n, uv, t, bones }, i) => {
  const at = i * 28, share = bones.sort((a, b) => b[0] - a[0]).map(([w]) => Math.round(w * 255));
  share[0] += 255 - share.reduce((sum, w) => sum + w, 0);
  p.forEach((v, k) => data.writeUInt16LE(Math.round((v - low[k]) / size * 65535), at + k * 2));
  uv.forEach((v, k) => data.writeUInt16LE(Math.round(Math.min(Math.max(v, 0), 1) * 65535), at + 8 + k * 2));
  n.forEach((v, k) => data.writeInt8(Math.round(v * 127), at + 12 + k)); t.forEach((v, k) => data.writeInt8(Math.round(v * 127), at + 16 + k));
  bones.forEach(([, j], k) => { data[at + 20 + k] = j; data[at + 24 + k] = share[k]; });
});
order.forEach((v, i) => data.writeUInt16LE(v, points.length * 28 + i * 2));

mkdirSync('modell/hand', { recursive: true });
const short = (list) => JSON.stringify(list.map((v) => Math.round(v * 1e5) / 1e5)), note = `// Erzeugt von scripts/hand.mjs aus ${source}\n`;
writeFileSync('modell/hand/gelenke.js', `${note}// Ruhelage der rechten Hand in Metern, Achsen wie im Modell\nexport default [\n${JOINTS.map((name) => `  ${short(rest[name])}, // ${name}\n`).join('')}];\n`);
const pictures = { skin: 'haut-farbe', skinBumps: 'haut-normal', cloth: 'stoff-farbe', clothBumps: 'stoff-normal' }, there = Object.entries(pictures).filter(([, file]) => dirname(source) === 'modell/hand' && existsSync(`modell/hand/${file}.webp`)); // Bilder passen nur zu dem Netz, für das sie gerechnet sind.
const values = existsSync('modell/hand/werte.json') ? JSON.parse(readFileSync('modell/hand/werte.json')) : {};
writeFileSync('modell/hand/netz.js', `${note}${there.map(([key, file]) => `import ${key} from './${file}.webp';\n`).join('')}export default {
  pictures: { ${there.map(([key]) => key).join(', ')} }, values: ${JSON.stringify(values)},
  low: ${short(low)}, size: ${size}, points: ${points.length}, skin: ${groups.skin.length}, sleeve: ${groups.sleeve.length}, // Ecken je Material
  data: '${gzipSync(data, { level: 9 }).toString('base64')}',
};\n`);
console.log(`${source}: ${points.length} Punkte, ${order.length / 3} Dreiecke (${groups.sleeve.length / 3} Ärmel), ${there.length} Texturen, netz.js ${(readFileSync('modell/hand/netz.js').length / 1e3).toFixed(0)} KB`);
