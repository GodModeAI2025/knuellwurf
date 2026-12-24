import assert from 'node:assert/strict';
import test from 'node:test';
import { BALL, BIN, FAN, ROOMS, locate, project } from '../src/raum.js';
import { REACH, START, air, blower, drop, fly, need } from '../src/flug.js';

const rooms = Object.values(ROOMS), DEGREE = Math.PI / 180;
const winds = (room, step = 0.1) => { const list = [0]; for (let w = step; w <= room.wind + 1e-9; w += step) list.push(w, -w); return list; };
// Der nötige Wurf, in Richtung und Kraft um einen festen Teil verfehlt.
const beside = (room, wind, { turn = 0, force = 1 } = {}) => { const n = need(room, wind); return fly(room, { slope: Math.tan(Math.atan(n.slope) + turn * DEGREE), force: n.force * force, wind }); };
// Wo das Knäuel auf Randhöhe herunterkommt.
const fall = ({ path }) => path.findIndex((p, i) => i > 0 && p.y <= BIN.height && p.y < path[i - 1].y);
const landing = (f) => f.path[f.seen];

// Die Kraft aus dem Schwung kommt in schwung.js dazu. Hier stehen die Kräfte, die dort herauskommen, mal das nötige Maß:
// halber Schwung 0,589, mit Easy Mode 0,617. 1,8-facher 1,517, mit Easy Mode 1,413. Ein Fünftel zu schwach 0,887, ein Fünftel zu fest 1,101. Im Büro ohne Wind trifft das gerade noch.
const HALF = [0.589, 0.617], HARD = [1.413, 1.517], FIFTH = [0.887, 1.101];

test('mehr Kraft fliegt immer weiter, ohne Stufe', () => {
  for (const room of rooms) {
    let last = 0;
    for (let force = 0.2; force < 1.4; force += 0.01) { const f = fly(room, { slope: 0.5, force }), z = f.path[fall(f)].z; if (z > room.far + 0.8) break; assert.ok(z > last + 0.001, `${room.name} ${force.toFixed(2)}: ${z} nach ${last}`); last = z; }
    assert.ok(last > room.far + 0.3, room.name);
  }
});
test('halbe Kraft landet weit vor dem Eimer, viel zu feste dahinter', () => {
  for (const room of rooms) {
    for (const force of HALF) { const f = fly(room, { force }); assert.ok(!f.hit && landing(f).z < room.far - BIN.top - 0.4, `${room.name} ${force}: ${landing(f).z}`); }
    for (const wind of winds(room, room.wind / 4)) {
      for (const force of HALF) { const f = beside(room, wind, { force }); assert.ok(!f.hit && landing(f).z < room.far - BIN.top, `${room.name} Wind ${wind} Kraft ${force}`); }
      for (const force of HARD) { const f = beside(room, wind, { force }); assert.ok(!f.hit && landing(f).z > room.far, `${room.name} Wind ${wind} Kraft ${force}`); }
    }
  }
});
test('knapp daneben ist noch drin, mehr als ein Fünftel daneben nicht mehr, dazwischen keine Lücke', () => {
  for (const room of rooms) for (const wind of [0, room.wind / 2, -room.wind]) {
    const list = []; for (let k = 800; k <= 1250; k += 2) if (beside(room, wind, { force: k / 1000 }).hit) list.push(k / 1000);
    assert.equal(Math.round((list.at(-1) - list[0]) * 500) + 1, list.length, `${room.name} Wind ${wind}: Lücke`);
    assert.ok(list[0] > FIFTH[0] && list.at(-1) <= FIFTH[1], `${room.name} Wind ${wind}: ${list[0]} bis ${list.at(-1)}`);
    if (!wind) assert.ok(list[0] < 0.95 && list.at(-1) > 1.05, `${room.name}: ${list[0]} bis ${list.at(-1)}`);
  }
});
test('von der Rückwand prallt es ab, aber nicht in den Eimer', () => {
  for (const room of rooms) {
    const f = fly(room, { force: 3 }), wall = Math.max(...f.path.map((p) => p.z)); assert.ok(wall > room.far + 0.9 - BALL - 0.01 && f.path.at(-1).z < wall - 0.05, `${room.name}: bleibt an der Wand kleben`);
    for (const wind of winds(room, room.wind / 4)) for (let turn = -8; turn <= 8; turn += 4) for (let force = 1.4; force < 6; force *= 1.06) assert.equal(beside(room, wind, { turn, force }).hit, false, `${room.name} Wind ${wind} ${turn}° Kraft ${force}`);
  }
});

