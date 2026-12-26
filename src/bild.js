// Zeichnet Raum, Eimer, Ventilator und Knäuel. Alles hängt an project(), damit Bild und Flug zusammenpassen.
import { WIPE, pace } from './schwung.js';
import { ARM, BALL, BIN, FAN, locate, project } from './raum.js';
import { lens } from './gesture.js';
import { STEP, WIDEN, air, blower, drop } from './flug.js';
import { strong } from './grafik.js';
import { handPainter, surroundings } from './handbild.js';
import { BALL_COLUMNS, BALL_FRAMES, DESKS, FAN_FRAMES, PICTURES } from '../raum/bilder.js';

const DESK = 0.24; // Höhe des Tischbilds, Anteil am Raumbild
const JET = 2.2; // m, so weit ist der Luftstrahl zu sehen
const PALM = ARM - 0.07; // Der Handteller ruht hinter dem Knäuel, die Finger reichen darum herum.
const GOLD = '#ffc84a', DARK = '#0d1216', FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
const load = (src) => Object.assign(new Image(), { src });
// Nur der gewählte Raum liegt entpackt im Speicher, alle drei zusammen wären für manches Telefon zu viel.
let art = null;
function enter(key) {
  if (art?.key === key) return;
  const p = PICTURES[key], pictures = [p.picture, p.bin, p.front, p.near, p.distant, p.still.left.picture, p.still.right.picture, p.fan.left.picture, p.fan.right.picture, DESKS[key]].map(load);
  const [picture, bin, front, near, distant, stillLeft, stillRight, fanLeft, fanRight, desk] = pictures;
  const next = art = {
    ...p, key, picture, bin, front, near, distant, desk, ready: false, still: { left: stillLeft, right: stillRight }, fan: { left: fanLeft, right: fanRight },
    stillBox: { left: p.still.left.box, right: p.still.right.box }, fanBox: { left: p.fan.left.box, right: p.fan.right.box },
  };
  Promise.all(pictures.map((image) => image.decode())).then(() => { next.deep = shade(distant); next.dim = p.shade && shade(distant, `rgb(${p.shade.color})`); next.around = surroundings(picture); next.ready = true; }, () => {});
}
// Im Eimer kommt kaum Licht an. Mit color: dasselbe Bild im Schatten des Raums.
function shade(image, color) {
  const c = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight }), g = c.getContext('2d');
  g.drawImage(image, 0, 0); g.globalCompositeOperation = color ? 'multiply' : 'source-atop'; g.fillStyle = color ?? '#0b0e1080'; g.fillRect(0, 0, c.width, c.height);
  if (color) { g.globalCompositeOperation = 'destination-in'; g.drawImage(image, 0, 0); }
  return c;
}
const clamp = (v, low, high) => Math.min(Math.max(v, low), high);
const noise = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }; // fester Zufall je Nummer

// Baumwolle vom dunklen Rand bis zum Licht.
const COTTON = Array.from({ length: 12 }, (_, n) => { const stops = [[84, 76, 70], [168, 158, 148], [222, 214, 204], [250, 246, 239]], t = n / 11 * 3, i = Math.min(Math.floor(t), 2); return `rgb(${stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * (t - i))).join()})`; });

