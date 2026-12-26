import assert from 'node:assert/strict';
import test from 'node:test';
import { Thrower, lens, measure, motion } from '../src/gesture.js';

// Spielt Bewegungen ab: [Dauer in ms, Funktion(Anteil 0..1, ms) -> Hände]. shake: zittrige Messung, holes: Anteil verlorener Bilder.
let seed = 1; const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, noise = (by) => (chance() + chance() + chance() - 1.5) * by;
function run(steps, { fps = 30, shake = 0, holes = 0, thrower = new Thrower() } = {}) {
  let t = 1000; const events = [];
  for (const [ms, hands] of steps) for (const end = t + ms, from = t; t < end; t += 1000 / fps) {
    const seen = hands((t - from) / ms, t - from).filter(() => chance() >= holes).map((h) => ({ ...h, x: h.x + noise(0.006 * shake), y: h.y + noise(0.006 * shake), scale: h.scale * (1 + noise(0.04 * shake)), open: h.open + noise(0.08 * shake) })).map((h) => ({ ...h, far: LENS / h.scale }));
    const e = thrower.frame(t, seen); if (e) events.push(e);
  }
  return { events, types: events.map((e) => e.type).join(' '), thrower };
}
const LENS = 1.2, SCALE = 2, cx = 2 / 3, cy = 0.6, OPEN = 0.95, SHUT = 0.1; // Hand etwa 60 cm vor der Kamera
const hand = (x, y, open, scale = SCALE, side = 'Right') => ({ x, y, open, scale, far: LENS / scale, side });
const still = (ms, open, x = cx, y = cy) => [ms, () => [hand(x, y, open)]], none = (ms) => [ms, () => []];
// Weicher Bogen von a nach b in Metern, Spitze 1,5 mal so schnell wie der Durchschnitt. let: Anteil, ab dem die Hand aufgeht.
const ease = (p) => p * p * (3 - 2 * p);
const swing = (ms, [x0, y0], [x1, y1], { let: free = 2, grip = SHUT, hide = [2, 2] } = {}) => [ms, (p) => (p >= hide[0] && p < hide[1] ? [] : [hand(cx + (x0 + (x1 - x0) * ease(p)) * SCALE, cy - (y0 + (y1 - y0) * ease(p)) * SCALE, p >= free ? OPEN : grip)])];
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what ?? ''} ${a} statt ${b}`);
const grab = [still(400, OPEN), still(400, SHUT)];

test('greifen, schwingen, Hand öffnen: Tempo und Richtung stimmen', () => {
  for (const fps of [12, 15, 24, 30, 60]) for (const right of [-0.12, 0, 0.12]) {
    const { events, types } = run([...grab, swing(300, [0, 0], [right, 0.36], { let: 0.6 }), still(300, OPEN, cx + right * SCALE, cy - 0.36 * SCALE)], { fps }), thrown = events[1];
    assert.equal(types, 'take throw', `${fps} Bilder, ${right}`);
    near(thrown.speed, Math.hypot(right, 0.36) / 0.3 * 1.5, fps < 20 ? 0.6 : 0.3, `Tempo bei ${fps}`); near(thrown.right / thrown.ahead, right / 0.36, 0.02, `Richtung bei ${fps}`);
  }
});
test('auch mit zittriger Messung und verlorenen Bildern wird fast jeder Schwung ein Wurf in die richtige Richtung', () => {
  for (const fps of [15, 30, 60]) {
    let good = 0; const slopes = [];
    for (let n = 0; n < 200; n++) {
      const { events, types } = run([...grab, swing(280, [0, 0], [0.05, 0.4], { let: 0.6 }), still(300, OPEN, cx + 0.05 * SCALE, cy - 0.4 * SCALE)], { fps, shake: 1, holes: 0.1 });
      if (/^take throw/.test(types)) { good++; slopes.push(events[1].right / events[1].ahead); }
    }
    assert.ok(good >= 190, `${fps} Bilder: nur ${good} von 200`); slopes.sort((a, b) => a - b); near(slopes[100], 0.125, 0.03, 'Richtung'); assert.ok(slopes[180] - slopes[20] < 0.2, `streut ${slopes[180] - slopes[20]}`);
  }
});
test('wer ein Knäuel nur locker umfasst, hat es trotzdem', () => {
  assert.equal(run([still(400, 0.8), still(300, 0.42), swing(300, [0, 0], [0, 0.36], { grip: 0.42, let: 0.6 }), still(200, OPEN, cx, cy - 0.72)]).types, 'take throw');
});
test('ein kurzer Schwung aus dem Handgelenk reicht, auch wenn der Rechner nur 7 Bilder je Sekunde schafft', () => {
  for (const fps of [7, 9, 15, 30, 60]) assert.equal(run([...grab, swing(280, [0, 0], [0, 0.15], { let: 0.6 }), still(300, OPEN, cx, cy - 0.3)], { fps }).types, 'take throw', `${fps} Bilder`);
});
test('Hand in Ruhe geöffnet: fallen gelassen, kein Wurf', () => {
  for (const fps of [12, 30, 60]) assert.equal(run([...grab, still(400, OPEN)], { fps }).types, 'take drop', `${fps} Bilder`);
  for (let n = 0; n < 100; n++) assert.equal(run([...grab, still(400, OPEN)], { shake: 1 }).types, 'take drop');
});
test('erst nach dem Schwung geöffnet: fallen gelassen', () => { for (const fps of [15, 30, 60]) assert.equal(run([...grab, swing(200, [0, 0], [0, 0.5]), still(160, SHUT, cx, cy - 1), still(300, OPEN, cx, cy - 1)], { fps }).types, 'take drop', `${fps} Bilder`); });
test('Ausholen und zur Schulter heben wirft noch nicht', () => {
  for (const fps of [15, 30, 60]) {
    const back = swing(350, [0, 0], [0, -0.35]), lift = swing(400, [0, 0], [0.05, 0.4]), hold = still(300, SHUT, cx + 0.05 * SCALE, cy - 0.4 * SCALE);
    assert.equal(run([...grab, lift, hold], { fps }).types, 'take', `heben bei ${fps}`);
    for (let n = 0; n < 60; n++) assert.equal(run([...grab, lift, hold], { fps, shake: 1 }).types, 'take', `zittrig heben bei ${fps}`);
    assert.equal(run([...grab, back, still(150, SHUT, cx, cy + 0.7), swing(280, [0, -0.35], [0, 0.1], { let: 0.6 }), still(200, OPEN, cx, cy - 0.2)], { fps }).types, 'take throw', `ausholen bei ${fps}`);
    assert.equal(run([...grab, swing(250, [0, 0], [0, -0.35]), none(300), still(300, SHUT, cx, cy + 0.7)], { fps }).types, 'take', `nach unten aus dem Bild bei ${fps}`);
  }
});
test('Hand verschwindet geschlossen im Schwung: Erst wenn sie offen wiederkommt, war es ein Wurf', () => {
  const gone = swing(300, [0, 0], [0.06, 0.4], { hide: [0.55, 2] }), back = (wait, open) => still(300, open, cx + 0.3, cy + (wait ? 0.5 : 0.2)); // Nach einer Lücke darf sie ganz woanders sein.
  for (const fps of [24, 30, 60]) for (const wait of [0, 250, 500]) {
    const at = (open) => back(wait, open);
    const { events, types } = run([...grab, gone, none(wait), at(OPEN)], { fps }), [, thrown] = events; assert.equal(types, 'take throw', `offen zurück, ${fps} Bilder, ${wait} ms`);
    if (!wait) continue; // Nach einer kurzen Lücke zählt der Weg bis zum ersten neuen Bild mit.
    near(thrown.right / thrown.ahead, 0.15, 0.02, 'Richtung'); near(thrown.speed, 1.8, 0.45, 'Tempo von vor der Lücke'); assert.ok(Math.abs(thrown.x - cx) < 0.1 && thrown.y < cy - 0.2, 'losgelassen, wo sie verschwand');
    assert.equal(run([...grab, gone, none(wait), at(SHUT)], { fps }).types, 'take', `geschlossen zurück, ${fps} Bilder, ${wait} ms`);
    assert.equal(run([...grab, gone, none(wait), at(SHUT), at(OPEN)], { fps }).types, 'take drop', `erst danach geöffnet, ${fps} Bilder, ${wait} ms`);
  }
  for (const fps of [15, 30, 60]) assert.equal(run([...grab, gone, none(1300)], { fps }).types, 'take lost', `kommt nicht wieder, ${fps} Bilder`);
  for (const fps of [24, 30, 60]) assert.equal(run([...grab, swing(300, [0, 0], [0.06, 0.4], { hide: [0.3, 0.8], let: 0.6 }), still(300, OPEN, cx + 0.12, cy - 0.8)], { fps }).types, 'take throw', `Mitte fehlt bei ${fps}`);
});
test('im Schwung ein einziges offenes Bild, dann ist die Hand weg: geworfen', () => {
  for (const fps of [15, 24, 30]) assert.equal(run([...grab, swing(300, [0, 0], [0.03, 0.4], { let: 0.55, hide: [fps < 20 ? 0.8 : 0.67, 2] }), none(300)], { fps }).types, 'take throw', `${fps} Bilder`);
});
test('schnell gehoben und ohne Pause aus dem Bild gesenkt, ist kein Wurf', () => {
  for (const fps of [15, 20, 24, 30, 60]) for (const up of [0.2, 0.25]) for (const down of [300, 400]) for (const wait of [0, 60, 120])
    assert.equal(run([...grab, swing(300, [0, 0], [0, up]), still(wait, SHUT, cx, cy - up * SCALE), swing(down, [0, up], [0, -0.35], { hide: [0.55, 2] }), none(600)], { fps }).types, 'take', `${up} m hoch, in ${down} ms gesenkt, ${fps} Bilder, Pause ${wait}`);
});
test('rein zur Seite gezogen ist kein Wurf, auch wenn die Finger dabei aufgehen', () => {
  for (const fps of [15, 30, 60]) for (const right of [-0.45, -0.12, 0.12, 0.45]) assert.equal(run([...grab, swing(300, [0, 0], [right, 0], { let: 0.6 }), still(300, OPEN, cx + right * SCALE)], { fps }).types, 'take drop', `${right} m bei ${fps}`);
});
test('mit geschlossener Hand geschwungen ist nie ein Wurf, wie kräftig auch immer und wie hart gebremst', () => {
  for (const fps of [15, 30, 60]) for (const far of [0.3, 0.5, 0.8]) for (const grip of [SHUT, 0.35]) for (const shake of [0, 1]) assert.equal(run([still(400, OPEN), still(400, grip), swing(250, [0, 0], [0, far], { grip }), still(500, grip, cx, cy - far * SCALE)], { fps, shake }).types, 'take', `${far} m, ${fps} Bilder, Griff ${grip}, Zittern ${shake}`);
});
test('gemessen wird, wie schnell die Hand war, auch wenn sie sich erst beim Abbremsen öffnet', () => {
  const speed = (way) => run([...grab, swing(300, [0, 0], [0, way], { let: 0.75 }), still(300, OPEN, cx, cy - way * SCALE)]).events[1].speed; let last = 0;
  for (let way = 0.15; way < 0.75; way += 0.05) { const now = speed(way); near(now, way / 0.3 * 1.5, way * 0.6, `${way.toFixed(2)} m`); assert.ok(now > last * 1.05, `${way}`); last = now; }
});
test('ein kurzer Schwung, doppelt und dreimal so fest geworfen, kommt bei jeder Bildrate deutlich fester an', () => {
  // Wo im Schwung die Bilder liegen, ist Zufall, darum zwanzig Anläufe.
  const speed = (fps, ms) => { const list = Array.from({ length: 20 }, (_, k) => run([still(400, OPEN), still(400 + k * 50 / fps, SHUT), swing(ms, [0, 0], [0, 0.25], { let: 0.6 }), still(300, OPEN, cx, cy - 0.5)], { fps }).events[1]); assert.ok(list.every((e) => e.type === 'throw'), `${fps} Bilder, ${ms} ms`); return list.map((e) => e.speed).sort((a, b) => a - b)[10]; };
  for (const fps of [15, 24, 30, 60]) { const one = speed(fps, 300), two = speed(fps, 150), three = speed(fps, 100); assert.ok(two > one * 1.6 && three > one * 2, `${fps} Bilder: ${one} ${two} ${three}`); }
});
test('ein Wurf nach vorn zur Kamera zählt, auch wenn sich die Hand dabei senkt', () => {
  const { events, types } = run([...grab, [300, (p) => [hand(cx + 0.05 * ease(p), cy + 0.25 * ease(p), p > 0.6 ? OPEN : SHUT, 1.2 / (0.75 - 0.35 * ease(p)))]], [200, () => [hand(cx + 0.05, cy + 0.25, OPEN, 3)]]]);
  assert.equal(types, 'take throw'); assert.ok(events[1].ahead > 1); const { right, ahead, speed } = events[1]; assert.ok(speed > 0.45 && speed < Math.hypot(right, ahead) * 0.8, 'die ungenaue Tiefe zählt fürs Tempo nur halb');
});
test('ruhige Hand, langsames Zeigen und Winken lösen nichts aus', () => {
  for (const fps of [15, 30, 60]) for (let n = 0; n < 30; n++) {
    assert.equal(run([[3000, () => [hand(cx, cy, OPEN)]]], { fps, shake: 1 }).types, '', 'offen');
    assert.equal(run([...grab, still(3000, SHUT)], { fps, shake: 1 }).types, 'take', 'hält');
    assert.equal(run([[3000, (p) => [hand(cx + 0.4 * Math.sin(p * 20), cy, OPEN)]]], { fps, shake: 1 }).types, '', 'winkt');
    assert.equal(run([...grab, [3000, (p) => [hand(cx + 0.3 * Math.sin(p * 6), cy, SHUT)]]], { fps, shake: 1 }).types, 'take', 'zeigt herum');
  }
});
test('eine Hand, die von Anfang an zu ist, greift nicht; einzelne Fehlmessungen auch nicht', () => {
  assert.equal(run([still(1000, SHUT)]).types, ''); assert.equal(run([still(900, SHUT), still(300, OPEN), still(200, SHUT)]).types, 'take');
  assert.equal(run([still(400, OPEN), [33, () => [hand(cx, cy, SHUT)]], still(300, OPEN)]).types, '');
  assert.equal(run([...grab, [33, () => [hand(cx, cy, OPEN)]], still(300, SHUT)]).types, 'take');
});
test('Hand weg: kurz ist egal, länger verliert das Knäuel', () => {
  assert.equal(run([...grab, none(500), still(300, SHUT)]).types, 'take'); assert.equal(run([...grab, none(1200)]).types, 'take lost');
  const { types } = run([...grab, none(1200), still(400, SHUT), still(300, OPEN), still(300, SHUT)]); assert.equal(types, 'take lost take');
});
test('Hand nur wegnehmen ist kein Wurf, auch wenn sie dabei zur Faust verwischt oder näher kommt', () => {
  const sink = (ms, open) => [ms, (p) => [hand(cx, cy + 0.45 * p, open, LENS / (0.6 - 0.25 * p))]];
  for (const fps of [15, 30, 60]) {
    assert.equal(run([still(400, OPEN), sink(200, SHUT), none(200)], { fps }).types, 'take lost', `leere Hand bei ${fps}`);
    assert.equal(run([...grab, sink(300, SHUT), none(600)], { fps }).types, 'take', `mit Knäuel bei ${fps}`);
    assert.equal(run([...grab, sink(300, SHUT), none(1200)], { fps }).types, 'take lost', `mit Knäuel, lange bei ${fps}`);
  }
});
test('gleich nach dem Griff geworfen zählt auch bei wenigen Bildern, wenn die Hand offen wiederkommt', () => {
  for (const fps of [5, 7, 10, 30]) for (const [open, said] of [[OPEN, 'take throw'], [SHUT, 'take']]) assert.equal(run([still(600, OPEN), still(2200 / fps, SHUT), swing(260, [0, 0], [0, 0.4]), none(300), still(2200 / fps, open, cx, cy - 0.5)], { fps }).types, said, `${fps} Bilder`);
});
test('zu wenige Bilder: Das Spiel rät nicht zu mehr Schwung', () => {
  for (const [fps, slow] of [[3, true], [15, false], [30, false]]) assert.deepEqual(run([still(1400, OPEN), still(1400, SHUT), still(1400, OPEN)], { fps }).events.at(-1), { type: 'drop', slow });
});
test('Ruhelage: verwischte erste Bilder und kurze Aussetzer verschieben die Hand nicht', () => {
  const at = (far) => hand(cx, cy, OPEN, LENS / far), blurred = [100, () => [at(0.3)]], calm = [900, () => [at(0.6)]], { thrower } = run([blurred, calm]);
  near(thrower.hands[0].home, 0.6, 1e-9, 'Ruhelage'); near(thrower.hands[0].deep, 0.6, 0.01, 'Abstand');
  run([none(300), [300, () => [at(0.4)]]], { thrower: Object.assign(thrower, { hands: thrower.hands.map((h) => ({ ...h, t: 1000 - 33 })) }) }); near(thrower.hands[0].home, 0.6, 1e-9, 'nach dem Aussetzer');
  const both = run([blurred, calm, [300, () => [at(0.6), hand(cx + 0.6, cy, OPEN, 3, 'Left')]]]).thrower.hands; assert.equal(both.length, 2); near(both[1].home, 0.6, 1e-9, 'zweite Hand');
});
test('Tiefe: ein schlecht geschätztes Bild zuckt kaum, echtes Vorstrecken kommt an', () => {
  const t = new Thrower(); let now = 0; const see = (far) => { t.frame(now += 33, [hand(cx, cy, OPEN, LENS / far)]); return t.hands[0].deep; };
  for (let i = 0; i < 30; i++) see(0.86); assert.ok(see(0.5) > 0.74); see(0.86); for (let i = 0; i < 10; i++) see(0.86); near(see(0.86), 0.86, 0.01);
  for (let i = 0; i < 9; i++) see(0.6); near(see(0.6), 0.6, 0.02);
});
test('gezeigt wird immer dieselbe Hand, solange sie da ist', () => {
  const t = new Thrower(), right = hand(0.4, 0.5, OPEN), left = hand(1, 0.5, OPEN, SCALE, 'Left'), apart = (h) => Math.abs(h.x - 1); let now = 0, shown = null; const see = (...hands) => { t.frame(now += 33, hands); return (shown = t.shown(shown, apart))?.side; };
  assert.equal(see(right), 'Right'); assert.equal(see(right, left), 'Right', 'eine zweite kommt dazu'); assert.equal(see(left), 'Right', 'ein Bild fehlt sie');
  for (let i = 0; i < 4; i++) see(left); assert.equal(see(left), 'Left', 'sie ist weg'); assert.equal(see(right, left), 'Left', 'und kommt wieder'); shown = null; assert.equal(see(right, left), 'Left', 'die am Knäuel');
  t.held = t.hands.find((h) => h.side === 'Right'); assert.equal(t.shown(shown, apart), t.held, 'die mit dem Knäuel');
});
test('die andere Hand bleibt außen vor', () => {
  const phone = hand(cx + 0.5, 0.7, 0.3, SCALE, 'Left'), with_ = ([ms, f]) => [ms, (p, t) => [phone, ...f(p, t)]];
  assert.equal(run([...grab, swing(300, [0, 0], [0, 0.36], { let: 0.6 }), still(200, OPEN, cx, cy - 0.72)].map(with_)).types, 'take throw');
  assert.equal(run([...grab, [900, (p) => [...(p > 0.3 && p < 0.7 ? [] : [hand(cx, cy, SHUT)]), hand(cx + 0.6 - 1.2 * p, cy, OPEN, SCALE, 'Left')]]]).types, 'take', 'fremde offene Hand zieht vorbei');
});
test('wer neben das Knäuel greift, hat es nicht', () => {
  const t = new Thrower(), events = []; let now = 0; const near = (h) => h.y > 0.5;
  for (const [n, y, open] of [[12, 0.3, OPEN], [6, 0.3, SHUT], [20, 0.7, SHUT], [12, 0.7, OPEN], [6, 0.7, SHUT]]) for (let i = 0; i < n; i++) { const e = t.frame(now += 33, [hand(cx, y, open)], near); if (e) events.push(e.type); }
  assert.deepEqual(events, ['empty', 'take']);
});
test('dieselbe Hand doppelt gemeldet: die nachhinkende zählt nicht', () => {
  for (const fps of [7, 15, 30]) {
    const up = (p) => cy - 0.8 * ease(p), late = [300, (p) => { const lag = Math.max(0, p - 0.25); return [...(p > 0.1 && p < 0.9 ? [hand(cx, Math.min(up(lag), up(p) + 0.2), 0.5)] : []), hand(cx, up(p), p > 0.6 ? OPEN : SHUT)]; }];
    const { events, types } = run([...grab, late, still(300, OPEN, cx, cy - 0.8)], { fps }); assert.equal(types, 'take throw', `${fps} Bilder`); assert.ok(events[1].speed > 1, `${events[1].speed}`);
  }
});
test('mehrere Würfe hintereinander', () => {
  const one = [...grab, swing(300, [0, 0], [0, 0.36], { let: 0.6 }), swing(500, [0, 0.36], [0, 0], { let: 0 })];
  assert.equal(run([...one, ...one, ...one], { shake: 1 }).types, 'take throw take throw take throw');
});
// Beim Öffnen wirkt eine echte Hand in den Raumpunkten um etwa ein Viertel größer, obwohl sie gleich weit weg bleibt.
const JUMP = 1.24;
test('in Ruhe geöffnet: Der Größensprung der Finger ist kein Wurf, auch wenn die Hand 8 mm rutscht', () => {
  for (const fps of [15, 30, 60]) for (const [right, up] of [[0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7]]) {
    const slip = 0.008 * SCALE;
    assert.equal(run([...grab, [400, () => [hand(cx + right * slip, cy - up * slip, OPEN, SCALE * JUMP)]]], { fps }).types, 'take drop', `${fps} Bilder, ${right} ${up}`);
  }
});
test('im Schwung geöffnet: Der Größensprung der Finger verbiegt weder Richtung noch Tempo', () => {
  const thrown = (fps, by) => run([...grab, [300, (p) => [hand(cx + 0.0635 * ease(p) * SCALE, cy - 0.36 * ease(p) * SCALE, p > 0.6 ? OPEN : SHUT, SCALE * (p > 0.6 ? by : 1))]], [300, () => [hand(cx + 0.0635 * SCALE, cy - 0.36 * SCALE, OPEN, SCALE * by)]]], { fps }).events[1];
  for (const fps of [15, 24, 30, 60]) for (const by of [0.97, JUMP, 1.46]) {
    const { type, right, ahead, speed } = thrown(fps, by); assert.equal(type, 'throw');
    near(Math.atan2(right, ahead) * 180 / Math.PI, 10, 1, `Grad bei ${fps} Bildern, Sprung ${by}`); near(speed / thrown(fps, 1).speed, 1, 0.05, `Tempo bei ${fps} Bildern, Sprung ${by}`);
  }
});
test('lockert sich der Griff und kommt die Hand dann näher, zählt der neue Abstand', () => {
  // Von 85 auf 60 cm herangeholt, die Finger halb offen, dann 36 cm hoch in 0,3 s: Spitze 1,8 m/s.
  const far = LENS / 0.85, loose = 0.28, way = (p) => hand(cx, cy, loose, LENS / (0.85 - 0.25 * ease(p)));
  for (const fps of [15, 30, 60]) {
    const { events, types } = run([[400, () => [hand(cx, cy, OPEN, far)]], [400, () => [hand(cx, cy, SHUT, far)]], [600, (p) => [way(p)]], swing(300, [0, 0], [0, 0.36], { grip: loose, let: 0.6 }), still(300, OPEN, cx, cy - 0.72)], { fps });
    assert.equal(types, 'take throw', `${fps} Bilder`); near(events[1].speed, 1.8, 0.3, `Tempo bei ${fps}`);
  }
});
test('wer den Arm sinken lässt und dabei die Hand öffnet, wirft nicht, auch wenn sie dabei näher kommt', () => {
  for (const fps of [15, 30, 60]) for (const by of [1, JUMP]) for (const [ms, down, closer] of [[500, 0.3, 0], [300, 0.4, 0.15]]) {
    const at = (p, open) => hand(cx, cy + down * ease(p) * SCALE, open, LENS / (0.6 - closer * ease(p)) * (open === OPEN ? by : 1));
    assert.equal(run([...grab, [ms, (p) => [at(p, p > 0.5 ? OPEN : SHUT)]], [300, () => [at(1, OPEN)]]], { fps }).types, 'take drop', `${down} m, ${fps} Bilder, Sprung ${by}`);
  }
});
test('Bewegung: ein verrutschtes Bild verfälscht das Tempo nur wenig', () => {
  const track = Array.from({ length: 13 }, (_, i) => ({ t: i * 17, x: 0, y: 1 - (i * 0.017 + (i === 7 ? 0.03 : 0)) * 2, scale: 2, far: 0.6 })); near(motion(track, 204).pace, 1.2, 0.2);
});
test('Bewegung: Bei 60 Bildern je Sekunde bläht ein Zittern im letzten Bild das Tempo nicht auf', () => {
  const track = Array.from({ length: 13 }, (_, i) => ({ t: i * 1000 / 60, x: 0, y: 1 - (i / 60 + (i === 12 ? 0.015 : 0)) * 2, scale: 2, far: 0.6 })); near(motion(track, 200).pace, 1.25, 0.25, 'wahr ist 1'); // Über nur 17 ms gemessen wären es 1,9.
});
test('Bewegung: Verwechslungen schneller als jede Hand zählen nicht', () => {
  assert.equal(motion([{ t: 0, x: 0, y: 0.5, scale: 2, far: 0.6 }, { t: 50, x: 3, y: 0.5, scale: 2, far: 0.6 }], 50), null);
});
test('Messung: gespiegelt, in Bildhöhen, Faust 0 und flache Hand 1', () => {
  // Handfläche liegt still, die vier Fingerspitzen wandern vom Handballen nach außen.
  const shape = (reach) => Array.from({ length: 21 }, (_, i) => { const f = Math.floor((i - 1) / 4), j = (i - 1) % 4, x = (f - 2) * 0.02; return i === 0 ? { x: 0, y: 0, z: 0 } : { x, y: -(j ? 0.09 * (1 + (reach - 1) * j / 3) : 0.09), z: 0 }; });
  const seen = (world) => measure(world.map((p) => ({ x: 0.25 + p.x * 2 / 2, y: 0.5 + p.y * 2, z: 0 })), world, 2);
  const flat = seen(shape(1.8)), fist = seen(shape(0.85)); near(flat.scale, 2, 1e-9); near(flat.far, 0.6, 1e-9, 'Abstand'); assert.ok(flat.open > 0.85 && fist.open < 0.15, `${flat.open} ${fist.open}`); near(flat.x, 1.5, 0.05); near(flat.x, fist.x, 1e-9); near(flat.y, fist.y, 1e-9);
});
test('Brennweite: hochkant ist die Höhe die lange Seite des Sensors', () => { assert.equal(lens(4 / 3), lens(16 / 9)); near(lens(3 / 4), 0.9, 1e-9); });
