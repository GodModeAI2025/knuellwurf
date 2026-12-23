// Aus den 21 Handpunkten der Erkennung werden Knochenmatrizen für das Handmodell. Ohne Browser prüfbar, Strecken in Metern.
// Gerechnet wird immer eine rechte Hand in den Achsen von MediaPipe, die linke wird davor und danach gespiegelt.
// Beide Achsenkreuze, MediaPipe und Modell, sind rechtshändig. Erst die fertigen Matrizen wechseln mit (-x, -y, -z) in den Raum.
import REST from '../modell/hand/gelenke.js';
import { EYE, project } from './raum.js';

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => add(a, b, -1), size = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = size(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mean = (list) => list.reduce((sum, p) => add(sum, p, 1 / list.length), [0, 0, 0]), clamp = (v, low, high) => Math.min(Math.max(v, low), high), smooth = (low, high, v) => { const t = clamp((v - low) / (high - low), 0, 1); return t * t * (3 - 2 * t); };
// Drehungen liegen als drei Spalten vor.
const apply = (m, v) => add(add([m[0][0] * v[0], m[0][1] * v[0], m[0][2] * v[0]], m[1], v[1]), m[2], v[2]), chain = (a, b) => b.map((column) => apply(a, column)), back = (m) => [0, 1, 2].map((i) => [m[0][i], m[1][i], m[2][i]]);
const spin = (axis, cos, sin) => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => add(add([v[0] * cos, v[1] * cos, v[2] * cos], cross(axis, v), sin), axis, dot(axis, v) * (1 - cos)));
// Kürzeste Drehung von Richtung a nach Richtung b.
const turn = (a, b) => { const axis = cross(a, b), sin = size(axis); return sin < 1e-6 ? spin([1, 0, 0], 1, 0) : spin(unit(axis), dot(a, b), sin); };

// Gelenke im Modell: 0 Handgelenk, 1 bis 4 Daumen, dann je Finger Mittelhand, drei Glieder und Spitze, 25 Unterarm.
const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14], [15, 16, 17, 18, 19], [20, 21, 22, 23, 24]], ARM = 25, KNUCKLES = [6, 11, 16, 21];

// Rahmen des Handtellers als Spalten: zum kleinen Finger, zu den Fingern, aus der Handfläche heraus.
function frame(wrist, [a, b, c, d]) {
  const up = unit(sub(mean([a, b, c, d]), wrist)), side = add(sub(d, a), sub(c, b), 1 / 3), palm = unit(cross(up, side));
  return [cross(palm, up), up, palm];
}
const RESTING = frame(REST[0], KNUCKLES.map((i) => REST[i])), PALM = back(RESTING);
// Achsen, um die sich Daumen und Finger in der Ruhelage beugen.
const HINGES = [[-0.86, 0.5, 0.07], ...FINGERS.slice(1).map(([, a, b]) => unit(cross(sub(REST[b], REST[a]), RESTING[2])))];

// Wie deutlich sich Finger und Daumen zu der Seite beugen, die bei einer rechten Hand die Handfläche ist. Bei einer linken kommt es negativ heraus.
function lean(p) {
  const palm = frame(p[0], [p[5], p[9], p[13], p[17]])[2], long = size(sub(p[9], p[0]));
  return [[4, 1], [8, 5], [12, 9], [16, 13], [20, 17]].reduce((sum, [tip, root]) => sum + dot(sub(p[tip], p[root]), palm), 0) / long;
}
const list = (bones) => bones.map(({ x, y, z }) => [x, y, z]), upright = (image, aspect) => image.map(({ x, y, z }) => [x * aspect, y, z * aspect]); // Bildpunkte in Bildhöhen

// Welche Hand es wirklich ist, true heißt rechts. Die Kennung nennt bei ungespiegeltem Kamerabild die echte Hand, liegt aber manchmal lange daneben.
// Die Punkte irren sich anders: Sie verwechseln vorn und hinten. Darum wechselt die Hand nur, wenn sich beide einig sind. before: die letzte Antwort für diese Hand.
export function rightHand(bones, label, before) {
  const named = label === 'Right', clear = lean(list(bones));
  return typeof before !== 'boolean' || (clear > 0 === named && Math.abs(clear) > 0.5) ? named : before;
}

