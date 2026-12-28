// Films the studio. Blood (stage.wasm) builds the sets and moves the camera and
// lamps; this file loads it, passes it the scroll position and shoots the picture.
const root = document.documentElement, canvas = document.getElementById("film");
const scenes = [...document.querySelectorAll(".scene")], captions = scenes.map((s) => s.querySelector(".caption"));
const reel = [...document.querySelectorAll(".reel a")];
const still = matchMedia("(prefers-reduced-motion: reduce)"), tall = matchMedia("(max-width: 900px), (max-aspect-ratio: 1/1)");
const HEADER = 64, PROP = 16, PROPS = 3600;

const PLACE = `
in vec3 corner; in vec3 side;
in vec3 at; in vec3 half_; in vec4 turn; in vec3 paint; in vec3 look;
vec3 spin(vec4 q, vec3 p) { vec3 t = 2.0 * cross(q.xyz, p); return p + q.w * t + cross(q.xyz, t); }`;
const LIGHTS = `
uniform mat4 view, lamp; uniform vec3 eye, keyAt, keyColor, keyWay, warmAt, warmColor; uniform float cone, cue, time;
uniform highp sampler2DShadow shade;
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float grain(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + 1.0), f.x), f.y); }
float beam(vec3 p) { return smoothstep(cone, mix(cone, 1.0, .35), dot(normalize(p - keyAt), keyWay)); }
float open(vec3 p, float soft) {
  vec4 q = lamp * vec4(p, 1.0); vec3 s = q.xyz / q.w * .5 + .5;
  if (s.z > 1.0 || q.w < 0.0) return 1.0;
  float a = dice(gl_FragCoord.xy) * 6.283, sum = 0.0;
  for (int i = 0; i < 9; i++) { float r = sqrt((float(i) + .5) / 9.0) * soft, t = a + float(i) * 2.4; sum += texture(shade, vec3(s.xy + vec2(cos(t), sin(t)) * r, s.z - .0011)); }
  return sum / 9.0;
}
vec3 shine(vec3 base, vec3 f0, float rough, vec3 n, vec3 v, vec3 l) {
  vec3 h = normalize(l + v); float a = rough * rough, nh = max(dot(n, h), 0.0), nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 1e-3);
  float d = nh * nh * (a * a - 1.0) + 1.0, k = (rough + 1.0) * (rough + 1.0) / 8.0;
  float spec = a * a / (3.1416 * d * d) / (4.0 * (nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  vec3 f = f0 + (1.0 - f0) * pow(1.0 - max(dot(h, v), 0.0), 5.0);
  return (base / 3.1416 + min(spec, 24.0) * f) * nl;
}
vec3 lit(vec3 p, vec3 n, vec3 paint, float rough, bool metal) {
  vec3 v = normalize(eye - p), f0 = metal ? paint : vec3(.04), base = metal ? vec3(0.0) : paint;
  vec3 to = keyAt - p; float far = dot(to, to); to = normalize(to);
  float b = beam(p);
  vec3 c = b > 0.0 && dot(n, to) > 0.0 ? shine(base, f0, rough, n, v, to) * keyColor / far * b * open(p + n * .012, .0032) : vec3(0.0);
  // The set's own lamps, wrapped so that they fill the shadows.
  vec3 w = warmAt - p; float wd = dot(w, w); w = normalize(w);
  c += (base / 3.1416 * max(dot(n, w) * .75 + .25, 0.0) + shine(vec3(0.0), f0, max(rough, .3), n, v, w)) * warmColor / (wd + .5);
  // Bounced light from the lit set, a cool backlight and a little night in the studio.
  vec3 bounce = keyColor * .00055 * exp(-length(p - warmAt) * .16) * (.65 + .35 * n.y);
  vec3 back = vec3(.10, .17, .30) * pow(1.0 - max(dot(n, v), 0.0), 3.0) * (.4 + .6 * max(n.y, 0.0)) * .55;
  return c + (base + f0 * .5) * (bounce + vec3(.010, .013, .020) * (1.0 + n.y * .6)) + back * (.12 + .5 * cue) * (metal ? vec3(1.0) : vec3(.35) + paint);
}`;
const PROPS_SHADER = [`${PLACE}
uniform mat4 view; uniform float flip;
out vec3 spot, normal, inner, span, color_; flat out vec3 kind;
void main() {
  inner = corner; span = half_; color_ = paint; kind = look;
  vec3 p = at + spin(turn, corner * half_); normal = spin(turn, side / half_) ; spot = p;
  p.y *= flip; gl_Position = view * vec4(p, 1.0);
}`, `
in vec3 spot, normal, inner, span, color_; flat in vec3 kind; uniform float flip; out vec4 color; ${LIGHTS}
void main() {
  if (flip < 0.0 && spot.y < .02) discard;
  vec3 n = normalize(normal), paint = color_; float shape = mod(kind.x, 4.0), rough = abs(kind.y);
  if (kind.z > 0.0) {
    vec3 v = normalize(eye - spot); float face = shape > 1.5 ? .55 + .45 * max(dot(n, v), 0.0) : 1.0;
    color = vec4(paint * kind.z * face * (kind.x > 59.0 ? 1.0 : mix(.10, 1.0, mod(floor(kind.x / 4.0), 16.0) == uScene ? max(cue, .1) : .1)), 1.0);
    color.rgb += lit(spot, n, paint * .5, .6, false); return;
  }
  // Worn paint and brushed wood keep large surfaces from looking flat.
  vec2 q = abs(n.y) > .6 ? spot.xz : vec2(dot(spot.xz, normalize(vec2(-n.z, n.x) + 1e-4)), spot.y);
  float worn = grain(q * 3.1) * .5 + grain(q * 17.0) * .3 + grain(q * vec2(90.0, 14.0)) * .2;
  paint *= .80 + .4 * worn; rough = clamp(rough + (worn - .5) * .25, .08, 1.0);
  color = vec4(lit(spot, n, paint, rough, kind.y < 0.0), 1.0);
}`.replace("uniform float flip;", "uniform float flip, uScene;")];
const SHADOW = [`${PLACE}
uniform mat4 lamp; void main() { gl_Position = lamp * vec4(at + spin(turn, corner * half_), 1.0); if (look.z > 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`, `void main() {}`];
const FLOOR = [`
uniform mat4 view; uniform vec3 eye; out vec3 spot;
void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; spot = vec3(eye.x + c.x * 60.0, 0.0, eye.z + c.y * 60.0); gl_Position = view * vec4(spot, 1.0); }`, `
in vec3 spot; uniform sampler2D mirror; uniform vec2 size; out vec4 color; ${LIGHTS}
void main() {
  vec2 q = spot.xz; float worn = grain(q * 1.1) * .5 + grain(q * 5.0) * .3 + grain(q * 31.0) * .2;
  float scuff = smoothstep(.62, .8, grain(q * vec2(2.2, .7) + 5.0) * .7 + grain(q * 14.0) * .3);
  vec3 paint = vec3(.030, .029, .031) * (.6 + .8 * worn) + scuff * .012; float rough = clamp(.26 + worn * .3 + scuff * .25, 0.0, 1.0);
  vec3 v = normalize(eye - spot); vec3 c = lit(spot, vec3(0, 1, 0), paint, rough, false);
  float far = length(eye - spot), f = .05 + .95 * pow(1.0 - v.y, 5.0), a = dice(gl_FragCoord.xy) * 6.283;
  vec2 at = gl_FragCoord.xy / size; vec3 sum = vec3(0.0);
  for (int i = 0; i < 12; i++) { float r = sqrt((float(i) + .5) / 12.0) * rough * .032, t = a + float(i) * 2.4; sum += min(texture(mirror, at + vec2(cos(t) * .55, sin(t) * 1.5) * r).rgb, vec3(6.0)); }
  c += sum / 12.0 * f * (1.0 - rough * .6);
  color = vec4(mix(vec3(.0016, .002, .003), c, exp(-far * .035)), 1.0);
}`];
const FULL = `out vec2 at; void main() { at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0; gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0); }`;
// Dust in the air catches the key lamp, except where something shades it.
const AIR = [FULL, `in vec2 at; uniform sampler2D depth; uniform mat4 back; out vec4 color; ${LIGHTS}
void main() {
  vec4 h = back * vec4(vec3(at, texture(depth, at).r) * 2.0 - 1.0, 1.0); vec3 end = h.xyz / h.w, way = end - eye; float far = min(length(way), 30.0); way = normalize(way);
  const int STEPS = 26; float gap = far / float(STEPS), t = gap * dice(gl_FragCoord.xy + fract(time) * 31.0), sum = 0.0;
  for (int i = 0; i < STEPS; i++, t += gap) {
    vec3 p = eye + way * t; float b = beam(p); if (b <= 0.0) continue;
    vec4 q = lamp * vec4(p, 1.0); vec3 s = q.xyz / q.w * .5 + .5; vec3 d = p - keyAt;
    float smoke = .75 + .5 * grain(p.xy * 1.3 + vec2(time * .07, p.z * .8 - time * .04));
    sum += b * texture(shade, vec3(s.xy, s.z - .002)) / max(dot(d, d), 2.0) * smoke * gap;
  }
  float g = dot(way, normalize(keyAt - eye)); float phase = .55 + 1.7 * pow(max(g, 0.0), 6.0);
  color = vec4(keyColor * sum * .0042 * phase, 1.0);
}`];
const LENS = [FULL, `in vec2 at; uniform sampler2D from, depth, air; uniform vec2 size; uniform float focus; out vec4 color;
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float away(vec2 p) { float z = texture(depth, p).r * 2.0 - 1.0; return 2.0 * .2 * 90.0 / (90.2 - z * 89.8); }
float blur(float d) { return clamp((d - focus) / d * 3.4 * step(0.0, d - focus - .9) * smoothstep(.9, 3.0, d - focus) + (d - focus) / d * 3.4 * step(d, focus - 1.6), -2.4, 2.4) * size.y / 230.0; }
void main() {
  float here = away(at), mine = abs(blur(here)), a = dice(gl_FragCoord.xy) * 6.283; vec3 sum = min(texture(from, at).rgb, vec3(30.0)); float w = 1.0;
  float reach = size.y / 230.0 * 2.4;
  for (int i = 0; i < 32; i++) {
    float r = sqrt((float(i) + .5) / 32.0) * reach, t = a + float(i) * 2.39996; vec2 q = at + vec2(cos(t), sin(t)) * r / size;
    float d = away(q), b = abs(blur(d)); if (d > here) b = min(b, mine * 1.6);
    float k = smoothstep(r - 1.0, r + 1.0, b); sum += min(texture(from, q).rgb, vec3(30.0)) * k; w += k;
  }
  vec3 smoke = vec3(0.0); for (int i = 0; i < 5; i++) { float t = a + float(i) * 1.2566; smoke += texture(air, at + vec2(cos(t), sin(t)) * 3.2 / size).rgb; }
  color = vec4(sum / w + smoke / 5.0, 1.0);
}`];
const SHRINK = [FULL, `in vec2 at; uniform sampler2D from; uniform vec2 px; out vec4 color;
void main() { vec3 c = texture(from, at).rgb * 4.0; for (int i = 0; i < 4; i++) c += texture(from, at + px * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb; color = vec4(c / 8.0, 1.0); }`];
const GROW = [FULL, `in vec2 at; uniform sampler2D from; uniform vec2 px; out vec4 color;
void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2.0 - 1.0; c += texture(from, at + px * d).rgb * 2.0 + texture(from, at + px * vec2(d.x + d.y, d.y - d.x)).rgb; } color = vec4(c / 12.0, 1.0); }`];
const PRINT = [FULL, `in vec2 at; uniform sampler2D from, bloom; uniform float time; out vec4 color;
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 d = at - .5, off = d * dot(d, d) * .007;
  vec3 c = vec3(texture(from, at + off).r, texture(from, at).g, texture(from, at - off).b) + texture(bloom, at).rgb * vec3(.115, .10, .095);
  c *= 1.0 - .6 * smoothstep(.3, .95, length(d)); c *= 1.25;
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  // Cool shadows and warm highlights, like a graded print.
  float l = dot(c, vec3(.3, .6, .1)); c = mix(c, c * mix(vec3(.88, .98, 1.12), vec3(1.05, 1.0, .92), smoothstep(.0, .55, l)), .8);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); c += (dice(gl_FragCoord.xy + fract(time) * 71.0) - .5) * .035 * (1.0 - l * .5);
  color = vec4(c, 1.0);
}`];

