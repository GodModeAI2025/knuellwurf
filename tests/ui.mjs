// Prüft index.html als Datei in Chromium, Firefox und WebKit. Auswahl: BROWSERS=chromium,webkit und STEPS=Kamera. Bilder: SHOTS=ordner.
// Statt einer Kamera laufen Handfotos aus den offiziellen MediaPipe-Testdaten durch die echte Handerkennung.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as playwright from 'playwright';
import { BIN, ROOMS, project } from '../src/raum.js';
import { drift } from '../src/flug.js';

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
  const open = async ({ store = { states: states() }, error, viewport = { width: 1280, height: 800 }, ...more } = {}) => {
    const context = await browser.newContext({ viewport, ...more }), page = await context.newPage();
    page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && r.url() !== page0) outside.push(r.url()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(fakeCamera, { photos, error });
    await page.addInitScript(() => addEventListener('pointerdown', (e) => { window.zeiger = e.pointerId; }, true));
    await page.addInitScript((s) => { if (!localStorage.knuellwurf) localStorage.knuellwurf = JSON.stringify(s); }, store);
    await page.goto(page0);
    return page;
  };
  const step = async (title, run) => { if (!new RegExp(process.env.STEPS ?? '').test(title)) return; await run(); done.push(title); };
  const fits = () => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('main *')].every((e) => e.closest('pre, #view') || e.getBoundingClientRect().right <= innerWidth + 0.5);
  const status = (page) => page.locator('#status').textContent(), stored = (page) => page.evaluate(() => JSON.parse(localStorage.knuellwurf));
  const says = (page, part, timeout = 5000) => page.waitForFunction((p) => document.getElementById('status').textContent.includes(p), part, { timeout }).catch(async (e) => { throw new Error(`„${part}“ kam nicht, da steht „${await status(page)}“`, { cause: e }); });
  // Wohin eine Wischlinie zeigen muss, damit sie am Eimer aim Meter neben der Mitte ankommt: Steigung an einer Stelle auf Höhe y, Bühne w mal h.
  const slope = (room, aim, w, h, y) => { const side = Math.max(w, h), r = ROOMS[room], rim = project(r, 0, BIN.height, r.far), rimY = (h - side) / 2 + rim.v * side; return aim * rim.scale * side / Math.max(y - rimY, side * 0.24); };
  const box = (page) => page.locator('#stage').boundingBox();
  // Nimmt das Knäuel mit der echten Maus. Der Wisch danach trägt eigene Zeitstempel wie von einer echten Maus, sonst hinge das Tempo daran, wie beschäftigt der Rechner ist.
  const wipe = async (page, room, aim, { speed = 1.7, ms = 130, end = 'pointerup' } = {}) => {
    const { x, y, width: w, height: h } = await box(page), way = speed * ms / 1000 * Math.max(w, h), y1 = Math.max(h * 0.88 - way, h * 0.3), y0 = y1 + way, x0 = w / 2 - slope(room, aim, w, h, y1) * way;
    await page.mouse.move(x + w / 2, y + h * 0.9); await page.mouse.down();
    await page.evaluate(([x0, y0, x1, y1, ms, end]) => {
      const stage = document.getElementById('stage'), start = performance.now(), send = (type, t) => stage.dispatchEvent(Object.defineProperty(new PointerEvent(type, { pointerId: window.zeiger, clientX: x0 + (x1 - x0) * t / ms, clientY: y0 + (y1 - y0) * t / ms }), 'timeStamp', { value: start + t }));
      for (let t = 0; t < ms; t += 8) send('pointermove', t); send('pointermove', ms); send(end, ms);
    }, [x + x0, y + y0, x + w / 2, y + y1, ms, end]);
    await page.mouse.up();
  };
  const wind = (page, slot) => page.evaluate((s) => JSON.parse(localStorage.knuellwurf).states[s].wind, slot);
  const shot = async (page, title) => { if (!process.env.SHOTS) return; const before = await page.evaluate(() => [...window.verstoss]); await page.screenshot({ path: `${process.env.SHOTS}/${name}-${title}.png` }); await page.evaluate((v) => { window.verstoss = v; }, before); };
  const accessible = async (page) => {
    await page.evaluate(axe); const r = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
    assert.deepEqual(r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target).join(' ')), []);
  };

  await step('Maus: Treffer, Serie, Rekord, Fehlwurf, Neuladen im Flug', async () => {
    const page = await open(); await page.waitForTimeout(200);
    for (let n = 1; n <= 3; n++) { await wipe(page, 'buero', -drift(await wind(page, 'buero-easy'))); await says(page, `Drin! Serie ${n}`); }
    assert.match(await page.locator('#score').textContent(), /Serie3Rekord 3/); assert.match(await status(page), /neuer Rekord/); await accessible(page);
    await wipe(page, 'buero', 0.8); assert.equal((await stored(page)).states['buero-easy'].series, 0, 'Fehlwurf steht mit dem Loslassen fest');
    const next = await wind(page, 'buero-easy'); await page.reload(); assert.match(await page.locator('#score').textContent(), /Serie0Rekord 3/); assert.equal(await wind(page, 'buero-easy'), next, 'Neuladen ändert den Wind nicht');
    await wipe(page, 'buero', 0.8); await says(page, 'Daneben, zu weit rechts. Serie 0'); await page.context().close();
  });
  await step('Ohne Ausgleich trägt der Wind das Knäuel vorbei', async () => {
    for (const room of Object.keys(ROOMS)) { const page = await open({ store: { room, easy: false, states: states(2.5) } }); await wipe(page, room, 0); await says(page, 'Daneben'); assert.equal((await stored(page)).states[room + '-easy'].wind, 2.5, 'anderer Stand bleibt'); await page.context().close(); }
  });
  await step('Tastatur: Ansage stimmt mit dem Wurf überein', async () => {
    const page = await open({ store: { states: states(1.5) } }); await page.evaluate(() => { let n = 0; Math.random = () => (n += 0.37) % 1; }); await page.focus('#stage'); await page.keyboard.press('Space'); assert.match(await status(page), /Geht (rein|daneben)\. Leertaste wirft/, 'erste Taste wirft noch nicht');
    for (const steps of [3, 2, -2, -4, 1]) {
      for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? 'Shift+ArrowLeft' : 'Shift+ArrowRight');
      const said = await status(page); assert.match(said, /^Geht/); await page.keyboard.press('Space'); await page.waitForFunction(() => /^(Drin|Daneben)/.test(document.getElementById('status').textContent));
      assert.equal((await status(page)).startsWith('Drin'), said.startsWith('Geht rein'), said);
    }
    const before = (await stored(page)).states['buero-easy']; await page.keyboard.press('Space'); await page.keyboard.press('Space'); await page.waitForTimeout(60); assert.match(await status(page), /^(Drin|Daneben)/, 'zweite Taste zeigt erst den neuen Wind'); assert.notDeepEqual((await stored(page)).states['buero-easy'], before);
    await page.uncheck('#easy'); await page.focus('#stage'); await page.keyboard.press('ArrowLeft'); assert.match(await status(page), /Ziel \d+ Zentimeter (links|rechts) vom Eimer\. Wind [\d,]+ von (links|rechts)\. Leertaste wirft/); await page.context().close();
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
    const page = await open({ store: { easy: false, states: states(2, { series: 3, best: 3 }) } }), aim = -drift(2);
    await wipe(page, 'buero', aim, { speed: 0.2, ms: 200 }); assert.match(await status(page), /^Fallen gelassen/); await wipe(page, 'buero', aim, { end: 'pointercancel' }); assert.match(await status(page), /^Nimm das Knäuel/);
    assert.equal((await stored(page)).states.buero.series, 3); await wipe(page, 'buero', aim); await says(page, 'Drin! Serie 4');
    await wipe(page, 'buero', -drift(await wind(page, 'buero')), { speed: 0.8, ms: 200 }); await says(page, 'Daneben, zu schwach. Serie 0, vorher 4');
    await wipe(page, 'buero', -drift(await wind(page, 'buero')), { speed: 5, ms: 90 }); await says(page, 'Daneben, zu fest'); await page.context().close();
  });
  // Die Hand holt unten aus und schwingt nach oben, unterwegs geht sie auf.
  let repeats = 0;
  const LOW = 0.78, HIGH = 0.36, MID = 2 / 3, FREE = 0.55;
  const arm = (page) => {
    const scene = (s) => page.evaluate((v) => { window.szene = v; }, s), show = (x = MID, y = LOW) => scene({ foto: 'offen', x, y });
    const grab = async (x = MID) => { await show(x); await page.waitForTimeout(450); await scene({ foto: 'zu', x, y: LOW }); await says(page, 'Schwing den Arm', 8000); await page.waitForTimeout(250); };
    // Losgelassen wird etwa in der Mitte des Wegs, daraus folgt die Steigung für das Ziel.
    const once = async (room, aim, ms = 330) => { const { width: w, height: h } = await box(page), s = slope(room, aim, w, h, h * 0.58); await scene({ foto: 'zu', x: MID - s * (LOW - HIGH) / 2, y: LOW, bis: [MID + s * (LOW - HIGH) / 2, HIGH], ms, auf: FREE }); };
    // Ist der Rechner überlastet, sieht die Erkennung vom Schwung nur ein, zwei Bilder. Fallenlassen zählt nicht, also noch einmal, aber höchstens zweimal.
    const swing = async (room, aim, again = 2) => {
      await once(room, aim); await page.waitForFunction(() => !/^Schwing/.test(document.getElementById('status').textContent), null, { timeout: 8000 }).catch(async () => { throw Error(`Der Schwung blieb ohne Folge. ${JSON.stringify(await page.evaluate(() => window.szene))}`); });
      if (again && /^Fallen/.test(await status(page))) { repeats++; await grab(); await swing(room, aim, again - 1); }
    };
    return { scene, show, grab, swing };
  };
  await step('Kamera: einwerfen, greifen, schwingen, treffen', async () => {
    const page = await open(), { scene, show, grab, swing } = arm(page); await show();
    await page.evaluate(() => { const note = document.getElementById('plain'), text = document.getElementById('status'); window.start = []; (function look() { if (/entpackt|Grafikkarte/.test(text.textContent)) window.start.push(!note.hidden); requestAnimationFrame(look); })(); });
    await page.click('#camera'); await says(page, 'Greif nach', 40000); assert.deepEqual(await page.evaluate(() => [window.wunsch.audio, window.spuren.length]), [false, 1]);
    assert.deepEqual(await page.evaluate(() => [window.start.length > 0, window.start.some(Boolean)]), [true, false], 'kein Hinweis zum Handschuh, solange noch geladen wird');
    const seen = () => page.evaluate(() => { const r = document.getElementById('view').getBoundingClientRect(); return [r.width > 100, getComputedStyle(document.getElementById('view')).opacity]; }); assert.deepEqual(await seen(), [false, '0'], 'eigenes Bild ist aus');
    for (let n = 1; n <= 3; n++) { assert.match(await page.locator('#score').textContent(), new RegExp(`Einwerfen${n}/3`)); await grab(); if (n === 2) await shot(page, 'einwerfen'); await swing('buero', 0); await says(page, n < 3 ? `Probewurf ${n} von 3` : 'Dein Schwung ist gemerkt', 8000); }
    const { swing: own, states: before } = await stored(page); assert.ok(own.normal > 0.5 && Math.abs(own.bias) < 0.25, JSON.stringify(own)); assert.deepEqual([before['buero-easy'].series, before['buero-easy'].best], [0, 0], 'Probewürfe zählen nicht');
    for (let n = 1; n <= 3; n++) {
      if (n > 1) { await page.setChecked('#mirror', n === 2); assert.deepEqual(await seen(), n === 2 ? [true, '1'] : [false, '0']); }
      await grab(); if (n === 2) await shot(page, 'kamera'); await swing('buero', -drift(await wind(page, 'buero-easy'))); await says(page, `Drin! Serie ${n}`, 8000);
    }
    await scene({ foto: 'offen', x: MID, y: 0.3 }); await page.waitForTimeout(600); await scene({ foto: 'zu', x: MID, y: 0.3 }); await says(page, 'Daneben gegriffen', 8000);
    await grab(); await show(); await says(page, 'Fallen gelassen', 8000); assert.equal((await stored(page)).states['buero-easy'].series, 3, 'Fallenlassen zählt nicht');
    await page.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; }); const [file] = await Promise.all([page.waitForEvent('download'), page.click('#trace')]), trace = JSON.parse(readFileSync(await file.path(), 'utf8'));
    assert.ok(trace.frames.length > 50 && trace.frames.at(-1).hands[0].world.length === 21 && trace.frames.some((f) => f.event?.type === 'throw')); assert.ok(Object.keys(trace).every((k) => ['fps', 'frames'].includes(k)));
    await accessible(page); await scene(null); await page.click('#camera'); assert.deepEqual(await page.evaluate(() => window.spuren.map((t) => t.readyState)), ['ended']); assert.equal(await page.locator('#self').isVisible(), false);
    await page.click('#camera'); await says(page, 'Zeig der Kamera deine offene Hand', 15000); assert.match(await page.locator('#score').textContent(), /Serie3/, 'nur einmal einwerfen'); await show(); await says(page, 'Greif nach');
    const palm = async (i) => { await page.locator('#tones input').nth(i).check(); await page.waitForTimeout(400); return page.evaluate(() => { const c = document.getElementById('scene'), d = c.getContext('2d').getImageData(c.width * 0.48, c.height * 0.72, c.width * 0.04, c.height * 0.04).data; return d.reduce((sum, v, k) => sum + (k % 4 < 3 ? v : 0), 0) / d.length * 4 / 3; }); };
    const [pale, dark] = [await palm(1), await palm(7)]; assert.ok(pale > dark * 1.6, `Hautton: ${pale} ${dark}`); assert.equal((await stored(page)).tone, 6); await palm(0); assert.equal((await stored(page)).tone, null);
    await page.click('#again'); assert.match(await page.locator('#score').textContent(), /Einwerfen1\/3/);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    assert.match(await status(page), /Tab gewechselt/); assert.match(await page.locator('#score').textContent(), /Serie3/); assert.equal(await page.evaluate(() => window.spuren.every((t) => t.readyState === 'ended')), true); assert.deepEqual(await page.evaluate(() => window.verstoss), []); await page.context().close();
  });
  await step('Hand und Maus zugleich, Standbild, Grafik entzogen', async () => {
    const store = { states: states(), swing: { normal: 0.9, bias: 0 } };
    let page = await open({ store }); const { scene, show, grab, swing } = arm(page), series = async () => (await stored(page)).states['buero-easy'].series;
    await page.evaluate(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, o) { const c = get.call(this, type, o); if (/webgl/.test(type)) o?.alpha ? (window.leinwand ??= new Set()).add((window.handgrafik = c).canvas) : (window.grafik ??= new Set()).add(c); return c; };
      const paint = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (image, ...rest) { if (window.leinwand?.has(image)) window.hand3d = performance.now(); return paint.call(this, image, ...rest); }; });
    const solid = () => page.evaluate(() => performance.now() - window.hand3d < 400);
    await show(); await page.click('#camera'); await says(page, 'Greif nach', 40000);
    await grab(); await wipe(page, 'buero', 0.8); await page.waitForTimeout(200); assert.match(await status(page), /Schwing den Arm/, 'Maus stört die Hand nicht'); assert.equal((await stored(page)).states['buero-easy'].best, 0);
    await swing('buero', -drift(2)); await says(page, 'Drin! Serie 1', 8000);
    await grab(); await page.evaluate(() => { window.steht = true; }); await page.check('#mirror'); await page.waitForTimeout(1100);
    await wipe(page, 'buero', -drift(await wind(page, 'buero-easy'))); await page.waitForTimeout(1500); assert.equal(await series(), 2, 'Maus geht auch bei Standbild'); await says(page, 'liefert kein Bild', 8000); await page.evaluate(() => { window.steht = false; }); await page.waitForTimeout(300);
    await grab(); await scene(null); await says(page, 'Hand aus dem Bild'); await show(); await says(page, 'Greif nach');
    const lose = (which) => page.evaluate((w) => { for (const c of w === 'grafik' ? window.grafik : [window.handgrafik]) if (!c.isContextLost()) c.getExtension('WEBGL_lose_context').loseContext(); }, which);
    const notes = async () => [await page.locator('#tones').isVisible(), await page.locator('#plain').isVisible()];
    assert.ok(await solid(), '3D-Hand'); assert.deepEqual(await notes(), [true, false], 'Hauttöne mit 3D-Hand'); await lose('handgrafik'); await page.waitForTimeout(600); assert.equal(await solid(), false, 'Ersatz ohne 3D-Grafik'); assert.deepEqual(await notes(), [false, true], 'Hinweis zum Handschuh');
    await grab(); await swing('buero', -drift(await wind(page, 'buero-easy'))); await says(page, 'Drin! Serie 3', 8000); // Der Handschuh wirft genauso.
    await lose('grafik'); await says(page, 'ausgefallen'); await show(); await page.click('#camera'); await says(page, 'Greif nach', 40000); await page.waitForTimeout(600); assert.ok(await solid(), '3D-Hand ist wieder da'); await page.context().close();
    page = await open({ store }); await page.evaluate(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, o) { return /webgl/.test(type) ? null : get.call(this, type, o); }; });
    await page.click('#camera'); await says(page, 'ließ sich nicht starten', 40000); assert.equal(await page.locator('#camera').textContent(), 'Kamera an'); await page.context().close();
  });
  await step('Kamera: Neustart in der Probe, Meldungen bleiben stehen', async () => {
    let page = await open({ store: { states: states(), swing: { normal: 0.9, bias: 0 } } }); const { show, grab, swing } = arm(page); await show();
    // Die Uhr springt bei jedem Blick weiter, so ist jeder Rechner langsam genug für die Probe. Mittendrin geht die Kamera aus und wieder an. Firefox probt nie.
    if (name !== 'firefox') await page.evaluate(() => {
      const text = document.getElementById('status'), key = document.getElementById('camera'), now = performance.now.bind(performance); let more = 0; performance.now = () => now() + (more += 30);
      new MutationObserver(() => { if (window.probe || !text.textContent.includes('Grafikkarte')) return; window.probe = true; delete performance.now; setTimeout(() => { key.click(); key.click(); }, 20); }).observe(text, { childList: true });
    });
    await page.click('#camera'); await says(page, 'Greif nach', 40000); assert.ok(name === 'firefox' || await page.evaluate(() => window.probe), 'Probe lief');
    await grab(); await page.locator('#rooms label', { hasText: ROOMS.halle.name }).click(); await page.waitForTimeout(500); assert.ok((await status(page)).startsWith(ROOMS.halle.name), 'neuer Raum beim Halten'); await show(); await says(page, 'Fallen gelassen', 8000);
    await grab(); await swing('halle', -drift(2)); await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForTimeout(1500); assert.match(await status(page), /Tab gewechselt/, 'der Wurf löscht die Meldung nicht'); assert.equal((await stored(page)).states['halle-easy'].series, 1); await page.context().close();
    page = await open(); await page.click('#camera'); await says(page, 'Zeig der Kamera', 40000); await page.focus('#stage'); for (let i = 0; i < 2; i++) await page.keyboard.press('Space');
    await says(page, 'Zum Einwerfen zählen nur'); assert.match(await page.locator('#score').textContent(), /Einwerfen1\/3/); await page.context().close();
  });
  await step('Abgebrochen, verboten, nicht vorhanden', async () => {
    let page = await open(); await page.evaluate(() => { window.warten = 400; });
    await page.click('#camera'); await page.click('#camera'); await page.waitForTimeout(800);
    assert.deepEqual(await page.evaluate(() => [window.spuren.map((t) => t.readyState), document.getElementById('view').hidden, document.getElementById('camera').textContent]), [['ended'], true, 'Kamera an']);
    await page.click('#camera'); await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await says(page, 'Tab gewechselt'); assert.equal(await page.evaluate(() => window.spuren.length === 2 && window.spuren.every((t) => t.readyState === 'ended')), true); await page.context().close();
    for (const [error, part] of [['NotAllowedError', 'nicht freigegeben'], ['NotFoundError', 'Keine Kamera'], ['AbortError', 'lässt sich nicht öffnen'], ['fehlt', 'gibt die Kamera hier nicht frei']]) { page = await open({ error }); await page.click('#camera'); await says(page, part); await wipe(page, 'buero', -drift(2)); await says(page, 'Drin!'); await page.context().close(); }
  });
  await step('Telefon, Tablet, breite und schmale Fenster', async () => {
    for (const [width, height] of [[390, 844], [320, 568], [844, 390], [667, 375], [640, 400], [820, 1180], [1024, 768], [3440, 1440]]) {
      const page = await open({ viewport: { width, height }, ...(name === 'firefox' ? {} : { hasTouch: true }) });
      const s = await page.locator('#stage').boundingBox(); assert.ok(s.y + s.height <= height + 1 && s.height > 200, `${width}: Bühne ${s.y} ${s.height}`);
      if (width > height) { const m = await page.locator('#status').boundingBox(); assert.ok(m.y + m.height <= height, `quer ${width}: Meldung bei ${m.y}`); }
      await page.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; }); assert.ok(await page.evaluate(`(() => { for (const id of ['self', 'tones', 'plain']) document.getElementById(id).hidden = false; return (${fits})(); })()`), `${width} läuft über`);
      if (width === 390) { await accessible(page); await shot(page, 'telefon'); await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; }); assert.ok(await page.evaluate(fits), 'große Schrift'); }
      await page.context().close();
    }
  });
  await step('verbogener Speicher', async () => {
    const page = await open({ store: { room: 'constructor', easy: 'x', mirror: 7, swing: { normal: 'x', bias: 9 }, tone: 'constructor', states: { buero: { series: 'viel', best: -3, wind: 1e9 } } } });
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
