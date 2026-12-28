// Draws the console. Blood (console.wasm) steers the beam, the needles and the
// knobs; this file places the hardware behind the page's controls and lights it.
const root = document.documentElement, desk = document.getElementById("console"), canvas = document.getElementById("panel");
const memos = [...document.querySelectorAll("#memos article")], keys = [...document.querySelectorAll("[data-channel]")];
const power = document.getElementById("power"), tour = document.getElementById("tour"), sound = document.getElementById("sound");
const drive = document.getElementById("drive"), selector = document.getElementById("selector"), tube = document.getElementById("tube");
const still = matchMedia("(prefers-reduced-motion: reduce)");
let channel = 0, switched = false, changed = () => {};

function choose(next, by = "user") {
  channel = (next + memos.length) % memos.length;
  switched = true;
  memos.forEach((m, i) => { m.hidden = i !== channel; m.classList.toggle("typing", i === channel); });
  keys.forEach((k, i) => k.setAttribute("aria-pressed", i === channel));
  const m = memos[channel];
  document.getElementById("value").textContent = m.dataset.value;
  document.getElementById("label").textContent = m.dataset.label;
  tube.setAttribute("aria-label", m.dataset.picture);
  if (by === "user") tour.setAttribute("aria-checked", "false");
  changed();
}
const isOn = (b) => b.getAttribute("aria-checked") === "true";
keys.forEach((k, i) => k.addEventListener("click", () => choose(i)));
selector.addEventListener("click", () => choose(channel + 1));
choose(0, "start");
switched = false;

