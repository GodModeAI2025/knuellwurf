// Prüft index.html als Datei in Chromium, Firefox und WebKit. Auswahl: BROWSERS=chromium,webkit und STEPS=Kamera. Bilder: SHOTS=ordner.
// Statt einer Kamera laufen Handfotos aus den offiziellen MediaPipe-Testdaten durch die echte Handerkennung.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as playwright from 'playwright';
import { ARM, BIN, FAN, ROOMS, locate, project } from '../src/raum.js';
import { need } from '../src/flug.js';
import { WIPE, pace } from '../src/schwung.js';

const root = new URL('..', import.meta.url), page0 = new URL('index.html', root).href, axe = readFileSync(new URL('node_modules/axe-core/axe.min.js', root), 'utf8');
const PHOTOS = { zu: ['fist.jpg', '43fa1cabf3f90d574accc9a56986e2ee48638ce59fc65af1846487f73bb2ef24', 0.48, 0.45], offen: ['victory.jpg', '84cb8853e3df614e0cb5c93a25e3e2f38ea5e4f92fd428ee7d867ed3479d5764', 0.47, 0.61] };
const photos = {};
mkdirSync(new URL('tests/bilder', root), { recursive: true });
for (const [key, [file, sum, px, py]] of Object.entries(PHOTOS)) {
  const path = new URL('tests/bilder/' + file, root);
  if (!existsSync(path)) writeFileSync(path, Buffer.from(await (await fetch('https://storage.googleapis.com/mediapipe-assets/' + file)).arrayBuffer()));
  const data = readFileSync(path);
  assert.equal(createHash('sha256').update(data).digest('hex'), sum, file);
  photos[key] = { src: 'data:image/jpeg;base64,' + data.toString('base64'), px, py };
}

// Läuft in der Seite: Leinwand statt Kamera. window.szene = { foto, x, y } setzt den Handteller in Bildhöhen, gespiegelt wie im Spiel.
// Mit bis: [x, y], ms und auf bewegt sie sich von dort in einem Bogen und wechselt beim Anteil auf zur offenen Hand.
function fakeCamera({ photos, error }) {
  window.verstoss = []; addEventListener('securitypolicyviolation', (e) => window.verstoss.push(e.violatedDirective + ' ' + e.blockedURI));
  window.spuren = [];
  if (error === 'fehlt') return Object.defineProperty(navigator, 'mediaDevices', { value: undefined });
  // Am Prototyp, weil WebKit das mediaDevices-Objekt samt eigener Eigenschaften zwischendurch verwirft.
  MediaDevices.prototype.getUserMedia = async (wish) => {
    window.wunsch = wish;
    if (error) throw new DOMException('', error);
    if (window.warten) await new Promise((r) => setTimeout(r, window.warten));
    const c = document.createElement('canvas'); c.width = 640; c.height = 480;
    const pen = c.getContext('2d'), images = {};
    for (const k in photos) { images[k] = new Image(); images[k].src = photos[k].src; await images[k].decode(); }
    const draw = () => {
      if (window.steht) return;
      pen.fillStyle = '#8a8f94'; pen.fillRect(0, 0, 640, 480);
      pen.fillStyle = `rgb(${performance.now() % 40},0,0)`; pen.fillRect(0, 0, 4, 4);
      const s = window.szene;
      if (s?.foto) {
        const q = s.bis ? Math.min((performance.now() - (s.seit ??= performance.now())) / s.ms, 1) : 0, e = q * q * (3 - 2 * q), at = (i, from) => from + ((s.bis?.[i] ?? from) - from) * e;
        const foto = s.bis && q >= s.auf ? 'offen' : s.foto, p = photos[foto], S = 270; pen.drawImage(images[foto], 640 - at(0, s.x) * 480 - p.px * S, at(1, s.y) * 480 - p.py * S, S, S);
      }
      if (s?.einmal) window.steht = true;
    };
    draw(); setInterval(draw, 33);
    const stream = c.captureStream(30); window.spuren.push(...stream.getTracks());
    return stream;
  };
}

