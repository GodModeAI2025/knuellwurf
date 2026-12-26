// Aus Handpunkten werden Greifen, Halten und Werfen. Ohne Browser prüfbar. Strecken in Metern, Zeiten in Millisekunden.
export const LOST = 900;   // so lange darf eine haltende Hand aus dem Bild sein
const GONE = 110;          // so lange ohne Hand, dann ist sie weg. Ein, zwei verlorene Bilder sind normal
const SWING = 0.6;         // m/s, langsamer ist es Fallenlassen, kein Wurf. Aus dem Handgelenk sind es etwa 0,8, aus dem Arm 1 bis 3
const COARSE = 0.45;       // dasselbe unter etwa 11 Bildern je Sekunde: Dort verschwindet die Spitze eines kurzen Schwungs im Mittel
const CHANGE = 0.28;       // so weit muss sich die Hand gegenüber eben öffnen oder schließen, 0 = Faust, 1 = flach
const EARLY = 250;         // ms nach dem Griff
const SINKS = 0.15;        // m/s abwärts, darüber lässt jemand den Arm sinken
const RESTS = 600;         // so lange wird nach dem Auftauchen gemessen, wie weit die Hand von der Kamera weg ist
export const lens = (aspect) => 1.2 * Math.min(1, aspect); // Brennweite üblicher Webcams in Bildhöhen. Hochkant ist die Höhe die lange Seite des Sensors.
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

// Lage, Größe und Öffnung einer Hand. Gespiegelt, x und y in Bildhöhen, scale in Bildhöhen je Meter, far in Metern bis zur Kamera.
export function measure(image, world, aspect) {
  const deep = (a, b) => Math.hypot(world[a].x - world[b].x, world[a].y - world[b].y, world[a].z - world[b].z), mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;
  const spread = (points, wide) => { const x = mean(points.map((p) => p.x * wide)), y = mean(points.map((p) => p.y)); return Math.sqrt(mean(points.map((p) => (p.x * wide - x) ** 2 + (p.y - y) ** 2))); };
  const palm = [0, 5, 17].map((i) => image[i]), scale = spread(image, aspect) / spread(world, 1);
  return {
    // Der Handteller bleibt stehen, wenn sich die Finger öffnen.
    x: (1 - mean(palm.map((p) => p.x))) * aspect, y: mean(palm.map((p) => p.y)),
    scale, far: lens(aspect) / scale,
    // Wie weit die vier Fingerspitzen vom Handgelenk weg sind. Das stimmt auch, wenn die Hand ein gedachtes Knäuel umfasst.
    open: (mean([5, 9, 13, 17].map((i) => deep(i + 3, 0) / deep(i, 0))) - 0.85) / 0.95,
  };
}

// Schnellste Stelle der Bewegung kurz vor dem Zeitpunkt. right zeigt im Spiegelbild, ahead ist der Anteil nach oben und zur Kamera hin.
// Ausholen nach unten oder hinten zählt nicht. pace ist das Tempo, mit dem geworfen wird: Die Tiefe schwankt am stärksten und geht darin nur halb ein.
// Eine Gerade durch die letzten Bilder vor dem Loslassen wäre schlechter, denn die Hand öffnet sich oft erst beim Abbremsen.
export function motion(track, until, from = until) {
  const list = track.filter((p) => p.t <= until && p.t >= from - 200);
  let best = null, pace = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], time = (b.t - a.t) / 1000;
    // Nachbarbilder reichen ab 60 ms, sonst sähe eine Kamera mit 15 Bildern nur jedes zweite und ein kurzer fester Schwung verschwände im Mittel. Das letzte Paar darf kürzer sein, weil vor dem Loslassen manchmal nur zwei Bilder da sind.
    if (time < (list.length === 2 ? 0.03 : j === i + 1 ? 0.06 : 0.08)) continue;
    if (time > 0.16 && j > i + 1) break; // über eine Lücke hinweg zählt das Nachbarbild trotzdem
    const scale = (a.scale + b.scale) / 2, right = (b.x - a.x) / scale / time, up = (a.y - b.y) / scale / time, near = (a.far - b.far) / time;
    // Die Größe im Bild schwankt auch bei ruhiger Hand, darum zählt die Tiefe nur zusammen mit sichtbarer Bewegung.
    const rise = Math.max(up, 0), deep = Math.min(Math.max(near, 0), 2 * Math.hypot(right, up)), ahead = Math.hypot(rise, deep), speed = Math.hypot(right, ahead);
    if (ahead < -1.5 * up) continue; // Geht es mehr nach unten als nach vorn, sinkt nur der Arm.
    if (speed >= 14) continue; // So schnell ist keine Hand, das ist eine Verwechslung.
    pace = Math.max(pace, Math.hypot(right, rise, deep / 2));
    if (!(best?.speed >= speed)) best = { right, ahead, speed };
  }
  return best && { ...best, pace };
}