test('der nötige Wurf trifft in jedem Raum bei jeder Windstärke', () => {
  for (const room of rooms) for (const wind of winds(room)) assert.ok(beside(room, wind).hit, `${room.name} bei ${wind.toFixed(1)}`);
});
test('und er trifft von jeder Stelle, an der die Hand loslassen kann', () => {
  for (const room of rooms) for (const x of [-0.5, -0.2, 0, 0.35, 0.5]) for (const y of [0.7, 1.1, 1.8]) for (const z of [0.5, START.z, 1.2]) for (const wind of [-room.wind, -room.wind / 2, 0, room.wind / 3, room.wind]) {
    const from = { x, y, z }, n = need(room, wind, from); assert.ok(fly(room, { ...n, wind, from }).hit, `${room.name} ${x} ${y} ${z} Wind ${wind}: ${JSON.stringify(n)}`);
    assert.ok(Math.abs(from.x + n.slope * (room.far - z)) < REACH, 'mit den Tasten erreichbar');
  }
});
test('Linie und Wurf sind schnell genug für jedes Bild', () => {
  const room = ROOMS.keller, from = (i) => ({ x: 0.3, y: 1 + i / 1000, z: 0.8 }); for (let i = 0; i < 100; i++) need(room, 6, from(i));
  const start = performance.now(); for (let i = 0; i < 200; i++) fly(room, { ...need(room, 6, from(i)), wind: 6, from: from(i) });
  const time = (performance.now() - start) / 200; assert.ok(time < 4, `${time.toFixed(2)} ms`);
});

test('der Strahl kommt aus dem Ventilator, wird breiter und schwächer', () => {
  for (const room of rooms) for (const wind of [room.wind, -room.wind]) {
    const { at, way } = blower(room, wind), side = Math.sign(wind);
    assert.ok(at.x * side < 0 && way.x * side > 0 && way.z < 0, 'steht gegenüber und bläst zum Spieler hin über den Eimer');
    const x = at.x + side * FAN.x, z = at.z - room.far + FAN.back; // Die Bilder in raum/ zeigen ihn 32° zum Spieler gedreht, das Gitter 15 cm vor der Stange.
    assert.ok(Math.abs(Math.atan2(-way.z, way.x * side) / DEGREE - 32) < 1e-6 && Math.abs(Math.hypot(x, z) - 0.15) < 1e-9 && Math.abs(x * way.z - z * way.x) < 1e-9 && at.y === FAN.y);
    const speed = (far, off = 0, up = 0) => { const w = air(room, wind, { x: at.x + way.x * far - way.z * off, y: at.y + up, z: at.z + way.z * far + way.x * off }); assert.ok(w.x * side >= 0 && w.z <= 0); return Math.hypot(w.x, w.z); };
    assert.equal(speed(-0.01), 0, 'dahinter steht die Luft'); assert.equal(Math.hypot(...Object.values(air(room, wind, { x: 0, y: 0.2, z: room.far }))), 0, 'im Eimer auch');
    for (const far of [0.01, 0.3, 0.7]) { assert.ok(speed(far) > speed(far + 0.3)); for (const r of [0.1, 0.3]) assert.ok(speed(far, 0, r) > speed(far, 0, r + 0.1) && Math.abs(speed(far, r) - speed(far, 0, r)) < 1e-9); assert.ok(speed(far + 0.3, 0, 0.3) / speed(far + 0.3) > speed(far, 0, 0.3) / speed(far)); }
  }
});
test('stärkster Wind: erst fliegt es fast gerade, dann erfasst es der Strahl', () => {
  for (const room of rooms) for (const side of [1, -1]) {
    const f = fly(room, { wind: side * room.wind }), i = fall(f), off = side * f.path[i].x, before = side * f.path[Math.round(i * 2 / 3)].x;
    assert.ok(off >= 0.4 && (off - before) / off >= 2 / 3, `${room.name}: ${off.toFixed(2)} m, vorher ${before.toFixed(2)}`);
  }
});
test('nach dem Aufprall schiebt die Luft weiter', () => {
  for (const room of rooms) {
    const pushed = (wind) => { const { path, first } = fly(room, { wind }), way = (i) => path[i].x - path[i - 1].x; let most = 0; for (let i = first + 2; i < path.length; i++) if (Math.min(path[i].y, path[i - 1].y) > BALL + 0.01) most = Math.max(most, way(i) - way(i - 1)); return most; };
    assert.ok(pushed(room.wind) > 1e-6, room.name); assert.equal(pushed(0), 0);
  }
});
test('auch stehende Luft bremst', () => { for (const room of rooms) { const { path, first } = fly(room), ahead = (i) => path[i].z - path[i - 1].z; assert.ok(ahead(first - 1) < ahead(1) / 2, room.name); } });
test('wer den Wind nicht ausgleicht, trifft ab der halben Höchststärke nie, auch nicht mit der größten erlaubten Hilfe', () => {
  for (const room of rooms) {
    let all = 0, lucky = 0;
    for (const wind of winds(room).filter((w) => Math.abs(w) > 0.35)) {
      const n = need(room, wind); all++; if (fly(room, { wind }).hit) lucky++;
      if (Math.abs(wind) >= room.wind / 2 - 1e-9) for (const help of [0, 0.25, 0.5]) assert.equal(fly(room, { slope: n.slope * help, force: n.force ** help, wind }).hit, false, `${room.name} Wind ${wind.toFixed(1)} Hilfe ${help}`);
    }
    assert.ok(lucky / all < 0.25, `${room.name}: ${lucky} von ${all}`);
  }
});