// Zeigt der Handrücken zur Kamera und die Finger nach vorn, geraten die Weltpunkte manchmal ganz falsch, während die Bildpunkte stimmen. Passen beide nach Verschieben
// und Strecken nicht zusammen, kommen die Punkte aus dem Bild, auf die Knochenlängen des Modells gestreckt. Immer nur Bildpunkte wäre schlechter, ihre Tiefe ist gröber.
// image: 21 Bildpunkte von 0 bis 1, aspect: Breite durch Höhe des Kamerabilds. Ergebnis: Punkte für handPose.
const SPANS = [[0, 5], [0, 9], [0, 17], [5, 6], [9, 10], [13, 14], [6, 7], [10, 11]], JOINT = [0, 1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14, 16, 17, 18, 19, 21, 22, 23, 24], total = (points) => SPANS.reduce((sum, [a, b]) => sum + size(sub(points[a], points[b])), 0), FULL = total(JOINT.map((j) => REST[j]));
export function checkedBones(bones, image, aspect) {
  const world = list(bones), seen = upright(image, aspect), a = mean(seen), b = mean(world), flat = ([x, y], [u, v], k = 1) => [x - u * k, y - v * k];
  const from = seen.map((p) => flat(p, a)), to = world.map((p) => flat(p, b)), wide = Math.max(...[0, 1].map((k) => Math.max(...from.map((p) => p[k])) - Math.min(...from.map((p) => p[k]))));
  const fit = to.reduce((sum, p, i) => sum + p[0] * from[i][0] + p[1] * from[i][1], 0) / to.reduce((sum, p) => sum + p[0] ** 2 + p[1] ** 2, 0), off = Math.sqrt(to.reduce((sum, p, i) => sum + Math.hypot(...flat(from[i], p, fit)) ** 2, 0) / 21) / wide;
  if (fit > 0 && !(off > 0.12)) return bones;
  const k = FULL / total(seen);
  return seen.map((p) => { const [x, y, z] = add(b, sub(p, a), k); return { x, y, z }; }); // gleiche Mitte wie die Weltpunkte, sonst sähe der Wechsel wie ein Ruck der ganzen Hand aus
}

// Alles, was ein Kamerabild über eine Hand sagt: hand trägt bones (Weltpunkte), points (Bildpunkte) und side (Kennung), before ist die letzte Antwort für dieselbe Hand.
// Die erste Kennung gilt nur vorläufig. Bis ihr Weltpunkte und Bildpunkte einmal zustimmen, zählt nach vier klaren Bildern in Folge, was beide sagen.
// Dreht sich der Handteller von einem Bild zum nächsten um mehr als 60 Grad, ist es meist ein Messfehler. Es zählt erst beim dritten Bild oder nach 120 ms, bis dahin bleibt die letzte Lage.
export function readHand({ bones, points, side, t }, aspect, before) {
  const next = checkedBones(bones, points, aspect), named = side === 'Right', p = list(next), palm = frame(p[0], [p[5], p[9], p[13], p[17]])[2];
  if (before?.palm && dot(palm, before.palm) < 0.5) {
    const same = before.odd && dot(palm, before.odd.palm) > 0.5, odd = { palm, count: same ? before.odd.count + 1 : 1, t: same ? before.odd.t : t };
    if (odd.count < 2 || (odd.count < 3 && !(t - odd.t > 120))) return { ...before, odd };
  }
  if (before?.sure) return { bones: next, right: rightHand(bones, side, before.right), sure: true, palm };
  const [a, b] = [list(bones), upright(points, aspect)].map(lean), clear = a * b > 0 && Math.min(Math.abs(a), Math.abs(b)) > 0.5, sure = clear && a > 0 === named, row = clear ? (before?.row ?? 0) + 1 : 0;
  return { bones: next, right: sure ? named : row > 3 ? a > 0 : before?.right ?? named, sure, row, palm };
}

