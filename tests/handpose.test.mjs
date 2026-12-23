import assert from 'node:assert/strict';
import test from 'node:test';
import REST from '../modell/hand/gelenke.js';
import { SLEEVE, checkedBones, clasp, forearm, handPose, readHand, rightHand, sleeve } from '../src/handpose.js';
import { EYE, ROOMS, locate, project } from '../src/raum.js';

// Weltpunkte der beiden ungespiegelten Testfotos in Millimetern, beide Male eine rechte Hand mit der Handfläche zur Kamera, die Kennung war Right.
const FIST = [[-4, 87, -7], [28, 62, -12], [48, 33, -12], [48, 2, -19], [13, -4, -24], [31, -8, 7], [35, -20, -20], [35, -1, -23], [27, 13, -3], [2, -4, 7], [11, -22, -27], [14, 8, -34], [3, 12, -7], [-21, 3, -4], [-11, -9, -33], [-4, 13, -38], [-9, 22, -13], [-40, 19, -15], [-31, 5, -32], [-21, 17, -39], [-28, 28, -27]];
const VICTORY = [[17, 93, 18], [39, 63, -2], [39, 38, -20], [17, 16, -40], [-15, 9, -38], [25, -8, -1], [28, -39, -10], [26, -59, -15], [28, -76, -34], [1, -6, 4], [-5, -43, -3], [-9, -65, -17], [-12, -89, -31], [-17, 5, 2], [-21, -9, -23], [-11, 8, -35], [-1, 26, -37], [-31, 25, -2], [-34, 14, -19], [-22, 21, -31], [-12, 36, -30]];
const hand = (rows, change = (p) => p) => rows.map((row) => { const [x, y, z] = change(row.map((v) => v / 1000)); return { x, y, z }; }), flipX = ([x, y, z]) => [-x, y, z], flipZ = ([x, y, z]) => [x, y, -z];
const JOINT = [0, 1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14, 16, 17, 18, 19, 21, 22, 23, 24]; // Messpunkt → Gelenk
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0), size = (a) => Math.hypot(...a), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const angle = (a, b) => Math.acos(Math.min(1, Math.max(-1, dot(a, b) / size(a) / size(b)))) * 180 / Math.PI;
const place = (skin, j, v = REST[j]) => [0, 1, 2].map((r) => skin[j * 16 + r] * v[0] + skin[j * 16 + 4 + r] * v[1] + skin[j * 16 + 8 + r] * v[2] + skin[j * 16 + 12 + r]), points = (pose) => JOINT.map((j) => place(pose.skin, j));
const turn = (skin, j) => { const c = (k) => [skin[j * 16 + k * 4], skin[j * 16 + k * 4 + 1], skin[j * 16 + k * 4 + 2]]; return dot(cross(c(0), c(1)), c(2)); };
// Handfläche: bei einer rechten Hand mit den Fingern nach oben und dem Daumen links zeigt sie vom Auge weg, in den Raum hinein.
const palm = (pose) => { const p = points(pose); return cross(sub(p[9], p[0]), sub(p[5], p[17])).map((v) => (pose.mirror ? -v : v)); };

test('gestreckte Finger und Daumen zeigen in die gemessene Richtung, auch bei der linken Hand', () => {
  for (const rows of [FIST, VICTORY]) for (const right of [true, false]) {
    const bones = hand(rows, right ? undefined : flipX), pose = handPose(bones, right), have = points(pose), want = bones.map(({ x, y, z }) => [-x, -y, -z]), off = [];
    for (const k of rows === FIST ? [1, 2, 3] : [1, 2, 3, 5, 9]) assert.ok(angle(sub(have[k + 1], have[k]), sub(want[k + 1], want[k])) < 0.1, `Knochen ${k}`);
    if (rows === VICTORY) for (const k of [6, 7, 10, 11]) assert.ok(angle(sub(have[k + 1], have[k]), sub(want[k + 1], want[k])) < 16, `Knochen ${k}`); // hier zählt nur die Beugung, siehe unten
    for (const k of [5, 9, 13, 17]) off.push(angle(sub(have[k], have[0]), sub(want[k], want[0])));
    assert.ok(Math.max(...off) < 12, `Handteller ${off}`);
    assert.equal(pose.mirror, !right);
    for (let j = 0; j < 26; j++) assert.ok(Math.abs(turn(pose.skin, j) - (right ? -1 : 1)) < 1e-4); // der Raum ist linkshändig, Drehung ohne Verzerrung
  }
});

