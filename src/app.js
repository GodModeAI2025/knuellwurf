import { ROOMS } from './raum.js';
import { REACH, STEP, fly, need } from './flug.js';
import { LOST } from './gesture.js';
import { glide } from './gleiten.js';
import { BLIND, hands } from './kamera.js';
import { handPose, readHand } from './handpose.js';
import { FIRST, TONES, blend, toneAt } from './haut.js';
import { HAND, ROUNDS, WIPE, adopt, attempt, compare, learn, restore as restoreSwing, shot, stuck, swipe, verdict } from './schwung.js';
import { restore, score, slot } from './spiel.js';
import { painter } from './bild.js';

const $ = (id) => document.getElementById(id);
const stage = $('stage');

// Bis 1.0.0 war Treffen viel leichter, darum zählen Serie und Rekord neu. Die alten bleiben unverändert unter dem alten Namen liegen. Einstellungen und eigener Schwung ziehen um.
const KEY = 'knuellwurf-2', read = (name) => { try { return JSON.parse(localStorage.getItem(name)); } catch { return null; } };
const current = read(KEY), saved = current ?? read('knuellwurf') ?? {};
const states = restore(current?.states);
let key = Object.hasOwn(ROOMS, saved.room) ? saved.room : 'buero';
let easy = saved.easy !== false, mirror = saved.mirror === true, swing = (current ? restoreSwing : adopt)(saved.swing), tone = Number.isInteger(saved.tone) && TONES[saved.tone] ? saved.tone : null; // Hautton: gewählte Stufe oder null für die Farbe aus dem Kamerabild
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ room: key, easy, mirror, swing, tone, states })); } catch { /* Ohne Speicher spielt es sich genauso. */ } };
const room = () => ROOMS[key], state = () => states[slot(key, easy)];

const text = (tag, content, cls) => { const e = document.createElement(tag); e.textContent = content; if (cls) e.className = cls; return e; };
const say = (message) => { if ($('status').textContent !== message) $('status').textContent = message; };
const number = (v) => Math.abs(v).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const breeze = () => `Wind ${number(state().wind)} von ${state().wind > 0 ? 'links' : 'rechts'}.`;
// Nicht „zum Eimer“: Neben der Bildmitte zeigt der Weg dorthin im Bild viel schräger, als man im Raum werfen muss.
const route = () => (helped() ? 'in Richtung der goldenen Pfeile' : 'nach oben'), hint = () => (helped() ? '' : ' Gerade hoch heißt geradeaus in den Raum.');
const KEYS = 'Pfeiltasten zielen, Leertaste wirft.', WIPED = () => `Wisch ${route()} und lass in der Bewegung los.${hint()}`, HOLD = () => `Schwing den Arm ${route()} und öffne die Hand.${hint()}`;
const GRAB = 'Greif nach dem Knäuel: Hand hin, Hand zu.', MISSED = 'Daneben gegriffen. Das Knäuel liegt vor dir auf dem Tisch.', SHOW = 'Zeig der Kamera deine offene Hand.', LEFT = 'Hand aus dem Bild. Das Knäuel liegt wieder auf dem Tisch. Geworfen ist es erst, wenn die Kamera deine offene Hand sieht.';

// Vor dem ersten Spiel mit der Hand messen drei Würfe ohne Wind, wie schnell und in welche Richtung der Arm von allein schwingt. Auch sie fliegen so, wie sie geworfen wurden, ohne Hilfe.
let tries = null;
const practising = () => tries !== null, helped = () => easy && !practising();
const wind = () => (practising() ? 0 : state().wind);
// Nach der Ansage bläst es im Bild noch so weiter, wie es das letzte Knäuel gerade über den Boden schiebt. Der neue Wind kommt danach, spätestens mit dem nächsten Griff.
let lull = { until: 0 }, blowing = null;

