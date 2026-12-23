// Kamera an und aus, Bild für Bild durch die Handerkennung, das eigene Bild nur auf Wunsch.
import { Thrower, measure } from './gesture.js';
import { readSkin } from './haut.js';
import { BONES, camera, detect, forget, load, swift } from './hand.js';

const OTHERS = 'Mit Maus, Finger oder Tastatur geht es auch.';
const WHY = {
  NotAllowedError: 'Die Kamera ist für diese Seite nicht freigegeben. Erlaube sie im Browser oder wirf mit Maus, Finger oder Tastatur.',
  NotFoundError: `Keine Kamera gefunden. ${OTHERS}`,
  NotReadableError: `Die Kamera lässt sich nicht öffnen. Vielleicht nutzt sie gerade ein anderes Programm. ${OTHERS}`,
  NotSupportedError: 'Dieser Browser gibt die Kamera hier nicht frei. Öffne das Spiel über https oder http://localhost, oder wirf mit Maus, Finger oder Tastatur.',
};
const AWAY = 'Die Kamera ging aus, weil du den Tab gewechselt hast.';
const DEAD = `Die Handerkennung ließ sich nicht starten. ${OTHERS}`, FELL = 'Die Handerkennung ist ausgefallen. Schalte die Kamera noch einmal an.';
export const BLIND = 'Die Kamera liefert kein Bild. Ist sie abgedeckt oder nutzt sie ein anderes Programm?';
const DARK = 5000; // ms ohne neues Bild