test('eingerollte Finger schließen sich zur Faust, die Kuppen liegen am Handteller', () => {
  for (const right of [true, false]) {
    const pose = handPose(hand(FIST, right ? undefined : flipX), right), p = points(pose), out = palm(pose);
    for (const root of [5, 9, 13, 17]) { const high = dot(sub(p[root + 3], p[root]), out) / size(out); assert.ok(high > 0.01 && high < 0.036, `Kuppe ${root + 3} liegt ${high} über dem Handteller`); }
  }
  // Ein halb gekrümmter Finger (hier dreimal 40 Grad) bleibt, wie er gemessen ist.
  const half = [[0, 90, 0], [30, 70, -8], [48, 48, -14], [58, 26, -18], [66, 8, -20], ...[24, 4, -14, -30].flatMap((x) => { let y = 0, z = 0; return [0, 1, 2, 3].map((k) => { const at = [x, y, z], a = (k + 1) * 40 / 57.3; y -= 25 * Math.cos(a); z -= 25 * Math.sin(a); return at; }); })];
  const bones = hand(half), have = points(handPose(bones, true)), want = bones.map(({ x, y, z }) => [-x, -y, -z]);
  for (const root of [5, 9, 13, 17]) for (let k = root; k < root + 3; k++) assert.ok(angle(sub(have[k + 1], have[k]), sub(want[k + 1], want[k])) < 0.1, `Knochen ${k}`);
});

test('Fingergelenke geben zur Seite kaum nach, auch wenn die Messung das behauptet', () => {
  // Jeder Finger beugt sich dreimal um 30 Grad, das Endglied ist zusätzlich 25 Grad zur Seite gemessen.
  const at = (deg, aside = 0) => [Math.sin(aside / 57.3), -Math.cos(deg / 57.3) * Math.cos(aside / 57.3), -Math.sin(deg / 57.3) * Math.cos(aside / 57.3)], ways = [at(30), at(60), at(90, 25)];
  const rows = [[0, 90, 0], [30, 70, -8], [48, 48, -14], [58, 26, -18], [66, 8, -20], ...[24, 4, -14, -30].flatMap((x) => { let spot = [x, 0, 0]; return [spot, ...ways.map((way) => (spot = spot.map((v, k) => v + way[k] * 25)))]; })];
  for (const right of [true, false]) {
    const { skin } = handPose(hand(rows, right ? undefined : flipX), right), have = points({ skin }), flat = cross(sub(REST[11], REST[0]), sub(REST[21], REST[6]));
    for (const root of [5, 9, 13, 17]) {
      const j = JOINT[root], hinge = sub(place(skin, j, cross(sub(REST[j + 1], REST[j]), flat)), place(skin, j, [0, 0, 0])); // Scharnier des Fingers, mit dem ersten Glied gedreht
      for (const k of [1, 2]) { const aside = 90 - angle(sub(have[root + k + 1], have[root + k]), hinge); assert.ok(Math.abs(aside) < 7, `Finger ${root}, Glied ${k}: ${aside} Grad zur Seite`); }
      const bent = angle(sub(have[root + 2], have[root + 1]), sub(have[root + 3], have[root + 2])); assert.ok(Math.abs(bent - 30) < 6, `Finger ${root}: ${bent} Grad gebeugt`);
    }
  }
});

test('Ursprung liegt in der Mitte aus Handgelenk, Zeige- und Kleinfingerwurzel, Knochenlängen bleiben', () => {
  const pose = handPose(hand(FIST), true), p = points(pose);
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(p[0][k] + p[5][k] + p[17][k]) < 1e-6);
  for (const [a, b] of [[6, 7], [7, 8], [2, 3], [11, 12]]) assert.ok(Math.abs(size(sub(place(pose.skin, b), place(pose.skin, a))) - size(sub(REST[b], REST[a]))) < 1e-5);
  JOINT.forEach((j) => place(pose.skin, j).forEach((v, k) => assert.ok(Math.abs(v - pose.spots[j * 3 + k]) < 1e-5)));
});

test('Handfläche zur Kamera heißt im Spiel Handrücken, die linke Hand ist das Spiegelbild', () => {
  const right = handPose(hand(VICTORY), true), left = handPose(hand(VICTORY, flipX), false), a = points(right), b = points(left);
  assert.ok(palm(right)[2] > 0 && palm(left)[2] > 0);
  assert.ok(a[4][0] > a[17][0] - 1 && a[5][0] < a[17][0], 'der Zeigefinger der rechten Hand liegt links');
  a.forEach((p, i) => { assert.ok(Math.abs(p[0] + b[i][0]) < 1e-6 && Math.abs(p[1] - b[i][1]) < 1e-6 && Math.abs(p[2] - b[i][2]) < 1e-6); });
});

