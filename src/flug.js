import { ARM, BALL, BIN, FAN } from './raum.js';

export const REACH = 0.85;  // m, so weit neben den Eimer lässt sich zielen
export const STEP = 1 / 240;
export const START = { x: 0, y: 1.1, z: ARM };
const FALL = 5.6;           // m/s², zerknülltes Papier wirkt leichter als ein Stein
const DRAG = 0.4;           // Luftwiderstand je Meter, ein Blatt A4 käme mit 8 cm Durchmesser auf 0,36 und mit 11 cm auf 0,68
const GUST = 5.3;           // m/s am Gitter je Windstärke
export const WIDEN = 0.55;  // m, um so viel wächst der Halbmesser des Strahls je Meter
const TURN = 32 * Math.PI / 180, SIDE = Math.cos(TURN), FRONT = -Math.sin(TURN), GRILLE = 0.15; // So steht der Ventilator in den Raumbildern: 32° zum Spieler gedreht, das Gitter 15 cm vor der Stange
const STILL = { x: 0, z: 0 };
const limit = (v, most) => Math.min(Math.max(v, -most), most);

// Mitte des Gitters und Richtung, in die es bläst. Wind von links ist positiv, dann steht der Ventilator links.
export function blower(room, wind) {
  const side = Math.sign(wind);
  return { at: { x: side * (SIDE * GRILLE - FAN.x), y: FAN.y, z: room.far - FAN.back + FRONT * GRILLE }, way: { x: side * SIDE, z: FRONT } };
}
// Luft in m/s an einer Stelle. Der Strahl wird mit der Strecke breiter und im selben Maß langsamer. Hinter dem Gitter und im Eimer steht sie.
export function air(room, wind, p) {
  if (!wind) return STILL;
  const { at, way } = blower(room, wind), x = p.x - at.x, y = p.y - at.y, z = p.z - at.z, along = x * way.x + z * way.z;
  if (along < 0 || (p.y < BIN.height && Math.hypot(p.x, p.z - room.far) < BIN.top)) return STILL;
  const wide = FAN.radius + WIDEN * along, fast = GUST * Math.abs(wind) * FAN.radius / wide * Math.exp((along * along - x * x - y * y - z * z) / (wide * wide));
  return { x: fast * way.x, z: fast * way.z };
}
// Ein Zeitschritt in der Luft. Gebremst wird gegenüber der Luft, darum schiebt der Strahl das Knäuel, bis es mit ihm fliegt.
function move(p, v, room, wind) {
  const w = air(room, wind, p), x = v.x - w.x, z = v.z - w.z, slow = Math.min(DRAG * Math.sqrt(x * x + v.y * v.y + z * z) * STEP, 1);
  v.x -= slow * x; v.y -= slow * v.y + FALL * STEP; v.z -= slow * z;
  p.x += v.x * STEP; p.y += v.y * STEP; p.z += v.z * STEP;
}

// Sucht a und b, bei denen beide Fehler verschwinden. Wie die Fehler auf a und b antworten, misst es einmal und bessert es danach
// mit jedem Schritt nach (Verfahren von Broyden), so reicht ein Flug je Runde. most begrenzt den Sprung.
function solve(miss, a, b, most) {
  const h = 1e-3, near = () => Math.abs(u) + Math.abs(v) < 1e-4;
  let [u, v] = miss(a, b);
  if (near()) return [a, b];
  const [ua, va] = miss(a + h, b), [ub, vb] = miss(a, b + h);
  let p = (ua - u) / h, q = (ub - u) / h, r = (va - v) / h, s = (vb - v) / h;
  for (let round = 0; round < 30 && !near(); round++) {
    const det = p * s - q * r || 1e-9, da = limit((v * q - u * s) / det, most), db = limit((u * r - v * p) / det, most);
    a += da; b += db;
    const [un, vn] = miss(a, b), way = da * da + db * db || 1, eu = (un - u - p * da - q * db) / way, ev = (vn - v - r * da - s * db) / way;
    p += eu * da; q += eu * db; r += ev * da; s += ev * db; u = un; v = vn;
  }
  return [a, b];
}
// Tempo nach oben und nach vorn bei Kraft 1: ohne Wind nach der Flugzeit des Raums genau in der Eimermitte. need() und fly() fragen je Bild nach derselben Stelle.
let known = {};
function lob(room, from) {
  const { far, time } = room;
  if (known.room === room && known.y === from.y && known.z === from.z) return known;
  const [up, ahead] = solve((y, z) => {
    const p = { ...from, x: 0 }, v = { x: 0, y, z };
    for (let t = STEP / 2; t < time; t += STEP) move(p, v, room, 0);
    return [p.y - BIN.height, p.z - far];
  }, (BIN.height - from.y) / time + FALL * time / 2, (far - from.z) / time, 3);
  return known = { room, y: from.y, z: from.z, up, ahead };
}
const release = ({ up, ahead }, slope, force) => ({ x: slope * ahead * force, y: up * force, z: ahead * force });