function program(gl, [vertex, fragment]) {
  const p = gl.createProgram(), places = new Map();
  // Every mesh shares one layout, so that one set of buffers fits each program.
  ["corner", "side", "at", "half_", "turn", "paint", "look"].forEach((n, i) => gl.bindAttribLocation(p, i, n));
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, "#version 300 es\nprecision highp float;\nprecision highp int;\n" + code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return { p, u: (n) => { if (!places.has(n)) places.set(n, gl.getUniformLocation(p, n)); return places.get(n); } };
}
// Unit shapes as position and normal: a box with worn edges, a drum and a ball.
function shapes() {
  const box = [], drum = [], ball = [];
  for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) for (const [a, b] of s > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] : [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]) {
    const p = [0, 0, 0], n = [0, 0, 0]; p[axis] = n[axis] = s; p[(axis + 1) % 3] = a; p[(axis + 2) % 3] = b; box.push(...p, ...n);
  }
  const N = 24, ring = (i) => [Math.cos(i / N * 2 * Math.PI), Math.sin(i / N * 2 * Math.PI)];
  for (let i = 0; i < N; i++) {
    const [c0, s0] = ring(i), [c1, s1] = ring(i + 1);
    for (const [c, y, s] of [[c0, -1, s0], [c0, 1, s0], [c1, 1, s1], [c0, -1, s0], [c1, 1, s1], [c1, -1, s1]]) drum.push(c, y, s, c, 0, s);
    drum.push(0, 1, 0, 0, 1, 0, c1, 1, s1, 0, 1, 0, c0, 1, s0, 0, 1, 0, 0, -1, 0, 0, -1, 0, c0, -1, s0, 0, -1, 0, c1, -1, s1, 0, -1, 0);
  }
  const dot = (i, j) => { const a = i / 20 * 2 * Math.PI, b = j / 12 * Math.PI, p = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; return [...p, ...p]; };
  for (let j = 0; j < 12; j++) for (let i = 0; i < 20; i++) ball.push(...dot(i, j), ...dot(i + 1, j), ...dot(i + 1, j + 1), ...dot(i, j), ...dot(i + 1, j + 1), ...dot(i, j + 1));
  return [box, drum, ball].map((d) => new Float32Array(d));
}
function invert(m) {
  const a = Array.from(m), out = Array.from({ length: 16 }, (_, i) => (i % 5 === 0 ? 1 : 0));
  for (let c = 0; c < 4; c++) {
    let best = c; for (let r = c + 1; r < 4; r++) if (Math.abs(a[r * 4 + c]) > Math.abs(a[best * 4 + c])) best = r;
    for (let k = 0; k < 4; k++) { [a[c * 4 + k], a[best * 4 + k]] = [a[best * 4 + k], a[c * 4 + k]]; [out[c * 4 + k], out[best * 4 + k]] = [out[best * 4 + k], out[c * 4 + k]]; }
    const d = a[c * 4 + c];
    for (let k = 0; k < 4; k++) { a[c * 4 + k] /= d; out[c * 4 + k] /= d; }
    for (let r = 0; r < 4; r++) if (r !== c) { const f = a[r * 4 + c]; for (let k = 0; k < 4; k++) { a[r * 4 + k] -= f * a[c * 4 + k]; out[r * 4 + k] -= f * out[c * 4 + k]; } }
  }
  return new Float32Array(out);
}