test('vertauschte Tiefe: die Finger krümmen sich trotzdem zur Handfläche', () => {
  const good = points(handPose(hand(FIST), true)), swapped = points(handPose(hand(FIST, flipZ), true));
  good.forEach((p, i) => assert.ok(size(sub(p, swapped[i])) < 1e-6));
});

test('welche Hand es ist: ein falsches Bild zählt nicht, Einigkeit von Kennung und Punkten schon', () => {
  assert.equal(rightHand(hand(FIST), 'Right'), true); assert.equal(rightHand(hand(FIST, flipX), 'Left'), false);
  assert.equal(rightHand(hand(FIST), 'Left', true), true);
  assert.equal(rightHand(hand(FIST, flipX), 'Right', true), true);
  assert.equal(rightHand(hand(FIST, flipX), 'Left', true), false);
  assert.equal(rightHand(hand(FIST), 'Right', false), true);
});

test('ruhige Hand zittert weniger, ein Schwung hinkt nicht nach', () => {
  let seed = 7; const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 0.004; };
  const shaky = Array.from({ length: 40 }, () => hand(FIST, (p) => p.map((v) => v + noise()))), move = (list) => { let sum = 0; for (let i = 11; i < list.length; i++) sum += size(sub(points(list[i])[8], points(list[i - 1])[8])); return sum; };
  let last; const calm = shaky.map((bones, i) => (last = handPose(bones, true, last, i * 33)));
  assert.ok(move(calm) < 0.5 * move(shaky.map((bones) => handPose(bones, true))));
  // Das Handgelenk klappt in 200 ms um 80 Grad.
  const bent = (deg) => hand(VICTORY, ([x, y, z]) => { const a = deg * Math.PI / 180; return [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]; });
  last = undefined; let worst = 0;
  for (let i = 0; i < 40; i++) { const bones = bent(80 * Math.min(Math.max((i - 20) / 6, 0), 1)), straight = points(handPose(bones, true)); last = handPose(bones, true, last, i * 33); if (i > 21) worst = Math.max(worst, angle(sub(points(last)[12], points(last)[0]), sub(straight[12], straight[0]))); }
  assert.ok(worst < 8, `${worst} Grad hinterher`);
  // Nach einer Lücke oder mit der anderen Hand beginnt es neu.
  const other = handPose(hand(VICTORY), true, last, 5000), plain = handPose(hand(VICTORY), true); assert.deepEqual(other.skin, plain.skin);
});

test('das Papier liegt auf der Seite der Handfläche, in der Faust kleiner', () => {
  const open = [[0, 90, 0], [30, 70, -8], [48, 48, -14], [58, 26, -18], [66, 8, -20], ...[24, 4, -14, -30].flatMap((x, i) => [0, 1, 2, 3].map((k) => [x * (1 + k * 0.12), -[2, 5, 0, -14][i] - k * [28, 30, 28, 22][i], -k * 2]))]; // flach zur Kamera
  for (const [rows, low, high] of [[open, 0.054, 0.055], [FIST, 0.042, 0.046]]) for (const right of [true, false]) {
    const pose = handPose(hand(rows, right ? undefined : flipX), right), { x, y, z, radius } = pose.grip;
    assert.ok(radius >= low && radius <= high, `Radius ${radius}`); assert.ok(dot([x, y, z], palm(pose)) > 0);
  }
});

test('um das Papier schließen sich die Finger, bis sie es berühren, und nicht weiter', () => {
  for (const right of [true, false]) {
    const pose = handPose(hand(FIST, right ? undefined : flipX), right), ball = [pose.grip.x, pose.grip.y, pose.grip.z], held = clasp(pose, pose.grip);
    const gap = (p, a, b) => { const from = place(p.skin, a), way = sub(place(p.skin, b), from), t = Math.min(1, Math.max(0.45, dot(sub(ball, from), way) / dot(way, way))); return size(sub(ball, from.map((v, k) => v + way[k] * t))); };
    const parts = [6, 11, 16, 21].flatMap((j) => [[j, j + 1], [j + 1, j + 2], [j + 2, j + 3]]);
    assert.ok(Math.min(...parts.map(([a, b]) => gap(pose, a, b))) < 0.026, 'die leere Faust ginge durch das Papier');
    assert.ok(Math.min(...parts.map(([a, b]) => gap(held, a, b))) > pose.grip.radius, 'Finger im Papier');
    assert.ok(parts.filter(([a, b]) => gap(held, a, b) < pose.grip.radius + 0.018).length >= 8, 'Finger liegen nicht an');
    assert.equal(clasp(pose, null), pose); assert.equal(clasp(pose, { x: 0.5, y: 0, z: 0, radius: 0.05 }), pose); // Papier noch weit weg
  }
});