// Glättet nur, was langsam ist: Je schneller sich ein Punkt bewegt, desto weniger hält ihn die Vergangenheit fest.
const STILL = 1, QUICK = 30; // Grenzfrequenz in Hertz bei ruhiger Hand und Zuwachs je m/s
function steady(points, before, time) {
  const part = (hertz) => 1 - Math.exp(-2 * Math.PI * hertz * time), feel = part(8);
  const pace = points.map((p, i) => add(before.pace[i], sub(sub(p, before.raw[i]).map((v) => v / time), before.pace[i]), feel));
  return { pace, points: points.map((p, i) => add(before.points[i], sub(p, before.points[i]), part(STILL + QUICK * size(pace[i])))) };
}

// In der Faust misst die Erkennung die Glieder zu kurz. Mit echten Knochenlängen bliebe sie hohl, darum schließen sich die ersten beiden Gelenke ganz, sobald ein Finger
// deutlich eingerollt ist. Das letzte Glied behält seine gemessene Richtung, denn manche Faust hat flach angelegte Kuppen.
// Bei einer halb offenen Hand sind die Kuppen genauso stark gekrümmt, nur das Grundgelenk noch nicht. Beim kleinen Finger wird es zu flach gemessen, für ihn zählt darum das des Ringfingers mit (beside).
const SIDE = Math.sin(5 * Math.PI / 180); // So weit gibt ein Fingergelenk höchstens zur Seite nach. Gemessen werden oft 10 bis 30 Grad, damit sähen die Finger gebrochen aus.
const FIST = [1.55, 1.9], ROLLED = [2.2, 2.9], ROOT = [0.6, 1]; // Beugung in der Faust, dazu Beginn und Ende des Übergangs: alle Gelenke zusammen (das letzte halb) und das Grundgelenk
function tighten(aims, [side, up], beside) {
  const bends = aims.map((way, k) => { const before = k ? aims[k - 1] : up; return Math.atan2(dot(cross(way, before), side), dot(way, before)); }), root = Math.max(bends[0], beside);
  const curl = bends[0] + bends[1] + bends[2], part = smooth(...ROLLED, root + bends[1] + bends[2] / 2) * smooth(...ROOT, root);
  let more = 0;
  if (part) aims.forEach((way, k) => { more += part * ((FIST[k] ?? clamp(curl - FIST[0] - FIST[1], 0, 1.2)) - bends[k]); aims[k] = apply(spin(side, Math.cos(more), -Math.sin(more)), way); });
  return [bends, part];
}

// Die engste Stelle zwischen dem Endglied des Daumens und Zeige- oder Mittelfinger: Punkt am Daumen und Weg von dort zum Finger. at liefert die Handpunkte nach ihrer Nummer.
const TOUCH = 0.016; // So weit liegen die Knochen auseinander, wenn sich die Haut gerade berührt.
function gap(at) {
  const nearest = (p, a, b) => { const way = sub(b, a); return add(a, way, clamp(dot(sub(p, a), way) / dot(way, way), 0, 1)); };
  return [5, 6, 7, 9, 10].map((i) => { let p = mean([at(3), at(4)]), q; for (let n = 0; n < 8; n++) { q = nearest(p, at(i), at(i + 1)); p = nearest(q, at(3), at(4)); } return [p, sub(q, p)]; }).reduce((a, b) => size(b[1]) < size(a[1]) ? b : a);
}