const forward = (swing, least) => swing?.speed >= least && swing.ahead > swing.speed * 0.4;

export class Thrower {
  hands = []; held = null; track = []; t = 0; gap = 0; // gap: üblicher Abstand der ausgewerteten Bilder

  // seen: Hände dieses Bilds. near(hand): liegt das Knäuel in Reichweite? Liefert take, empty, throw mit dem Schwung, drop oder lost.
  frame(t, seen, near = () => true) {
    this.gap += (Math.min(t - this.t, 1000) - this.gap) * 0.3; this.t = t;
    this.match(t, seen);
    const h = this.held;
    if (!h) {
      const taker = this.hands.find((x) => x.taking);
      if (!taker) return null;
      if (!near(taker)) return { type: 'empty' };
      this.held = taker; this.taken = t; this.track = []; this.follow(taker);
      return { type: 'take' };
    }
    if (!this.hands.includes(h)) return this.end({ type: 'lost' });
    if (h.t < t) { // Im Schwung verwischt die Hand oder verlässt das Bild.
      if (t - h.t < GONE) return null;
      // Wer den Arm sinken lässt, wirft nicht, auch wenn die Hand dabei größer wirkt. Kurz nach dem Griff war auch der keiner: Die Finger sind nur zu einer Faust verwischt.
      if (h.way.y > SINKS) return h.t - this.taken < EARLY ? this.end({ type: 'lost' }) : null;
      // Geschlossen verschwunden: Ob sie losgelassen hat, zeigt sich erst, wenn sie wiederkommt.
      return h.next === 'open' ? this.let(motion(this.track, h.t)) : null;
    }
    this.follow(h);
    // Offen wiedergekommen: Geworfen hat sie dort, wo sie verschwand. Nach einer kurzen Lücke zählt der Weg darüber hinweg mit.
    if (h.shape === 'open' && h.since - h.back < 100) return this.let(motion(this.track, h.back - h.away.t < 250 ? h.back : h.away.t, h.away.t), h.away);
    // Losgelassen hat sie beim ersten offenen Bild, bestätigt ist es bei langsamer Erkennung erst viel später.
    return h.shape === 'open' ? this.let(motion(this.track, t, h.since)) : null;
  }
  // Welche Hand zu sehen ist: die mit dem Knäuel, sonst bleibt es bei der bisherigen. Fehlt sie länger, kommt die, die dem Knäuel am nächsten ist.
  shown(last, apart) {
    if (this.held || (this.hands.includes(last) && this.t - last.t < GONE)) return this.held ?? last;
    return this.hands.filter((h) => !h.missed).sort((a, b) => apart(a) - apart(b))[0];
  }
  // Beim Öffnen wirkt dieselbe Hand in den Raumpunkten um ein Viertel größer. Sobald die Finger aufgehen, gilt darum Größe und Abstand von davor.
  follow({ t, x, y, scale, far, open, mark, next }) { const last = this.track.at(-1); let seen = t; if (last && t - last.seen < 300 && (next === 'open' || open > mark + 0.1)) ({ scale, far, seen } = last); this.track.push({ t, x, y, scale, far, seen }); if (this.track.length > 40) this.track.shift(); }
  let(swing, { x, y, deep } = this.held) {
    return this.end(forward(swing, this.gap > 90 ? COARSE : SWING) ? { type: 'throw', x, y, deep, home: this.held.home, right: swing.right, ahead: swing.ahead, speed: swing.pace } : { type: 'drop', slow: this.gap > 250 });
  }
  end(event) { this.held = null; return event; }

