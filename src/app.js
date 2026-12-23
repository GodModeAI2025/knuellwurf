import { ROOMS } from './raum.js';
import { REACH, STEP, drift, fly } from './flug.js';
import { LOST } from './gesture.js';
import { glide } from './gleiten.js';
import { BLIND, hands } from './kamera.js';
import { handPose, readHand } from './handpose.js';
import { FIRST, TONES, blend, toneAt } from './haut.js';
import { HAND, ROUNDS, WIPE, learn, power, restore as restoreSwing, steer, verdict } from './schwung.js';
import { restore, score, slot } from './spiel.js';
import { painter } from './bild.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');

const KEY = 'knuellwurf';
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } })();
const states = restore(saved.states);
let key = Object.hasOwn(ROOMS, saved.room) ? saved.room : 'buero';
let easy = saved.easy !== false, mirror = saved.mirror === true, swing = restoreSwing(saved.swing), tone = Number.isInteger(saved.tone) && TONES[saved.tone] ? saved.tone : null; // Hautton: gewählte Stufe oder null für die Farbe aus dem Kamerabild
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ room: key, easy, mirror, swing, tone, states })); } catch { /* Ohne Speicher spielt es sich genauso. */ } };
const room = () => ROOMS[key], state = () => states[slot(key, easy)];

const text = (tag, content, cls) => { const e = document.createElement(tag); e.textContent = content; if (cls) e.className = cls; return e; };
const say = (message) => { if ($('status').textContent !== message) $('status').textContent = message; };
const number = (v) => Math.abs(v).toLocaleString('de-DE', { minimumFractionDigits: 1 });
const breeze = () => `Wind ${number(state().wind)} von ${state().wind > 0 ? 'links' : 'rechts'}.`;
const KEYS = 'Pfeiltasten zielen, Leertaste wirft.', WIPED = 'Wisch mit Schwung zum Eimer und lass los.';
const GRAB = 'Greif nach dem Knäuel: Hand hin, Hand zu.', MISSED = 'Daneben gegriffen. Das Knäuel liegt vor dir auf dem Tisch.', SHOW = 'Zeig der Kamera deine offene Hand.', LEFT = 'Hand aus dem Bild. Das Knäuel liegt wieder auf dem Tisch.';
const HOLD = () => (easy && !practising() ? 'Schwing den Arm entlang der goldenen Linie und öffne die Hand.' : 'Schwing den Arm zum Eimer und öffne die Hand.');

// Vor dem ersten Spiel mit der Hand messen drei Würfe ohne Wind, wie schnell und in welche Richtung der Arm von allein schwingt.
let tries = null;
const practising = () => tries !== null;
const wind = () => (practising() ? 0 : state().wind);

function render() {
  const s = state(), line = text('p', '', 'wind');
  if (practising()) $('score').replaceChildren(text('p', 'Einwerfen'), text('p', `${Math.min(tries.length + 1, ROUNDS)}/${ROUNDS}`, 'now'), text('p', 'Zählt noch nicht'));
  else {
    line.append(text('span', s.wind > 0 ? '→' : '←', 'arrow'), text('b', number(s.wind)), text('span', s.wind > 0 ? 'Wind von links' : 'Wind von rechts'));
    line.firstChild.ariaHidden = 'true';
    $('score').replaceChildren(text('p', 'Serie'), text('p', s.series, 'now'), text('p', `Rekord ${s.best}`), line);
  }
  save();
}