// before und t (Millisekunden) sind freiwillig: die letzte Haltung derselben Hand, dann wird geglättet.
export function handPose(bones, right, before, t = 0) {
  let raw = list(bones).map(([x, y, z]) => [right ? x : -x, y, z]);
  if (!raw.flat().every(Number.isFinite)) return before ?? null; // Ein ungültiger Wert bliebe sonst über die Glättung für immer in der Spur.
  const time = before ? (t - before.track.t) / 1000 : 0, soon = time > 0 && time < 0.25, last = soon && before.mirror === !right ? before.track : null;
  // Aus einem einzelnen Bild ist die Tiefe zweideutig. Krümmen sich die Finger zum Handrücken, hat die Erkennung vorn und hinten vertauscht.
  const other = raw.map(([x, y, z]) => [x, y, -z]), facing = (p) => frame(p[0], [p[5], p[9], p[13], p[17]])[2];
  if (2 * lean(raw) + 0.7 + (last ? 1.5 * (dot(facing(raw), last.palm) - dot(facing(other), last.palm)) : 0) < 0) raw = other;
  const { points: p, pace } = last ? steady(raw, last, time) : { points: raw, pace: raw.map(() => [0, 0, 0]) };
  const now = frame(p[0], [p[5], p[9], p[13], p[17]]), palm = chain(now, PALM), turns = Array(26).fill(palm), spots = Array(26);
  spots[0] = spots[ARM] = [0, 0, 0];
  let curl = 0, beside = 0, shut = 0; // wie weit sich die vier Finger im Mittel krümmen, eine Faust kommt auf etwa 4
  FINGERS.forEach((joints, f) => {
    const aims = [1, 2, 3].map((k) => unit(sub(p[f * 4 + k + 1], p[f * 4 + k])));
    if (f) { const [bends, part] = tighten(aims, now, f === 4 ? beside : 0); if (f === 1) shut = part; beside = bends[0]; curl += (bends[0] + bends[1] + bends[2]) / 4; }
    const fold = add(cross(aims[0], aims[1]), cross(aims[1], aims[2]));
    let from = 0, m = palm, axis = null;
    joints.forEach((j, k) => {
      spots[j] = add(spots[from], apply(m, sub(REST[j], REST[from]))); from = j;
      const bone = f ? k - 1 : k; // Der Mittelhandknochen hat keinen eigenen Messpunkt und geht mit dem Handteller.
      if (bone >= 0 && bone < 3) {
        const rest = unit(sub(REST[joints[k + 1]], REST[j])), off = axis ? dot(aims[bone], axis) : 0, aim = off ? unit(add(aims[bone], axis, SIDE * Math.tanh(off / SIDE) - off)) : aims[bone];
        m = chain(turn(apply(m, rest), aim), m);
        // Das erste Glied rollt so weit um sich selbst, dass das Scharnier der nächsten quer zur Beugung steht. Bei geradem Finger zählt der Handteller.
        if (!bone) { const hinge = apply(m, HINGES[f]), goal = add(fold, hinge, 0.5), roll = clamp(Math.atan2(dot(cross(hinge, goal), aim), dot(hinge, goal)), -0.6, 0.6); m = chain(spin(aim, Math.cos(roll), Math.sin(roll)), m); if (f) axis = apply(m, HINGES[f]); }
      }
      turns[j] = m;
    });
  });
  // Schließt sich der Zeigefinger weiter als gemessen, hinge ein anliegender Daumen in der Luft. Er folgt, bis er wieder anliegt. Ein abgespreizter bleibt, wo er ist.
  const lies = shut && shut * smooth(0.006, 0, size(gap((i) => p[i])[1]) - TOUCH);
  if (lies) for (let n = 0; n < 3; n++) {
    const [from, way] = gap((i) => spots[JOINT[i]]), arm = sub(from, spots[1]), m = turn(unit(arm), unit(add(arm, unit(way), clamp(size(way) - TOUCH, 0, 0.02) * lies)));
    FINGERS[0].forEach((j) => { spots[j] = add(spots[1], apply(m, sub(spots[j], spots[1]))); turns[j] = chain(m, turns[j]); });
  }
  const middle = mean([spots[0], spots[6], spots[21]]), room = ([x, y, z]) => [right ? -x : x, -y, -z], skin = new Float32Array(26 * 16), places = new Float32Array(26 * 3);
  turns.forEach((m, j) => { const spot = room(sub(spots[j], middle)); place(skin, j, m.map(room), spot); places.set(spot, j * 3); });
  const held = hold(spots, now, curl, soon && before.grip.radius, time), grip = room(sub(held.spot, middle));
  const pose = { skin, spots: places, mirror: !right, grip: { x: grip[0], y: grip[1], z: grip[2], radius: held.radius }, track: { t, raw, points: p, pace, palm: now[2] } };
  return { ...pose, ...forearm(pose, { x: right ? 0.1 : -0.1, y: 1.1, z: 0.5 }) };
}