test('der Unterarm zeigt nach unten zum Spieler und knickt höchstens 60 Grad, zur Seite höchstens 32', () => {
  for (const right of [true, false]) for (const at of [{ x: 0.1, y: 1.1, z: 0.5 }, { x: -0.4, y: 1.5, z: 0.7 }, { x: 0.3, y: 0.8, z: 1.2 }]) for (let a = 0; a < 360; a += 30) for (const lean of [0, 50, -50]) {
    const c = Math.cos(a / 57.3), s = Math.sin(a / 57.3), k = Math.cos(lean / 57.3), l = Math.sin(lean / 57.3), pose = handPose(hand(VICTORY, ([x, y, z]) => { const [q, r] = [y * k - z * l, y * l + z * k], v = [x * c - q * s, x * s + q * c, r]; return right ? v : flipX(v); }), right), { arm, skin } = forearm(pose, at), p = points(pose);
    const straight = sub(p[0], [0, 1, 2].map((i) => (p[5][i] + p[9][i] + p[13][i] + p[17][i]) / 4));
    assert.ok(Math.abs(size(arm) - 1) < 1e-5); assert.ok(angle(arm, straight) <= 60.01);
    const across = sub(p[17], p[5]), flat = across.map((v, i) => v - straight[i] * dot(across, straight) / size(straight) ** 2); assert.ok(Math.abs(90 - angle(arm, flat)) <= 33, `${90 - angle(arm, flat)} Grad zur Seite`);
    assert.ok(size(sub(place(skin, 25), p[0])) < 1e-5, 'der Unterarm hängt am Handgelenk');
    const elbow = sub([right ? 0.25 : -0.25, EYE - 0.52, 0.12], [at.x, at.y, at.z]); assert.ok(angle(arm, elbow) <= angle(straight, elbow) + 1);
  }
});

test('Papier gibt nach und geht wieder auf, aber nicht schlagartig', () => {
  const open = handPose(hand(VICTORY), true, undefined, 0), fist = handPose(hand(FIST), true).grip.radius, wide = open.grip.radius; let last = open, was = wide, t = 0;
  for (const [rows, step] of [[FIST, 0.12], [VICTORY, 0.04]]) for (let i = 0; i < 15; i++) { last = handPose(hand(rows), true, last, t += 33); assert.ok(Math.abs(last.grip.radius - was) <= step * 0.033 + 1e-9, `${was} auf ${last.grip.radius}`); was = last.grip.radius; if (rows === FIST && i === 14) assert.ok(was < fist + 0.002); }
  assert.ok(was > wide - 0.002);
});

test('der Daumen liegt an der geballten Faust an, ein abgespreizter bleibt abgespreizt', () => {
  const near = (p, k) => Math.min(...[5, 6, 7, 9, 10].flatMap((i) => [0, 0.25, 0.5, 0.75, 1].flatMap((s) => [0, 0.25, 0.5, 0.75, 1].map((t) => size(sub(p[3].map((v, c) => v + (p[4][c] - v) * s), p[i].map((v, c) => v + (p[i + 1][c] - v) * t))))))) * k;
  const tucked = FIST.map((p, k) => (k === 3 ? [55, 10, -15] : k === 4 ? [45, -20, -20] : p)), wide = FIST.map((p, k) => (k === 3 ? [66, 10, -19] : k === 4 ? [80, -14, -24] : p));
  for (const right of [true, false]) {
    assert.ok(near(points(handPose(hand(tucked, right ? undefined : flipX), right)), 1000) < 19, 'Daumen hängt in der Luft');
    const p = points(handPose(hand(wide, right ? undefined : flipX), right)), want = [14, -24, -5].map((v, c) => (c ? -v : right ? -v : v)); assert.ok(angle(sub(p[4], p[3]), want) < 0.1);
  }
});

test('ungültige Punkte lassen die letzte Haltung stehen', () => {
  const bad = hand(FIST); bad[7].y = NaN; const good = handPose(hand(FIST), true, undefined, 0);
  assert.equal(handPose(bad, true, good, 33), good); assert.equal(handPose(bad, true), null);
});

