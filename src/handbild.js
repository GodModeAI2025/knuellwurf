// Zeichnet die eigene Hand mit WebGL in eine eigene Leinwand. Haltung aus handpose.js, Abbildung wie project() in raum.js.
import MESH from '../modell/hand/netz.js';
import { SLEEVE, clasp, forearm, sleeve } from './handpose.js';
import { EYE, project } from './raum.js';

const MAP = 512, REACH = 0.17;       // Schattenkarte in Bildpunkten, halbe Breite in Metern
const CHAINS = [[1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14], [15, 16, 17, 18, 19], [20, 21, 22, 23, 24]], ENDS = CHAINS.flat();
const THICK = [0.013, 0.0115, 0.0105, 0.009, ...[1, 1, 0.94, 0.84].flatMap((k) => [0.0125, 0.0098, 0.0088, 0.008, 0.007].map((r) => r * k))]; // Halbmesser an ENDS
const SUN = [0.76, 0.72, 0.65];      // Hauptlicht, linear. Mit dem Umgebungslicht zusammen bleibt eine voll beleuchtete Stelle beim Hautton.
const { handruecken: outside = [1, 1, 1], handflaeche: inside = [1, 1, 1] } = MESH.values; // mittlere Farbe der Hauttextur auf beiden Seiten
const ROOM = { sky: [0.62, 0.62, 0.6], floor: [0.42, 0.38, 0.33] };

const SKIN = `
attribute vec3 spot, normal; attribute vec2 uv; attribute vec4 tangent, joints, weights;
uniform vec4 bones[78]; uniform vec3 low; uniform float size, longer;
vec4 rest() { vec3 p = low + spot * size; p.y += max(p.y - .3, 0.) * longer; return vec4(p, 1.); } // Der Ärmel wächst nur hinter der Manschette.
mat4 pose() { mat4 m = mat4(0.); for (int i = 0; i < 4; i++) { int j = int(joints[i] + .5) * 3; m += weights[i] * mat4(bones[j], bones[j + 1], bones[j + 2], vec4(0.)); } return m; }
`;
const DEPTH = [`${SKIN} uniform vec3 right, up, light; uniform float reach; varying float deep;
void main() { vec4 p = rest() * pose(); vec3 q = vec3(dot(p.xyz, right), dot(p.xyz, up), dot(p.xyz, light)) / reach; deep = .5 - q.z * .35; gl_Position = vec4(q.xy, deep * 2. - 1., 1.); }`,
`precision highp float; varying float deep;
void main() { vec4 c = fract(deep * vec4(1., 255., 65025., 0.)); gl_FragColor = vec4(c.xyz - c.yzz * vec3(1. / 255., 1. / 255., 0.), 1.); }`];