async function check(name) {
  const browser = await playwright[name].launch(name === 'chromium' && process.platform === 'darwin' ? { args: ['--use-angle=metal', '--enable-gpu'] } : {}), done = [], outside = [], errors = [];
  // Alle Räume mit bekanntem Wind, damit jeder Wurf vorhersagbar ist.
  const states = (wind = 2, more = {}) => Object.fromEntries(Object.keys(ROOMS).flatMap((k) => [k, k + '-easy']).map((k) => [k, { series: 0, best: 0, wind, ...more }]));
  const open = async ({ store = { states: states() }, old, error, viewport = { width: 1280, height: 800 }, ...more } = {}) => {
    const context = await browser.newContext({ viewport, ...more }), page = await context.newPage();
    page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && r.url() !== page0) outside.push(r.url()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(fakeCamera, { photos, error });
    await page.addInitScript(() => addEventListener('pointerdown', (e) => { window.zeiger = e.pointerId; }, true));
    await page.addInitScript(([s, old]) => { if (old) localStorage.knuellwurf ??= old; else localStorage['knuellwurf-2'] ??= JSON.stringify(s); }, [store, old]); // old: Stand aus 1.0.0
    await page.goto(page0);
    return page;
  };
  // again: Stockt der Rechner, misst das Spiel einzelne Schwünge viel zu schnell oder zu langsam. Dann zählt ein zweiter Anlauf, die Ausgabe nennt ihn.
  const step = async (title, run, again = false) => {
    if (!new RegExp(process.env.STEPS ?? '').test(title)) return;
    await run().catch(async (e) => { if (!again) throw e; done.push(`(zweiter Anlauf, zuerst: ${e.message.split('\n')[0]})`); await Promise.all(browser.contexts().map((c) => c.close())); await run(); });
    done.push(title);
  };
  const fits = () => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('main *')].every((e) => e.closest('pre, #view') || e.getBoundingClientRect().right <= innerWidth + 0.5);
  const status = (page) => page.locator('#status').textContent(), stored = (page) => page.evaluate(() => JSON.parse(localStorage['knuellwurf-2']));
  const says = (page, part, timeout = 5000) => page.waitForFunction((p) => document.getElementById('status').textContent.includes(p), part, { timeout }).catch(async (e) => { throw new Error(`„${part}“ kam nicht, da steht „${await status(page)}“`, { cause: e }); });
  // Das quadratische Raumbild auf einer Bühne von w mal h, wie in src/bild.js. release: Wo das Knäuel losfliegt, wenn die Maus es bei x und y loslässt.
  const picture = (r, w, h) => { const side = Math.max(w, h); return { side, left: (w - side) / 2, top: Math.min(0, Math.max(h - side, 0.62 * h - project(r, 0, BIN.height / 2, r.far).v * side)) }; };
  const release = (r, w, h, x, y) => { const { side, left, top } = picture(r, w, h); return locate(r, (x - left) / side, (y - top) / side, ARM); };
  const box = (page) => page.locator('#stage').boundingBox();
  // Nimmt das Knäuel mit der echten Maus. Der Wisch danach trägt eigene Zeitstempel wie von einer echten Maus, sonst hinge das Tempo daran, wie beschäftigt der Rechner ist.
  // Ohne Zusätze ist es genau der Wisch, der bei diesem Wind trifft. off: Grad daneben, straight: gerade hoch, times: so viel mal so schnell, speed: festes Tempo in Bühnenbreiten je Sekunde, at: Wo auf der Bühne losgelassen wird, in Anteilen.
  const wipe = async (page, room, wind, { off = 0, straight = false, times = 1, speed, ms = 130, end = 'pointerup', at = [0.5, 0.5] } = {}) => {
    const { x, y, width: w, height: h } = await box(page), r = ROOMS[room], x1 = w * at[0], y1 = h * at[1], best = need(r, wind, release(r, w, h, x1, y1)), way = straight ? 0 : Math.atan(best.slope) + off * Math.PI / 180, long = (speed ?? times * pace(best.force, WIPE * r.swing)) * Math.max(w, h) * ms / 1000, x0 = x1 - Math.sin(way) * long, y0 = y1 + Math.cos(way) * long;
    await page.mouse.move(x + w / 2, y + h * 0.9); await page.mouse.down();
    await page.evaluate(([x0, y0, x1, y1, ms, end]) => {
      const stage = document.getElementById('stage'), start = performance.now(), send = (type, t) => stage.dispatchEvent(Object.defineProperty(new PointerEvent(type, { pointerId: window.zeiger, clientX: x0 + (x1 - x0) * t / ms, clientY: y0 + (y1 - y0) * t / ms }), 'timeStamp', { value: start + t }));
      for (let t = 0; t < ms; t += 8) send('pointermove', t); send('pointermove', ms); send(end, ms);
    }, [x + x0, y + y0, x + x1, y + y1, ms, end]);
    await page.mouse.up();
  };
  // Bildpunkte im Gold der Pfeile und der Linie.
  const golden = (page) => page.evaluate(() => { const c = document.getElementById('scene'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height * 0.8).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i + 3] === 255 && d[i] === 255 && d[i + 1] === 200 && d[i + 2] === 74; return n; });
  const wind = async (page, slot) => (await stored(page)).states[slot].wind;
  const shot = async (page, title) => { if (!process.env.SHOTS) return; const before = await page.evaluate(() => [...window.verstoss]); await page.screenshot({ path: `${process.env.SHOTS}/${name}-${title}.png` }); await page.evaluate((v) => { window.verstoss = v; }, before); };
  const accessible = async (page) => {
    await page.evaluate(axe); const r = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
    assert.deepEqual(r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target).join(' ')), []);
  };

  await step('Fokusverlust bricht den Wurf ab', async () => {
    const page = await open(), before = await stored(page);
    const { x, y, width, height } = await page.locator('#stage').boundingBox();
    await page.mouse.move(x + width / 2, y + height * 0.67); await page.mouse.down();
    await page.waitForTimeout(460); await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.mouse.move(x + width / 2, y + height * 0.44); await page.mouse.up();
    await page.waitForTimeout(85);
    const after = await stored(page);
    assert.deepEqual(after.states, before.states);
    await page.focus('#stage'); await page.keyboard.press('ArrowLeft');
    assert.match(await status(page), /Geht/);
    await page.context().close();
  });
  await step('Maus: Treffer, Serie, Rekord, Fehlwurf, Neuladen im Flug', async () => {
    const page = await open(); await page.waitForTimeout(200);
    for (let n = 1; n <= 3; n++) { await wipe(page, 'buero', await wind(page, 'buero-easy')); await says(page, `Drin! Serie ${n}`); }
    assert.match(await page.locator('#score').textContent(), /Serie3Rekord 3/); assert.match(await status(page), /neuer Rekord/); await accessible(page);
    await wipe(page, 'buero', 0, { off: 25 }); assert.equal((await stored(page)).states['buero-easy'].series, 0, 'Fehlwurf steht mit dem Loslassen fest');
    const next = await wind(page, 'buero-easy'); await page.reload(); assert.match(await page.locator('#score').textContent(), /Serie0Rekord 3/); assert.equal(await wind(page, 'buero-easy'), next, 'Neuladen ändert den Wind nicht');
    await wipe(page, 'buero', 0, { off: 25 }); await says(page, 'Daneben, zu weit rechts. Serie 0'); await page.context().close();
  });
  await step('Ohne Ausgleich trägt der Wind das Knäuel vorbei', async () => {
    for (const room of Object.keys(ROOMS)) for (const easy of [false, true]) { const page = await open({ store: { room, easy, states: states(3) } }); await wipe(page, room, 0); await says(page, 'Daneben, zu weit rechts'); assert.equal((await stored(page)).states[room + (easy ? '' : '-easy')].wind, 3, 'anderer Stand bleibt'); await page.context().close(); }
    // Je höher losgelassen, desto weniger schiebt der Wind. Auch dann trifft geradeaus ab halber Höchststärke nichts, mit dem eigenen Schwung und Easy Mode.
    for (const wind of [1.5, -1.6]) for (const high of [0.5, 0.35]) { const page = await open({ store: { states: states(wind) } }); await wipe(page, 'buero', wind, { straight: true, speed: WIPE, at: [0.5, high] }); await says(page, `Daneben, zu weit ${wind > 0 ? 'rechts' : 'links'}`); await page.context().close(); }
  });
  await step('Luftstrahl: weht vom Ventilator weg, mit dem Wind stärker, ruhig auf Wunsch', async () => {
    // Wie viel Luft neben dem Eimer gezeichnet ist, dort wo weder Ventilator noch Schild stehen.
    const blown = (page, side) => page.evaluate((side) => { const c = document.getElementById('scene'), d = c.getContext('2d').getImageData(c.width * (side > 0 ? 0.68 : 0.02), c.height * 0.35, c.width * 0.3, c.height * 0.3).data; let sum = 0; for (let i = 3; i < d.length; i += 4) sum += d[i]; return sum; }, side);
    for (const reducedMotion of ['reduce', 'no-preference']) {
      const sums = []; for (const strong of [0.4, 1.5, 3, -3]) { const page = await open({ reducedMotion, store: { states: states(strong) } }); await page.waitForTimeout(700); const sum = await blown(page, Math.sign(strong)); await page.waitForTimeout(200); assert.equal(await blown(page, Math.sign(strong)) === sum, reducedMotion === 'reduce', `${reducedMotion} bei ${strong}`); sums.push(sum); await page.context().close(); }
      const [weak, middle, strong, right] = sums; assert.ok(weak > 25000 && weak * 1.3 < middle && middle * 1.3 < strong && right > middle, `${reducedMotion}: ${sums}`); // Mit 9000 war bei wenig Wind im Bild nichts zu erkennen.
    }
    // Solange das Knäuel noch geschoben wird, bleibt der alte Wind im Bild und auf dem Zettel.
    const page = await open({ store: { states: states(3) } }), note = () => page.locator('#score .wind').textContent(); await page.evaluate(() => { Math.random = () => 0; }); await wipe(page, 'buero', 0); await says(page, 'Nächster Wind 0,4 von rechts'); assert.match(await note(), /3,0Wind von links/);
    await page.waitForFunction(() => /0,4Wind von rechts/.test(document.querySelector('#score .wind').textContent), null, { timeout: 3000 }); await page.context().close();
  });
  await step('Tastatur: Ansage stimmt mit dem Wurf überein', async () => {
    const page = await open({ store: { states: states(1.5) } }); await page.evaluate(() => { let n = 0; Math.random = () => (n += 0.37) % 1; }); await page.focus('#stage'); await page.keyboard.press('Space'); assert.match(await status(page), /Geht (rein|daneben)\. Leertaste wirft/, 'erste Taste wirft noch nicht');
    for (const steps of [3, 2, -2, -4, 1]) {
      for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? 'Shift+ArrowLeft' : 'Shift+ArrowRight');
      const said = await status(page); assert.match(said, /^Geht/); await page.keyboard.press('Space'); await page.waitForFunction(() => /^(Drin|Daneben)/.test(document.getElementById('status').textContent));
      assert.equal((await status(page)).startsWith('Drin'), said.startsWith('Geht rein'), said);
    }
    const note = () => page.locator('#score .wind').textContent(), last = await note(), marks = (await stored(page)).states['buero-easy']; await page.keyboard.press('Space'); assert.match(await status(page), /^Geht/, 'solange noch der alte Wind im Bild steht, wirft die Taste nicht'); assert.deepEqual((await stored(page)).states['buero-easy'], marks); await page.waitForTimeout(60); assert.notEqual(await note(), last, 'sie zeigt den neuen');
    await page.keyboard.press('Space'); await page.keyboard.press('ArrowLeft'); assert.match(await status(page), /^(Drin|Daneben).*Nächster Wind/, 'auch eine Pfeiltaste zeigt im Flug erst das Ergebnis'); await page.keyboard.press('ArrowLeft'); assert.match(await status(page), /^Geht/, 'die nächste zielt');
    const before = (await stored(page)).states['buero-easy']; await page.keyboard.press('Space'); await page.keyboard.press('Space'); await page.waitForTimeout(60); assert.match(await status(page), /^(Drin|Daneben)/, 'zweite Taste zeigt erst den neuen Wind'); assert.notDeepEqual((await stored(page)).states['buero-easy'], before);
    await page.uncheck('#easy'); await page.focus('#stage'); await page.keyboard.press('ArrowLeft'); assert.match(await status(page), /Ziel \d+ Zentimeter (links|rechts) vom Eimer\. Wind [\d,]+ von (links|rechts)\. Leertaste wirft/); await page.context().close();
    // Bei stärkstem Wind reicht die Kraft ohne Wind nicht mehr, die Tasten müssen von allein fester werfen. Gezielt wird gegen den Wind.
    for (const [room, strong] of [['buero', 3], ['keller', -6]]) {
      const gale = await open({ store: { room, states: states(strong) } }); await gale.focus('#stage'); let n = 0; do await gale.keyboard.press(strong > 0 ? 'ArrowLeft' : 'ArrowRight'); while (!(await status(gale)).startsWith('Geht rein') && ++n < 42);
      assert.match(await status(gale), /^Geht rein/, room); assert.ok(n > 5, `${room}: erst nach ${n} Schritten gegen den Wind`); await gale.evaluate(() => { Math.random = () => 0; }); await gale.keyboard.press('Space'); await says(gale, 'Drin! Serie 1');
      const note = () => gale.locator('#score .wind').textContent(), old = new RegExp(`^${strong > 0 ? '→' : '←'}${Math.abs(strong)},0`); assert.match(await note(), old, 'der alte Wind schiebt das Knäuel noch'); await gale.waitForFunction(() => /0,4/.test(document.querySelector('#score .wind').textContent), null, { timeout: 3000 }); await gale.context().close();
    }
  });
  await step('Räume: Bild, Wechsel, eigene Rekorde', async () => {
    const page = await open({ store: { room: 'keller', states: { ...states(), keller: { series: 4, best: 7, wind: -3 } }, easy: false } }), seen = new Set();
    const look = () => page.evaluate(() => { const c = document.getElementById('back'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let sum = 0; const tones = new Set(); for (let i = 0; i < d.length; i += 4004) { sum += d[i]; tones.add(d[i] >> 3); } return [sum, tones.size]; });
    // Bis der neue Raum geladen ist, steht noch das alte Bild da.
    const painted = async (old) => { let picture = await look(); for (let i = 0; i < 40 && (picture[1] <= 3 || picture[0] === old); i++) { await page.waitForTimeout(100); picture = await look(); } return picture; };
    let [old] = await painted();
    for (const [key, room] of Object.entries(ROOMS)) {
      await page.locator('#rooms label', { hasText: room.name }).click(); assert.match(await status(page), new RegExp('^' + room.name));
      const picture = await painted(old); assert.ok(picture[1] > 3, `${key} ist gemalt`); old = picture[0]; seen.add(picture[0]); await accessible(page); await shot(page, key);
      await page.evaluate(() => { const c = document.getElementById('back'); c.width = c.width; c.dispatchEvent(new Event('contextrestored')); });
      assert.ok((await painted())[1] > 3, `${key} ist nach einem Neustart der Grafik wieder da`);
    }
    assert.equal(seen.size, 3); assert.match(await page.locator('#score').textContent(), /Serie4Rekord 7/); await page.reload(); assert.equal(await page.isChecked('[value=keller]'), true);
    await page.check('#easy'); assert.match(await page.locator('#score').textContent(), /Serie0Rekord 0/, 'Easy Mode zählt getrennt'); await page.context().close();
  });
  await step('Kraft zählt, Fallenlassen und Abbruch nicht', async () => {
    const page = await open({ store: { easy: false, states: states(2, { series: 3, best: 3 }) } });
    await wipe(page, 'buero', 2, { speed: 0.2, ms: 200 }); assert.match(await status(page), /^Fallen gelassen/); await wipe(page, 'buero', 2, { end: 'pointercancel' }); assert.match(await status(page), /^Wische das Knäuel nach oben und lass in der Bewegung los/);
    assert.equal((await stored(page)).states.buero.series, 3); await wipe(page, 'buero', 2); await says(page, 'Drin! Serie 4');
    await wipe(page, 'buero', await wind(page, 'buero'), { times: 0.6, ms: 200 }); await says(page, 'Daneben, zu schwach. Serie 0, vorher 4');
    const meter = page.locator('#meter'); assert.match(await meter.textContent(), /^Schwung60\s%nötig etwa 100Richtung(.+)nötig \1$/); assert.doesNotMatch(await status(page), /m\/s/, 'Meter gibt es nur vor der Kamera');
    await wipe(page, 'buero', await wind(page, 'buero'), { times: 1.6, ms: 90 }); assert.equal(await meter.isVisible(), false, 'weg, sobald das nächste Knäuel in der Hand liegt'); await says(page, 'Daneben, zu fest'); assert.match(await meter.textContent(), /^Schwung160/);
    await page.locator('#rooms label', { hasText: ROOMS.halle.name }).click(); await wipe(page, 'halle', 2, { speed: WIPE }); await says(page, 'Daneben, zu schwach'); await page.context().close(); // Was im Büro reicht, ist hier zu wenig.
    // Ohne Easy Mode sagt das Spiel, was zählt: gerade hoch. Bei wenig Wind trifft das auch neben der Bildmitte.
    for (const x of [0.35, 0.6]) { const page = await open({ store: { easy: false, states: states(0.4) } }), b = await box(page); await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.9); await page.mouse.down(); assert.match(await status(page), /^Wisch nach oben und lass in der Bewegung los\. Gerade hoch heißt geradeaus/); await page.mouse.up(); await wipe(page, 'buero', 0.4, { straight: true, at: [x, 0.5] }); await says(page, 'Drin! Serie 1'); await page.context().close(); }
  });
  await step('Stand aus 1.0.0: Rekorde zählen neu und bleiben liegen, Schwung und Einstellungen ziehen um', async () => {
    const old = JSON.stringify({ room: 'halle', easy: false, mirror: true, tone: 3, swing: { normal: 2, bias: 0.3 }, states: states(2, { series: 4, best: 9 }) }), page = await open({ old });
    assert.match(await page.locator('#score').textContent(), /Serie0Rekord 0/); assert.deepEqual(await page.evaluate(() => [document.querySelector('[name=room]:checked').value, document.getElementById('easy').checked, document.getElementById('mirror').checked]), ['halle', false, true]);
    await wipe(page, 'halle', await wind(page, 'halle')); await says(page, 'Drin! Serie 1'); await page.reload(); const now = await stored(page); assert.deepEqual([now.swing, now.tone, now.states.halle.best], [{ normal: 2 * 0.67, side: 0 }, 3, 1]);
    assert.equal(await page.evaluate(() => localStorage.knuellwurf), old); await page.context().close();
  });
  // Die Hand holt unten aus und schwingt nach oben, unterwegs geht sie auf.
  let repeats = 0;
  const LOW = 0.85, HIGH = 0.15, MID = 2 / 3, FREE = 0.55;
  const arm = (page) => {
    const scene = (s) => page.evaluate((v) => { window.szene = v; }, s), show = (x = MID, y = LOW) => scene({ foto: 'offen', x, y });
    const grab = async (x = MID) => { await show(x); await page.waitForTimeout(450); await scene({ foto: 'zu', x, y: LOW }); await says(page, 'Schwing den Arm', 8000); await page.waitForTimeout(250); };
    const once = (off, ms) => { const x = Math.tan(off * Math.PI / 180) * (LOW - HIGH) / 2; return scene({ foto: 'zu', x: MID - x, y: LOW, bis: [MID + x, HIGH], ms, auf: FREE }); };
    // off: Grad nach rechts, ms: Dauer des Schwungs. Ist der Rechner überlastet, sieht die Erkennung vom Schwung nur ein, zwei Bilder. Fallenlassen zählt nicht, also noch einmal, aber höchstens zweimal.
    const swing = async ({ off = 0, ms = 330 } = {}, again = 2) => {
      await once(off, ms); await page.waitForFunction(() => !/^Schwing/.test(document.getElementById('status').textContent), null, { timeout: 8000 }).catch(async () => { throw Error(`Der Schwung blieb ohne Folge. ${JSON.stringify(await page.evaluate(() => window.szene))}`); });
      if (again && /^Fallen/.test(await status(page))) { repeats++; await grab(); await swing({ off, ms }, again - 1); }
    };
    return { scene, show, grab, swing };
  };
  await step('Kamera: einwerfen, greifen, schwingen, treffen', async () => {
    const page = await open({ store: { states: states(0.4) } }), { scene, show, grab, swing } = arm(page); await page.evaluate(() => { Math.random = () => 0; }); await show(); // Es bleibt fast windstill.
    await page.evaluate(() => { const note = document.getElementById('plain'), text = document.getElementById('status'); window.start = []; (function look() { if (/entpackt|Grafikkarte/.test(text.textContent)) window.start.push(!note.hidden); requestAnimationFrame(look); })(); });
    await page.click('#camera'); await says(page, 'Greif nach', 40000); assert.deepEqual(await page.evaluate(() => [window.wunsch.audio, window.spuren.length]), [false, 1]);
    assert.deepEqual(await page.evaluate(() => [window.start.length > 0, window.start.some(Boolean)]), [true, false], 'kein Hinweis zum Handschuh, solange noch geladen wird');
    const seen = () => page.evaluate(() => { const r = document.getElementById('view').getBoundingClientRect(); return [r.width > 100, getComputedStyle(document.getElementById('view')).opacity]; }); assert.deepEqual(await seen(), [false, '0'], 'eigenes Bild ist aus');
    // Die alte 900-ms-Bewegung liegt an der Grenze zum Fallenlassen. Beides mit Abstand zur Grenze prüfen.
    await grab(); await swing({ ms: 1350 }, 0);
    assert.match(await status(page), /^Fallen gelassen/);
    assert.match(await page.locator('#score').textContent(), /Einwerfen1\/3/);
    const SOFT = 680, CALM = 500, speeds = [];
    for (const ms of [SOFT, 250, CALM, CALM, CALM, CALM, CALM]) {
      const n = Math.min(speeds.length + 1, 3); assert.match(await page.locator('#score').textContent(), new RegExp(`Einwerfen${n}/3`)); await grab(); assert.equal(await golden(page), 0, 'eingeworfen wird ohne Pfeile und Linie'); assert.match(await status(page), /^Schwing den Arm nach oben/); if (n === 2) await shot(page, 'einwerfen');
      await swing({ ms }); assert.doesNotMatch(await status(page), /^Fallen/, 'Fehlender Probewurf bei ' + ms + ' ms');
      await page.waitForFunction(() => /^(Probewurf|De?in)/.test(document.getElementById('status').textContent), null, { timeout: 8000 });
      const said = await status(page); speeds.push(+(await page.locator('#meter').textContent()).match(/^Schwung([\d,]+)/)[1].replace(',', '.'));
      if (speeds.length < 3) { assert.match(said, ms === SOFT ? /^Probewurf 1 von 3 war zu schwach/ : /^Probewurf 2 von 3 /); continue; }
      const last = speeds.slice(-3), apart = Math.max(...last) / Math.min(...last), learned = /^Dein Schwung ist gemerkt, \d,\d m\/s/.test(said); if (!learned) assert.match(said, /^Deine Würfe waren sehr verschieden schnell, zwischen \d,\d und \d,\d m\/s/);
      assert.ok(learned ? apart < 2.6 : apart > 1.9, `${last} ${said}`); if (learned) break; // Die Grenze ist 2,2, die Karte rundet.
    }
    const { swing: own, states: before } = await stored(page); assert.ok(own.normal > 0.6 && own.normal < 1.6 && Math.abs(own.side) < 5, JSON.stringify(own)); assert.deepEqual([before['buero-easy'].series, before['buero-easy'].best], [0, 0], 'Probewürfe zählen nicht');
    // Wer bei wenig Wind so wirft wie eben beim Einwerfen, trifft meistens. Immer wäre gelogen, die Erkennung misst jedes Mal etwas anders.
    let hits = 0, series = 0, n = 0, speed;
    for (; hits < 3 && n < 6; n++) {
      if (n < 2) { await page.setChecked('#mirror', n === 0); assert.deepEqual(await seen(), n === 0 ? [true, '1'] : [false, '0']); }
      await grab(); if (n === 0) { await shot(page, 'kamera'); assert.ok(await golden(page) > 500, 'jetzt zeigen Pfeile die Richtung'); assert.match(await status(page), /goldenen Pfeile/); } await swing({ ms: CALM }); await page.waitForFunction(() => /^(Drin|Daneben)/.test(document.getElementById('status').textContent), null, { timeout: 8000 });
      const hit = /^Drin/.test(await status(page)); hits += hit; series = hit ? series + 1 : 0; assert.equal((await stored(page)).states['buero-easy'].series, series);
      const told = (await status(page)).match(/Schwung ([\d,]+)\sm\/s, nötig etwa ([\d,]+)\. Richtung (.+), nötig (.+)\. Nächster Wind/); assert.ok(told, await status(page)); [, speed] = told; assert.equal((await page.locator('#meter').textContent()).replace(/\s/g, ' '), `Schwung${told[1]} m/snötig etwa ${told[2]}Richtung${told[3]}nötig ${told[4]}`);
    }
    assert.equal(hits, 3, `nur ${hits} von ${n} getroffen`); if (n > 3) done.push(`(${hits} von ${n} Handwürfen drin)`);
    await scene({ foto: 'offen', x: MID, y: 0.3 }); await page.waitForTimeout(600); await scene({ foto: 'zu', x: MID, y: 0.3 }); await says(page, 'Daneben gegriffen', 8000);
    await grab(); await show(); await says(page, 'Fallen gelassen', 8000); assert.equal((await stored(page)).states['buero-easy'].series, series, 'Fallenlassen zählt nicht');
    await page.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; }); const [file] = await Promise.all([page.waitForEvent('download'), page.click('#trace')]), trace = JSON.parse(readFileSync(await file.path(), 'utf8'));
    assert.equal(trace.frames.findLast((f) => f.event?.type === 'throw').event.speed.toFixed(1).replace('.', ','), speed, 'angesagt ist, was gemessen wurde'); assert.ok(trace.frames.length > 50 && trace.frames.at(-1).hands[0].world.length === 21 && trace.frames.some((f) => f.event?.type === 'throw')); assert.ok(Object.keys(trace).every((k) => ['fps', 'frames'].includes(k)));
    await accessible(page); await scene(null); await page.click('#camera'); assert.deepEqual(await page.evaluate(() => window.spuren.map((t) => t.readyState)), ['ended']); assert.equal(await page.locator('#self').isVisible(), false);
    await page.click('#camera'); await says(page, 'Zeig der Kamera deine offene Hand', 15000); assert.match(await page.locator('#score').textContent(), new RegExp(`Serie${series}`), 'nur einmal einwerfen'); await show(MID, 0.78); await says(page, 'Greif nach');
    const palm = async (i) => { await page.locator('#tones input').nth(i).check(); await page.waitForTimeout(400); return page.evaluate(() => { const c = document.getElementById('scene'), d = c.getContext('2d').getImageData(c.width * 0.48, c.height * 0.72, c.width * 0.04, c.height * 0.04).data; return d.reduce((sum, v, k) => sum + (k % 4 < 3 ? v : 0), 0) / d.length * 4 / 3; }); };
    const [pale, dark] = [await palm(1), await palm(7)]; assert.ok(pale > dark * 1.6, `Hautton: ${pale} ${dark}`); assert.equal((await stored(page)).tone, 6); await palm(0); assert.equal((await stored(page)).tone, null);
    await page.click('#again'); assert.match(await page.locator('#score').textContent(), /Einwerfen1\/3/);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    assert.match(await status(page), /Tab gewechselt/); assert.match(await page.locator('#score').textContent(), new RegExp(`Serie${series}`)); assert.equal(await page.evaluate(() => window.spuren.every((t) => t.readyState === 'ended')), true); assert.deepEqual(await page.evaluate(() => window.verstoss), []); await page.context().close();
  }, true);
  await step('Hand und Maus zugleich, Standbild, Grafik entzogen', async () => {
    const store = { states: states(3), swing: { normal: 1.5, side: 0 } };
    let page = await open({ store }); const { scene, show, grab, swing } = arm(page), series = async () => (await stored(page)).states['buero-easy'].series;
    await page.evaluate(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, o) { const c = get.call(this, type, o); if (/webgl/.test(type)) o?.alpha ? (window.leinwand ??= new Set()).add((window.handgrafik = c).canvas) : (window.grafik ??= new Set()).add(c); return c; };
      const paint = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (image, ...rest) { if (window.leinwand?.has(image)) { window.hand3d = performance.now(); window.dicht = this.globalAlpha; } return paint.call(this, image, ...rest); }; });
    const solid = () => page.evaluate(() => performance.now() - window.hand3d < 400);
    await show(); await page.click('#camera'); await says(page, 'Greif nach', 40000);
    await grab(); await wipe(page, 'buero', 3); await page.waitForTimeout(200); assert.match(await status(page), /Schwing den Arm/, 'Maus stört die Hand nicht'); assert.equal((await stored(page)).states['buero-easy'].best, 0);
    assert.equal(await page.evaluate(() => window.dicht), 1); await swing(); await says(page, 'Daneben', 8000); assert.ok(await page.evaluate(() => window.dicht) < 0.5, 'durch den Arm sieht man das Knäuel fliegen'); assert.equal(await series(), 0, 'gegen starken Wind geradeaus geworfen');
    await grab(); assert.ok(await page.evaluate(() => window.dicht) > 0.9, 'beim nächsten Griff ist er wieder da'); await page.evaluate(() => { window.steht = true; }); await page.check('#mirror'); await page.waitForTimeout(1100);
    await wipe(page, 'buero', await wind(page, 'buero-easy')); await page.waitForTimeout(1500); assert.equal(await series(), 1, 'Maus geht auch bei Standbild'); await says(page, 'liefert kein Bild', 8000); await page.evaluate(() => { window.steht = false; }); await page.waitForTimeout(300);
    await grab(); await scene(null); await says(page, 'Hand aus dem Bild'); await show(); await says(page, 'Greif nach');
    const lose = (which) => page.evaluate((w) => { for (const c of w === 'grafik' ? window.grafik : [window.handgrafik]) if (!c.isContextLost()) c.getExtension('WEBGL_lose_context').loseContext(); }, which);
    const notes = async () => [await page.locator('#tones').isVisible(), await page.locator('#plain').isVisible()];
    assert.ok(await solid(), '3D-Hand'); assert.deepEqual(await notes(), [true, false], 'Hauttöne mit 3D-Hand'); await lose('handgrafik'); await page.waitForTimeout(600); assert.equal(await solid(), false, 'Ersatz ohne 3D-Grafik'); assert.deepEqual(await notes(), [false, true], 'Hinweis zum Handschuh');
    await grab(); await page.evaluate(() => { Math.random = () => 0; }); await swing(); await page.waitForFunction(() => /^(Drin|Daneben)/.test(document.getElementById('status').textContent), null, { timeout: 8000 }); assert.equal(await wind(page, 'buero-easy'), -0.4, 'der Handschuh wirft genauso');
    await lose('grafik'); await says(page, 'ausgefallen'); await show(); await page.click('#camera'); await says(page, 'Greif nach', 40000); await page.waitForTimeout(600); assert.ok(await solid(), '3D-Hand ist wieder da'); await page.context().close();
    page = await open({ store }); await page.evaluate(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, o) { return /webgl/.test(type) ? null : get.call(this, type, o); }; });
    await page.click('#camera'); await says(page, 'ließ sich nicht starten', 40000); assert.equal(await page.locator('#camera').textContent(), 'Kamera an'); await page.context().close();
  });
  await step('Kamera: Neustart in der Probe, Meldungen bleiben stehen', async () => {
    let page = await open({ store: { states: states(), swing: { normal: 1.5, side: 0 } } }); const { show, grab, swing } = arm(page); await show();
    // Die Uhr springt bei jedem Blick weiter, so ist jeder Rechner langsam genug für die Probe. Mittendrin geht die Kamera aus und wieder an. Firefox probt nie.
    if (name !== 'firefox') await page.evaluate(() => {
      const text = document.getElementById('status'), key = document.getElementById('camera'), now = performance.now.bind(performance); let more = 0; performance.now = () => now() + (more += 30);
      new MutationObserver(() => { if (window.probe || !text.textContent.includes('Grafikkarte')) return; window.probe = true; delete performance.now; setTimeout(() => { key.click(); key.click(); }, 20); }).observe(text, { childList: true });
    });
    await page.click('#camera'); await says(page, 'Greif nach', 40000); assert.ok(name === 'firefox' || await page.evaluate(() => window.probe), 'Probe lief');
    await grab(); await page.locator('#rooms label', { hasText: ROOMS.halle.name }).click(); await page.waitForTimeout(500); assert.ok((await status(page)).startsWith(ROOMS.halle.name), 'neuer Raum beim Halten'); await show(); await says(page, 'Fallen gelassen', 8000);
    await grab(); await page.evaluate(() => { Math.random = () => 0; }); await swing(); await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(1500); assert.match(await status(page), /Tab gewechselt/, 'der Wurf löscht die Meldung nicht'); assert.equal(await wind(page, 'halle-easy'), -0.4, 'gezählt ist er trotzdem'); await page.context().close();
    page = await open({ viewport: { width: 390, height: 844 } }); await page.click('#camera'); await says(page, 'Zeig der Kamera', 40000); assert.ok((await box(page)).y >= 0, 'die Bühne rückt ganz ins Bild'); await page.focus('#stage'); for (let i = 0; i < 2; i++) await page.keyboard.press('Space');
    await says(page, 'Zum Einwerfen zählen nur'); assert.match(await page.locator('#score').textContent(), /Einwerfen1\/3/); await page.context().close();
  });
  await step('Abgebrochen, verboten, nicht vorhanden', async () => {
    let page = await open(); await page.evaluate(() => { window.warten = 400; });
    await page.click('#camera'); await page.click('#camera'); await page.waitForTimeout(800);
    assert.deepEqual(await page.evaluate(() => [window.spuren.map((t) => t.readyState), document.getElementById('view').hidden, document.getElementById('camera').textContent]), [['ended'], true, 'Kamera an']);
    await page.click('#camera'); await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await says(page, 'Tab gewechselt'); assert.equal(await page.evaluate(() => window.spuren.length === 2 && window.spuren.every((t) => t.readyState === 'ended')), true); await page.context().close();
    for (const [error, part] of [['NotAllowedError', 'nicht freigegeben'], ['NotFoundError', 'Keine Kamera'], ['AbortError', 'lässt sich nicht öffnen'], ['fehlt', 'gibt die Kamera hier nicht frei']]) { page = await open({ error }); await page.click('#camera'); await says(page, part); await wipe(page, 'buero', 2); await says(page, 'Drin!'); await page.context().close(); }
  });
  await step('Telefon, Tablet, breite und schmale Fenster', async () => {
    for (const [width, height] of [[390, 844], [320, 568], [844, 390], [667, 375], [640, 400], [915, 412], [960, 500], [1280, 600], [1366, 650], [1536, 700], [1280, 720], [800, 800], [820, 1180], [1024, 768], [3440, 1440]]) {
      const page = await open({ viewport: { width, height }, ...(name === 'firefox' ? {} : { hasTouch: true }) });
      const s = await page.locator('#stage').boundingBox(); assert.ok(s.y + s.height <= height + 1 && s.height > 200, `${width}: Bühne ${s.y} ${s.height}`);
      if (width > height) { const m = await page.locator('#status').boundingBox(); assert.ok(m.y + m.height <= height, `quer ${width}: Meldung bei ${m.y}`); }
      await page.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; }); assert.ok(await page.evaluate(`(() => { for (const id of ['self', 'tones', 'plain']) document.getElementById(id).hidden = false; return (${fits})(); })()`), `${width} läuft über`);
      if (width >= height && height <= 800) for (const [key, wind, next] of [['buero', 3, -1], ['halle', -4.5, -1], ['keller', 6, -1], ['halle', -4.5, 1]]) { // Die Karte bleibt bis zum nächsten Griff und lässt das Windschild des nächsten Winds frei, next: aus welcher Richtung er kommt.
        const flat = await open({ viewport: { width, height }, store: { room: key, states: states(wind) } }); await flat.evaluate((v) => { Math.random = () => v; }, next > 0 ? 0.9 : 0.1); await wipe(flat, key, wind, { off: 20 }); await says(flat, 'Daneben'); const stage = await box(flat), card = await flat.locator('#meter').boundingBox(), r = ROOMS[key], { side, left, top } = picture(r, stage.width, stage.height), at = project(r, -next * FAN.x, FAN.y + FAN.radius + 0.17, r.far - FAN.back), half = 2.2 * Math.min(Math.max(0.095 * at.scale * side, 17), 34), sign = { x: Math.min(Math.max(stage.x + left + at.u * side, stage.x + 8 + half), stage.x + stage.width - 8 - half), y: stage.y + top + at.v * side };
        const free = card.y + card.height <= sign.y - 26 || (next > 0 ? card.x - sign.x : sign.x - card.x - card.width) >= half; assert.ok(free, `${width} ${key}: Karte ${JSON.stringify(card)}, Schild um ${JSON.stringify(sign)}`);
        await flat.waitForFunction((side) => document.querySelector('#score .wind').textContent.endsWith(side), next > 0 ? 'links' : 'rechts'); await flat.waitForTimeout(100); assert.deepEqual(await flat.locator('#meter').boundingBox(), card, `${width} ${key}: Karte springt`); await flat.context().close();
      }
      if (width === 390) { await accessible(page); await shot(page, 'telefon'); await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; }); assert.ok(await page.evaluate(fits), 'große Schrift'); }
      await page.context().close();
    }
  });
  await step('verbogener Speicher', async () => {
    const page = await open({ store: { room: 'constructor', easy: 'x', mirror: 7, swing: { normal: 'x', side: 99 }, tone: 'constructor', states: { buero: { series: 'viel', best: -3, wind: 1e9 } } } });
    assert.match(await page.locator('#score').textContent(), /Serie0Rekord 0/); await wipe(page, 'buero', 0); await page.waitForFunction(() => /^(Drin|Daneben)/.test(document.getElementById('status').textContent)); await page.context().close();
  });
  assert.deepEqual(outside, [], 'Netzabrufe'); assert.deepEqual(errors, [], 'Fehler in der Seite');
  await browser.close();
  if (repeats) done.push(`(${repeats} Schwünge wiederholt, Rechner zu langsam)`);
  return done;
}

const names = (process.env.BROWSERS ?? 'chromium,firefox,webkit').split(',');
const results = await Promise.allSettled(names.map(check));
results.forEach((r, i) => console.log(`${names[i]}: ${r.status === 'fulfilled' ? 'bestanden\n  ' + r.value.join('\n  ') : 'FEHLER\n' + r.reason.stack}`));
process.exit(results.some((r) => r.status === 'rejected') ? 1 : 0);