test('der Zielbereich ist zusammenhängend und wird mit der Entfernung enger', () => {
  const widths = rooms.map((room) => { const list = []; for (let k = -200; k <= 200; k++) if (beside(room, room.wind / 2, { turn: k / 20 }).hit) list.push(k); assert.equal(list.at(-1) - list[0] + 1, list.length, room.name); return list.length; });
  assert.ok(widths[0] > widths[1] && widths[1] > widths[2] && widths[2] > 20, widths.join(' '));
});
test('links und rechts sind spiegelgleich, gleiche Eingabe ergibt gleichen Flug', () => {
  for (const room of rooms) for (const slope of [0, 0.1, 0.25]) for (const force of [0.7, 1, 1.3]) {
    const throws = { slope, force, wind: 2.3 }, a = fly(room, throws), b = fly(room, { slope: -slope, force, wind: -2.3 }); assert.equal(a.hit, b.hit); assert.ok(Math.abs(a.path.at(-1).x + b.path.at(-1).x) < 1e-6);
    const n = need(room, 2.3); for (const other of [{ y: 1.8 }, { z: 0.5 }]) { assert.ok(fly(room, { from: { ...START, ...other } }).hit, 'Kraft 1 reicht ohne Wind von überall'); assert.deepEqual(fly(room, throws), a); assert.deepEqual(need(room, 2.3), n); }
  }
});
test('kein Knäuel verschwindet in Boden, Wand oder Eimermantel, und jedes kommt zur Ruhe', () => {
  const check = (room, o) => {
    const f = fly(room, o), end = f.path.at(-1), name = `${room.name} ${JSON.stringify(o)}`;
    assert.ok(f.path.length < 1400, `${name}: rollt zu lange`); assert.ok(f.seen > 0 && f.seen < f.path.length, name); assert.ok(end.y < BALL + 0.03, name);
    for (const p of f.path) assert.ok(Number.isFinite(p.x) && p.y > BALL - 0.02 && p.z < room.far + 0.9, name);
    assert.equal(Math.hypot(end.x, end.z - room.far) < BIN.top, f.hit, `${name}: endet ${end.x.toFixed(2)} ${end.z.toFixed(2)}`);
  };
  for (const room of rooms) {
    for (const wind of [0, 1.7, -room.wind]) for (let turn = -20; turn <= 20; turn += 1) for (const force of [0.8, 0.95, 1, 1.1]) check(room, { slope: Math.tan(turn * DEGREE), force, wind });
    for (const force of [0.01, 0.3, 6, 40, 400]) for (const slope of [0, 1.6]) for (const wind of [0, room.wind]) for (const y of [0.7, 1.8]) check(room, { slope, force, wind, from: { x: 0.5, y, z: 0.5 } });
  }
});
test('das Bild folgt dem Raum: Eimer in der Mitte, Entferntes kleiner, Hohes weiter oben', () => {
  for (const room of rooms) {
    const near = project(room, 0.2, 0, room.far - 1), far = project(room, 0.2, 0, room.far);
    assert.ok(project(room, 0, 0, room.far).u === 0.5 && near.scale > far.scale && near.v > far.v && project(room, 0, 1, room.far).v < far.v);
    const rim = project(room, BIN.top, BIN.height, room.far); assert.ok(rim.u < 0.6 && rim.v > 0.25 && rim.v < 0.8);
  }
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