// Bildpunkte zu Weltpunkten: 16:9, Handbreite wie auf den Testfotos.
const seen = (bones, k = 3) => bones.map(({ x, y, z }) => ({ x: 0.5 + x * k * 9 / 16, y: 0.5 + y * k, z: z * k * 9 / 16 }));

test('Weltpunkte gelten, solange sie zum Bild passen, sonst kommen die Knochen aus dem Bild', () => {
  const bones = hand(VICTORY), wrong = hand(VICTORY, ([x, y, z]) => [x, z, y]); assert.equal(checkedBones(bones, seen(bones), 16 / 9), bones);
  const fixed = checkedBones(wrong, seen(bones), 16 / 9), a = points(handPose(fixed, true)), b = points(handPose(bones, true)); assert.notEqual(fixed, wrong);
  a.forEach((p, i) => assert.ok(size(sub(p, b[i])) < 1e-3));
  for (const c of ['x', 'y', 'z']) assert.ok(Math.abs(fixed.reduce((sum, p, i) => sum + p[c] - wrong[i][c], 0)) < 1e-9, 'die Mitte der Hand springt');
});

test('eine falsche erste Kennung verliert nach vier klaren Bildern, eine bestätigte bleibt', () => {
  const read = (rows, side, before) => { const bones = hand(rows); return readHand({ bones, points: seen(bones), side }, 16 / 9, before); };
  let last; const row = Array.from({ length: 6 }, () => (last = read(FIST, 'Left', last)).right); assert.deepEqual(row, [false, false, false, true, true, true]);
  last = read(FIST, 'Right'); assert.ok(last.sure); for (let i = 0; i < 8; i++) last = read(FIST, 'Left', last); assert.equal(last.right, true);
});

test('ein Handteller, der für ein, zwei Bilder umklappt, bleibt in seiner Lage, eine echte Drehung kommt an', () => {
  const over = hand(FIST, ([x, y, z]) => [-x, y, -z]), start = hand(FIST), read = (bones, before, t) => readHand({ bones, points: seen(bones), side: 'Right', t }, 16 / 9, before), one = read(start, undefined, 0);
  let last = read(over, one, 33); assert.equal(last.bones, start); last = read(over, last, 66); assert.equal(last.bones, start); assert.equal(read(start, last, 99).bones, start);
  assert.equal(read(over, last, 99).bones, over, 'drittes Bild'); assert.equal(read(over, read(over, one, 150), 300).bones, over, 'wenige Bilder je Sekunde');
});

test('das offene Ende des Ärmels ist nirgends auf der Bühne zu sehen, auch wenn der Arm weit in den Raum greift', () => {
  let longest = 0;
  for (const room of Object.values(ROOMS)) for (const [w, h] of [[1280, 800], [390, 700], [1100, 420]]) for (const rows of [FIST, VICTORY]) for (const z of [0.5, 0.7, 0.9, 1.2]) for (const px of [0.05, 0.5, 0.95]) for (const py of [0.08, 0.5, 0.95]) {
    const side = Math.max(w, h), view = { left: (w - side) / 2, top: h - side, side, w, h }, at = locate(room, (px * w - view.left) / side, (py * h - view.top) / side, z), shape = forearm(handPose(hand(rows), true), at), long = sleeve(shape, at, room, view);
    const across = cross(shape.arm, [0.3, 0.5, 0.8]), one = across.map((v) => v / size(across)), two = cross(shape.arm, one); longest = Math.max(longest, long);
    for (let a = 0; a < 6.28; a += 0.4) {
      const [x, y, deep] = [0, 1, 2].map((k) => [at.x, at.y, at.z][k] + shape.spots[k] + shape.arm[k] * long + 0.05 * (one[k] * Math.cos(a) + two[k] * Math.sin(a))), p = project(room, x, y, deep), sx = view.left + p.u * side, sy = view.top + p.v * side;
      assert.ok(!(p.scale > 0) || 0.08 * p.scale > 1 || sx < 0 || sx > w || sy < 0 || sy > h, `${room.name} ${w}x${h}, Tiefe ${z}, Stelle ${px}/${py}: Ende bei ${sx.toFixed()}/${sy.toFixed()}, Länge ${long.toFixed(2)}`);
    }
  }
  assert.ok(longest > SLEEVE && longest < 1.8, `längster Ärmel ${longest}`);
});