export function painter(back, scene) {
  const base = back.getContext('2d', { alpha: false }), pen = scene.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const glove = document.createElement('canvas'), skin = glove.getContext('2d');
  const board = document.createElement('canvas'), wood = board.getContext('2d');
  const covers = { bin: document.createElement('canvas'), front: document.createElement('canvas') };
  let w = 0, h = 0, side = 0, left = 0, top = 0, dirty = true, painted = '', turn = 0, last = 0, there = null, carry = null, brush = null, since = 0, worked = false, gone = 0, renewed = 0, veil = 1;
  const motes = Array.from({ length: 90 }, (_, i) => { const kind = i % 2 ? 'band' : 'dust'; return { kind, along: noise(i) * JET, turn: noise(i + 50) * 6.28, out: { band: 0.75, dust: 0.95 }[kind] * Math.sqrt(noise(i + 100)), size: 0.5 + noise(i + 150) }; });
  // Das quadratische Bild füllt die Bühne. Der Eimer bleibt dabei etwas unter der Mitte.
  const fit = (room) => {
    side = Math.max(w, h); left = (w - side) / 2;
    top = Math.min(0, Math.max(h - side, 0.62 * h - project(room, 0, BIN.height / 2, room.far).v * side));
  };
  const at = (room, x, y, z) => { const p = project(room, x, y, z); return { x: left + p.u * side, y: top + p.v * side, m: p.scale * side }; };
  // Was der Spieler vor sich hat: Tisch, Hand und nächstes Knäuel. Auf sehr breiten Bühnen bleibt es so groß wie sonst und sitzt am unteren Rand.
  const span = () => Math.min(Math.max(w, h), h * 1.15);
  const near = (room, x, y, z) => { const p = project(room, x, y, z), s = span(); return { x: w / 2 + (p.u - 0.5) * s, y: h - (1 - p.v) * s, m: p.scale * s }; };
  // Umkehrung von near: Stelle auf der Bühne in der Tiefe z → Punkt im Raum.
  const within = (room, { x, y, z }) => { const s = span(); return locate(room, 0.5 + (x - w / 2) / s, 1 - (h - y) / s, z); };
  const place = (box) => [left + box.x * side, top + box.y * side, box.w * side, box.h * side];
  new ResizeObserver(() => { dirty = true; }).observe(back);
  // Startet der Browser seine Grafik neu, sind alle Leinwände leer.
  for (const canvas of [back, scene]) canvas.addEventListener('contextrestored', () => { art = null; dirty = true; });

  function resize() {
    const sharp = Math.min(devicePixelRatio || 1, 2);
    w = back.clientWidth; h = back.clientHeight;
    for (const [canvas, c] of [[back, base], [scene, pen]]) { canvas.width = Math.round(w * sharp); canvas.height = Math.round(h * sharp); c.setTransform(sharp, 0, 0, sharp, 0, 0); c.imageSmoothingQuality = 'high'; }
    board.width = back.width; board.height = Math.ceil(span() * DESK * sharp); wood.setTransform(sharp, 0, 0, sharp, 0, board.height - back.height); wood.imageSmoothingQuality = 'high';
    dirty = false; painted = '';
  }

  // Wechselt der Wind die Seite, blendet der Ventilator hinüber. Sein Schatten steckt im Raumausschnitt.
  function backdrop(key, wind, now) {
    const goal = wind > 0 || (!wind && !there?.right) ? 'left' : 'right', step = clamp((now - last) / 320, 0, 1);
    if (there?.key !== key || calm.matches) there = { key, left: Number(goal === 'left'), right: Number(goal === 'right') };
    else for (const s of ['left', 'right']) there[s] = clamp(there[s] + (s === goal ? step : -step), 0, 1);
    const stills = ['left', 'right'].filter((s) => there[s] > 0), sign = [key, w, h, there.left, there.right].join(' ');
    if (painted === sign) return;
    base.drawImage(art.picture, left, top, side, side);
    for (const s of stills) { base.globalAlpha = there[s]; base.drawImage(art.still[s], ...place(art.stillBox[s])); }
    base.globalAlpha = 1; painted = sign;
    // Was den Eimer verdeckt, kommt aus dem fertigen Hintergrund: So ändert er sein Aussehen nicht, wenn ein Knäuel dahinter liegt.
    const [x, y, wide, tall] = place(art.binBox), sharp = back.width / w;
    for (const [name, canvas] of Object.entries(covers)) {
      const g = canvas.getContext('2d'); canvas.width = back.width; canvas.height = back.height;
      g.drawImage(art[name], x * sharp, y * sharp, wide * sharp, tall * sharp); g.globalCompositeOperation = 'source-in'; g.drawImage(back, 0, 0);
    }
  }

  // Der Schatten wandert mit der Höhe in Lichtrichtung davon, wird weicher und blasser. Trifft er die Rückwand, klettert er dort hoch.
  function shadow(room, p, ground = 0, to = at, body = BALL * 1.05, part = 1, on = pen) {
    const { light } = art, high = Math.max(p.y - ground, 0), wall = room.far + 0.9;
    const fall = light.z > 0 ? Math.min(high, (wall - p.z) / light.z) : high, y = high - fall, r = body + light.soft * fall * 0.5;
    const f = to(room, p.x + light.x * fall, ground + y, Math.min(p.z + light.z * fall, wall)), low = to(room, p.x, ground + y, Math.min(p.z + light.z * fall, wall) - 0.01), size = r * f.m * 1.35;
    const flat = y > 0.01 ? 1 : clamp((low.y - f.y) / (0.01 * f.m), 0.12, 1), dark = part * light.dark * Math.min(1, (body / r) ** 1.6);
    on.save(); on.translate(f.x, f.y); on.scale(1, flat);
    const g = on.createRadialGradient(0, 0, 0, 0, 0, size), hard = clamp(0.62 - light.soft * fall * 3, 0.05, 0.62);
    g.addColorStop(0, `rgba(${light.color},${dark.toFixed(3)})`); g.addColorStop(hard, `rgba(${light.color},${(dark * 0.8).toFixed(3)})`); g.addColorStop(1, `rgba(${light.color},0)`);
    on.fillStyle = g; on.beginPath(); on.arc(0, 0, size, 0, 7); on.fill(); on.restore();
  }

  function tile(image, x, y, r, frame, { angle = 0, alpha = 1, flip = 1 } = {}) {
    const size = (image.naturalWidth ?? image.width) / BALL_COLUMNS, d = r / 0.46;
    if (!size || alpha <= 0) return;
    pen.save(); pen.globalAlpha = alpha; pen.translate(x, y); pen.scale(1, flip); if (angle) pen.rotate(angle);
    pen.drawImage(image, frame % BALL_COLUMNS * size, Math.floor(frame / BALL_COLUMNS) * size, size, size, -d / 2, -d / 2, d, d); pen.restore();
  }
  // Das nächste Knäuel liegt auf dem Tisch, wandert in die Hand, sitzt dort fest, fällt herunter und rollt nach einem Wurf neu herein. Alles in Metern.
  const rest = (room) => ({ x: 0, y: room.desk + BALL, z: ARM, r: BALL });
  function follow(room, goal, now) {
    const to = goal ?? rest(room), time = clamp(now - last, 0, 100);
    if (!carry || calm.matches || carry.key !== art.key) carry = { ...to, key: art.key, way: 0, goal: null, v: 0 };
    const was = goal && carry.goal, x = carry.x, pull = (axes, ms) => { for (const a of axes) carry[a] += (to[a] - carry[a]) * (1 - Math.exp(-time / ms)); };
    if (goal) { if (was) for (const a in to) carry[a] += to[a] - was[a]; pull(['x', 'y', 'z', 'r'], 28); carry.fresh = false; carry.v = 0; } // Was gehalten wird, hinkt der Hand nicht nach.
    else {
      const p = near(room, carry.x, carry.y, carry.z), r = carry.r * p.m;
      if (carry.goal && (p.y - r > h || p.x + r < 0 || p.x - r > w)) roll(room); // Die Hand hat es aus dem Bild getragen.
      if (carry.fresh) pull(['x', 'y', 'z', 'r'], 170);
      else if (carry.y < to.y) pull(['x', 'y', 'z', 'r'], 85);
      else { // Erst fällt es, von jenseits der Kante auf den Tisch, dann rollt es zur Mitte. Nach hinten zöge es im Bild nach oben, darum erst kurz vor dem Tisch.
        pull(carry.z > to.z || carry.y < to.y + 0.06 ? ['z', 'r'] : ['r'], 85);
        if (drop(carry, to.y, time / 1000)) pull(['x'], 350);
      }
      carry.way += (carry.x - x) / BALL;
    }
    carry.goal = goal && { ...to };
    return carry;
  }
  const roll = (room) => { if (carry) Object.assign(carry, rest(room), { x: -0.62 * w / near(room, 0, room.desk + BALL, ARM).m, fresh: true, goal: null, v: 0 }); };

  // Wie tief liegt diese Stelle im Schatten? 0: so hell wie über dem Eimer, 1: voller Schatten. Am Boden gilt das Raster des Bodens, darüber das in der Ebene des Eimers.
  function dusk({ x, y, z }) {
    const { shade: s } = art, side = s[there.left >= there.right ? 'left' : 'right'], n = s.size, up = clamp((y - BALL) / 0.3, 0, 1);
    const look = (grid, u, v) => {
      const a = clamp(u * n - 0.5, 0, n - 1), b = clamp(v * n - 0.5, 0, n - 1), i = Math.min(Math.floor(a), n - 2), k = Math.min(Math.floor(b), n - 2);
      const row = (r) => [0, 1].reduce((sum, c) => sum + parseInt(grid[r * n + i + c], 36) / 35 * (c ? a - i : 1 - a + i), 0);
      return row(k) * (1 - b + k) + row(k + 1) * (b - k);
    };
    return look(side.floor, (x - s.floor.x) / s.floor.w, (z - s.floor.z) / s.floor.d) * (1 - up) + look(side.air, (x - s.air.x) / s.air.w, (y - s.air.y) / s.air.h) * up;
  }
  function ball(room, b, inside) {
    const s = at(room, b.p.x, b.p.y, b.p.z), away = Math.min(1, b.t / 0.16), { from } = b;
    const x = from.x + (s.x - from.x) * away, y = from.y + (s.y - from.y) * away, r = from.r + (BALL * s.m - from.r) * away, deep = clamp((b.p.z - ARM) / (room.far - ARM), 0, 1);
    if (inside) return tile(art.deep, x, y, r, b.frame);
    tile(art.near, x, y, r, b.frame); tile(art.distant, x, y, r, b.frame, { alpha: deep });
    if (art.dim) tile(art.dim, x, y, r, b.frame, { alpha: deep * dusk(b.p) });
  }
  // Der blanke Boden zeigt das Knäuel kopfüber.
  function mirrored(room, b) {
    if (!art.gloss || b.t < 0.16) return;
    const s = at(room, b.p.x, -b.p.y, b.p.z);
    const alpha = art.gloss * clamp(1.1 - b.p.y * 0.55, 0, 1), dark = art.dim ? dusk(b.p) : 0;
    tile(art.distant, s.x, s.y, BALL * s.m, b.frame, { alpha, flip: -1 }); if (dark) tile(art.dim, s.x, s.y, BALL * s.m, b.frame, { alpha: alpha * dark, flip: -1 });
  }

  function fan(now, wind) {
    if (!calm.matches && wind) turn += clamp(now - last, 0, 100) * (5 + 5 * Math.abs(wind)) / 1000;
    for (const s of ['left', 'right']) if (there[s] > 0) {
      const strip = art.fan[s], wide = strip.naturalWidth / FAN_FRAMES;
      pen.globalAlpha = there[s]; pen.drawImage(strip, Math.floor(turn) % FAN_FRAMES * wide, 0, wide, strip.naturalHeight, ...place(art.fanBox[s])); pen.globalAlpha = 1;
    }
  }
  // Schild über dem Ventilator: Stärke und Richtung, die Winkel laufen mit dem Wind.
  function sign(room, wind, now) {
    const s = wind > 0 ? 1 : -1, p = at(room, -s * FAN.x, FAN.y + FAN.radius + 0.17, room.far - FAN.back), size = clamp(0.095 * p.m, 17, 34);
    const label = Math.abs(wind).toLocaleString('de-DE', { minimumFractionDigits: 1 });
    pen.font = `800 ${size}px ${FONT}`; pen.textAlign = 'left'; pen.textBaseline = 'middle';
    const wide = pen.measureText(label).width, gap = size * 0.36, arrows = 3 * gap + size * 0.1, full = wide + arrows + size * 1.35, tall = size * 1.5;
    const x = clamp(p.x - full / 2, 8, w - full - 8), y = Math.max(8, p.y - tall);
    pen.fillStyle = '#0d1216d4'; pen.beginPath(); pen.roundRect(x, y, full, tall, tall / 2); pen.fill();
    pen.strokeStyle = '#ffffff38'; pen.lineWidth = 1; pen.stroke();
    pen.fillStyle = '#fff'; pen.fillText(label, s > 0 ? x + size * 0.55 : x + full - size * 0.55 - wide, y + tall / 2 + size * 0.05);
    const start = s > 0 ? x + size * 0.75 + wide : x + full - size * 0.75 - wide, run = calm.matches ? 9 : now / 1000 * (1.5 + Math.abs(wind));
    pen.lineWidth = size * 0.13; pen.lineCap = pen.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const a = start + s * (i * gap + size * 0.1), lit = calm.matches ? 1 : 0.35 + 0.65 * Math.max(0, Math.cos((run - i) * 2.1)) ** 2;
      pen.strokeStyle = `rgba(255,200,74,${lit.toFixed(2)})`; pen.beginPath(); pen.moveTo(a, y + tall * 0.3); pen.lineTo(a + s * size * 0.24, y + tall / 2); pen.lineTo(a, y + tall * 0.7); pen.stroke();
    }
  }
  // Der Luftstrahl: lange Bänder und Staub. Alles zieht vom Gitter weg in derselben Luft, die auch das Knäuel schiebt, nur in Zeitlupe, sonst wäre es zu schnell fürs Auge.
  // Je schneller die Luft, desto heller, länger und dichter. In Ruhe steht das Bild still. Große weiche Flächen kosten in Firefox so viel Zeit, dass Handbilder ausfallen.
  function stream(room, now, wind) {
    const { at: grid, way } = blower(room, wind), time = calm.matches ? 0 : clamp(now - last, 0, 100) / 1000, sway = calm.matches ? 0 : now / 300;
    const spot = (m, along) => {
      const r = m.out * (FAN.radius + WIDEN * along), side = r * Math.cos(m.turn), wave = 0.05 * along * Math.sin(along * 4.5 + m.out * 2 - sway);
      return { x: grid.x + way.x * along - way.z * side, y: Math.max(grid.y + r * Math.sin(m.turn) + wave, 0.01), z: grid.z + way.z * along + way.x * side };
    };
    return motes.slice(0, 22 + 8 * Math.abs(wind)).map((m) => {
      const p = spot(m, m.along), w = air(room, wind, p), fast = Math.hypot(w.x, w.z), band = m.kind === 'band', long = band ? Math.min(0.3 + fast * 0.12, 1) : clamp(fast * 0.03, 0.02, 0.3), head = m.along + (band ? long / 2 : 0);
      m.along += 0.5 * Math.sqrt(fast) * time;
      if (m.along > JET || (time && fast < 0.12)) { m.along = 0; m.turn += 2.4; }
      return { ...m, p, lit: clamp(0.75 - m.along / 4 + fast / 10, 0, 1) * clamp(m.along * 6, 0, 1) * clamp((JET - m.along) * 1.2, 0, 1), line: Array.from({ length: 9 }, (_, i) => spot(m, Math.max(head - long * i / 8, 0))) };
    });
  }
  // Erfasst der Strahl das Knäuel, zieht Luft oben und unten daran vorbei.
  function gust(room, { p }, wind) {
    const w = air(room, wind, p), fast = Math.hypot(w.x, w.z), long = Math.min(0.2 + fast * 0.06, 0.6);
    return fast < 0.8 ? [] : [[-1.25, 0.06], [-0.5, -0.06], [1.25, 0.06]].map(([up, deep]) => ({
      kind: 'band', size: 0.8, lit: clamp((fast - 0.8) / 4, 0, 1), p: { ...p, z: p.z + deep },
      line: Array.from({ length: 13 }, (_, i) => { const back = (i / 12 - 0.35) * long; return { x: p.x - w.x / fast * back, y: Math.max(p.y + up * BALL * (0.55 + 0.6 * Math.exp(-((back / 0.08) ** 2))), 0.01), z: p.z - w.z / fast * back }; }),
    }));
  }
  function waft(room, { kind, size, p, lit, line }) {
    const c = (part) => `rgba(${art.dust},${(lit * part).toFixed(3)})`, s = at(room, p.x, p.y, p.z);
    const list = line.map((q) => at(room, q.x, q.y, q.z)), a = list[0], b = list.at(-1), band = kind === 'band';
    pen.lineCap = 'butt'; pen.lineJoin = 'bevel';
    for (const [thick, part] of band ? [[0.026, 0.17], [0.007, 0.42]] : [[0.006, 0.85]]) { // Bänder sind außen weich: erst breit und blass, dann schmal.
      const g = pen.createLinearGradient(b.x, b.y, a.x + 0.01, a.y); g.addColorStop(0, c(0)); g.addColorStop(band ? 0.55 : 0.95, c(part)); g.addColorStop(1, c(band ? 0 : part));
      pen.strokeStyle = g; pen.lineWidth = Math.max(1, thick * size * s.m); pen.beginPath(); for (const q of list) pen.lineTo(q.x, q.y); pen.stroke();
    }
  }
  // Papierfetzen über dem Eimer, sobald ein Knäuel sicher drin ist.
  function burst(room, b) {
    const t = b.t - b.seen * STEP;
    if (!b.hit || t < 0 || t > 0.9 || calm.matches) return;
    for (let i = 0; i < 14; i++) {
      const way = noise(i + b.start) * 6.28, fast = 0.25 + noise(i + 30) * 0.5, up = 0.9 + noise(i + 60) * 0.9, s = at(room, Math.cos(way) * (0.05 + fast * t), BIN.height + up * t - 2.4 * t * t, room.far + Math.sin(way) * (0.05 + fast * t));
      const d = 0.017 * s.m * (0.6 + noise(i + 90) * 0.7), spin = t * (4 + 6 * noise(i)) + i;
      pen.save(); pen.translate(s.x, s.y); pen.rotate(spin); pen.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(spin * 1.7))); pen.globalAlpha = clamp((0.9 - t) * 3, 0, 1);
      pen.fillStyle = i % 4 ? '#f6f3ea' : GOLD; pen.beginPath(); pen.moveTo(-d, -d * 0.6); pen.lineTo(d * 0.8, -d); pen.lineTo(d, d * 0.7); pen.lineTo(-d * 0.5, d); pen.fill(); pen.restore();
    }
  }

  const loop = (room, y, z, r, x = 0) => { pen.beginPath(); for (let i = 0; i < 48; i++) { const a = i / 24 * Math.PI, s = at(room, x + r * Math.cos(a), y, z + r * Math.sin(a)); pen.lineTo(s.x, s.y); } pen.closePath(); };
  // Jede Linie bekommt einen dunklen Saum, sonst geht sie vor hellem Boden unter.
  function line(color, width) {
    pen.strokeStyle = `${DARK}70`; pen.lineWidth = width + 2.5; pen.stroke();
    pen.strokeStyle = color; pen.lineWidth = width; pen.stroke();
  }
  function cross(room, x, color) {
    const c = at(room, x, BIN.height, room.far), r = Math.max(13, 0.1 * c.m);
    pen.lineCap = 'round'; pen.beginPath(); pen.arc(c.x, c.y, r * 0.62, 0, 7);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { pen.moveTo(c.x + a * r * 0.42, c.y + b * r * 0.42); pen.lineTo(c.x + a * r, c.y + b * r); }
    line(color, 2.2);
    pen.fillStyle = color; pen.beginPath(); pen.arc(c.x, c.y, 2, 0, 7); pen.fill();
  }
  // Easy Mode: Striche laufen die Flugbahn entlang, gleich lang im Bild und mit der Entfernung schmaler. Golden heißt, er geht rein. Blasser als die Pfeile, denn wer der Linie nach schwingt, wirft oft daneben.
  function trail(room, f, now) {
    const color = f.hit ? GOLD : '#fff', end = f.path[f.hit ? f.seen : f.first], dash = 0.045, gap = 0.042, stop = f.hit ? f.seen : f.first;
    let way = calm.matches ? 0 : -(now / 1000 * 0.16 % (dash + gap)), from = null, before = null;
    pen.lineCap = 'round';
    for (let i = 24; i <= stop; i += 2) {
      const p = f.path[i], s = at(room, p.x, p.y, p.z);
      if (before) way += Math.hypot(s.x - before.x, s.y - before.y) / s.m;
      before = s; from ??= way >= 0 ? s : null;
      if (from && (way >= dash || i + 2 > stop)) {
        pen.globalAlpha = clamp((i - 24) / 40, 0, 0.6); pen.beginPath(); pen.moveTo(from.x, from.y); pen.lineTo(s.x, s.y); line(color, clamp(0.009 * s.m, 1.5, 4));
        from = null; way = -gap;
      }
    }
    pen.globalAlpha = 1;
    if (f.hit) loop(room, BIN.height, room.far, BIN.top + 0.012);
    else if (end.y < BALL + 0.03) loop(room, 0, end.z, 0.085, end.x);
    else { const e = at(room, end.x, end.y, end.z); pen.beginPath(); pen.arc(e.x, e.y, BALL * 1.5 * e.m, 0, 7); }
    line(color, 3);
  }
  // Easy Mode: In diese Richtung muss die Hand schwingen. Das ist oft eine andere als die der Linie, denn die läuft im Bild auf den fernen Eimer zu.
  // Das Bild zeigt die letzten 90 ms. Die Kerbe steht für das zum Eimer nötige Tempo.
  function compass({ right, ahead, speed }, { x, y }, size, normal, force) {
    const radius = Math.max(23, size * 1.15), angle = (v) => Math.PI * (0.76 + 0.74 * clamp(v / normal, 0, 2));
    pen.save(); pen.translate(x, y); pen.lineCap = pen.lineJoin = 'round';
    pen.beginPath(); pen.arc(0, 0, radius, angle(0), angle(2 * normal)); line('#142027bf', 7);
    if (speed > 0) { pen.beginPath(); pen.arc(0, 0, radius, angle(0), angle(speed)); line('#fff', 3.5); }
    if (force) {
      pen.save(); pen.rotate(angle(pace(force, normal)));
      pen.beginPath(); pen.moveTo(radius - 6, 0); pen.lineTo(radius + 6, 0); line(GOLD, 4); pen.restore();
    }
    if (speed >= 0.35) {
      pen.rotate(Math.atan2(right, ahead));
      pen.beginPath(); pen.moveTo(-7, 11 - radius); pen.lineTo(0, 2 - radius); pen.lineTo(7, 11 - radius); line('#fff', 3.5);
    }
    pen.restore();
  }
  function lead({ path: [a, b] }, { x, y }, r, now) {
    const run = calm.matches ? 9 : now / 1000 * 3;
    pen.save(); pen.translate(x, y); pen.rotate(Math.atan2(b.x - a.x, b.z - a.z)); pen.lineCap = pen.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const d = -r * (1.4 + i * 0.4 + (calm.matches ? 0 : 0.09 * Math.max(0, Math.cos((run - i) * 2.1)) ** 2));
      pen.beginPath(); pen.moveTo(-r * 0.38, d); pen.lineTo(0, d - r * 0.28); pen.lineTo(r * 0.38, d); line(GOLD, clamp(r * 0.14, 4, 9));
    }
    pen.restore();
  }
  // Ersatz, wenn der Browser keine 3D-Grafik hergibt: ein Handschuh, in echter Größe zum Knäuel. Man sieht die Hand von hinten: Was der Kamera näher ist, liegt weiter weg.
  function wear({ x, y, m, bones, held }, paper) {
    const half = 0.3 * m, sharp = scene.width / w, size = Math.ceil(2 * half * sharp), mean = (list, axis) => list.reduce((sum, i) => sum + bones[i][axis], 0) / list.length;
    const mx = mean([0, 5, 17], 'x'), my = mean([0, 5, 17], 'y'), spot = (i) => [half - (bones[i].x - mx) * m, half + (bones[i].y - my) * m]; // gespiegelt
    if (glove.width !== size) glove.width = glove.height = size;
    const [wx, wy] = spot(0), [kx, ky] = spot(9), long = Math.hypot(kx - wx, ky - wy) || 1, dx = (wx - kx) / long * m, dy = (wy - ky) / long * m, wrist = [-1, 1].map((side) => [wx - dy * 0.018 * side, wy + dx * 0.018 * side]);
    const outer = [spot(1), spot(5), spot(9), spot(13), spot(17)], turned = (outer[0][0] - outer[4][0]) * dy - (outer[0][1] - outer[4][1]) * dx > 0, palm = turned ? [wrist[0], ...outer, wrist[1]] : [wrist[1], ...outer, wrist[0]];
    // Jede Röhre besteht aus immer schmaleren, zum Licht verschobenen Strichen.
    const tube = (list, wide) => COTTON.forEach((color, n) => { const part = 1.06 - n / COTTON.length * 0.94; list.forEach(([a, b], i) => { const thick = wide[i] * m, off = (1.06 - part) * thick * 0.27; skin.strokeStyle = color; skin.lineWidth = thick * part; skin.beginPath(); skin.moveTo(a[0] - off, a[1] - off); skin.lineTo(b[0] - off, b[1] - off); skin.stroke(); }); });
    const hull = (color, wide) => { skin.strokeStyle = skin.fillStyle = color; skin.lineWidth = wide * m; skin.beginPath(); for (const p of palm) skin.lineTo(...p); skin.closePath(); skin.fill(); skin.stroke(); };
    const parts = [{ z: mean([0, 5, 9, 13, 17], 'z'), draw() {
      const shine = skin.createRadialGradient(half - 0.025 * m, half - 0.03 * m, 0, half, half, 0.075 * m); [1, 0.86, 0.62].forEach((t, i) => shine.addColorStop(i / 2, COTTON[Math.round(t * (COTTON.length - 1))]));
      tube([[[wx + dx * 0.004, wy + dy * 0.004], [wx + dx * 0.018, wy + dy * 0.018]]], [0.05]); for (let n = 0; n < 7; n++) hull(COTTON[n], 0.026 - n * 0.0022); hull(shine, 0.0105);
      skin.lineCap = 'butt'; for (const [color, wide] of [['#8f6412', 0.0105], [GOLD, 0.0085]]) { skin.strokeStyle = color; skin.lineWidth = wide * m; skin.beginPath(); skin.moveTo(wx + dx * 0.027 - dy * 0.0245, wy + dy * 0.027 + dx * 0.0245); skin.quadraticCurveTo(wx + dx * 0.036, wy + dy * 0.036, wx + dx * 0.027 + dy * 0.0245, wy + dy * 0.027 - dx * 0.0245); skin.stroke(); } skin.lineCap = 'round';
    } }];
    for (const f of [1, 5, 9, 13, 17]) parts.push({ z: mean([f + 1, f + 2, f + 3], 'z'), draw() { tube([0, 1, 2].map((i) => [spot(f + i), spot(f + i + 1)]), f === 1 ? [0.026, 0.023, 0.02] : f === 17 ? [0.019, 0.017, 0.0155] : [0.0225, 0.0205, 0.0185]); } });
    parts.sort((a, b) => a.z - b.z);
    // Das Knäuel steckt zwischen Handfläche und Fingern.
    const middle = (mean([0, 5, 9, 13, 17], 'z') + mean([8, 12, 16, 20], 'z')) / 2, layer = (list) => {
      if (!list.length) return;
      skin.setTransform(sharp, 0, 0, sharp, 0, 0); skin.clearRect(0, 0, 2 * half, 2 * half); skin.lineCap = skin.lineJoin = 'round';
      for (const p of list) p.draw();
      Object.assign(pen, { globalAlpha: held ? 1 : 0.8 * veil, shadowColor: '#140c0680', shadowBlur: 0.012 * m * sharp, shadowOffsetX: 0.004 * m * sharp, shadowOffsetY: 0.007 * m * sharp });
      pen.drawImage(glove, x - half, y - half, 2 * half, 2 * half); Object.assign(pen, { globalAlpha: 1, shadowColor: 'transparent' });
    };
    if (!held) return layer(parts);
    layer(parts.filter((p) => p.z < middle)); paper(); layer(parts.filter((p) => p.z >= middle));
  }

  const measure = (room) => { if (dirty) resize(); fit(room); }; // Gezielt werden darf schon, bevor das erste Bild steht.
  return {
    // Wo die Hand im Raum ist, Zentimeter für Zentimeter wie vor der Kamera. deep: Abstand zur Kamera, home: der Abstand, bei dem der Arm ruht.
    // Wer die Hand zum Bildschirm streckt, streckt sie in den Raum hinein. Kurz vor dem Bühnenrand bleibt sie stehen.
    reach({ x, y, deep, home }, aspect, room) {
      measure(room);
      const s = span(), wide = deep / lens(aspect), z = clamp(PALM + home - deep, 0.5, 1.2), from = locate(room, 0.5, 1 - 0.38 * h / s, ARM), p = near(room, (x - aspect / 2) * wide, from.y + (0.55 - y) * wide, z);
      return { x: clamp(p.x, w * 0.05, w * 0.95), y: clamp(p.y, h * 0.08, h * 0.95), m: p.m, z };
    },
    // Maus, Finger und Tasten halten das Knäuel dort, wo der Arm ruht.
    hold: ({ x, y }, room) => { measure(room); return { x, y, z: ARM }; },
    // Wie weit die Hand vom Knäuel weg ist, in Metern und so, wie man es im Bild sieht. Nach oben zählt es etwas weniger, denn die Hand kommt von dort.
    apart(spot, room) { const a = within(room, { ...spot, z: ARM }), b = rest(room); return Math.hypot(a.x - b.x, a.y - b.y - 0.02); },
    // Wo das Knäuel im Raum startet, wenn es an dieser Stelle im Bild losgelassen wird.
    start({ x, y, z }, room) { measure(room); const p = locate(room, (x - left) / side, (y - top) / side, z); return { x: clamp(p.x, -0.5, 0.5), y: clamp(p.y, 0.7, 1.8), z }; },
    // Wo das Knäuel eben gezeichnet war und wie groß.
    grasp(room) { const { x, y, z, r } = carry ?? rest(room), p = near(room, x, y, z); return { x: p.x, y: p.y, r: r * p.m }; },
    get size() { return { w: back.clientWidth, h: back.clientHeight, side: Math.max(back.clientWidth, back.clientHeight) }; },
    fresh: roll, // Das nächste Knäuel rollt von links herein.
    prepare() { if (!brush?.ok && strong()) { brush = handPainter(); since = performance.now(); } }, // erst mit der Kamera, wer mit der Maus wirft, braucht keine Hand
    // Ob die Hand in 3D zu sehen ist. Solange der Zeichner lädt, zählt das mit, sonst blitzte beim Start der Handschuh auf.
    get solid() { return Boolean(brush && (brush.ok || performance.now() - since < 3000)); },
    // held: Stelle der Hand mit Knäuel, hand: ihre Lage, Knochen, Haltung, ihr Ton und ob sie hält, path: Vorschau, flying: ein Wurf ist unterwegs, target: Fadenkreuz am Eimer in Metern
    draw(now, { room, key, wind, balls, held, motion, hand, path, flying, target }) {
      if (dirty) resize();
      enter(key);
      if (!w || !h || !art.ready) return; // Bis der neue Raum da ist, bleibt das letzte Bild stehen.
      fit(room);
      backdrop(key, wind, now);
      pen.clearRect(0, 0, w, h);
      const list = balls.map((b) => {
        const t = (now - b.start) / 1000, i = clamp(Math.round(t / STEP), 0, b.path.length - 1), p = b.path[i], over = Math.hypot(p.x, p.z - room.far) < BIN.top;
        return { ...b, p, t, frame: Math.floor(i * STEP * 15) % BALL_FRAMES, place: over && p.y < BIN.height ? 'in' : p.z > room.far && !over ? 'behind' : 'front' };
      }).sort((a, b) => b.p.z - a.p.z);
      const group = (where) => list.filter((b) => b.place === where), over = (cover) => pen.drawImage(cover, 0, 0, w, h);
      for (const b of list) if (b.place !== 'in') { mirrored(room, b); shadow(room, b.p); }
      const behind = group('behind'), inside = group('in'), front = group('front'), grille = room.far - FAN.back;
      for (const b of behind) ball(room, b);
      if (list.some((b) => b.place !== 'in' && b.p.z > room.far - 0.4)) over(covers.bin); // auch Schatten und Spiegelbild liegen hinter dem Eimer
      for (const b of inside) ball(room, b, true);
      if (inside.length) over(covers.front);
      for (const b of front) if (b.p.z > grille) ball(room, b);
      fan(now, wind); if (wind) sign(room, wind, now);
      for (const b of [...front.filter((b) => b.p.z <= grille), ...(wind ? [...stream(room, now, wind), ...list.filter((b) => b.place === 'front' && b.t < (b.path.length - 1) * STEP).flatMap((b) => gust(room, b, wind))] : [])].sort((a, b) => b.p.z - a.p.z)) b.path ? ball(room, b) : waft(room, b); // Staub fliegt vor und hinter dem Knäuel vorbei.
      for (const b of list) burst(room, b);
      if (!held && !hand && !flying) {
        const c = at(room, 0, BIN.height, room.far), r = c.m * BIN.top;
        const rim = pen.createLinearGradient(c.x - r, c.y, c.x + r, c.y);
        rim.addColorStop(0, '#fff3c633'); rim.addColorStop(0.35, '#fff5cb'); rim.addColorStop(0.75, '#ffb859'); rim.addColorStop(1, '#fff3c62e');
        loop(room, BIN.height, room.far, BIN.top); pen.lineWidth = clamp(r * 0.06, 1.8, 3.6); pen.strokeStyle = rim; pen.stroke();
      }
      if (path) trail(room, path, now);
      if (target !== null) cross(room, target, '#fff');
      // Nach einem Grafikverlust kommt der alte Zeichner nicht wieder, ein neuer schon. Nach drei Versuchen bleibt es beim gemalten Handschuh.
      if (brush?.ok) { worked = true; gone = 0; } else if (worked && renewed < 3) { gone ||= now; if (now - gone > 1000) { brush = handPainter(); worked = false; gone = 0; renewed++; } }
      const own = hand && brush?.ok ? hand.pose : null, palm = hand && within(room, hand), { grip } = own ?? {};
      const p = follow(room, !held ? null : hand?.held ? (own ? { x: palm.x + grip.x, y: palm.y + grip.y, z: palm.z + grip.z, r: grip.radius } : { ...palm, r: BALL }) : { ...within(room, held), r: BALL }, now), s = near(room, p.x, p.y, p.z);
      // Nach dem Wurf ist der Arm noch oben und stünde vor dem Eimer. Solange das Knäuel fliegt, sieht man hindurch.
      const goal = flying && !hand?.held ? 0.3 : 1; veil = calm.matches ? goal : goal + (veil - goal) * Math.exp(-clamp(now - last, 0, 100) / 110);
      // Was die Hand und das Knäuel an Schatten werfen, liegt nur auf dem Tisch, nicht auf dem Boden dahinter.
      const tall = span() * DESK, wide = tall * art.desk.naturalWidth / art.desk.naturalHeight;
      wood.globalCompositeOperation = 'copy'; wood.drawImage(art.desk, (w - wide) / 2, h - tall, wide, tall); wood.globalCompositeOperation = 'source-atop';
      shadow(room, p, room.desk, near, undefined, 1, wood);
      if (own) for (const [j, body] of [[0, 0.03], [11, 0.042], [13, 0.03]]) shadow(room, { x: palm.x + own.spots[j * 3], y: Math.max(palm.y + own.spots[j * 3 + 1], room.desk + 0.02), z: palm.z + own.spots[j * 3 + 2] }, room.desk, near, body, 0.5, wood);
      pen.save(); pen.setTransform(1, 0, 0, 1, 0, 0); pen.drawImage(board, 0, scene.height - board.height); pen.restore();
      for (const b of list) if (b.t < 0.3) ball(room, b); // eben losgelassen, noch vor dem Tisch
      const paper = () => tile(art.near, s.x, s.y, p.r * s.m, ((Math.round(p.way * 2.5) % BALL_FRAMES) + BALL_FRAMES) % BALL_FRAMES);
      if (own) {
        // Erst was hinter dem Papier liegt, dann das Papier, dann die Finger davor.
        const side = span(), look = { pose: own, at: palm, room, light: art.light, around: art.around, tone: hand.tone, paper: { x: p.x - palm.x, y: p.y - palm.y, z: p.z - palm.z, radius: p.r }, view: { left: (w - side) / 2, top: h - side, side, w, h, sharp: scene.width / w } };
        for (const part of ['behind', 'front']) { const box = brush.draw({ ...look, part }); pen.globalAlpha = veil; if (box) pen.drawImage(brush.canvas, box.x, box.y, box.w, box.h); pen.globalAlpha = 1; if (part === 'behind') paper(); }
      } else if (!hand || this.solid) paper(); // Der Zeichner lädt noch.
      else if (hand.held) wear(hand, paper); else { paper(); wear(hand); }
      if (path) lead(path, s, p.r * s.m, now);
      if (motion) compass(motion, s, p.r * s.m, WIPE * room.swing, motion.force);
      last = now;
    },
  };
}