// Weicher Schatten aus der Karte: 16 Stellen auf einer Spirale, je Bildpunkt anders gedreht. Der Ärmel reicht tiefer als die Karte, leere Stellen gelten dort trotzdem als hell.
const SHADOW = `
uniform sampler2D map; uniform vec3 right, up, light; uniform float reach; uniform vec4 paper;
float lit(vec3 p, float bias) {
  vec3 q = vec3(dot(p, right), dot(p, up), dot(p, light)) / reach; float deep = min(.5 - (q.z + bias) * .35, .985), sum = 0., turn = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) * 6.283;
  for (int i = 0; i < 16; i++) { float a = float(i) * 2.4 + turn, r = sqrt((float(i) + .5) / 16.) * .034; vec3 c = texture2D(map, q.xy * .5 + .5 + vec2(cos(a), sin(a)) * r * .5).rgb; sum += smoothstep(-.006, .006, dot(c, vec3(1., 1. / 255., 1. / 65025.)) - deep); }
  return mix(1., sum / 16., smoothstep(.96, .8, max(abs(q.x), abs(q.y))));
}
`;
const HAND = [`${SKIN} uniform mat4 view; uniform vec3 at; uniform vec4 ends[24]; uniform vec4 paper;
varying vec3 place, n, t, b; varying vec2 w; varying float open, palm;
void main() {
  mat4 m = pose(); vec3 side = cross(normal, tangent.xyz) * tangent.w; place = (rest() * m).xyz; w = uv; palm = -normal.x;
  n = normalize((vec4(normal, 0.) * m).xyz); t = (vec4(tangent.xyz, 0.) * m).xyz; b = (vec4(side, 0.) * m).xyz;
  // Wie viel vom Umfeld Finger und Handteller an dieser Stelle verdecken.
  float hidden = 0., bone = 1.;
  for (int i = 0; i < 23; i++) {
    if (i != 3 && i != 8 && i != 13 && i != 18) {
      vec4 one = ends[i], two = ends[i + 1]; vec3 way = two.xyz - one.xyz; float k = clamp(dot(place - one.xyz, way) / dot(way, way), 0., 1.), own = 0.; vec3 to = one.xyz + way * k - place; float far = length(to), r = mix(one.w, two.w, k);
      for (int j = 0; j < 4; j++) if (abs(joints[j] - bone) < .5 || (i > 3 && (i == 4 || i == 9 || i == 14 || i == 19) && (joints[j] < .5 || joints[j] > 24.5 || abs(mod(joints[j], 5.)) < .5))) own += weights[j];
      hidden += (1. - own) * max(dot(n, to / far) + .15, 0.) * min(r * r / (far * far), 1.);
    }
    bone += 1.;
  }
  if (paper.w > 0.) { vec3 to = paper.xyz - place; float far = length(to); hidden += max(dot(n, to / far) + .1, 0.) * min(paper.w * paper.w / (far * far), 1.) * .8; }
  open = exp(-1.25 * hidden);
  gl_Position = view * vec4(place + at, 1.);
}`, `
precision highp float;
varying vec3 place, n, t, b; varying vec2 w; varying float open, palm;
uniform sampler2D color, bumps; uniform vec3 at, eye, tone, inner, sky, ground, sun; uniform float cloth, front, rosy; uniform vec3 dim;
${SHADOW}
vec3 linear(vec3 c) { return pow(max(c, 0.), vec3(2.2)); }
float shine(float nh, float nl, float nv, float rough) { float a = rough * rough, d = nh * nh * (a * a - 1.) + 1., k = a * .5; return a * a / (3.14159 * d * d) / (4. * (nl * (1. - k) + k) * (nv * (1. - k) + k)); }
void main() {
  float cover = 1.;
  vec3 look = normalize(place + at - eye);
  if (front != 0.) { // Vorn (1) nur was vor dem Papier liegt, hinten (-1) der Rest. Die Kante läuft über drei Millimeter aus, dort liegt vorn halb durchsichtig auf hinten.
    vec3 c = paper.xyz + at - eye; float along = dot(c, look), wide = length(c - look * along);
    cover = smoothstep(.0015, -.0015, length(place + at - eye) - along + sqrt(max(paper.w * paper.w - wide * wide, 0.))) * smoothstep(1.5, 1.25, wide / paper.w);
    if (front > 0. ? cover < .004 : cover > .996) discard;
    if (front < 0.) cover = 1.;
  }
  vec3 plain = normalize(n) * (gl_FrontFacing ? 1. : -1.), v = -look, relief = texture2D(bumps, w).xyz; vec2 slope = (relief.xy * 2. - 1.) * 1.3; vec3 detail = vec3(slope, sqrt(max(1. - dot(slope, slope), 0.)));
  float nail = smoothstep(.94, .87, relief.z); // Der Blaukanal sagt, wo Nägel sind. Die Höhe der Normalen folgt aus den anderen beiden.
  vec3 fine = normalize(normalize(t) * detail.x + normalize(b) * detail.y + plain * detail.z);
  float bare = dot(plain, light), shadow = lit(place + plain * .0022, .004 + .012 * (1. - max(bare, 0.)));
  if (paper.w > 0.) { vec3 c = paper.xyz - place; float along = dot(c, light); shadow *= mix(1., smoothstep(paper.w * .72, paper.w * 1.2, length(c - light * along)), smoothstep(-.01, .02, along)); }
  vec3 c = texture2D(color, w).rgb, half_ = normalize(light + v), calm = normalize(mix(fine, plain, .4)); float nl = max(dot(calm, light), 0.), nv = clamp(dot(calm, v), .04, 1.), nh = max(dot(calm, half_), 0.), rim = pow(1. - max(dot(half_, v), 0.), 5.);
  vec3 result;
  if (cloth > .5) {
    vec3 own = linear(c) * (gl_FrontFacing ? 1. : .35), round_ = mix(ground, sky, fine.y * .5 + .5) * open;
    result = own * (round_ + sun * max((dot(fine, light) + .15) / 1.15, 0.) * shadow) + own * pow(1. - nv, 3.) * .25 * round_;
  } else {
    // Rot dringt tiefer in die Haut als Grün und Blau. Darum ist es an der Lichtgrenze weicher, reicht weiter herum und sieht weniger von den feinen Falten.
    vec3 base = c * mix(tone, inner, smoothstep(-.15, .75, palm)); base = mix(base, mix(base, vec3(.72, .52, .46) * c * 1.33, rosy) * dim, nail); // Das Nagelbett ist bei dunkler Haut heller und rosiger, bei sehr heller nicht weißer als sie.
    vec3 own = linear(base), wrap = vec3(.42, .16, .1), soft = vec3(dot(normalize(mix(fine, plain, .65)), light), dot(normalize(mix(fine, plain, .25)), light), dot(fine, light));
    vec3 day = pow(clamp((soft + wrap) / (1. + wrap), 0., 1.), 1. + wrap) * pow(vec3(shadow), vec3(.62, 1., 1.12));
    vec3 round_ = mix(ground, sky, fine.y * .5 + .5) * pow(vec3(max(open, 0.)), vec3(.72, 1.08, 1.2));
    float lobe = mix(mix(shine(nh, nl, nv, .6), shine(nh, nl, nv, .4), .22), min(shine(nh, nl, nv, .3), 5.), nail) * (.036 + .012 * nail + .952 * rim), sheen = .03 + .05 * nail + .3 * pow(1. - nv, 5.);
    result = own * (round_ + sun * day) + sun * lobe * nl * shadow * open * 3.14159 * .8 + mix(ground, sky, reflect(look, fine).y * .5 + .5) * sheen * open * open * .55;
  }
  gl_FragColor = vec4(pow(clamp(result, 0., 1.), vec3(1. / 2.2)), 1.) * cover;
}`];
// Schatten der Finger auf dem Papier, nur als dunkler Hauch.
const DISC = [`attribute vec2 corner; uniform vec4 box; varying vec2 p; void main() { p = corner; gl_Position = vec4(box.xy + corner * box.zw, 0., 1.); }`,
`precision highp float; varying vec2 p; uniform vec3 across, over, look; uniform vec4 ends[24];
${SHADOW}
void main() {
  float d = dot(p, p); if (d > 1.) discard;
  vec3 n = across * p.x + over * p.y - look * sqrt(1. - d), q = paper.xyz + n * paper.w; float hidden = 0.;
  for (int i = 0; i < 23; i++) if (i != 3 && i != 8 && i != 13 && i != 18) {
    vec4 one = ends[i], two = ends[i + 1]; vec3 way = two.xyz - one.xyz; float k = clamp(dot(q - one.xyz, way) / dot(way, way), 0., 1.); vec3 to = one.xyz + way * k - q; float far = max(length(to), .006), r = mix(one.w, two.w, k);
    hidden += max(dot(n, to / far) + .2, 0.) * min(r * r / (far * far), 1.);
  }
  float dark = 1. - exp(-.9 * hidden) * mix(1., mix(.7, 1., lit(q, .02)), smoothstep(-.1, .35, dot(n, light)));
  gl_FragColor = vec4(.13, .09, .07, 1.) * dark * .8 * smoothstep(1., .86, d);
}`];

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, linear = (c) => c.map((v) => v ** 2.2);