function render() {
  const s = state(), air = blowing || s.wind, line = text('p', '', 'wind');
  if (practising()) $('score').replaceChildren(text('p', 'Einwerfen'), text('p', `${Math.min(tries.length + 1, ROUNDS)}/${ROUNDS}`, 'now'), text('p', 'Zählt noch nicht'));
  else {
    line.append(text('span', air > 0 ? '→' : '←', 'arrow'), text('b', number(air)), text('span', air > 0 ? 'Wind von links' : 'Wind von rechts'));
    line.firstChild.ariaHidden = 'true';
    $('score').replaceChildren(text('p', 'Serie'), text('p', s.series, 'now'), text('p', `Rekord ${s.best}`), line);
  }
  $('meter').classList.toggle('left', wind() < 0); // Nach dem nächsten Wind, sonst spränge die Karte beim Lesen auf die andere Seite.
  save();
}

function flash(big, small) {
  const box = $('flash');
  box.replaceChildren(text('span', big), ...(small ? [text('small', small)] : []));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.animate(still ? [{ opacity: 1 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none', offset: 0.12 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], 1200);
}

// Rückmeldung nach jedem eigenen Schwung: links gemessen, rechts nötig. Maus und Finger messen Bildbreiten, da sagt nur der Anteil etwas.
const lean = (angle) => { const v = Math.round(angle); return v ? `${Math.abs(v)}° ${v < 0 ? 'links' : 'rechts'}` : 'geradeaus'; };
function words({ speed, must, way, goal }, byHand) {
  const amount = byHand ? number : (v) => String(Math.round(v / must * 100)), own = amount(speed), need = amount(must);
  return { swing: [`${own}\u00a0${byHand ? 'm/s' : '%'}`, `${practising() && byHand ? 'üblich' : 'nötig'} etwa ${need}`], way: [lean(way), `nötig ${lean(goal)}`], close: own === need && lean(way) === lean(goal) };
}
function gauge({ speed, must, way, goal, full, said }, hit) {
  const bar = (name, kind, at, to) => {
    const line = text('p', name), track = text('i', '', kind), share = (v) => `${Math.min(Math.max(v, 0), 1) * 100}%`;
    line.append(text('b', said[kind][0]), text('span', said[kind][1])); track.style.setProperty('--own', share(at)); track.style.setProperty('--must', share(to));
    return [line, track];
  };
  $('meter').replaceChildren(...bar('Schwung', 'swing', speed / full, must / full), ...bar('Richtung', 'way', 0.5 + way / 60, 0.5 + goal / 60)); // von 30° links bis 30° rechts
  $('meter').classList.toggle('hit', hit); $('meter').hidden = false;
}

// Wo das Knäuel die Hand verlässt und welcher Wurf von dort trotz Wind trifft.
const origin = (spot) => { const from = view.start(spot, room()); return [from, need(room(), wind(), from)]; };
const course = (from, how) => fly(room(), { ...how, wind: wind(), from });

// Ein Wurf steht mit dem Loslassen fest. Gezählt und angesagt wird er erst, wenn man ihn sieht.
const balls = []; // im Flug und am Boden
let pending = null, misses = []; // misses: woran die letzten Würfe mit der Hand nacheinander scheiterten
function toss(from, how, swung) {
  const now = wind(), flight = course(from, how);
  balls.push({ ...flight, start: performance.now(), from: view.grasp(room()) });
  while (balls.length > 9) balls.shift();
  pending = { hit: flight.hit, until: performance.now() + flight.seen * STEP * 1000, rest: performance.now() + Math.min(flight.path.length, flight.seen + 1.2 / STEP) * STEP * 1000, wind: now, why: (swung?.said.close ? 'knapp ' : '') + verdict(flight, room()), practice: practising(), swung };
  if (!practising()) {
    const { record, lost, ...next } = score(state(), flight.hit, room());
    Object.assign(pending, { record, lost }); Object.assign(state(), next);
  }
  say('Fliegt.'); save(); // Sofort gespeichert, sonst machte Neuladen einen Fehlwurf ungeschehen.
  view.fresh(room());
}
function settle() {
  if (!pending) return;
  const { hit, record, lost, why, practice, swung } = pending, { series } = state(), byHand = swung?.byHand;
  lull = { until: pending.rest, wind: pending.wind }; pending = null;
  if (swung) gauge(swung, hit);
  if (practice) {
    if (!practising()) return;
    const count = tries.length, speeds = tries.map((t) => t.speed * room().swing);
    swing = count === ROUNDS ? learn(tries) : null;
    if (!swing) {
      if (count === ROUNDS) tries.shift(); // Der älteste geht, so reicht nach einem Ausrutscher meist ein Wurf mehr.
      flash(hit ? 'Gut!' : 'Weiter', `noch ${ROUNDS - tries.length}`); render();
      if (!holding()) say(!byHand ? 'Zum Einwerfen zählen nur Würfe mit der Hand vor der Kamera. Schalte sie aus, wenn du mit Maus, Finger oder Tastatur spielen willst.'
        : count === ROUNDS ? `Deine Würfe waren sehr verschieden schnell, zwischen ${number(Math.min(...speeds))} und ${number(Math.max(...speeds))} m/s. Wirf noch einmal so, wie es sich normal anfühlt.`
          : `Probewurf ${count} von ${ROUNDS} ${hit ? 'ging rein' : `war ${why}`}. Schwung ${swung.said.swing.join(', ')}. Wirf noch einmal genauso, wie es sich für dich normal anfühlt.`);
      return;
    }
    tries = null; flash('Los geht’s!'); render();
    const pull = swing.side && `Weil alle drei Würfe ähnlich weit nach ${swing.side > 0 ? 'rechts' : 'links'} zogen, rechnet das Spiel ${Math.round(Math.abs(swing.side))} Grad heraus. Hast du absichtlich dorthin gezielt, wirf dich neu ein. `;
    return say(`Dein Schwung ist gemerkt, ${number(swing.normal * room().swing)} m/s reichen hier ohne Wind bis zum Eimer. ${pull || ''}Ab jetzt zählt es. ${breeze()}`);
  }
  misses = byHand && !hit ? [...misses, why] : [];
  const advise = stuck(misses) ? `Schon dreimal hintereinander ${misses.at(-1).replace('knapp ', '')}: Unter „Wurf einstellen“ kannst du dich neu einwerfen. ` : '';
  if (advise) misses = [];
  if (hit) flash(record ? 'Rekord!' : 'Drin!', series > 1 ? `Serie ${series}` : ''); else flash('Daneben', why[0].toUpperCase() + why.slice(1));
  render();
  if (!holding()) say(`${hit ? 'Drin!' : `Daneben, ${why}.`} Serie ${series}${!hit && lost > 1 ? `, vorher ${lost}` : ''}${record ? ', neuer Rekord' : ''}. ${byHand ? `Schwung ${swung.said.swing.join(', ')}. Richtung ${swung.said.way.join(', ')}. ` : ''}${advise}Nächster ${breeze()}`);
}

function launch(spot, moved, own, byHand) {
  const [from, best] = origin(spot);
  if (practising() && byHand) tries.push(attempt(moved, room(), best));
  const swung = compare(moved, own, room(), best);
  toss(from, shot(moved, own, room(), best, helped()), { ...swung, byHand, said: words(swung, byHand) });
}
const limit = (v, most) => Math.min(Math.max(v, -most), most);

let mode = null, aim = 0, press = null, hand = null, goal = null, drawn = 0;
let skin = null, sampled = 0; // Hautton aus dem Kamerabild
const cam = hands({ $, say, mirror: () => mirror, ready(message) { settle(); hand = goal = skin = null; if (cam.running) view.prepare(); tries = cam.running && !swing ? [] : null; render(); say(message ?? idle()); loop(); if (cam.running) stage.scrollIntoView({ block: 'nearest' }); } }); // Auf dem Telefon liegt der Knopf unter der Bühne.
// Bleibt das Kamerabild stehen, sperrt die Hand Maus und Tasten nicht länger als eine verlorene Hand.
const patience = () => Math.max(LOST, 2 * cam.thrower.gap); // Auf sehr langsamen Geräten kommt seltener als alle 0,9 s ein Bild.
const holding = () => Boolean(press || (cam.thrower?.held && performance.now() - cam.thrower.held.t <= patience()));
const idle = () => (cam.running ? (cam.thrower?.held ? HOLD() : cam.thrower?.hands.length ? GRAB : SHOW) : 'Wische das Knäuel nach oben und lass in der Bewegung los. Weiß zeigt deinen Schwung.');

const clear = () => { settle(); lull.until = 0; blowing = null; $('meter').hidden = true; };
function take(message) {
  for (const a of $('flash').getAnimations()) a.cancel();
  clear(); say(message);
}
const point = (e) => { const r = stage.getBoundingClientRect(); return { t: e.timeStamp, x: e.clientX - r.left, y: e.clientY - r.top }; };
stage.addEventListener('pointerdown', (e) => {
  if (e.button || holding()) return;
  stage.setPointerCapture(e.pointerId);
  press = { id: e.pointerId, track: [point(e)] }; mode = null;
  take(WIPED()); loop();
});
stage.addEventListener('pointermove', (e) => { if (press?.id === e.pointerId) { press.track.push(point(e)); if (press.track.length > 60) press.track.shift(); } });
stage.addEventListener('pointerup', (e) => {
  if (press?.id !== e.pointerId) return;
  const end = point(e), moved = swipe(press.track, end, view.size.side);
  press = null;
  if (moved.speed < 0.35 || moved.ahead < moved.speed * 0.3) return say('Fallen gelassen. Wisch mit Schwung nach oben und lass dabei los.');
  launch(view.hold(end, room()), moved, { normal: WIPE, side: 0 });
});
function cancelSwipe() {
  if (!press) return;
  press = null; say(idle());
}
for (const end of ['pointercancel', 'lostpointercapture']) stage.addEventListener(end, (e) => { if (press?.id === e.pointerId) cancelSwipe(); });
window.addEventListener('blur', cancelSwipe);
stage.addEventListener('contextmenu', (e) => e.preventDefault());
stage.addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key], shoot = e.key === ' ' || e.key === 'Enter';
  if ((!step && !shoot) || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (holding()) return;
  if (pending) return settle(); // Erst das Ergebnis und den neuen Wind zeigen, dann zielen und werfen.
  const calm = performance.now() >= lull.until; lull.until = 0; // Steht noch der alte Wind im Bild, zeigt die Taste erst den neuen.
  if (shoot && mode === 'keys' && calm) { if (!e.repeat) toss(...aimed()); return; }
  if (step) aim = limit(Math.round((aim + step * (e.shiftKey ? 0.1 : 0.02)) * 100) / 100, REACH);
  if (mode !== 'keys') { mode = 'keys'; take(KEYS); loop(); }
  if (step || !e.repeat) say(easy ? `${course(...aimed()).hit ? 'Geht rein' : 'Geht daneben'}. Leertaste wirft.` : `${where()}. ${breeze()} Leertaste wirft.`);
});
stage.addEventListener('blur', () => { if (mode === 'keys') mode = null; });
const where = () => (aim ? `Ziel ${Math.round(Math.abs(aim) * 100)} Zentimeter ${aim < 0 ? 'links' : 'rechts'} vom Eimer` : 'Ziel auf dem Eimer');
const ready = () => { const { w, h } = view.size; return view.hold({ x: w / 2 + aim * w * 0.08, y: h * 0.8 }, room()); };
// Mit den Tasten stimmt die Kraft immer. Die Richtung führt zu der Stelle neben dem Eimer, auf die gezielt ist.
const aimed = () => { const [from, best] = origin(ready()); return [from, { slope: (aim - from.x) / (room().far - from.z), force: best.force }]; };

const reach = (h, aspect) => view.reach(h, aspect, room()), apart = (h, aspect) => view.apart(reach(h, aspect), room());
function look(now) {
  const seen = cam.look(now, (h, aspect) => !press && apart(h, aspect) < 0.17); // Nur wer beim Knäuel zugreift, hebt es auf.
  if (!seen) return;
  const { thrower } = cam, { event, aspect } = seen, type = event?.type, mine = thrower.shown(goal?.who, (h) => apart(h, aspect));
  if (!mine) goal = null; else if (!mine.missed) { goal = { ...readHand(mine, aspect, goal?.who === mine ? goal : undefined), ...reach(mine, aspect), who: mine }; colour(now); }
  if (press) return; // Solange Maus oder Finger zielen, hat die Hand Pause.
  if (type === 'take') { if (mode === 'keys') mode = null; take(HOLD()); }
  else if (type === 'empty') say(MISSED);
  else if (type === 'throw') launch(reach(event, aspect), event, swing ?? { normal: HAND, side: 0 }, true);
  else if (type === 'drop') say(event.slow ? 'Fallen gelassen. Es kommen zu wenige Bilder deiner Hand an, um einen Schwung zu messen. Mit Maus, Finger oder Tastatur geht es besser.' : 'Fallen gelassen. Schwing schneller nach oben und öffne die Hand, während sie sich bewegt.');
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
  const keys = mode === 'keys' && !pending && now >= lull.until, caught = !press && hand && holding(), held = press ? view.hold(press.track.at(-1), room()) : caught ? hand : keys ? ready() : null, blow = pending?.wind ?? (!held && now < lull.until ? lull.wind : wind());
  if (blow !== blowing) { blowing = blow; render(); } // Der Zettel zeigt denselben Wind wie das Schild.
  // Beim Schwingen zeigt die Linie den Wurf, der trifft. Mit den Tasten zeigt sie den, der gleich fliegt.
  const guide = pending || !held || !(keys ? easy : helped()) ? null : keys ? aimed() : origin(held);
  const path = guide && course(...guide);
  // Der weiße Zeiger folgt dem gemessenen Wisch, der goldene dem Ziel. Abbremsen zählt bis zum Loslassen.
  const motion = press && { ...swipe(press.track, { ...press.track.at(-1), t: now }, view.size.side), force: guide?.[1].force };
  view.draw(now, { room: room(), key, wind: blow, balls, held, motion, hand: press || !hand ? null : { ...hand, held: caught, tone: TONES[tone] ?? toneAt(skin?.at ?? 2) }, path, flying: Boolean(pending) || now < lull.until, target: keys && !easy ? aim : null });
  $('tones').hidden = !cam.thrower || !view.solid; $('plain').hidden = !cam.thrower || view.solid; // vor dem ersten Kamerabild steht noch nicht fest, was der Browser kann
  loop();
}

for (const input of document.querySelectorAll('[name=room]')) input.addEventListener('change', () => { clear(); key = input.value; balls.length = 0; aim = 0; render(); say(`${room().name}. Serie ${state().series}, Rekord ${state().best}. ${breeze()}`); });
document.querySelector(`[name=room][value=${key}]`).checked = true;
$('easy').checked = easy; $('easy').addEventListener('change', () => { clear(); easy = $('easy').checked; render(); say(`Easy Mode ${easy ? 'an' : 'aus'}. Serie ${state().series}, Rekord ${state().best}. ${breeze()}`); });
$('mirror').checked = mirror; $('mirror').addEventListener('change', () => { mirror = $('mirror').checked; cam.apply(); save(); });
$('tones').append(...[null, ...TONES].map((color, i) => {
  const label = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'radio', name: 'tone', value: i - 1, checked: tone === (i ? i - 1 : null) }), dot = text('span', i ? '' : 'Auto');
  input.ariaLabel = i ? `Stufe ${i} von ${TONES.length}, 1 ist am hellsten` : 'Automatisch nach dem Kamerabild';
  if (color) { dot.style.background = `rgb(${color.map((v) => Math.round(v * 255)).join()})`; }
  input.addEventListener('change', () => { tone = i ? i - 1 : null; save(); }); label.append(input, dot); return label;
}));
$('again').addEventListener('click', () => { clear(); swing = null; misses = []; tries = cam.running ? [] : null; render(); say(cam.running ? `Einwerfen: Wirf ${ROUNDS} Mal so, wie es sich normal anfühlt. ${idle()}` : 'Beim nächsten Einschalten der Kamera wirfst du dich neu ein.'); });
$('trace').addEventListener('click', () => {
  const data = cam.trace();
  if (!data.frames.length) return say('Noch nichts aufgezeichnet. Schalte die Kamera an und wirf ein paarmal.');
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'knuellwurf-handbewegung.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});

cam.apply(); render(); say(idle()); loop();