// Wo ein Papierknäuel in dieser Hand liegt: auf dem Handteller, vor den Fingerwurzeln. Je weiter sich die Finger krümmen, desto kleiner wird es gedrückt und desto weiter
// rutscht es zu Daumen und Zeigefinger, sonst sähe man es von hinten gar nicht. was und time: letzter Radius und Sekunden seither. Papier gibt nicht schlagartig nach und geht langsamer wieder auf.
const BIG = 0.055, SMALL = 0.042, FLESH = 0.02, PRESS = 0.12, SPRING = 0.04;
function hold(spots, [side, up, palm], curl, was, time) {
  const goal = BIG + (SMALL - BIG) * smooth(1.2, 3.6, curl), radius = was ? clamp(goal, was - PRESS * time, was + SPRING * time) : goal, slip = Math.min((BIG - radius) / (BIG - SMALL) * 2.5, 1);
  return { spot: add(add(add(mean(KNUCKLES.map((j) => spots[j])), up, -0.012 + 0.03 * slip), side, -0.005 - 0.024 * slip), palm, FLESH + radius), radius };
}

// Um das Papier herum lassen sich die Finger nur so weit schließen, bis sie es berühren. Wer die leere Hand zur Faust ballt, hält es also trotzdem glaubhaft.
// paper liegt relativ zum Ursprung der Hand. Solange es noch heranfliegt, greift das nur zum Teil.
const THICK = [0.0115, 0.0095, 0.0075]; // Halbmesser der Glieder
export function clasp(pose, paper) {
  const near = paper ? smooth(0.07, 0.02, Math.hypot(paper.x - pose.grip.x, paper.y - pose.grip.y, paper.z - pose.grip.z)) : 0;
  if (!near) return pose;
  const skin = new Float32Array(pose.skin), spots = new Float32Array(pose.spots), spot = (j) => [spots[j * 3], spots[j * 3 + 1], spots[j * 3 + 2]], part = (j) => [0, 1, 2].map((c) => [...skin.subarray(j * 16 + c * 4, j * 16 + c * 4 + 3)]), ball = [paper.x, paper.y, paper.z];
  const up = unit(sub(mean(KNUCKLES.map(spot)), spot(0))), across = sub(spot(21), spot(6)), over = unit(add(across, up, -dot(across, up)));
  FINGERS.forEach((all, f) => {
    const joints = f ? all.slice(1) : all;
    // Ein Finger am Rand des Papiers streift es nur und spränge zwischen ganz offen und ganz zu. Darum wird für Finger in ihrer Ebene gerechnet, der Schnitt durch das Papier
    // schrumpft dort höchstens auf vier Fünftel, und wer weiter außen liegt (aside), macht die Bewegung nur zum Teil mit (firm).
    const aside = f ? Math.abs(dot(sub(ball, spot(joints[0])), over)) : 0;
    let before = f ? up : null, spare = 0; // so weit wie sich ein Finger an der Wurzel öffnen musste, darf er weiter vorn wieder zugreifen
    for (let k = 0; k < 3; k++) {
      const root = spot(joints[k]), way = sub(spot(joints[k + 1]), root), aim = sub(ball, root), whole = !f && !k; // Der Daumen weicht zuerst als Ganzes zur Seite aus.
      const axis = whole ? unit(cross(over, sub(spot(joints[2]), root))) : unit(apply(part(joints[k]), HINGES[f])), open = (angle) => spin(axis, Math.cos(angle), Math.sin(angle) * (pose.mirror && !whole ? -1 : 1));
      const reach = paper.radius * 0.93 + THICK[k], firm = smooth(reach + 0.004, reach - 0.006, aside), disc = Math.sqrt(reach ** 2 - Math.min(aside, reach * 0.6) ** 2);
      // Wie viel Luft zwischen Papier und Glied bleibt. An der Wurzel des Glieds hilft Drehen nicht, darum zählt erst das Stück danach.
      const pieces = (whole ? [0, 1, 2] : [k]).map((q) => [sub(spot(joints[q]), root), sub(spot(joints[q + 1]), spot(joints[q])), q === k ? 0.45 : 0]);
      const room = (angle) => { const m = open(angle); return Math.min(...pieces.map(([from, along, low]) => { const a = sub(aim, apply(m, from)), b = apply(m, along), off = sub(a, b.map((v) => v * clamp(dot(a, b) / dot(b, b), low, 1))); return size(f ? add(off, axis, -dot(off, axis)) : off) - disc; })); };
      // Jedes Glied kommt gestreckt von außen und schließt sich, bis es das Papier berührt oder so weit ist wie gemessen. Vom gemessenen Winkel aus gesucht bliebe es manchmal unter dem Papier hängen.
      let angle = before ? Math.acos(clamp(dot(unit(before), unit(way)), -1, 1)) : 1.1, now = room(angle);
      while (now > 0 && angle > -spare) { const next = room(angle - 0.05); if (angle <= 0 && next > now) break; angle -= next < 0 ? 0.05 * now / (now - next) : 0.05; now = next; }
      angle = Math.max(angle, -spare); angle = angle * firm - spare * (1 - firm); spare += angle;
      if (angle) { const m = open(angle * near); for (const j of joints.slice(k)) { const at = add(root, apply(m, sub(spot(j), root))); place(skin, j, chain(m, part(j)), at); spots.set(at, j * 3); } }
      before = sub(spot(joints[k + 1]), root);
    }
  });
  return { ...pose, skin, spots };
}

