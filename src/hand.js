import { HandLandmarker } from '@mediapipe/tasks-vision';
import { strong } from './grafik.js';
import ModuleFactory from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js';

export const BONES = HandLandmarker.HAND_CONNECTIONS;

async function unpack(id) {
  const raw = Uint8Array.from(atob(document.getElementById(id).textContent), (c) => c.charCodeAt(0));
  return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

let loading = null, alive = null, tuned = null, last = 0;

// Programm und Modell stecken gepackt in der Seite und werden erst mit der Kamera entpackt.
async function make(delegate, lost) {
  const [wasmBinary, modelAssetBuffer] = await Promise.all([unpack('wasm'), unpack('modell')]);
  // Der Loader liest beides aus dem globalen Objekt und räumt es selbst wieder ab.
  self.ModuleFactory = ModuleFactory;
  self.Module = { wasmBinary };
  const canvas = document.createElement('canvas');
  // shortcut: rechnet im Hauptfaden, bei ruckelnden Telefonen in einen Worker verlegen
  const landmarker = await HandLandmarker.createFromOptions({ wasmLoaderPath: '', wasmBinaryPath: 'eingebettet.wasm' }, { baseOptions: { modelAssetBuffer, delegate }, runningMode: 'VIDEO', numHands: 2, canvas });
  canvas.addEventListener('webglcontextlost', () => { if (alive === landmarker) { forget(); lost(); } });
  return landmarker;
}

// lost() meldet, wenn der Browser die Grafik entzieht, etwa nach langer Zeit im Hintergrund.
export function load(lost) {
  if (loading) return loading;
  const mine = loading = make('CPU', lost).then((landmarker) => (alive = landmarker));
  mine.catch(() => { if (loading === mine) loading = null; });
  return mine;
}

// Ist der Prozessor langsam oder beschäftigt, kommen zu wenige Handbilder für einen Schwung. Dann probt die Grafikkarte, und wer schneller ist, darf bleiben.
// In Firefox bremst dort das Auslesen, gemessen 190 statt 140 ms.
// Wer mitten in der Probe neu startet, wartet auf dasselbe Ergebnis. Sonst schlösse die erste Probe die Erkennung, mit der er schon spielt.
export function swift(...all) { return (tuned ??= trial(...all)); }
async function trial(landmarker, video, lost, moving) {
  let hands = 0;
  const time = (l) => Math.min(...[1, 2, 3].map(() => { const from = performance.now(); hands = detect(l, video).landmarks.length; return performance.now() - from; }));
  const now = time(landmarker);
  if (now < (hands ? 25 : 12) || /Firefox/.test(navigator.userAgent) || !strong()) return landmarker; // Ohne Hand im Bild läuft nur die Suche, mit Hand dauert es etwa doppelt so lange.
  moving(); await new Promise((r) => setTimeout(r, 50)); // Die Meldung soll zu sehen sein, bevor es kurz stockt.
  let quick = null;
  try {
    quick = await make('GPU', lost);
    if (video.readyState < 2) tuned = null; // Die Kamera ging dabei aus, dann probt der nächste Start noch einmal.
    else if (alive === landmarker && time(quick) < now * 0.7) { landmarker.close(); alive = quick; loading = Promise.resolve(quick); return quick; }
  } catch { /* dann bleibt es beim Prozessor */ }
  quick?.close();
  return landmarker;
}

export function detect(landmarker, video) {
  last = Math.max(last + 1, performance.now()); // Zeitstempel müssen steigen, sonst bricht die Erkennung ab.
  return landmarker.detectForVideo(video, last);
}

export function forget() {
  loading?.then((l) => l.close()).catch(() => {});
  loading = alive = tuned = null;
}

export async function camera() {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
  return navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 } },
  });
}