// Der Wurf, der trotz Wind in die Eimermitte fällt.
export function need(room, wind, from = START) {
  const speed = lob(room, from);
  const [slope, force] = solve((s, f) => {
    const p = { ...from }, v = release(speed, s, f);
    let last;
    do { last = { ...p }; move(p, v, room, wind); } while (v.y > 0 || p.y > BIN.height);
    const rest = (BIN.height - p.y) / (last.y - p.y);
    return [p.x + (last.x - p.x) * rest, p.z + (last.z - p.z) * rest - room.far];
  }, -from.x / (room.far - from.z), 1, 0.08);
  return { slope, force };
}

// Rechnet einen Wurf vollständig aus. slope: Meter zur Seite je Meter nach vorn. force: 1 reicht ohne Wind genau bis zum Eimer, weniger ist zu kurz, mehr zu weit.
// wind: Stärke, von links positiv. from: wo das Knäuel die Hand verlässt.
export function fly(room, { slope = 0, force = 1, wind = 0, from = START } = {}) {
  const { far } = room, p = { ...from }, path = [{ ...p }], v = release(lob(room, from), slope, force);
  let hit = false, first = 0, seen = 0, calm = 0;
  for (let i = 1; i < 6 / STEP && calm < 40; i++) {
    move(p, v, room, wind);
    const touch = collide(p, v, far);
    if (touch && !first) first = i;
    if (p.y < BIN.height - BALL && Math.hypot(p.x, p.z - far) < BIN.top) hit = true;
    if (!seen && (hit || p.y < BALL + 0.005)) seen = i;
    calm = p.y < BALL + 0.02 && Math.hypot(v.x, v.y, v.z) < 0.25 ? calm + 1 : 0;
    path.push({ ...p });
  }
  return { path, hit, first, seen }; // first: erste Berührung, seen: ab hier sieht man, wie es ausging
}

// Fallen gelassen: ein Stück Fall mit einem kleinen Hüpfer auf dem Tisch. p.y Höhe, p.v Tempo nach oben, floor: Höhe im Liegen. Wahr, sobald es liegt.
export function drop(p, floor, time) {
  p.v -= FALL * time; p.y += p.v * time;
  if (p.y > floor) return false;
  p.y = floor; p.v = p.v < -0.6 ? -p.v * 0.32 : 0;
  return !p.v;
}

// Boden, Rückwand und Eimer: Mantel als Kegelstumpf, oben ein runder Rand.
function collide(p, v, far) {
  let touch = false;
  const bounce = (nx, ny, nz, deep, keep, rub) => {
    p.x += nx * deep; p.y += ny * deep; p.z += nz * deep;
    const into = v.x * nx + v.y * ny + v.z * nz;
    if (into < 0) for (const [k, n] of [['x', nx], ['y', ny], ['z', nz]]) v[k] = (v[k] - into * n) * rub - into * n * keep;
    touch = true;
  };
  const dx = p.x, dz = p.z - far, r = Math.hypot(dx, dz) || 1e-9, nx = dx / r, nz = dz / r;
  if (p.y > BIN.height) {
    const out = r - BIN.top, up = p.y - BIN.height, d = Math.hypot(out, up);
    if (d < BALL) bounce(nx * out / d, up / d, nz * out / d, BALL - d, 0.2, 0.9);
  } else {
    const wall = BIN.bottom + (BIN.top - BIN.bottom) * p.y / BIN.height, gap = r - wall;
    if (gap >= 0 && gap < BALL) bounce(nx, 0, nz, BALL - gap, 0.35, 0.85);
    else if (gap < 0 && gap > -BALL) bounce(-nx, 0, -nz, BALL + gap, 0.3, 0.8);
  }
  if (p.y < BALL) bounce(0, 1, 0, BALL - p.y, 0.32, 0.8);
  if (p.z > far + 0.9 - BALL) bounce(0, 0, -1, p.z - far - 0.9 + BALL, 0.1, 0.8);
  return touch;
}
