// Ob der Browser 3D auf einer Grafikkarte zeichnet. Ohne sie rechnet der Prozessor, und ein Bild mit Hand dauert über eine halbe Sekunde.
// failIfMajorPerformanceCaveat meldet das in Chromium nicht, darum entscheidet der Name.
let known;
export function strong() {
  if (known !== undefined) return known;
  try {
    const gl = document.createElement('canvas').getContext('webgl2'), more = gl?.getExtension('WEBGL_debug_renderer_info');
    known = Boolean(gl) && !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { known = false; }
  return known;
}