async function start() {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("WebGL 2 is not available");
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("This device cannot draw to float textures");
  const { instance } = await WebAssembly.instantiateStreaming(fetch(new URL("./stage.wasm", import.meta.url)));
  const blood = instance.exports;
  blood.__wasm_call_ctors?.();
  const room = HEADER + PROPS * PROP, ptr = blood.blood_alloc(room * 4, 16) >>> 0;
  if (!ptr) throw new Error("Blood is out of memory");

  const props = program(gl, PROPS_SHADER), shadow = program(gl, SHADOW), floor = program(gl, FLOOR), air = program(gl, AIR);
  const lens = program(gl, LENS), shrink = program(gl, SHRINK), grow = program(gl, GROW), print = program(gl, PRINT);
  const stock = gl.createBuffer(), empty = gl.createVertexArray();
  gl.bindBuffer(gl.ARRAY_BUFFER, stock); gl.bufferData(gl.ARRAY_BUFFER, PROPS * PROP * 4, gl.DYNAMIC_DRAW);
  const meshes = shapes().map((data) => {
    const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
    for (let i = 2; i < 7; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    return { vao, corners: data.length / 6 };
  });
  const sorted = new Float32Array(PROPS * PROP), counts = [0, 0, 0];
  function cast() {
    let first = 0;
    meshes.forEach((m, k) => {
      gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, stock);
      [[3, 0], [3, 3], [4, 6], [3, 10], [3, 13]].forEach(([n, from], i) => gl.vertexAttribPointer(i + 2, n, gl.FLOAT, false, PROP * 4, (first * PROP + from) * 4));
      gl.drawArraysInstanced(gl.TRIANGLES, 0, m.corners, counts[k]); first += counts[k];
    });
  }

  const texture = (w, h, inside, format, type, filter) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, type, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const DARK = 2048, night = { w: DARK, h: DARK, fbo: gl.createFramebuffer(), tex: texture(DARK, DARK, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR) };
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, night.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, night.tex, 0); gl.drawBuffers([gl.NONE]);

  let wide = 0, high = 0, quality = 1, set = null, junk = [];
  function resize() {
    const ratio = Math.min(devicePixelRatio, 2) * quality, w = Math.max(16, Math.round(canvas.clientWidth * ratio)), h = Math.max(16, Math.round(canvas.clientHeight * ratio));
    if (w === wide && h === high) return;
    wide = canvas.width = w; high = canvas.height = h;
    junk.forEach((f) => f()); junk = [];
    const target = (tw, th, depth) => {
      const t = { w: Math.max(1, tw), h: Math.max(1, th), fbo: gl.createFramebuffer() };
      t.tex = texture(t.w, t.h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
      if (depth) { t.depth = texture(t.w, t.h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.depth, 0); }
      junk.push(() => { gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); if (t.depth) gl.deleteTexture(t.depth); });
      return t;
    };
    // Four samples per pixel smooth the edges, then resolve into plain textures.
    const samples = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)[0] ?? 0);
    const raw = { w, h, fbo: gl.createFramebuffer() }; gl.bindFramebuffer(gl.FRAMEBUFFER, raw.fbo);
    for (const [format, slot] of [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, b); junk.push(() => gl.deleteRenderbuffer(b));
    }
    junk.push(() => gl.deleteFramebuffer(raw.fbo));
    set = { raw, clean: target(w, h, true), mirror: target(w >> 1, h >> 1, true), smoke: target(w >> 1, h >> 1), glow: Array.from({ length: 7 }, (_, i) => target(w >> i, h >> i)) };
  }

  const bind = (prog, name, tex, unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(prog.u(name), unit); };
  const onto = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t?.fbo ?? null); gl.viewport(0, 0, t?.w ?? wide, t?.h ?? high); };
  const fill = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  function lights(prog, h, time) {
    gl.useProgram(prog.p);
    gl.uniformMatrix4fv(prog.u("view"), false, h.subarray(0, 16)); gl.uniformMatrix4fv(prog.u("lamp"), false, h.subarray(16, 32));
    for (const [name, from] of [["eye", 32], ["keyAt", 36], ["keyColor", 40], ["keyWay", 44], ["warmAt", 48], ["warmColor", 51]]) gl.uniform3fv(prog.u(name), h.subarray(from, from + 3));
    gl.uniform1f(prog.u("cone"), h[39]); gl.uniform1f(prog.u("cue"), h[47]); gl.uniform1f(prog.u("uScene"), h[43]); gl.uniform1f(prog.u("time"), time);
    bind(prog, "shade", night.tex, 0);
  }

  let begun = 0, before = 0, queued = 0, at = place(), aimX = 0, aimY = 0, leanX = 0, leanY = 0, slow = 0, spent = 0, frames = 0, lost = false;
  // How many scenes down the page the reader is, with fractions in between.
  function place() {
    const middle = innerHeight / 2; let last = 0;
    for (let i = 0; i < scenes.length; i++) {
      const b = scenes[i].getBoundingClientRect(), center = i === 0 ? b.top + middle : i === scenes.length - 1 ? b.bottom - middle : b.top + b.height / 2;
      if (center > middle) return i === 0 ? 0 : i - 1 + (middle - last) / (center - last);
      last = center;
    }
    return scenes.length - 1;
  }
  let shown = -1;
  function title(at) {
    captions.forEach((c, i) => {
      const seen = still.matches ? (Math.round(at) === i ? 1 : 0) : Math.max(0, Math.min(1, (.36 - Math.abs(at - i)) / .12));
      c.style.setProperty("--seen", seen); c.inert = seen < .05;
    });
    const now = Math.round(at);
    if (now !== shown) { shown = now; reel.forEach((a, i) => (i === now - 1 ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"))); }
  }

  function shoot(time) {
    resize();
    const count = blood.stage_frame(ptr, room, at, time, canvas.clientWidth / canvas.clientHeight, tall.matches ? 1 : 0, leanX, leanY) >>> 0;
    if (!count) throw new Error("Blood returned no frame");
    const all = new Float32Array(blood.memory.buffer, ptr, HEADER + count * PROP), h = all.slice(0, HEADER);
    // Group the props by shape so that each group is one draw.
    counts.fill(0); for (let i = 0; i < count; i++) counts[all[HEADER + i * PROP + 13] % 4]++;
    const next = [0, counts[0], counts[0] + counts[1]];
    for (let i = 0; i < count; i++) { const from = HEADER + i * PROP, k = next[all[from + 13] % 4]++ * PROP; for (let j = 0; j < PROP; j++) sorted[k + j] = all[from + j]; }
    gl.bindBuffer(gl.ARRAY_BUFFER, stock); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sorted, 0, count * PROP);

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clearColor(.0008, .001, .0016, 1);
    onto(night); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (h[47] > 0) { gl.useProgram(shadow.p); gl.uniformMatrix4fv(shadow.u("lamp"), false, h.subarray(16, 32)); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); cast(); gl.disable(gl.POLYGON_OFFSET_FILL); }
    lights(props, h, time);
    for (const [target, flip] of [[set.mirror, -1], [set.raw, 1]]) {
      onto(target); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(props.p); gl.uniform1f(props.u("flip"), flip); cast();
    }
    lights(floor, h, time); bind(floor, "mirror", set.mirror.tex, 1); gl.uniform2f(floor.u("size"), wide, high);
    gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, set.raw.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, set.clean.fbo);
    gl.blitFramebuffer(0, 0, wide, high, 0, 0, wide, high, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);

    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    onto(set.smoke); lights(air, h, time); bind(air, "depth", set.clean.depth, 1); gl.uniformMatrix4fv(air.u("back"), false, invert(h.subarray(0, 16))); fill();
    onto(set.glow[0]); gl.useProgram(lens.p); bind(lens, "from", set.clean.tex, 0); bind(lens, "depth", set.clean.depth, 1); bind(lens, "air", set.smoke.tex, 2);
    gl.uniform2f(lens.u("size"), wide, high); gl.uniform1f(lens.u("focus"), h[35]); fill();
    const step = (prog, to, from) => { onto(to); gl.useProgram(prog.p); bind(prog, "from", from.tex, 0); gl.uniform2f(prog.u("px"), 1 / from.w, 1 / from.h); fill(); };
    for (let i = 1; i < 7; i++) step(shrink, set.glow[i], set.glow[i - 1]);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = 6; i > 1; i--) step(grow, set.glow[i - 1], set.glow[i]);
    gl.disable(gl.BLEND);
    onto(null); gl.useProgram(print.p); bind(print, "from", set.glow[0].tex, 0); bind(print, "bloom", set.glow[1].tex, 1); gl.uniform1f(print.u("time"), still.matches ? 0 : time); fill();
  }

  function frame(now) {
    queued = 0; begun ||= now;
    const gap = (now - before) / 1000, dt = Math.min(.05, gap); before = now;
    const calm = still.matches, goal = place();
    at = calm ? Math.round(goal) : at + (goal - at) * (1 - Math.exp(-dt * 6));
    leanX += ((calm ? 0 : aimX) - leanX) * (1 - Math.exp(-dt * 3)); leanY += ((calm ? 0 : aimY) - leanY) * (1 - Math.exp(-dt * 3));
    title(at); shoot(calm ? 11 : (now - begun) / 1000);
    // Lower the resolution if the computer cannot keep up.
    frames++; spent += gap;
    if (spent > .6) { slow = spent / frames > .0215 && gap < .2 ? slow + 1 : 0; if (slow >= 3 && quality > .45) { quality *= .8; slow = 0; } frames = spent = 0; }
    if (!calm) wake();
  }
  function wake() { if (!queued && !lost && !document.hidden) queued = requestAnimationFrame((t) => { if (t - before > 250) before = t - 16; frame(t); }); }
  addEventListener("scroll", wake, { passive: true }); addEventListener("resize", wake);
  document.addEventListener("visibilitychange", wake); still.addEventListener("change", wake);
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { aimX = e.clientX / innerWidth * 2 - 1; aimY = 1 - e.clientY / innerHeight * 2; } }, { passive: true });
  canvas.addEventListener("webglcontextlost", () => { lost = true; root.classList.remove("live"); captions.forEach((c) => (c.inert = false)); });
  root.classList.add("live");
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
  at = place(); wake();
}
start().catch((error) => { root.classList.remove("live"); captions.forEach((c) => (c.inert = false)); console.error("Could not start the film:", error); });