// say(text) meldet, ready() läuft nach Start und Ende, mirror() sagt, ob das Kamerabild zu sehen sein soll.
export function hands({ $, say, ready, mirror }) {
  const video = $('video'), canvas = $('hand'), pen = canvas.getContext('2d');
  let thrower = null, stream = null, tracker = null, attempt = 0, wanted = false, image = true, counted = false, worked = false, shapes = [], taken = 0, lag = Infinity, last = 0, arrived = 0, log = [];

  // Nur neue Kamerabilder zählen. Die Laufzeit des Videos geht auch weiter, wenn dasselbe Bild stehen bleibt.
  // shortcut: Solange sich keins meldet (Firefox bis 131 kann es nicht), wird jedes mehrfach ausgewertet, bei Bedarf dort Bilder vergleichen
  // Für das Tempo zählt, wann die Kamera das Bild aufgenommen hat, nicht wann es hier ankommt.
  video.requestVideoFrameCallback?.(function fresh(_, { captureTime, mediaTime }) {
    if (!captureTime) lag = Math.min(lag, performance.now() - mediaTime * 1000);
    image = counted = true; arrived = performance.now(); taken = captureTime || mediaTime * 1000 + lag; video.requestVideoFrameCallback(fresh);
  });

  async function on() {
    const mine = ++attempt;
    wanted = true; lag = Infinity;
    let got = null;
    $('camera').textContent = 'Abbrechen';
    say('Gib die Kamera im Browser frei.');
    try {
      got = await camera();
      if (mine !== attempt) return;
      if (document.hidden) return off(AWAY); // Die Freigabe kam erst, als der Tab schon verdeckt war.
      stream = got;
      say('Die Handerkennung wird entpackt.');
      video.srcObject = got;
      got.getVideoTracks()[0].addEventListener('ended', () => { if (stream === got) off('Die Kamera wurde getrennt.'); });
      // Die Uhr läuft erst nach dem Entpacken: Auf langsamen Geräten steht so lange auch das Kamerabild.
      const watch = (found) => { setTimeout(() => { if (mine === attempt && video.readyState < 2) say(BLIND); }, DARK); return found; };
      const lost = () => { if (wanted) off(FELL); }, [found] = await Promise.all([load(lost).then(watch), video.play()]);
      if (mine !== attempt) return;
      let best; try { best = await swift(found, video, lost, () => say('Die Handerkennung probiert, ob es mit der Grafikkarte schneller geht. Das dauert ein paar Sekunden.')); } catch (e) { forget(); throw e; }
      if (mine !== attempt) return;
      tracker = best; arrived = performance.now(); worked = false; thrower = new Thrower(); log = []; apply();
      $('view').hidden = $('self').hidden = false; $('camera').textContent = 'Kamera aus'; $('camera').classList.remove('main');
      ready();
    } catch (e) {
      if (mine === attempt) off(WHY[e?.name] ?? (got ? DEAD : WHY.NotReadableError));
    } finally {
      if (stream !== got) got?.getTracks().forEach((t) => t.stop());
    }
  }
  function off(message) {
    attempt++; wanted = false;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null; tracker = null; thrower = null; shapes = []; video.srcObject = null;
    $('view').hidden = $('self').hidden = true; $('camera').textContent = 'Kamera an'; $('camera').classList.add('main');
    ready(message);
  }
  function apply() {
    $('view').classList.toggle('away', !mirror());
  }
  $('camera').addEventListener('click', () => (wanted ? off() : on()));
  document.addEventListener('visibilitychange', () => { if (document.hidden && stream) off(AWAY); });

  // Wertet ein neues Bild aus. Liefert { event } oder nichts, wenn keins da ist.
  function look(now, near) {
    if (tracker && counted && now - arrived > DARK) { arrived = Infinity; say(BLIND); }
    if (!tracker || !stream || video.readyState < 2 || !image) return null;
    image = !counted;
    const aspect = video.videoWidth / video.videoHeight;
    let result;
    try { result = detect(tracker, video); } catch { forget(); off(worked ? FELL : DEAD); return null; }
    worked = true;
    shapes = result.landmarks;
    const t = last = Math.max(last + 1, counted && taken <= now ? taken : now);
    const event = thrower.frame(t, shapes.map((h, i) => ({ ...measure(h, result.worldLandmarks[i], aspect), side: result.handedness[i][0].categoryName, bones: result.worldLandmarks[i], points: h })).filter((h) => [...h.bones, ...h.points].every((p) => Number.isFinite(p.x + p.y + p.z))), (h) => near(h, aspect));
    log.push({ t, aspect, event, result }); while (log[0].t < t - 20000) log.shift();
    if (mirror()) sketch(aspect);
    return { event, aspect };
  }

  // Handskelett über dem Kamerabild. Das Bild ist per CSS gespiegelt, die Zeichnung ebenso.
  function sketch(aspect) {
    const h = canvas.height = 360, w = canvas.width = Math.round(h * aspect), { held } = thrower;
    pen.lineWidth = 3; pen.lineCap = 'round';
    for (const hand of shapes) {
      const mine = held && Math.abs((1 - (hand[0].x + hand[5].x + hand[17].x) / 3) * aspect - held.x) < 0.001;
      pen.strokeStyle = pen.fillStyle = mine ? '#ffc247' : '#fff';
      pen.beginPath();
      for (const { start, end } of BONES) { pen.moveTo(hand[start].x * w, hand[start].y * h); pen.lineTo(hand[end].x * w, hand[end].y * h); }
      pen.stroke();
      for (const p of hand) { pen.beginPath(); pen.arc(p.x * w, p.y * h, 4, 0, 7); pen.fill(); }
    }
  }
  // Hautton einer Hand aus dem Kamerabild. Gelesen wird nur, gespeichert nichts.
  const tone = ({ points }) => (stream ? readSkin(video, video.videoWidth, video.videoHeight, points) : null);
  // Die letzten 20 Sekunden als Zahlen: Handpunkte und was daraus erkannt wurde, kein Bild.
  function trace() {
    const near = (points) => points.map((p) => [p.x, p.y, p.z].map((v) => Math.round(v * 1e4) / 1e4));
    return { fps: stream?.getVideoTracks()[0].getSettings().frameRate, frames: log.map(({ t, aspect, event, result }) => ({ t: Math.round(t), aspect, event: event ?? undefined, hands: result.landmarks.map((h, i) => ({ side: result.handedness[i][0].categoryName, image: near(h), world: near(result.worldLandmarks[i]) })) })) };
  }
  return { look, apply, tone, trace, get thrower() { return thrower; }, get running() { return Boolean(stream); } };
}