const PART = [`
uniform vec4 box; uniform vec2 page; uniform float margin; out vec2 p;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  p = c * (box.zw + margin);
  vec2 at = (box.xy + p) / page * 2.0 - 1.0;
  gl_Position = vec4(at.x, -at.y, 0.0, 1.0);
}`, `
in vec2 p; out vec4 color;
uniform vec4 box; uniform vec2 page; uniform vec3 scope; uniform vec2 seams; uniform float unit, room, glow, value, tone, time; uniform int kind;
uniform sampler2D beam, haze;
float dice(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
float grain(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + 1.0), f.x), f.y); }
float slab(vec2 q, vec2 b, float r) { vec2 d = abs(q) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
float cover(float d) { return clamp(.5 - d / fwidth(d), 0.0, 1.0); }
vec2 spin(vec2 q, float a) { float s = sin(a), c = cos(a); return vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
// The work lamp hangs up and to the left. The tube lights whatever is near it.
vec3 lit(vec3 paint, vec3 n, float gloss, float shine) {
  vec3 at = vec3(box.xy + p, 0.0);
  // On a tall phone page the lamp follows the reader down.
  vec3 lamp = vec3(page.x * .32, max(-260.0 * unit, at.y - 1100.0 * unit), 620.0 * unit), eye = vec3(0, 0, 1);
  vec3 l = normalize(lamp - at);
  float fall = 1.0 / (1.0 + pow(length((at.xy - lamp.xy) / max(page.x * .62, 890.0 * unit)), 2.8));
  vec3 warm = vec3(1.0, .84, .62) * 1.55 * room * fall;
  vec3 c = paint * (warm * max(dot(n, l), 0.0) + vec3(.045, .06, .068) * (.35 + room));
  c += warm * pow(max(dot(n, normalize(l + eye)), 0.0), gloss) * shine;
  vec3 g = vec3(scope.xy, 70.0 * unit) - at; float far = length(g) / scope.z; g = normalize(g);
  vec3 cool = vec3(.42, .72, 1.0) * glow * 1.35 / (1.0 + pow(far, 4.0) * .55);
  c += paint * cool * (max(dot(n, g), 0.0) * .9 + .06) + cool * pow(max(dot(n, normalize(g + eye)), 0.0), gloss) * shine * .8;
  return c;
}
vec3 finish(vec3 c) {
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) + (dice(gl_FragCoord.xy) - .5) * .014;
}
// The bevel of a shape: tilts the surface where it falls away at the edge.
vec3 bevel(float d, float wide, float steep) {
  vec2 g = vec2(dFdx(d), -dFdy(d)); g /= max(length(g), 1e-5);
  float t = clamp(1.0 + d / wide, 0.0, 1.0);
  return normalize(vec3(g * t * t * steep, 1.0));
}
void put(vec3 c, float a, float shade) { color = vec4(finish(c) * a, a + (1.0 - a) * shade); }
float shadow(float d, float soft) { return .62 * smoothstep(soft, -soft * .35, d) * (.35 + .65 * room); }
const vec3 BAKELITE = vec3(.022, .021, .021), METAL = vec3(.42, .43, .42), IVORY = vec3(.80, .70, .50);

void main() {
  float u = unit; vec2 h = box.zw; vec2 drop = p - vec2(5.0, 9.0) * u;
  if (kind == 0) {
    // Enamel over sheet steel: brush marks, wear and dust, with a seam between sections.
    vec2 q = (box.xy + p) / u;
    float rough = grain(q * .9) * .5 + grain(q * .23) * .3 + grain(q * .035) * .5;
    vec3 paint = vec3(.232, .365, .305) * (.86 + rough * .19);
    float chip = smoothstep(.845, .87, grain(q * .055 + 7.0) * .6 + grain(q * .3) * .42);
    paint = mix(paint, vec3(.12, .11, .10), chip * .75);
    vec3 n = normalize(vec3((grain(q * .5) - .5) * .05, (grain(q * .5 + 40.0) - .5) * .05, 1.0));
    float seam = min(abs(q.x - seams.x), abs(q.x - seams.y));
    paint *= mix(.10, 1.0, smoothstep(.7, 1.7, seam));
    vec3 c = lit(paint, n, 34.0, .055 * (1.0 - chip));
    c += vec3(.5, .47, .4) * room * smoothstep(1.1, .3, abs(seam - 2.6)) * .10;
    vec2 e = min(box.xy + p, page - box.xy - p) / u;
    c *= mix(.35, 1.0, smoothstep(-6.0, 70.0, min(e.x, e.y)));
    put(c, 1.0, 1.0); return;
  }
  if (kind == 1) {
    // The tube: a cast ring, a dark well and curved glass.
    float r = length(p) / h.x, d = (r - 1.13) * h.x;
    float ring = abs(r - 1.065) - .065;
    vec3 n = vec3(normalize(p + 1e-4) * clamp((r - 1.065) / .065, -1.0, 1.0) * .95, 1.0);
    vec3 c = lit(BAKELITE * 1.5, normalize(n), 42.0, .5);
    float bolt = atan(p.y, p.x) / 6.28318 * 8.0; bolt = (fract(bolt) - .5) * 6.28318 / 8.0;
    vec2 b = vec2(cos(bolt), sin(bolt)) * r - vec2(1.068, 0.0); float bd = length(b) * h.x - 6.5 * u;
    c = mix(c, lit(METAL * .6, normalize(vec3(-.2, -.3, 1.0)), 20.0, .5) * (.4 + .6 * step(1.3 * u, abs(b.x + b.y) * h.x)), cover(bd));
    if (r < 1.0) {
      vec2 q = p / h.x; q *= 1.0 + .05 * dot(q, q);
      vec2 at = vec2(q.x, -q.y) * .5 + .5;
      vec2 t = texture(beam, at).rg, f = texture(haze, at).rg;
      vec3 screen = vec3(.007, .011, .011) + vec3(.012, .016, .013) * room * (1.0 - r * .6);
      // Fresh light is blue-white, and the glow it leaves behind is amber.
      screen += vec3(.50, .80, 1.0) * t.r * 1.25 + vec3(1.0, .50, .10) * max(t.g - t.r * .35, 0.0) * .62;
      screen += vec3(.32, .62, 1.0) * f.r * .55 + vec3(1.0, .42, .08) * f.g * .20;
      float rings = min(abs(fract(r * 4.0 + .5) - .5) / fwidth(r * 4.0), min(abs(q.x), abs(q.y)) / fwidth(q.x));
      screen += vec3(.10, .14, .13) * smoothstep(1.1, .3, rings) * (.10 + .28 * room + .35 * glow);
      screen *= smoothstep(1.0, .93, r) * .92 + .08;
      // The lamp and the operator's window reflect in the glass.
      vec2 w = spin(q - vec2(-.36, -.52), .5); float pane = smoothstep(.05, -.05, slab(w, vec2(.34, .12), .1)) * smoothstep(1.0, .8, r);
      screen += vec3(.9, .86, .7) * pane * .036 * room + vec3(.5, .62, .7) * pow(r, 9.0) * .05 * room;
      c = mix(c, screen, cover((r - .998) * h.x));
    }
    put(c, cover(d), shadow((length(drop * vec2(1.0, .98)) / h.x - 1.13) * h.x, 34.0 * u)); return;
  }
  if (kind == 2) {
    // The meter: a lit ivory face in a black case.
    float d = slab(p, h, 13.0 * u), inner = slab(p, h - 12.0 * u, 6.0 * u);
    vec3 c = lit(BAKELITE * 1.6, bevel(d, 11.0 * u, .9), 40.0, .5);
    vec2 pivot = vec2(0.0, h.y * .86), q = p - pivot; float reach = h.y * 1.42, r = length(q), a = atan(q.x, -q.y), top = .86;
    vec3 face = vec3(.80, .71, .50) * (.96 + .06 * grain(p / u * .4));
    float bulb = glow * 1.05 * exp(-length(p - vec2(0.0, h.y)) / h.y * .75);
    float tick = abs(fract((a / top + 1.0) * 10.0 + .5) - .5) / fwidth(a / top * 10.0), major = abs(fract((a / top + 1.0) * 2.0 + .5) - .5) / fwidth(a / top * 2.0);
    float arc = step(abs(a), top * 1.004), scale = arc * max(smoothstep(1.3, .4, abs(r - reach) / u), max(
      smoothstep(1.2, .4, tick) * step(abs(r - reach - 5.0 * u), 5.0 * u), smoothstep(1.9, .9, major) * step(abs(r - reach - 8.0 * u), 8.0 * u)));
    face = mix(face, vec3(.02), scale);
    float turn = (clamp(value, -.03, 1.06) * 2.0 - 1.0) * top;
    vec2 nq = spin(q, -turn), sq = spin(q - vec2(4.0, 6.0) * u, -turn);
    float needle = max(abs(nq.x) - mix(2.2, .8, clamp(-nq.y / reach, 0.0, 1.0)) * u, max(nq.y, -nq.y - reach * 1.04));
    face *= 1.0 - .45 * smoothstep(4.0 * u, -2.0 * u, max(abs(sq.x) - 1.0 * u, max(sq.y, -sq.y - reach * 1.04)));
    vec3 plate = lit(face, vec3(0, 0, 1), 20.0, .0) + face * vec3(1.0, .70, .36) * bulb;
    plate = mix(plate, lit(vec3(.55, .03, .02), vec3(0, 0, 1), 20.0, .1) + vec3(.4, .02, .01) * bulb, cover(needle));
    plate = mix(plate, lit(BAKELITE, normalize(vec3(q / (24.0 * u), 1.0)), 30.0, .5), cover(r - 21.0 * u));
    plate *= mix(.5, 1.0, smoothstep(0.0, 16.0 * u, -inner));
    plate += vec3(.9, .85, .7) * room * .045 * smoothstep(.02, .0, abs(fract((p.x + p.y * .6) / h.x * .5 + .2) - .5) - .12);
    put(mix(c, plate, cover(inner)), cover(d), shadow(slab(drop, h, 13.0 * u), 18.0 * u)); return;
  }
  if (kind == 3 || kind == 4) {
    // A fluted knob. The selector has a stop for each project, and the drive a run of ticks.
    float R = h.x * (kind == 3 ? .74 : .80), r = length(p), a = atan(p.x, -p.y);
    float turn = kind == 3 ? (value - .5) * 4.4 : (value - .5) * 4.9;
    vec2 q = spin(p, -turn); float qa = atan(q.x, -q.y);
    float edge = R * (1.0 + .018 * cos(qa * 24.0)), d = r - edge;
    float slope = smoothstep(.72, 1.0, r / R);
    vec2 out2 = p / max(r, 1.0);
    vec3 n = normalize(vec3(out2 * slope * 1.25 + vec2(-out2.y, out2.x) * sin(qa * 24.0) * .5 * slope, 1.0));
    vec3 c = lit(BAKELITE * 1.7, n, 36.0, .55);
    float cap = r - R * .60;
    float turned = sin(r / u * 3.1) * .05;
    vec3 disc = lit(kind == 3 ? BAKELITE * 2.2 : METAL * .72, normalize(vec3(out2 * (turned + .04), 1.0)), kind == 3 ? 60.0 : 14.0, .35);
    if (kind == 4) disc *= .82 + .3 * abs(sin(a * 1.0 - .6));
    c = mix(c, disc, cover(cap)); c *= 1.0 - .55 * smoothstep(2.2 * u, .4 * u, abs(cap));
    float mark = slab(q + vec2(0.0, R * (kind == 3 ? .52 : .68)), vec2(2.4 * u, R * (kind == 3 ? .40 : .24)), 2.0 * u);
    c = mix(c, lit(IVORY, vec3(0, 0, 1), 20.0, .05), cover(mark));
    float cut = 0.0;
    float steps = kind == 3 ? 6.0 : 10.0, span = kind == 3 ? 4.4 : 4.9, s = (a / span + .5) * steps, near = clamp(floor(s + .5), 0.0, steps);
    float away = abs(a - (near / steps - .5) * span) * r;
    cut = smoothstep(1.7 * u, .8 * u, away) * step(R * 1.12, r) * step(r, h.x * .99);
    float body = cover(d);
    vec3 ink = vec3(.012, .02, .017);
    float sh = shadow(length(drop - vec2(2.0, 5.0) * u) - R, 15.0 * u);
    put(mix(ink, c, body), max(body, cut * .9), sh); return;
  }
  if (kind == 5) {
    // A bat-handled switch in a hexagonal nut.
    vec2 q = abs(p); float hex = max(q.x * .866 + q.y * .5, q.y) - 17.0 * u;
    vec3 c = lit(METAL * .62, bevel(hex, 5.0 * u, .8), 18.0, .55);
    c = mix(c, vec3(.004), cover(length(p) - 9.5 * u));
    float t = value * 2.0 - 1.0; vec2 tip = vec2(0.0, -t * 23.0 * u);
    float along = clamp(dot(p, tip) / max(dot(tip, tip), 1.0), 0.0, 1.0), wide = mix(4.2, 8.6, along) * u;
    vec2 off = p - tip * along; float bat = length(off) - wide;
    vec3 n = normalize(vec3(off / wide * 1.1, sqrt(max(.05, 1.0 - dot(off, off) / (wide * wide)))));
    c = mix(c, lit(METAL, n, 34.0, 1.3) + vec3(.03), cover(bat));
    vec2 so = p - vec2(7.0, 12.0) * u; float sa = clamp(dot(so, tip) / max(dot(tip, tip), 1.0), 0.0, 1.0);
    float sd = min(length(so - tip * sa) - wide, max(abs(drop.x) * .866 + abs(drop.y) * .5, abs(drop.y)) - 17.0 * u);
    put(c, max(cover(hex), cover(bat)), shadow(sd, 9.0 * u)); return;
  }
  if (kind == 6) {
    // A jewel lamp, with a halo when it is lit.
    float r = length(p) / h.x; vec3 n = normalize(vec3(p / h.x * .9, sqrt(max(0.0, 1.0 - r * r * .8))));
    vec3 jewel = vec3(1.0, .30, .035), c = lit(jewel * .22, n, 50.0, .9) + jewel * value * (3.2 * smoothstep(1.1, .0, r) + .5) ;
    float rim = cover((r - 1.28) * h.x);
    c = mix(lit(METAL * .5, vec3(normalize(p + 1e-4) * .5, .85), 20.0, .5), c, cover((r - 1.0) * h.x));
    float halo = value * exp(-max(r - 1.0, 0.0) * .95) * .55 * smoothstep(5.0, 2.0, r);
    vec4 solid = vec4(finish(c) * rim, rim);
    color = vec4(solid.rgb + vec3(1.0, .42, .10) * halo * (1.0 - rim), solid.a + (1.0 - rim) * shadow((length(drop + vec2(3.0, 5.0) * u) / h.x - 1.28) * h.x, 4.0 * u)); return;
  }
  if (kind == 7) {
    // An illuminated key.
    float d = slab(p, h, 8.0 * u), cap = slab(p - vec2(0.0, -1.5 * u), h - 6.0 * u, 5.0 * u);
    vec3 paint = tone > .5 ? vec3(.62, .028, .016) : vec3(.70, .60, .40);
    vec3 c = lit(BAKELITE * 1.5, bevel(d, 5.0 * u, .7), 30.0, .4);
    float bulb = value * exp(-dot(p / h, p / h) * .9);
    vec3 top = lit(paint, bevel(cap, 9.0 * u, .7), 46.0, .30) + paint * vec3(1.0, .82, .6) * bulb * (tone > .5 ? 1.05 : .8);
    put(mix(c, top, cover(cap)), cover(d), shadow(slab(drop, h, 8.0 * u), 12.0 * u)); return;
  }
  if (kind == 8) {
    // A typed sheet under a bulldog clip.
    vec2 q = p; q.y += sin(q.x / h.x * 2.0) * .8 * u;
    float d = slab(q, h, 1.5 * u);
    float curl = smoothstep(.55, 1.0, (p.x / h.x + p.y / h.y) * .5);
    vec3 paint = vec3(.79, .70, .52) * (.95 + .05 * grain(p / u * vec2(.9, .12)) + .035 * (grain(p / u * 1.4) - .5));
    vec3 c = lit(paint, normalize(vec3(-curl * .3, -curl * .3 + .02, 1.0)), 12.0, .0);
    vec2 k = p + vec2(0.0, h.y - 5.0 * u); float jaw = slab(k, vec2(52.0, 15.0) * u, 4.0 * u);
    c *= 1.0 - .5 * smoothstep(9.0 * u, -3.0 * u, slab(k - vec2(3.0, 7.0) * u, vec2(52.0, 15.0) * u, 4.0 * u));
    float roll = clamp((k.y) / (15.0 * u), -1.0, 1.0);
    vec3 steel = lit(METAL * .7, normalize(vec3(0.0, roll * .8 - .1, 1.0)), 26.0, .8);
    c = mix(c, steel, cover(jaw));
    float lift = mix(12.0, 30.0, curl) * u;
    put(c, max(cover(d), cover(jaw)), shadow(slab(drop - vec2(curl * 6.0) * u, h, 3.0 * u), lift)); return;
  }
  if (kind == 9) {
    // The engraved name plate, held by four screws.
    float d = slab(p, h, 5.0 * u);
    vec3 c = lit(vec3(.017, .021, .021) * (.9 + .25 * grain(p / u * vec2(.05, 1.6))), bevel(d, 4.0 * u, .9), 60.0, .07);
    float line = abs(slab(p, h - 7.0 * u, 3.0 * u)) - .55 * u; c = mix(c, lit(IVORY * .75, vec3(0, 0, 1), 9.0, 0.0), cover(line) * .8);
    put(c, cover(d), shadow(slab(drop, h, 5.0 * u), 10.0 * u)); return;
  }
  // A slotted screw.
  float r = length(p), d = r - h.x; vec2 q = spin(p, tone * 6.28);
  vec3 c = lit(METAL * .5, normalize(vec3(p / h.x * .45, 1.0)), 18.0, .6);
  c = mix(c, vec3(.006), cover(abs(q.x) - 1.1 * u) * step(r, h.x * .86));
  put(c, cover(d), shadow(length(p - vec2(2.0, 3.0) * u) - h.x, 5.0 * u));
}`];