// Mittlere Farbe der oberen und der unteren Bildhälfte eines Raums, für das Umgebungslicht.
export function surroundings(image) {
  const c = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, 16, 16);
  const mean = (y, rows) => { const { data } = g.getImageData(0, y, 16, rows), n = data.length / 4; return [0, 1, 2].map((k) => { let sum = 0; for (let i = k; i < data.length; i += 4) sum += data[i]; return sum / n / 255; }); };
  return { sky: mean(2, 6), floor: mean(10, 6) };
}

export function handPainter() {
  const canvas = document.createElement('canvas');
  let gl = null, ready = false, lost = false, drawn = null, kit = null;
  canvas.addEventListener('webglcontextlost', () => { lost = true; });
  try { gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, stencil: false, powerPreference: 'high-performance' }); } catch { /* dann eben ohne */ }
  if (gl) setup().then(() => { ready = true; }, () => { lost = true; });

  function program([vertex, fragment], names) {
    const p = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(s)); }
    names.forEach((name, i) => gl.bindAttribLocation(p, i, name)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const at = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const { name } = gl.getActiveUniform(p, i); at[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
    return { p, at };
  }
  function texture(unit_, color, image) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit_); gl.bindTexture(gl.TEXTURE_2D, t);
    if (image) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const more = gl.getExtension('EXT_texture_filter_anisotropic'); if (more) gl.texParameterf(gl.TEXTURE_2D, more.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(color)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); }
    return t;
  }
  async function setup() {
    const names = ['spot', 'uv', 'normal', 'tangent', 'joints', 'weights'], packed = Uint8Array.from(atob(MESH.data), (c) => c.charCodeAt(0));
    kit = { depth: program(DEPTH, names), hand: program(HAND, names), disc: program(DISC, ['corner']) };
    const [data, ...pictures] = await Promise.all([new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
      ...['skin', 'skinBumps', 'cloth', 'clothBumps'].map(async (key) => { if (!MESH.pictures[key]) return null; const image = Object.assign(new Image(), { src: MESH.pictures[key] }); await image.decode(); return image; })]);
    const edge = MESH.points * 28;
    kit.mesh = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, kit.mesh); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, 0, edge), gl.STATIC_DRAW);
    kit.order = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kit.order); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(data, edge), gl.STATIC_DRAW);
    kit.square = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, kit.square); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    kit.pictures = [[255, 255, 255, 255], [128, 128, 255, 255], [118, 134, 158, 255], [128, 128, 255, 255]].map((color, i) => texture(1, color, pictures[i]));
    kit.map = texture(0, [255, 255, 255, 255], null); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, MAP, MAP, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [key, value] of [['MIN_FILTER', 'NEAREST'], ['MAG_FILTER', 'NEAREST'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${key}`], gl[value]);
    kit.frame = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, kit.frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, kit.map, 0);
    const deep = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, deep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, MAP, MAP); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, deep);
    if (gl.isContextLost() || gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Keine Schattenkarte');
  }
  function use({ p, at }, values) {
    gl.useProgram(p);
    for (const key in values) if (at[key]) { const v = values[key]; if (typeof v === 'number') gl.uniform1f(at[key], v); else if (key === 'view') gl.uniformMatrix4fv(at[key], false, v); else gl[`uniform${v.length > 4 ? 4 : v.length}fv`](at[key], v); }
    for (const [name, slot] of [['map', 0], ['color', 1], ['bumps', 2]]) if (at[name]) gl.uniform1i(at[name], slot);
  }
  function mesh() {
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.mesh); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, kit.order);
    [[3, gl.UNSIGNED_SHORT, true, 0], [2, gl.UNSIGNED_SHORT, true, 8], [3, gl.BYTE, true, 12], [4, gl.BYTE, true, 16], [4, gl.UNSIGNED_BYTE, false, 20], [4, gl.UNSIGNED_BYTE, true, 24]].forEach(([n, kind, whole, from], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, kind, whole, 28, from); });
  }

  // Ausschnitt der Bühne, in dem Hand und Unterarm liegen. Die Leinwand wächst in Stufen, sonst müsste der Browser sie in jedem Bild neu anlegen.
  function crop({ spots, arm }, long, at, room, { left, top, side, w, h, sharp }) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const take = (x, y, z, r) => { const p = project(room, x, y, z), px = left + p.u * side, py = top + p.v * side, m = p.scale * side * r; if (p.scale <= 0 || m > side) { y1 = h; return; } x0 = Math.min(x0, px - m); x1 = Math.max(x1, px + m); y0 = Math.min(y0, py - m); y1 = Math.max(y1, py + m); };
    for (let i = 0; i < 25; i++) take(at.x + spots[i * 3], at.y + spots[i * 3 + 1], at.z + spots[i * 3 + 2], i ? 0.024 : 0.05);
    for (let k = 0; k <= long; k += 0.05) take(at.x + spots[0] + arm[0] * k, at.y + spots[1] + arm[1] * k, at.z + spots[2] + arm[2] * k, 0.07);
    x0 = Math.max(x0, 0); y0 = Math.max(y0, 0); x1 = Math.min(x1, w); y1 = Math.min(y1, h);
    if (!(x1 > x0 && y1 > y0)) return null; // auch bei ungültigen Zahlen
    const fit = (now, need) => { const step = Math.ceil(need / 128) * 128; return now >= step && now <= step + 384 ? now : step; }, x = Math.floor(x0 * sharp), y = Math.floor(y0 * sharp), wide = fit(canvas.width, x1 * sharp - x), tall = fit(canvas.height, y1 * sharp - y);
    if (canvas.width !== wide) canvas.width = wide; if (canvas.height !== tall) canvas.height = tall;
    return { x: x / sharp, y: y / sharp, w: wide / sharp, h: tall / sharp };
  }
  // project() als Matrix auf den Ausschnitt.
  function lens(room, { left, top, side }, box) {
    const a = room.pitch * Math.PI / 180, t = 2 * Math.tan(room.view * Math.PI / 360), c = Math.cos(a), s = Math.sin(a), kx = 2 * side / box.w / t, ky = 2 * side / box.h / t, mx = 2 * (left + side / 2 - box.x) / box.w - 1, my = 1 - 2 * (top + side / 2 - box.y) / box.h, near = 0.06, far = 4, q = (far + near) / (far - near);
    const deep = [0, -s, c, EYE * s], high = [0, c, s, -EYE * c], rows = [[kx, 0, 0, 0].map((v, i) => v + mx * deep[i]), high.map((v, i) => v * ky + my * deep[i]), deep.map((v, i) => v * q - (i === 3 ? 2 * far * near / (far - near) : 0)), deep];
    return Float32Array.from({ length: 16 }, (_, i) => rows[i % 4][i >> 2]);
  }

  function draw({ pose, at, room, view, light, tone = [0.8, 0.6, 0.49], paper = null, part = 'all', around = ROOM }) {
    if (!pose || !ready || lost || gl.isContextLost()) return null;
    const key = [at.x, at.y, at.z, paper?.x, paper?.y, paper?.z, paper?.radius].join(), fresh = drawn?.pose !== pose || drawn.key !== key;
    if (fresh) drawn = { pose, key, shape: forearm(clasp(pose, paper), at) }; // Für hinten und vorn reicht einmal rechnen.
    const { skin, spots, arm } = drawn.shape, long = sleeve(drawn.shape, at, room, view), box = crop({ spots, arm }, long, at, room, view);
    if (!box) { drawn = null; return null; }
    const bones = new Float32Array(312), ends = new Float32Array(96), toward = unit([-light.x, 1, -light.z]), right = unit(cross([0, 0, 1], toward)), up = cross(toward, right), ball = paper ? [paper.x, paper.y, paper.z, paper.radius] : [0, 0, 0, 0];
    for (let j = 0; j < 26; j++) for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) bones[j * 12 + r * 4 + c] = skin[j * 16 + c * 4 + r];
    ENDS.forEach((j, i) => { ends.set([spots[j * 3], spots[j * 3 + 1], spots[j * 3 + 2], THICK[i]], i * 4); });
    const shared = { bones, low: MESH.low, size: MESH.size, longer: (long - SLEEVE) / 0.25, right, up, light: toward, reach: REACH, ends, paper: ball };
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(pose.mirror ? gl.CW : gl.CCW);
    if (fresh || light !== drawn.light) {
      drawn.light = light;
      gl.bindFramebuffer(gl.FRAMEBUFFER, kit.frame); gl.viewport(0, 0, MAP, MAP); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      use(kit.depth, shared); mesh(); gl.drawElements(gl.TRIANGLES, MESH.skin + MESH.sleeve, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, kit.map);
    if (part === 'front' && !paper) return box;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (part === 'front') {
      const p = project(room, at.x + paper.x, at.y + paper.y, at.z + paper.z), r = paper.radius * p.scale * view.side, x = view.left + p.u * view.side - box.x, y = view.top + p.v * view.side - box.y, look = unit([at.x + paper.x, at.y + paper.y - EYE, at.z + paper.z]), across = unit(cross([0, 1, 0], look)), over = cross(look, across);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); use(kit.disc, { ...shared, box: [2 * x / box.w - 1, 1 - 2 * y / box.h, 2 * r / box.w, 2 * r / box.h], across, over, look });
      for (let i = 1; i < 6; i++) gl.disableVertexAttribArray(i);
      gl.bindBuffer(gl.ARRAY_BUFFER, kit.square); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
    }
    const ramp = (low, high, v) => Math.min(Math.max((v - low) / (high - low), 0), 1), bright = 0.2126 * tone[0] + 0.7152 * tone[1] + 0.0722 * tone[2], rosy = 0.42 * ramp(0.5, 0.3, bright), dim = [0.09, 0.17, 0.22].map((v) => 1 - v * ramp(0.65, 0.85, bright));
    const [sky, ground] = [around.sky, around.floor].map((c) => linear(c).map((v) => v * 0.68 + 0.03));
    mesh();
    // Vorn ist die Hand am Rand halb durchsichtig. Damit dort nichts Verdecktes durchscheint, kommt erst die Tiefe, dann die Farbe.
    for (const color of part === 'front' ? [false, true] : [true]) for (const cloth of [0, 1]) {
      const count = cloth ? MESH.sleeve : MESH.skin; if (!count) continue;
      gl.colorMask(color, color, color, color);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, kit.pictures[cloth * 2]); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, kit.pictures[cloth * 2 + 1]);
      if (cloth) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE); // in die Manschette kann man hineinsehen
      use(kit.hand, { ...shared, view: lens(room, view, box), at: [at.x, at.y, at.z], eye: [0, EYE, 0], tone: tone.map((v, k) => v / outside[k]), inner: tone.map((v, k) => (v + Math.max(0.86 - v, 0) * [0.34, 0.26, 0.21][k]) / inside[k]), sky, ground, sun: SUN, rosy, dim, cloth, front: part === 'front' ? 1 : part === 'behind' && paper ? -1 : 0 });
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, cloth * MESH.skin * 2);
    }
    return box;
  }
  return { get ok() { return ready && !lost; }, canvas, draw };
}