// Trägt eine Hautmatrix ein: Drehung um das Gelenk j, das danach bei spot liegt.
function place(skin, j, turn_, spot) {
  const shift = sub(spot, apply(turn_, REST[j]));
  [...turn_, shift].forEach((column, c) => skin.set([...column, c === 3 ? 1 : 0], j * 16 + c * 4));
}

// Der Unterarm zeigt vom Handgelenk zum geschätzten Ellbogen, gemischt mit der Handrichtung. Dafür muss man wissen, wo die Hand im Raum ist.
// Ergebnis: neue Hautmatrizen und die Richtung des Unterarms.
const BEND = 60 * Math.PI / 180, LEAN = 32 * Math.PI / 180;
export function forearm({ skin, spots, mirror }, at) {
  const s = mirror ? -1 : 1, wrist = [spots[0], spots[1], spots[2]], hand = [0, 1, 2].map((c) => [...skin.subarray(c * 4, c * 4 + 3)]);
  const straight = unit(sub(wrist, mean(KNUCKLES.map((j) => [...spots.subarray(j * 3, j * 3 + 3)])))), elbow = unit(sub([0.25 * s, EYE - 0.52, 0.12], add([at.x, at.y, at.z], wrist)));
  // Nach vorn und hinten knickt das Handgelenk bis etwa 60 Grad, zur Seite nur bis 32.
  const all = Math.acos(clamp(dot(straight, elbow), -1, 1)), axis = unit(cross(straight, elbow)), aside = Math.min(Math.abs(dot(axis, apply(hand, RESTING[2]))), 1), most = 1 / Math.hypot(Math.sqrt(1 - aside * aside) / BEND, aside / LEAN), bend = most * Math.tanh(all * 0.8 / most), m = spin(axis, Math.cos(bend), Math.sin(bend)), next = new Float32Array(skin);
  place(next, ARM, chain(m, hand), wrist);
  return { skin: next, spots, arm: apply(m, straight) };
}

// Wie lang der Ärmel sein muss, damit sein offenes Ende nie zu sehen ist: bis er die Bühne verlässt oder nah am Auge vorbei ist. SLEEVE ist die Länge im Modell ab Handgelenk.
export const SLEEVE = 0.5;
export function sleeve({ spots, arm }, at, room, { left, top, side, w, h }) {
  const out = (k) => {
    const p = project(room, at.x + spots[0] + arm[0] * k, at.y + spots[1] + arm[1] * k, at.z + spots[2] + arm[2] * k), x = left + p.u * side, y = top + p.v * side, r = 0.08 * p.scale * side;
    return !(p.scale > 0) || r > side || x < -r || x > w + r || y < -r || y > h + r;
  };
  let short = SLEEVE, long = 1.8;
  if (out(short)) return short;
  for (let i = 0; i < 12; i++) { const mid = (short + long) / 2; if (out(mid)) long = mid; else short = mid; }
  return long;
}