const BEAM = [`
in vec4 ends; in vec2 light; uniform float wide; out vec2 q; flat out float len; out float shine;
void main() {
  vec2 a = ends.xy, b = ends.zw, way = b - a; len = length(way); way = len > 1e-5 ? way / len : vec2(1, 0);
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1), side = vec2(-way.y, way.x);
  float x = mix(-wide, len + wide, c.x), y = (c.y * 2.0 - 1.0) * wide;
  q = vec2(x, y); shine = mix(light.x, light.y, clamp(x / max(len, 1e-5), 0.0, 1.0));
  gl_Position = vec4(a + way * x + side * y, 0.0, 1.0);
}`, `
in vec2 q; flat in float len; in float shine; uniform float wide; uniform vec2 rate; out vec4 color;
void main() {
  float d = length(vec2(q.x - clamp(q.x, 0.0, len), q.y)) / wide;
  color = vec4(rate * shine * exp(-d * d * 7.0), 0.0, 1.0);
}`];
const FULL = `out vec2 at; void main() { at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0; gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0); }`;
const FADE = [FULL, `uniform vec2 keep; out vec4 color; void main() { color = vec4(keep, 0.0, 1.0); }`];
const BLUR = [FULL, `in vec2 at; uniform sampler2D from; uniform vec2 way; out vec4 color;
void main() { vec4 c = vec4(0.0); float w = 0.0; for (int i = -9; i <= 9; i++) { float k = exp(-float(i * i) / 30.0); c += texture(from, at + way * float(i)) * k; w += k; } color = c / w; }`];