  match(t, all) {
    // Bei schneller Bewegung meldet die Erkennung dieselbe Hand doppelt: erst die nachhinkende, dann die frisch gefundene. Nur die zweite stimmt.
    const seen = all.filter((a, i) => !all.some((b, j) => j > i && a.side === b.side && Math.hypot(a.x - b.x, a.y - b.y) < 0.12 * b.scale));
    const pairs = [], done = new Set();
    for (const h of this.hands) for (const s of seen) {
      const d = Math.hypot(h.x - s.x, h.y - s.y);
      // Eine rechte Hand wird keine linke. Nur wenn sie ohne Lücke fast am selben Ort bleibt, hat sich die Erkennung vertan.
      const other = h.side && s.side && h.side !== s.side;
      if (other ? !h.missed && d < 0.15 : d < Math.max(0.7, 0.35 + 3 * (t - h.t) / 1000)) pairs.push({ d, h, s });
    }
    for (const h of this.hands) h.taking = false;
    // Eben erst aufgetauchte Hände wählen zuletzt, sonst nimmt nach einem falsch erkannten Bild eine Scheinhand der echten den Platz weg.
    for (const { h, s } of pairs.sort((a, b) => !a.h.shape - !b.h.shape || a.d - b.d)) {
      if (done.has(h) || done.has(s)) continue;
      done.add(h).add(s);
      this.update(h, s, t);
    }
    for (const h of this.hands) if (!done.has(h)) h.missed = true;
    const known = this.hands.find((h) => t - h.born > RESTS); // Dieselbe Person sitzt noch da, eine zweite oder wiedergefundene Hand übernimmt deren Ruhelage.
    for (const s of seen) if (!done.has(s)) this.update(this.hands[this.hands.push({ t, count: 0, shape: null, next: null, mark: s.open, last: [], born: known?.born ?? t, home: known?.home, path: [], fars: [], deep: s.far }) - 1], s, t);
    this.hands = this.hands.filter((h) => t - h.t <= LOST);
  }

  update(h, s, t) {
    // Verglichen wird mit derselben Hand von eben: Wie weit jemand die Finger öffnet und schließt, ist sehr verschieden.
    h.last = [...h.last.slice(-2), s.open];
    const calm = middle(h.last), fade = 1 - Math.exp((h.t - t) / 2500);
    h.mark += fade * (calm - h.mark);
    if (h.shape === 'open') h.mark = Math.max(h.mark, calm); else if (h.shape) h.mark = Math.min(h.mark, calm);
    const next = !h.shape ? (s.open > 0.45 ? 'open' : 'closed')
      : h.shape === 'open' ? (s.open < 0.12 || (s.open < h.mark - CHANGE && s.open < 0.7) ? 'closed' : 'open')
        : (s.open > 0.85 || (s.open > h.mark + CHANGE && s.open > 0.3) ? 'open' : 'closed');
    if (h.missed && t - h.t >= GONE) { h.away = { t: h.t, x: h.x, y: h.y, deep: h.deep }; h.back = t; }
    h.missed = false;
    // Ein einzelnes schlecht erkanntes Bild schätzt die Größe falsch, darum folgt die Tiefe nur ruhig. Fürs Werfen zählt weiter jedes Bild.
    h.deep += (s.far - h.deep) * (1 - Math.exp((h.t - t) / 90));
    // home: Abstand, bei dem der Arm ruht. Die ersten Bilder sind oft verwischt oder angeschnitten, erst die Mitte vieler stimmt.
    if (t - h.born <= RESTS) { h.fars.push(s.far); h.home = Math.min(Math.max(middle(h.fars), 0.25), 1.5); }
    // way: Tempo der letzten Zehntelsekunde in m/s, x nach rechts, y nach unten.
    h.path = [...h.path.filter((p, i, all) => t - p.t < 130 || i === all.length - 1), { t, x: s.x, y: s.y }];
    const [from] = h.path, time = (t - from.t) * s.scale / 1000 || Infinity; h.way = { x: (s.x - from.x) / time, y: (s.y - from.y) / time };
    h.count = next === h.next ? h.count + 1 : 1;
    if (h.count === 1) h.since = t;
    Object.assign(h, s, { t, next });
    // Erst das zweite gleiche Bild zählt, einzelne Ausreißer nicht.
    if (h.count < 2 || next === h.shape) return;
    // Greifen kann nur eine Hand, die vorher offen zu sehen war. Eine Hand, die ein Telefon hält, greift nie.
    h.taking = next === 'closed' && h.shape === 'open';
    h.shape = next; h.mark = s.open;
  }
}
