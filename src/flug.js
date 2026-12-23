import { ARM, BALL, BIN } from './raum.js';

export const REACH = 0.85;  // m, so weit neben den Eimer lässt sich zielen
export const STEP = 1 / 240;
const FALL = 5.6;           // m/s², zerknülltes Papier wirkt leichter als ein Stein
const PUSH = 0.115;         // m Abtrieb am Eimer je Windstärke
export const START = { x: 0, y: 1.1, z: ARM };
export const drift = (wind) => wind * PUSH;

// Rechnet einen Wurf vollständig aus. aim: Stelle am Eimer in Metern, die er ohne Wind träfe. wind: Stärke, von links positiv.
// force: 1 reicht genau bis zum Eimer, weniger ist zu kurz, mehr zu weit. from: wo das Knäuel die Hand verlässt.
export function fly(room, aim, wind, { force = 1, from = START } = {}) {
  const { far, time } = room, p = { ...from }, path = [{ ...p }];
  const v = { x: (aim - p.x) / time * force, y: ((BIN.height - p.y) / time + FALL * time / 2) * force, z: (far - p.z) / time * force };
  const push = 2 * drift(wind) / time ** 2;
  let hit = false, first = 0, seen = 0, calm = 0;
  for (let i = 1; i < 6 / STEP && calm < 40; i++) {
    const free = !first;
    v.y -= FALL * STEP;
    if (free) v.x += push * STEP;
    p.x += v.x * STEP; p.y += v.y * STEP; p.z += v.z * STEP;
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
    if (d < BALL) bounce(nx * out / d, up / d, nz * out / d, BALL - d, 0.4, 0.9);
  } else {
    const wall = BIN.bottom + (BIN.top - BIN.bottom) * p.y / BIN.height, gap = r - wall;
    if (gap >= 0 && gap < BALL) bounce(nx, 0, nz, BALL - gap, 0.35, 0.85);
    else if (gap < 0 && gap > -BALL) bounce(-nx, 0, -nz, BALL + gap, 0.3, 0.8);
  }
  if (p.y < BALL) bounce(0, 1, 0, BALL - p.y, 0.32, 0.8);
  if (p.z > far + 0.9 - BALL) bounce(0, 0, -1, p.z - far - 0.9 + BALL, 0.3, 0.8);
  return touch;
}