function program(gl, [vertex, fragment]) {
  const p = gl.createProgram(), places = new Map();
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, "#version 300 es\nprecision highp float;\n" + code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return { p, u: (n) => { if (!places.has(n)) places.set(n, gl.getUniformLocation(p, n)); return places.get(n); }, a: (n) => gl.getAttribLocation(p, n) };
}
function floats(blood, count) {
  const ptr = blood.blood_alloc(count * 4, 16) >>> 0;
  if (!ptr) throw new Error("Blood is out of memory");
  const read = (n = count) => new Float32Array(blood.memory.buffer, ptr, n);
  read().fill(0);
  return { ptr, count, read };
}

// Relays, transformer hum and a tone from the drive, all made in the browser.
function speaker() {
  const audio = new AudioContext(), out = audio.createGain(), hum = audio.createOscillator(), whine = audio.createOscillator(), low = audio.createBiquadFilter(), soft = audio.createGain();
  hum.type = "sawtooth"; hum.frequency.value = 60; low.type = "lowpass"; low.frequency.value = 190; soft.gain.value = .008; out.gain.value = 0;
  hum.connect(low).connect(out); whine.connect(soft).connect(out); out.connect(audio.destination); hum.start(); whine.start();
  return {
    set(on, load) { audio.resume(); out.gain.setTargetAtTime(on ? .16 : 0, audio.currentTime, .25); whine.frequency.setTargetAtTime(320 + load * 900, audio.currentTime, .1); },
    click() {
      const n = audio.createBuffer(1, 1400, audio.sampleRate), d = n.getChannelData(0), s = audio.createBufferSource(), g = audio.createGain();
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 130) + Math.sin(i * .05) * Math.exp(-i / 380) * .7;
      s.buffer = n; g.gain.value = .3; s.connect(g).connect(audio.destination); s.start();
    },
  };
}

