import assert from 'node:assert/strict';
import test from 'node:test';
import { BALL, BIN, ROOMS, locate, project } from '../src/raum.js';
import { REACH, START, drift, drop, fly } from '../src/flug.js';

const rooms = Object.values(ROOMS);
// Alle Zielpunkte in Millimeterschritten, die treffen.
const hits = (room, wind) => { const list = []; for (let mm = -REACH * 1000; mm <= REACH * 1000; mm += 2) if (fly(room, mm / 1000, wind).hit) list.push(mm); return list; };

test('wer den Wind genau ausgleicht, trifft in jedem Raum bei jeder Stärke', () => {
  for (const room of rooms) for (let wind = -room.wind; wind <= room.wind; wind += 0.1) assert.ok(fly(room, -drift(wind), wind).hit, `${room.name} bei ${wind.toFixed(1)}`);
});
test('der Zielbereich ist zusammenhängend und wird mit der Entfernung enger', () => {
  const widths = rooms.map((room) => { const list = hits(room, room.wind / 2); assert.equal((list.at(-1) - list[0]) / 2 + 1, list.length, room.name); return list.length; });
  assert.ok(widths[0] > widths[1] && widths[1] > widths[2], widths.join(' '));
});
test('starker Wind treibt den geraden Wurf am Eimer vorbei, und zwar in Windrichtung', () => {
  for (const room of rooms) for (const s of [1, -1]) { const f = fly(room, 0, s * room.wind); assert.equal(f.hit, false); assert.ok(s * f.path[f.first].x > BIN.top); }
});
test('links und rechts sind spiegelgleich', () => {
  for (const room of rooms) for (const aim of [0.1, 0.33, 0.6]) { const a = fly(room, aim, 2.3), b = fly(room, -aim, -2.3); assert.equal(a.hit, b.hit); assert.ok(Math.abs(a.path.at(-1).x + b.path.at(-1).x) < 1e-6); }
});
test('kein Knäuel verschwindet in Boden, Wand oder Eimermantel, und jedes kommt zur Ruhe', () => {
  for (const room of rooms) for (let aim = -REACH; aim <= REACH; aim += 0.01) {
    const f = fly(room, aim, 1.7), end = f.path.at(-1);
    assert.ok(f.path.length < 1400, `${room.name} ${aim}: rollt zu lange`); assert.ok(f.seen > 0 && f.seen < f.path.length); assert.ok(end.y < BALL + 0.03);
    for (const p of f.path) assert.ok(Number.isFinite(p.x) && p.y > BALL - 0.02 && p.z < room.far + 0.9, `${room.name} ${aim}`);
    assert.equal(Math.hypot(end.x, end.z - room.far) < BIN.top, f.hit, `${room.name} ${aim}: endet ${end.x.toFixed(2)} ${end.z.toFixed(2)}`);
  }
});
test('das Bild folgt dem Raum: Eimer in der Mitte, Entferntes kleiner, Hohes weiter oben', () => {
  for (const room of rooms) {
    const near = project(room, 0.2, 0, room.far - 1), far = project(room, 0.2, 0, room.far);
    assert.ok(project(room, 0, 0, room.far).u === 0.5 && near.scale > far.scale && near.v > far.v && project(room, 0, 1, room.far).v < far.v);
    const rim = project(room, BIN.top, BIN.height, room.far); assert.ok(rim.u < 0.6 && rim.v > 0.25 && rim.v < 0.8);
  }
});
test('zu schwach landet davor, zu fest dahinter', () => {
  for (const room of rooms) for (const wind of [0, room.wind]) { const weak = fly(room, -drift(wind), wind, { force: 0.8 }), hard = fly(room, -drift(wind), wind, { force: 1.25 }); assert.ok(!weak.hit && weak.path[weak.first].z < room.far, room.name); assert.ok(!hard.hit && hard.path[hard.seen].z > room.far - BIN.top, room.name); }
});
test('von jeder Stelle, an der die Hand loslassen kann, trifft der passende Wurf', () => {
  for (const room of rooms) for (const x of [-0.35, 0, 0.35]) for (const y of [0.7, 1.1, 1.55]) for (const wind of [-room.wind, 0, room.wind]) assert.ok(fly(room, -drift(wind), wind, { from: { x, y, z: START.z } }).hit, `${room.name} ${x} ${y} ${wind}`);
});
test('locate kehrt project um', () => {
  for (const room of rooms) for (const [x, y, z] of [[0.3, 0, 1.2], [-0.2, 1.1, 0.45], [0, 0, room.far]]) { const s = project(room, x, y, z), p = locate(room, s.u, s.v, y ? z : undefined); for (const [a, b] of [[p.x, x], [p.y, y], [p.z, z]]) assert.ok(Math.abs(a - b) < 1e-9, `${room.name} ${a} ${b}`); }
});
test('fallen gelassen: erst langsam, dann schnell, ein kleiner Hüpfer, dann Ruhe', () => {
  for (const step of [1 / 120, 1 / 60, 1 / 15]) {
    const p = { y: 1.2, v: 0 }, seen = [p.y]; let rests = false; for (let t = 0; t < 3 && !rests; t += step) { rests = drop(p, 1, step); seen.push(p.y); }
    const down = seen.findIndex((y) => y === 1), ways = seen.slice(0, down).map((y, i) => y - seen[i + 1]); assert.ok(rests && down > 2, `${step}`); ways.slice(1, -1).forEach((w, i) => assert.ok(w > ways[i]));
    const hop = Math.max(...seen.slice(down)) - 1; assert.ok(hop < 0.06 && (step > 0.02 || hop > 0.005), `Hüpfer ${hop}`); assert.equal(p.y, 1); assert.ok(drop(p, 1, step), 'bleibt liegen');
  }
});