function flash(big, small) {
  const box = $('flash');
  box.replaceChildren(text('span', big), ...(small ? [text('small', small)] : []));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.animate(still ? [{ opacity: 1 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none', offset: 0.12 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], 1200);
}

// Ein Wurf steht mit dem Loslassen fest. Gezählt und angesagt wird er erst, wenn man ihn sieht.
const balls = []; // im Flug und am Boden
let pending = null;
function toss(aim, force, spot, own) {
  const now = wind(), need = -drift(now), flight = fly(room(), aim, now, { force, from: view.start(spot, room()) });
  balls.push({ ...flight, start: performance.now(), from: view.grasp(room()) });
  while (balls.length > 9) balls.shift();
  pending = { hit: flight.hit, until: performance.now() + flight.seen * STEP * 1000, wind: now, why: verdict(aim, need, force), practice: practising(), own };
  if (!practising()) {
    const { record, lost, ...next } = score(state(), flight.hit, room());
    Object.assign(pending, { record, lost }); Object.assign(state(), next);
  }
  say('Fliegt.'); save(); // Sofort gespeichert, sonst machte Neuladen einen Fehlwurf ungeschehen.
  view.fresh(room());
}
function settle() {
  if (!pending) return;
  const { hit, record, lost, why, practice, own } = pending, { series } = state();
  pending = null;
  if (practice) {
    if (!practising()) return;
    if (tries.length < ROUNDS) { flash(hit ? 'Gut!' : 'Weiter', `noch ${ROUNDS - tries.length}`); render(); if (!holding()) say(own ? `Probewurf ${tries.length} von ${ROUNDS}. Wirf noch einmal genauso, wie es sich für dich normal anfühlt.` : 'Zum Einwerfen zählen nur Würfe mit der Hand vor der Kamera. Schalte sie aus, wenn du mit Maus, Finger oder Tastatur spielen willst.'); return; }
    swing = learn(tries); tries = null;
    flash('Los geht’s!'); render(); return say(`Dein Schwung ist gemerkt. Ab jetzt zählt es. ${breeze()}`);
  }
  if (hit) flash(record ? 'Rekord!' : 'Drin!', series > 1 ? `Serie ${series}` : ''); else flash('Daneben', why[0].toUpperCase() + why.slice(1));
  render();
  if (!holding()) say(`${hit ? 'Drin!' : `Daneben, ${why}.`} Serie ${series}${!hit && lost > 1 ? `, vorher ${lost}` : ''}${record ? ', neuer Rekord' : ''}. ${breeze()}`);
}

// Der Schwung legt eine Linie von der Hand zum Eimer: Wohin sie zeigt, dahin fliegt das Knäuel.
function launch(spot, { right, ahead, speed }, normal, own) {
  const { off, reach } = view.line(spot, limit(right / Math.max(ahead, 0.01), 1.6), room()), need = -drift(wind());
  if (practising()) {
    if (own) tries.push({ speed, aim: off });
    return toss(limit(off * reach, 0.4) * 0.2, 1, spot, own);
  }
  toss(limit(steer((off - (own?.bias ?? 0)) * reach, need, easy), 1.3), power(speed, normal, easy), spot);
}
const limit = (v, most) => Math.min(Math.max(v, -most), most);

let mode = null, aim = 0, press = null, hand = null, goal = null, drawn = 0;
let skin = null, sampled = 0; // Hautton aus dem Kamerabild
const cam = hands({ $, say, mirror: () => mirror, ready(message) { settle(); hand = goal = skin = null; if (cam.running) view.prepare(); tries = cam.running && !swing ? [] : null; render(); say(message ?? idle()); loop(); } });
// Bleibt das Kamerabild stehen, sperrt die Hand Maus und Tasten nicht länger als eine verlorene Hand.
const patience = () => Math.max(LOST, 2 * cam.thrower.gap); // Auf sehr langsamen Geräten kommt seltener als alle 0,9 s ein Bild.
const holding = () => Boolean(press || (cam.thrower?.held && performance.now() - cam.thrower.held.t <= patience()));
const idle = () => (cam.running ? (cam.thrower?.held ? HOLD() : cam.thrower?.hands.length ? GRAB : SHOW) : 'Nimm das Knäuel, wisch mit Schwung zum Eimer und lass los. Oder schalte die Kamera an.');

function take(message) {
  for (const a of $('flash').getAnimations()) a.cancel();
  settle(); say(message);
}
const point = (e) => { const r = stage.getBoundingClientRect(); return { t: e.timeStamp, x: e.clientX - r.left, y: e.clientY - r.top }; };
stage.addEventListener('pointerdown', (e) => {
  if (e.button || holding()) return;
  stage.setPointerCapture(e.pointerId);
  press = { id: e.pointerId, track: [point(e)] }; mode = null;
  take(WIPED); loop();
});
stage.addEventListener('pointermove', (e) => { if (press?.id === e.pointerId) { press.track.push(point(e)); if (press.track.length > 60) press.track.shift(); } });
stage.addEventListener('pointerup', (e) => {
  if (press?.id !== e.pointerId) return;
  // Wer still hält und dann wischt, hinterlässt eine Lücke. Darum zählt höchstens das Zeitfenster selbst.
  const { track } = press, end = point(e), start = track.findLast((p) => p.t <= end.t - 90) ?? track[0], time = Math.min(Math.max(end.t - start.t, 16), 110) / 1000, { side } = view.size;
  press = null;
  const right = (end.x - start.x) / side / time, up = (start.y - end.y) / side / time, speed = Math.hypot(right, up);
  if (speed < 0.35 || up < speed * 0.3) return say('Fallen gelassen. Wisch mit Schwung nach oben zum Eimer und lass dabei los.');
  launch(view.hold(end, room()), { right, ahead: up, speed }, WIPE);
});
for (const end of ['pointercancel', 'lostpointercapture']) stage.addEventListener(end, (e) => { if (press?.id === e.pointerId) { press = null; say(idle()); } });
stage.addEventListener('contextmenu', (e) => e.preventDefault());
stage.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key], shoot = e.key === ' ' || e.key === 'Enter';
  if ((!step && !shoot) || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (holding()) return;
  if (pending) { settle(); if (shoot) return; } // Erst den neuen Wind zeigen, dann werfen.
  if (shoot && mode === 'keys') { if (!e.repeat) toss(aim, 1, ready()); return; }
  if (step) aim = limit(Math.round((aim + step * (e.shiftKey ? 0.1 : 0.02)) * 100) / 100, REACH);
  if (mode !== 'keys') { mode = 'keys'; take(KEYS); loop(); }
  if (step || !e.repeat) say(easy ? `${preview().hit ? 'Geht rein' : 'Geht daneben'}. Leertaste wirft.` : `${where()}. ${breeze()} Leertaste wirft.`);
});
stage.addEventListener('blur', () => { if (mode === 'keys') mode = null; });
const where = () => (aim ? `Ziel ${Math.round(Math.abs(aim) * 100)} Zentimeter ${aim < 0 ? 'links' : 'rechts'} vom Eimer` : 'Ziel auf dem Eimer');
const ready = () => { const { w, h } = view.size; return view.hold({ x: w / 2 + aim * w * 0.08, y: h * 0.8 }, room()); };
const preview = () => fly(room(), aim, wind(), { from: view.start(ready(), room()) });

const reach = (h, aspect) => view.reach(h, aspect, room()), apart = (h, aspect) => view.apart(reach(h, aspect), room());
function look(now) {
  const seen = cam.look(now, (h, aspect) => !press && apart(h, aspect) < 0.17); // Nur wer beim Knäuel zugreift, hebt es auf.
  if (!seen) return;
  const { thrower } = cam, { event, aspect } = seen, type = event?.type, mine = thrower.shown(goal?.who, (h) => apart(h, aspect));
  if (!mine) goal = null; else if (!mine.missed) { goal = { ...readHand(mine, aspect, goal?.who === mine ? goal : undefined), ...reach(mine, aspect), who: mine }; colour(now); }
  if (press) return; // Solange Maus oder Finger zielen, hat die Hand Pause.
  if (type === 'take') { if (mode === 'keys') mode = null; take(HOLD()); }
  else if (type === 'empty') say(MISSED);
  else if (type === 'throw') launch(reach(event, aspect), event, swing?.normal ?? HAND, swing ?? {});
  else if (type === 'drop') say(event.slow ? 'Fallen gelassen. Es kommen zu wenige Bilder deiner Hand an, um einen Schwung zu messen. Mit Maus, Finger oder Tastatur geht es besser.' : 'Fallen gelassen. Schwing schneller nach oben zum Eimer und öffne die Hand, während sie sich bewegt.');
  else if (type === 'lost') say(LEFT);
  else if ([GRAB, SHOW, BLIND, ...(thrower.hands.some((h) => !h.missed) ? [LEFT] : [])].includes($('status').textContent)) say(idle());
}
// Gemessen wird nur, wenn der Ton gebraucht wird, und nur an einer ruhigen Hand, denn verwischt mischt sich der Hintergrund hinein.
// Man sieht die eigene Hand im Spiel von hinten. Handflächen sind oft heller, sie zählen nur, bis der Handrücken einmal zu sehen war.
function colour(now) {
  const palm = hand?.pose.track.palm[2], { way } = goal.who;
  if (tone !== null || !view.solid || !palm || Math.abs(palm) < 0.4 || Math.hypot(way.x, way.y) > 0.5 || now - sampled < (skin?.first.length === FIRST ? 300 : 100) || (skin?.back && palm < 0)) return;
  const seen = cam.tone(goal.who); if (seen === null) return;
  skin = blend(skin, seen, palm > 0); sampled = now;
}
function follow(now) {
  if (goal && now - goal.who.t > patience()) goal = null; // auch wenn das Kamerabild stehen bleibt
  hand = glide(hand, goal, Math.min(now - drawn, 100), view.size.h);
  if (hand && !(hand.pose = handPose(hand.bones, hand.right, hand.pose, now))) hand = null;
  drawn = now;
}

const view = painter($('back'), $('scene'));
let running = 0;
function loop() { running ||= requestAnimationFrame(draw); }
function draw() {
  running = 0;
  const now = performance.now();
  look(now); follow(now);
  if (pending && now >= pending.until) settle();
  const keys = mode === 'keys' && !pending, caught = !press && hand && holding(), held = press ? view.hold(press.track.at(-1), room()) : caught ? hand : keys ? ready() : null, blow = pending?.wind ?? wind();
  // Beim Schwingen zeigt die Linie den Wurf, der trifft. Mit den Tasten zeigt sie den, der gleich fliegt.
  const path = !easy || !held || pending ? null : keys ? preview() : fly(room(), -drift(blow), blow, { from: view.start(held, room()) });
  view.draw(now, { room: room(), key, wind: blow, balls, held, hand: press || !hand ? null : { ...hand, held: caught, tone: TONES[tone] ?? toneAt(skin?.at ?? 2) }, path, target: keys && !easy ? aim : null });
  $('tones').hidden = !cam.thrower || !view.solid; $('plain').hidden = !cam.thrower || view.solid; // vor dem ersten Kamerabild steht noch nicht fest, was der Browser kann
  loop();
}

for (const input of document.querySelectorAll('[name=room]')) input.addEventListener('change', () => { settle(); key = input.value; balls.length = 0; aim = 0; render(); say(`${room().name}. Serie ${state().series}, Rekord ${state().best}. ${breeze()}`); });
document.querySelector(`[name=room][value=${key}]`).checked = true;
$('easy').checked = easy; $('easy').addEventListener('change', () => { settle(); easy = $('easy').checked; render(); say(`Easy Mode ${easy ? 'an' : 'aus'}. Serie ${state().series}, Rekord ${state().best}. ${breeze()}`); });
$('mirror').checked = mirror; $('mirror').addEventListener('change', () => { mirror = $('mirror').checked; cam.apply(); save(); });
$('tones').append(...[null, ...TONES].map((color, i) => {
  const label = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'radio', name: 'tone', value: i - 1, checked: tone === (i ? i - 1 : null) }), dot = text('span', i ? '' : 'Auto');
  input.ariaLabel = i ? `Stufe ${i} von ${TONES.length}, 1 ist am hellsten` : 'Automatisch nach dem Kamerabild';
  if (color) { dot.style.background = `rgb(${color.map((v) => Math.round(v * 255)).join()})`; }
  input.addEventListener('change', () => { tone = i ? i - 1 : null; save(); }); label.append(input, dot); return label;
}));
$('again').addEventListener('click', () => { settle(); swing = null; tries = cam.running ? [] : null; render(); say(cam.running ? `Einwerfen: Wirf ${ROUNDS} Mal so, wie es sich normal anfühlt. ${idle()}` : 'Beim nächsten Einschalten der Kamera wirfst du dich neu ein.'); });
$('trace').addEventListener('click', () => {
  const data = cam.trace();
  if (!data.frames.length) return say('Noch nichts aufgezeichnet. Schalte die Kamera an und wirf ein paarmal.');
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'knuellwurf-handbewegung.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});

cam.apply(); render(); say(idle()); loop();
