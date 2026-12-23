// Baut die eine index.html. Programm und Modell der Handerkennung stecken gepackt darin.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { ROOMS } from '../src/raum.js';

process.chdir(import.meta.dirname + '/..');
const read = (path) => readFileSync(path, 'utf8'), sha = (data, as) => createHash('sha256').update(data).digest(as);
const model = readFileSync('modell/hand_landmarker.task'), wasm = readFileSync('node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.wasm');
if (sha(model, 'hex') !== 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1') throw Error('Das Modell ist nicht das geprüfte.');

const bundle = async (entry, extra) => (await build({ entryPoints: [entry], bundle: true, minify: true, write: false, target: 'es2022', logLevel: 'error', ...extra })).outputFiles[0].text.trim();
const style = await bundle('src/style.css');
const script = (await bundle('src/app.js', { format: 'iife', loader: { '.webp': 'dataurl' }, external: ['node:*'], define: { 'import.meta.url': '""' } })).replaceAll('</script', '<\\/script');
// Ab Fassung 1.0 meldet die Bibliothek Nutzungsdaten an Google. So eine Fassung soll hier nicht unbemerkt hineinrutschen.
if (/https:\/\/[\w.]*googleapis|v1\/log|sendBeacon|mediapipeLogger/.test(script)) throw Error('Die Handerkennung will Daten verschicken.');

const hash = (s) => `'sha256-${sha(s, 'base64')}'`, pack = (data) => gzipSync(data, { level: 9 }).toString('base64');
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const parts = {
  CSP: `default-src 'none'; script-src ${hash(script)} 'wasm-unsafe-eval'; style-src ${hash(style)}; img-src data:; base-uri 'none'; form-action 'none'`,
  ROOMS: Object.entries(ROOMS).map(([key, room]) => `<label><input type="radio" name="room" value="${key}"><img src="data:image/webp;base64,${readFileSync(`raum/${key}-klein.webp`, 'base64')}" alt="">${room.name}</label>`).join(''),
  STYLE: style, SCRIPT: script, WASM: pack(wasm), MODEL: pack(model), LICENSE: escape(read('modell/HINWEISE.txt') + '\n' + read('modell/LICENSE-2.0.txt')),
};
const html = read('src/shell.html').replace(/\{\{(\w+)\}\}/g, (_, key) => parts[key]);
writeFileSync('index.html', html);
console.log(`index.html ${(html.length / 1e6).toFixed(1)} MB, SHA-256 ${sha(html, 'hex')}`);