async function start() {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("WebGL 2 is not available");
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("This device cannot draw to float textures");
  const { instance } = await WebAssembly.instantiateStreaming(fetch(new URL("./console.wasm", import.meta.url)));
  const blood = instance.exports;
  blood.__wasm_call_ctors?.();
  const state = floats(blood, 16), strokes = floats(blood, 1600 * 6);
  const part = program(gl, PART), beam = program(gl, BEAM), fade = program(gl, FADE), blur = program(gl, BLUR);

  const strokeBuffer = gl.createBuffer(), traces = gl.createVertexArray(), empty = gl.createVertexArray();
  gl.bindVertexArray(traces);
  gl.bindBuffer(gl.ARRAY_BUFFER, strokeBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, 1600 * 24, gl.DYNAMIC_DRAW);
  for (const [name, size, from] of [["ends", 4, 0], ["light", 2, 16]]) {
    gl.enableVertexAttribArray(beam.a(name));
    gl.vertexAttribPointer(beam.a(name), size, gl.FLOAT, false, 24, from);
    gl.vertexAttribDivisor(beam.a(name), 1);
  }
  const target = (size) => {
    const t = { size, tex: gl.createTexture(), fbo: gl.createFramebuffer() };
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, size, size, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return t;
  };
  const screen = target(1024), small = target(160), haze = target(160);

  const KINDS = { tube: 1, meter: 2, selector: 3, drive: 4, toggle: 5, lamp: 6, key: 7, paper: 8, plate: 9 };
  const REACH = { tube: .4, meter: 40, selector: 26, drive: 26, toggle: 26, lamp: 40, key: 26, paper: 50, plate: 30 };
  let parts = [], ratio = 1, page = [1, 1], scope = [0, 0, 1], seams = [-99, -99];
  // Measures the page's controls so that the hardware sits exactly behind them.
  function measure() {
    root.classList.add("live");
    // The feed animation moves only the typing, never the sheet.
    const w = desk.clientWidth, h = desk.clientHeight, home = desk.getBoundingClientRect();
    ratio = Math.min(devicePixelRatio, 2, 4096 / h);
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    page = [canvas.width, canvas.height];
    const spot = (el) => { const b = el.getBoundingClientRect(); return [(b.left - home.left + b.width / 2) * ratio, (b.top - home.top + b.height / 2) * ratio, b.width / 2 * ratio, b.height / 2 * ratio]; };
    parts = [...document.querySelectorAll("[data-part]")].map((el) => {
      const kind = el.dataset.part, box = spot(el);
      return { el, kind: KINDS[kind], box, margin: kind === "tube" ? box[2] * REACH.tube : REACH[kind] * ratio, tone: Number(el.dataset.tone ?? 0) };
    });
    scope = spot(tube).slice(0, 3);
    // The console's three sections meet halfway between the page's columns.
    const middle = tube.parentElement.getBoundingClientRect(), side = document.querySelector(".left").getBoundingClientRect();
    const half = (middle.left - side.right) / 2;
    seams = w > 1080 ? [middle.left - home.left - half, middle.right - home.left + half] : [-99, -99];
    const screw = (x, y, i) => parts.push({ kind: 10, box: [x, y, 7 * ratio, 7 * ratio], margin: 12 * ratio, tone: (i * .377) % 1 });
    const inset = 15 * ratio;
    [[inset, inset], [page[0] - inset, inset], [inset, page[1] - inset], [page[0] - inset, page[1] - inset]].forEach(([x, y], i) => screw(x, y, i + 1));
    if (w > 1080) for (const x of seams) for (const lean of [-15, 15]) for (const y of [inset, page[1] - inset]) screw((x + lean) * ratio, y, x + lean + y);
  }

  const switches = new Map([[power, 0], [tour, 0], [sound, 0]]);
  let time = 4, awake = 0, before = 0, queued = 0, told = 0, count = 0, sat = 0, noise = null, lost = false;
  const trace = document.getElementById("trace");

  function render(dt) {
    const on = isOn(power) && awake > .9, load = drive.value / 100;
    blood.console_step(state.ptr, state.count, dt, time, on, switched ? 1 : 0, Number(memos[channel].dataset.reading), load, channel / (memos.length - 1));
    switched = false;
    const s = state.read().slice();
    count = blood.console_draw(strokes.ptr, strokes.count, channel, time, load, s[4], s[7]) >>> 0;

    // The beam deposits light, and the phosphor lets go of it: blue at once, amber slowly.
    const calm = still.matches, quick = calm ? 0 : Math.exp(-dt * 26), slow = calm ? 0 : Math.exp(-dt * 2.3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, screen.fbo);
    gl.viewport(0, 0, screen.size, screen.size);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    gl.useProgram(fade.p); gl.uniform2f(fade.u("keep"), quick, slow);
    gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(beam.p); gl.uniform1f(beam.u("wide"), .0125); gl.uniform2f(beam.u("rate"), 1 - quick, (1 - slow) * 1.3);
    gl.bindVertexArray(traces); gl.bindBuffer(gl.ARRAY_BUFFER, strokeBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, strokes.read(count * 6));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(empty);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(blur.p); gl.uniform1i(blur.u("from"), 0);
    for (const [to, from, x, y] of [[small, screen, 1 / 160, 0], [haze, small, 0, 1 / 160]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo); gl.viewport(0, 0, to.size, to.size);
      gl.bindTexture(gl.TEXTURE_2D, from.tex); gl.uniform2f(blur.u("way"), x, y); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, page[0], page[1]);
    gl.useProgram(part.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, screen.tex); gl.uniform1i(part.u("beam"), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, haze.tex); gl.uniform1i(part.u("haze"), 1);
    gl.uniform2f(part.u("page"), ...page); gl.uniform3f(part.u("scope"), ...scope); gl.uniform2f(part.u("seams"), ...seams); gl.uniform1f(part.u("unit"), ratio);
    // The lamp stutters on before the tube warms up.
    const lamp = awake > 1.3 ? 1 : awake > .25 ? (Math.sin(awake * 41) > .1 ? .75 : .12) : .02;
    gl.uniform1f(part.u("room"), lamp * (.7 + .3 * (isOn(power) ? 1 : 0))); gl.uniform1f(part.u("glow"), s[10]); gl.uniform1f(part.u("time"), time);
    const draw = (kind, box, margin, value, tone) => {
      gl.uniform1i(part.u("kind"), kind); gl.uniform4f(part.u("box"), ...box); gl.uniform1f(part.u("margin"), margin);
      gl.uniform1f(part.u("value"), value); gl.uniform1f(part.u("tone"), tone); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    draw(0, [page[0] / 2, page[1] / 2, page[0] / 2, page[1] / 2], 0, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let lampAt = 0;
    for (const p of parts) {
      let value = 0;
      if (p.kind === 2) value = s[0];
      else if (p.kind === 3) value = s[8];
      else if (p.kind === 4) value = load;
      else if (p.kind === 5) { const goal = isOn(p.el) ? 1 : 0, now = switches.get(p.el); value = now + (goal - now) * (calm ? 1 : 1 - Math.exp(-dt * 30)); switches.set(p.el, value); }
      else if (p.kind === 6) value = lampAt++ === channel ? s[6] : 0;
      else if (p.kind === 7) value = s[6];
      draw(p.kind, p.box, p.margin, value, p.tone);
    }
    gl.disable(gl.BLEND);
  }

  function frame(now) {
    queued = 0;
    const dt = Math.min(.05, Math.max(.001, (now - before) / 1000));
    before = now; time += dt; awake += dt;
    if (isOn(tour) && (sat += dt) > 8) { sat = 0; choose(channel + 1, "tour"); }
    render(dt);
    if ((told += dt) > .5) {
      trace.textContent = !isOn(power) ? "The machine is off." : count ? `Blood steers the beam through ${count} strokes a frame` : "Warming up";
      told = 0;
    }
    wake();
  }
  function wake() {
    if (lost) return;
    if (still.matches) { awake = 9; for (let i = 0; i < 60; i++) blood.console_step(state.ptr, state.count, .1, 0, isOn(power), 0, Number(memos[channel].dataset.reading), drive.value / 100, channel / 6); switched = false; time = 9.3; render(1); trace.textContent = isOn(power) ? `Blood steered the beam through ${count} strokes` : "The machine is off."; return; }
    if (!queued && !document.hidden) queued = requestAnimationFrame((t) => { if (t - before > 250) before = t - 16; frame(t); });
  }

  const hear = () => { if (isOn(sound)) { noise ??= speaker(); } noise?.set(isOn(sound) && isOn(power), drive.value / 100); };
  changed = () => { sat = 0; if (!lost) measure(); if (isOn(sound)) noise?.click(); wake(); };
  for (const b of switches.keys()) b.addEventListener("click", () => { b.setAttribute("aria-checked", !isOn(b)); hear(); if (isOn(sound)) noise?.click(); wake(); });
  drive.addEventListener("input", () => { hear(); wake(); });
  // Drag the knob up or right to turn it. Arrow keys work through the slider itself.
  let grip = null;
  drive.addEventListener("pointerdown", (e) => { e.preventDefault(); drive.focus({ focusVisible: false }); drive.setPointerCapture(e.pointerId); grip = [e.clientX - e.clientY, Number(drive.value)]; });
  drive.addEventListener("pointermove", (e) => { if (grip) { drive.value = grip[1] + (e.clientX - e.clientY - grip[0]) * .6; drive.dispatchEvent(new Event("input")); } });
  for (const end of ["pointerup", "pointercancel"]) drive.addEventListener(end, () => { grip = null; });
  canvas.addEventListener("webglcontextlost", () => { lost = true; root.classList.remove("live"); });
  new ResizeObserver(() => { if (!lost) { measure(); wake(); } }).observe(desk);
  document.addEventListener("visibilitychange", wake);
  still.addEventListener("change", wake);
  await document.fonts.ready;
  measure();
  wake();
}

// Without WebGL, the project list and its typed notes still work.
start().catch((error) => { root.classList.remove("live"); console.error("Could not start the console:", error); });
