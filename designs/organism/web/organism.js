// Draws the organism. Blood (organism.wasm) shapes the moose and moves every
// particle into it, and into each project as the page scrolls. This file loads it,
// reads the pointer and the scroll, and lights the result with WebGL.
const root = document.documentElement;
const canvas = document.getElementById("stage");
const stops = [...document.querySelectorAll(".stop")];
const notes = stops.map((stop) => [...stop.querySelectorAll(".notes li")]);
const marks = [...document.querySelectorAll("#pulse a")];
const leads = [...document.querySelectorAll("#leads path")];
const still = matchMedia("(prefers-reduced-motion: reduce)");
const stacked = matchMedia("(max-width: 1099px), (max-aspect-ratio: 1/1)");
const FORMED = 5.4, TITLE = 3.7;

// Benchmark settings (docs/BENCHMARKING.md), read from the address. Without them
// the page behaves as it always does. ?particles=N starts with N particles (1,000
// to 80,000); ?resolution=R draws at R times the screen's pixels (0.25 to 1);
// ?adaptive=off keeps both fixed, however slow the frames; ?bench records every
// frame's timings in window.organismBench, including GPU time where the browser
// offers EXT_disjoint_timer_query_webgl2.
const asked = new URLSearchParams(location.search);
const setting = (name, lo, hi) => {
  const v = Number(asked.get(name));
  return asked.has(name) && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
};
const PARTICLES = setting("particles", 1000, 80000), RESOLUTION = setting("resolution", .25, 1);
const ADAPTIVE = asked.get("adaptive") !== "off", BENCH = asked.has("bench");

const POINTS = [`
in vec4 draw; in vec2 form; in vec4 facing; in float kind;
uniform mat4 view; uniform vec3 eye; uniform vec4 focus; uniform float yaw, high, flip, seen, beat, mirror;
out vec3 light; out float soft;
void main() {
  vec3 p = draw.xyz;
  // The head's normals turn with it.
  float a = yaw * facing.w, s = sin(a), c = cos(a);
  vec3 n = vec3(facing.x * c + facing.z * s, facing.y, facing.z * c - facing.x * s);
  p.y *= flip; n.y *= flip;
  vec3 to = eye - p; float far = length(to); to /= far;
  float turn = dot(n, to), rim = pow(1.0 - abs(turn), 2.6);
  float front = smoothstep(-.12, .3, turn);
  float key = max(0.0, dot(n, normalize(vec3(.25, .8, -.75))));
  float back = max(0.0, dot(n, normalize(vec3(-.7, .35, .8))));
  vec3 ivory = vec3(1.0, .82, .64), blood = vec3(1.0, .055, .045), c1;
  float size = .0062;
  if (kind < .5) c1 = ivory * front * (.05 + key * .62 + rim * .75) + blood * (back * rim * 1.1 * (.4 + front) + .012);
  else if (kind < 1.5) { c1 = blood * 1.5; size = .0085; }
  else if (kind < 2.5) c1 = ivory * (.13 + .5 * abs(dot(n, normalize(vec3(.2, .9, -.4))))) + blood * back * .22;
  else if (kind < 3.5) { c1 = ivory * 2.2 * front; size = .005; }
  else { c1 = mix(ivory, blood, .35) * .5; size = .0075; }
  // Away from the moose, a particle glows by itself.
  c1 = mix(c1, mix(ivory, blood * 1.25, form.x) * .5, form.y);
  // The moose itself burns a fifth lower than the forms, so its face never blows out.
  c1 *= mix(.8, 1.0, form.y);
  size = mix(size, .0066, form.y);
  // Out-of-focus particles spread into larger, fainter discs.
  float blur = abs(far - focus.w) * .0052 + (kind > 3.5 ? .004 : 0.0);
  float px = size * high / far * 1.55, wide = px + blur * high / far;
  soft = clamp(blur * high / far / wide, 0.0, 1.0);
  float near = exp(-dot(draw.xyz - focus.xyz, draw.xyz - focus.xyz) * 14.0) * seen;
  light = c1 * draw.w * (px * px) / (wide * wide) * (1.0 + near * 2.2) + blood * near * .12 * draw.w;
  if (flip < 0.0) light *= .22 * exp(p.y * 1.5) * mirror;
  gl_Position = view * vec4(p, 1.0);
  gl_PointSize = clamp(wide, 1.4, 90.0);
  light *= min(1.0, wide / 1.4);
}`, `
in vec3 light; in float soft; out vec4 color;
void main() {
  float r = length(gl_PointCoord - .5) * 2.0;
  float dot = mix(exp(-r * r * 4.0), .55 * smoothstep(1.0, .8, r), soft);
  color = vec4(light * dot * step(r, 1.0), 1.0);
}`];

// The ground the moose stands on: a plane to the horizon, dark earth that fades
// into the night, lit a little under the moose.
const GROUND_LIGHT = `
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// How much light pools on the ground around the moose.
float pool(vec2 xz) { vec2 d = xz - vec2(.2, 0.0); return exp(-dot(d, d) * .1); }`;
const GROUND = [`
uniform mat4 view; uniform vec3 eye; out vec3 world;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  world = vec3(eye.x + c.x * 55.0, 0.0, eye.z + c.y * 55.0);
  gl_Position = view * vec4(world, 1.0);
}`, `
in vec3 world; uniform vec3 eye; uniform vec2 ahead; uniform float show, shore; out vec4 color;
${GROUND_LIGHT}
void main() {
  // Past the shore is the lake, which the backdrop draws.
  float along = dot(world.xz - vec2(.35, 0.0), ahead);
  if (along > shore) discard;
  float far = length(world - eye), fog = exp(-far * .12), lit = pool(world.xz);
  vec3 c = vec3(.006, .014, .006) * (.7 + 2.2 * lit) + vec3(.02, .004, .003) * lit;
  // A pale stone edge along the water.
  c = mix(c, vec3(.016, .015, .014) * (.8 + .4 * dice(floor(world.xz * 9.0))), smoothstep(shore - .45, shore - .3, along));
  c += (dice(world.xz * 37.0) - .5) * .004;
  color = vec4(max(c, 0.0) * fog * show, 1.0);
}`];
// Grass: thin blades on a jittered grid around the moose, swaying in the wind and
// fading out toward the edge, so the bare ground carries on to the horizon. The
// depth buffer lets blades in front of the moose hide its hooves.
const GRASS = [`
uniform mat4 view; uniform vec3 eye; uniform vec2 ahead; uniform float clock, show, grid, across, shore;
out vec3 tint;
${GROUND_LIGHT}
void main() {
  float i = float(gl_InstanceID);
  vec2 cell = vec2(mod(i, grid), floor(i / grid)), r = vec2(dice(cell), dice(cell + 17.3));
  vec2 base = (cell + r) / grid * 2.0 * across - across;
  float h = (.07 + .17 * dice(cell + 3.1)) * smoothstep(across, across * .5, length(base)) * step(dot(base - vec2(.35, 0.0), ahead), shore - .5);
  float far = length(vec3(base.x, 0.0, base.y) - eye);
  if (h < .012) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); tint = vec3(0.0); return; }
  float a = dice(cell + 7.7) * 6.2832;
  vec2 wide = vec2(cos(a), sin(a)) * (.014 + .01 * dice(cell + 9.2));
  vec2 lean = vec2(sin(clock * 1.3 + base.x * .7 + base.y * .4), cos(clock * 1.1 + base.y * .6)) * .03 + (r - .5) * .07;
  vec3 p = vec3(base.x, 0.0, base.y);
  float up = gl_VertexID == 2 ? 1.0 : 0.0;
  if (gl_VertexID == 0) p.xz -= wide; else if (gl_VertexID == 1) p.xz += wide; else { p.y = h; p.xz += lean * h * 5.0; }
  gl_Position = view * vec4(p, 1.0);
  float lit = pool(base);
  vec3 c = mix(vec3(.008, .02, .007), vec3(.045, .11, .03), up) * (.55 + 1.6 * lit);
  tint = c * exp(-far * .12) * show;
}`, `
in vec3 tint; out vec4 color;
void main() { color = vec4(tint, 1.0); }`];

const FULL = `out vec2 at; void main() { at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0; gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0); }`;
const SHRINK = [FULL, `
in vec2 at; uniform sampler2D from; uniform vec2 px; out vec4 color;
void main() {
  vec3 c = texture(from, at).rgb * 4.0;
  for (int i = 0; i < 4; i++) c += texture(from, at + px * (vec2(i & 1, i >> 1) * 2.0 - 1.0)).rgb;
  color = vec4(min(c / 8.0, vec3(40.0)), 1.0);
}`];
const GROW = [FULL, `
in vec2 at; uniform sampler2D from; uniform vec2 px; out vec4 color;
void main() {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 d = vec2(i & 1, i >> 1) * 2.0 - 1.0;
    c += texture(from, at + px * d).rgb * 2.0 + texture(from, at + px * vec2(d.x + d.y, d.y - d.x)).rgb;
  }
  color = vec4(c / 12.0, 1.0);
}`];
const FINISH = [FULL, `
in vec2 at; uniform sampler2D from, bloom; uniform float time, beat, awake; uniform vec2 heart; uniform float shape; out vec4 color;
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 d = at - .5;
  // The lens splits color slightly toward its edges.
  vec2 off = d * dot(d, d) * .009;
  vec3 c = vec3(texture(from, at + off).r, texture(from, at).g, texture(from, at - off).b);
  c += texture(bloom, at).rgb * .27;
  vec2 h = (at - heart) * vec2(shape, 1.0);
  float r = length(h);
  c += vec3(.035, .006, .005) * exp(-r * 2.1) * awake * (.75 + .5 * beat);
  c *= 1.0 - .55 * smoothstep(.35, .95, length(d));
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)) + vec3(.016, .009, .012) * (1.0 - c);
  c += (dice(gl_FragCoord.xy + fract(time) * 71.0) - .5) * .032;
  color = vec4(c, 1.0);
}`];

// The Chicago skyline from the east: from the lakefront, looking west across the
// water. SKYLINE draws it once, at load, into a texture: x is the bearing, SPAN
// radians either side of straight ahead (south on the left, north on the right);
// y is the angle above the horizon, up to TALL radians. Heights are in Willis
// Tower roofs (HS radians). BACKDROP then places it beyond the lake every frame,
// with the sky above and the lake's reflection below.
const CITY = `
const float SPAN = .85, TALL = .23, HS = .15;
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;
const SKYLINE = [FULL, `
in vec2 at; out vec4 color;
${CITY}
float box(float az, float hu, float x, float hw, float h) { return step(abs(az - x), hw) * step(hu, h); }
// A face of lit windows: a grid of panes, some on, most warm, a few cool.
vec3 windows(float az, float hu, float x, float id, float lit) {
  vec2 g = vec2((az - x) / .0024, hu / .0125), f = fract(g), cell = floor(g);
  float pane = step(.2, f.x) * step(f.x, .75) * step(.22, f.y) * step(f.y, .78);
  float on = step(1.0 - lit, dice(cell + id * 13.1));
  vec3 tone = mix(vec3(1.0, .74, .42), vec3(.82, .88, 1.0), step(.78, dice(cell + id * 7.3)));
  return tone * pane * on * (.3 + .7 * dice(cell + id * 3.7));
}
vec4 c;
float az, hu;
void tower(float inside, float x, float id, vec3 body, float lit, float bright) {
  if (inside > 0.0) c = vec4(body + windows(az, hu, x, id, lit) * bright, 1.0);
}
void mast(float inside) { if (inside > 0.0) c = vec4(.006, .006, .008, 1.0); }
void main() {
  az = (at.x - .5) * 2.0 * SPAN;
  hu = at.y * TALL / HS;
  c = vec4(0.0);
  // The city behind the landmarks: hazy, tallest in the Loop.
  for (int i = 0; i < 110; i++) {
    float f = float(i), x = -SPAN + (f + dice(vec2(f, 1.0))) * (2.0 * SPAN / 110.0);
    float h = (.08 + .3 * dice(vec2(f, 3.0))) * (.45 + .75 * exp(-pow((x + .08) / .32, 2.0)));
    tower(box(az, hu, x, .003 + .006 * dice(vec2(f, 2.0)), h), x, f, vec3(.011, .011, .015), .28, .08);
  }
  // Nearer towers in the Loop and Streeterville.
  for (int i = 0; i < 36; i++) {
    float f = float(i) + 200.0, x = -.6 + (float(i) + dice(vec2(f, 1.0))) * (1.2 / 36.0);
    float h = (.22 + .32 * dice(vec2(f, 3.0))) * (.6 + .5 * exp(-pow((x + .05) / .3, 2.0)));
    tower(box(az, hu, x, .005 + .007 * dice(vec2(f, 2.0)), h), x, f, vec3(.006, .007, .010), .4, .12);
  }
  vec3 dark = vec3(.005, .005, .008);
  // The landmarks, south to north.
  tower(box(az, hu, -.60, .010, .52), -.60, 301.0, dark, .45, .14);                        // One Museum Park
  tower(box(az, hu, -.53, .009, .42), -.53, 302.0, dark, .4, .14);
  float x = -.30, hw = .019;                                                               // Willis Tower
  tower(max(box(az, hu, x, hw, .56), max(box(az, hu, x + .004, hw * .7, .74), box(az, hu, x - .003, hw * .45, 1.0))), x, 303.0, vec3(.004, .004, .006), .35, .14);
  mast(max(box(az, hu, x - .006, .0008, 1.22), box(az, hu, x + .005, .0008, 1.18)));
  tower(box(az, hu, -.22, .011, .66), -.22, 304.0, dark, .45, .14);                         // 311 South Wacker
  if (box(az, hu, -.22, .008, .70) > 0.0 && hu > .62) c = vec4(.12, .12, .13, 1.0);
  tower(box(az, hu, -.12, .015, .79), -.12, 305.0, vec3(.016, .016, .018), .45, .14);       // Aon Center
  x = -.045; hw = .010;                                                                    // Two Prudential
  tower(max(box(az, hu, x, hw, .57), step(abs(az - x), hw * max(0.0, 1.0 - (hu - .57) / .13)) * step(.57, hu)), x, 306.0, dark, .45, .14);
  mast(box(az, hu, x, .0007, .76));
  tower(box(az, hu, .005, .011, .50), .005, 307.0, dark, .45, .14);                         // Blue Cross
  x = .07; hw = .012;                                                                      // St. Regis
  tower(max(box(az, hu, x, hw * .92, .30), max(box(az, hu, x + .0015, hw, .58), box(az, hu, x - .001, hw * .88, .83))), x, 308.0, vec3(.007, .008, .011), .4, .14);
  x = .17; hw = .013;                                                                      // Trump Tower
  tower(max(box(az, hu, x, hw, .40), max(box(az, hu, x + .002, hw * .8, .60), box(az, hu, x + .003, hw * .58, .78))), x, 309.0, vec3(.007, .008, .010), .4, .14);
  mast(box(az, hu, x + .003, .0007, .96));
  tower(box(az, hu, .25, .010, .45), .25, 310.0, dark, .45, .14);
  tower(box(az, hu, .31, .010, .52), .31, 311.0, dark, .45, .14);
  x = .42;                                                                                 // John Hancock Center
  tower(step(abs(az - x), mix(.016, .010, min(1.0, hu / .78))) * step(hu, .78), x, 312.0, vec3(.003, .003, .005), .35, .13);
  mast(max(box(az, hu, x - .004, .0007, 1.0), box(az, hu, x + .004, .0007, .97)));
  tower(box(az, hu, .50, .010, .55), .50, 313.0, dark, .45, .14);
  tower(box(az, hu, .56, .009, .48), .56, 314.0, dark, .4, .14);
  // The lakefront: a line of trees, with Lake Shore Drive's lamps.
  float trees = .028 + .012 * dice(vec2(floor(az * 900.0), 4.0));
  if (hu < trees) {
    c = vec4(.002, .003, .003, 1.0);
    if (abs(fract(az / .0045) - .5) < .12 && abs(hu - .017) < .003) c.rgb += vec3(1.0, .55, .2) * .07;
  }
  // Stored at four times its light, so dark values survive 8-bit color.
  color = vec4(c.rgb * 4.0, c.a);
}`];
const BACKDROP = [FULL, `
in vec2 at; uniform sampler2D skyline; uniform mat4 unview; uniform vec3 eye; uniform vec2 ahead; uniform float show, clock; out vec4 color;
${CITY}
vec4 city(float az, float el) {
  vec2 uv = vec2(az / (2.0 * SPAN) + .5, el / TALL);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  vec4 t = texture(skyline, uv);
  return vec4(t.rgb * .25, t.a);
}
// A night sky, with the city's amber glow along the horizon.
vec3 sky(float el) { return vec3(.0032, .0026, .004) + vec3(.02, .009, .005) * exp(-max(el, 0.0) * 14.0); }
// The red beacons on the masts, blinking out of step.
vec3 beacons(float az, float el) {
  vec3 b[5] = vec3[5](vec3(-.306, 1.22, 0.0), vec3(-.295, 1.18, .5), vec3(.173, .96, .25), vec3(.416, 1.0, .7), vec3(.424, .97, .1));
  vec3 c = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    vec2 d = vec2(az - b[i].x, el - b[i].y * HS);
    c += vec3(1.0, .07, .04) * exp(-dot(d, d) / .0000016) * step(.45, fract(clock * .5 + b[i].z)) * .9;
  }
  return c;
}
// A light seen from far away: a soft dot, size radians across.
float glint(vec2 d, float size) { return exp(-dot(d, d) / (size * size)); }
// Now and then a plane crosses the sky on a smooth, gently descending arc, as on
// the approach to O'Hare: red and green wingtip lights, a red beacon beneath, and
// a white strobe. Two flight paths, each with its own rhythm; each pass varies in
// direction and height.
vec3 planes(float az, float el) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float f = float(i), every = 26.0 + f * 11.0, t = clock + f * 13.0;
    float pass = floor(t / every), u = (t - pass * every) / 18.0;
    if (u > 1.0 || clock <= 0.0) continue;
    float r = dice(vec2(pass, f + 5.0)), dir = dice(vec2(pass, f + 9.0)) < .5 ? 1.0 : -1.0;
    float x = dir * mix(-1.1, 1.1, u);
    float y = mix(.27, .2, u) + .03 * r + .012 * sin(u * 3.1416) - f * .025;
    vec2 d = vec2(az - x, el - y);
    // The wingtips sit either side of the fuselage; red to port, green to starboard.
    c += vec3(1.0, .08, .05) * glint(d - vec2(-.0045 * dir, .0005), .0012) * .7;
    c += vec3(.15, 1.0, .35) * glint(d - vec2(.0045 * dir, .0005), .0012) * .7;
    c += vec3(1.0, .12, .06) * glint(d - vec2(0.0, -.001), .0013) * step(.5, fract(clock * .9 + f * .3)) * .8;
    c += vec3(1.0) * glint(d, .0016) * step(.93, fract(clock * .75 + f * .5)) * 2.2;
  }
  return c;
}
void main() {
  vec4 w = unview * vec4(at * 2.0 - 1.0, 1.0, 1.0);
  vec3 ray = normalize(w.xyz / w.w - eye);
  vec2 right = vec2(-ahead.y, ahead.x);
  float az = atan(dot(ray.xz, right), dot(ray.xz, ahead)), el = asin(clamp(ray.y, -1.0, 1.0));
  vec3 c;
  if (el >= 0.0) {
    vec4 b = city(az, el);
    c = mix(sky(el), b.rgb, b.a) + beacons(az, el) + planes(az, el) * (1.0 - b.a);
  } else {
    // The lake: dark water that mirrors the city, broken up by ripples.
    float t = eye.y / max(-ray.y, 1e-4), d = -el;
    vec2 hit = eye.xz + ray.xz * t;
    float wave = sin(hit.x * 2.1 + clock * .9) * .5 + sin(hit.y * 2.9 - clock * .7) * .3 + (dice(floor(hit * 5.0)) - .5) * .6;
    vec3 r = vec3(0.0);
    for (int k = 0; k < 4; k++) {
      vec4 b = city(az + wave * .0022, d * (1.0 + .3 * float(k)) + wave * .0015);
      r += b.rgb * b.a;
    }
    float fresnel = .2 + .8 * pow(1.0 - min(1.0, d * 5.0), 4.0);
    c = vec3(.0008, .0014, .003) + (sky(0.0) * .2 + r * .4) * fresnel;
  }
  color = vec4(c * show, 1.0);
}`];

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
  const u = (name) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(p, name)); return places.get(name); };
  return { p, u, a: (name) => gl.getAttribLocation(p, name) };
}

// A block of Blood's memory that holds 32-bit floats.
function floats(blood, count) {
  const ptr = blood.blood_alloc(count * 4, 16) >>> 0;
  if (!ptr) throw new Error("Blood is out of memory");
  return { ptr, count, read: (n = count, from = 0) => new Float32Array(blood.memory.buffer, ptr + from * 4, n) };
}

// The inverse of a 4×4 matrix (column-major, as WebGL takes it).
function invert(m) {
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  const k = det ? 1 / det : 0;
  return new Float32Array([
    (a11 * b11 - a12 * b10 + a13 * b09) * k, (a02 * b10 - a01 * b11 - a03 * b09) * k, (a31 * b05 - a32 * b04 + a33 * b03) * k, (a22 * b04 - a21 * b05 - a23 * b03) * k,
    (a12 * b08 - a10 * b11 - a13 * b07) * k, (a00 * b11 - a02 * b08 + a03 * b07) * k, (a32 * b02 - a30 * b05 - a33 * b01) * k, (a20 * b05 - a22 * b02 + a23 * b01) * k,
    (a10 * b10 - a11 * b08 + a13 * b06) * k, (a01 * b08 - a00 * b10 - a03 * b06) * k, (a30 * b04 - a31 * b02 + a33 * b00) * k, (a21 * b02 - a20 * b04 - a23 * b00) * k,
    (a11 * b07 - a10 * b09 - a12 * b06) * k, (a00 * b09 - a01 * b07 + a02 * b06) * k, (a31 * b01 - a30 * b03 - a32 * b00) * k, (a20 * b03 - a21 * b01 + a22 * b00) * k,
  ]);
}

async function start() {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("WebGL 2 is not available");
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("This device cannot draw to float textures");
  const { instance } = await WebAssembly.instantiateStreaming(fetch(new URL("./organism.wasm", import.meta.url)));
  const blood = instance.exports;
  blood.__wasm_call_ctors?.();

  const most = PARTICLES ? Math.round(PARTICLES) : stacked.matches ? 36000 : 80000;
  const body = floats(blood, most * 8), motion = floats(blood, most * 6), seeds = floats(blood, most * 6), drawn = floats(blood, most * 6), scene = floats(blood, 41), level = floats(blood, 41);

  const points = program(gl, POINTS), shrink = program(gl, SHRINK), grow = program(gl, GROW), finish = program(gl, FINISH);
  const ground = program(gl, GROUND), grass = program(gl, GRASS), backdrop = program(gl, BACKDROP);
  // The skyline, drawn once into a texture (with mipmaps, so its windows don't
  // shimmer when the page is small).
  const skyline = gl.createTexture();
  {
    const W = 2048, H = 512, fbo = gl.createFramebuffer(), bake = program(gl, SKYLINE);
    gl.bindTexture(gl.TEXTURE_2D, skyline);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, skyline, 0);
    gl.viewport(0, 0, W, H);
    gl.useProgram(bake.p);
    gl.bindVertexArray(gl.createVertexArray());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  // Where the shore is: this far past the moose, away from the camera.
  const SHORE = 3.0;
  // Blades of grass per side of the grid: fewer on phones.
  const BLADES = stacked.matches ? 70 : 100;
  const bodyBuffer = gl.createBuffer(), drawBuffer = gl.createBuffer(), cloud = gl.createVertexArray(), empty = gl.createVertexArray();
  gl.bindVertexArray(cloud);
  const attribute = (name, size, stride, offset) => {
    const where = points.a(name);
    gl.enableVertexAttribArray(where);
    gl.vertexAttribPointer(where, size, gl.FLOAT, false, stride * 4, offset * 4);
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, drawBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, most * 24, gl.DYNAMIC_DRAW);
  attribute("draw", 4, 6, 0);
  attribute("form", 2, 6, 4);
  gl.bindBuffer(gl.ARRAY_BUFFER, bodyBuffer);
  attribute("facing", 4, 8, 3);
  attribute("kind", 1, 8, 7);

  // Grow the moose a few milliseconds at a time so that the page stays responsive.
  for (let done = 0; done < most;) {
    const until = performance.now() + 24;
    while (done < most && performance.now() < until) {
      const next = Math.min(most, done + 1000);
      if (!blood.organism_grow(body.ptr, body.count, seeds.ptr, seeds.count, done, next)) throw new Error("Blood could not grow the moose");
      done = next;
    }
    await new Promise((r) => setTimeout(r));
  }
  gl.bufferData(gl.ARRAY_BUFFER, body.read(), gl.STATIC_DRAW);

  const LEVELS = 6;
  let targets = [], wide = 0, high = 0, quality = RESOLUTION ?? 1;
  function resize() {
    const ratio = Math.min(devicePixelRatio, 2) * quality;
    const w = Math.max(2, Math.round(canvas.clientWidth * ratio)), h = Math.max(2, Math.round(canvas.clientHeight * ratio));
    if (w === wide && h === high) return;
    wide = canvas.width = w; high = canvas.height = h;
    for (const t of targets) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); if (t.depth) gl.deleteRenderbuffer(t.depth); }
    targets = Array.from({ length: LEVELS + 1 }, (_, i) => {
      const t = { w: Math.max(1, w >> i), h: Math.max(1, h >> i), tex: gl.createTexture(), fbo: gl.createFramebuffer() };
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, t.w, t.h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
      // The full-size target keeps depth, so the grass can stand in front of the moose.
      if (i === 0) {
        t.depth = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, t.depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, t.w, t.h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.depth);
      }
      return t;
    });
  }

  let time = 0, before = 0, queued = 0, count = most, shock = -1, aimX = -.25, aimY = 0, lookX = -.25, lookY = 0, focus = -1, seen = 0, lit = 0;
  let blooded = 0, frames = 0, spent = 0, slow = 0, onstage = true;
  let pointer = null, at = 0, goal = 0, stop = 0, glowX = .62, glowY = .5, ends = null;

  const pass = (prog, to, from) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fbo ?? null);
    gl.viewport(0, 0, to?.w ?? wide, to?.h ?? high);
    gl.useProgram(prog.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, from.tex);
    gl.uniform1i(prog.u("from"), 0);
    gl.uniform2f(prog.u("px"), 1 / from.w, 1 / from.h);
  };

  // Where the pointer's ray goes in the world, from the inverse of the camera's view.
  function ray(m, x, y) {
    // Solve for the direction whose clip position is (x, y) at every depth.
    const a = [m[0] - x * m[3], m[4] - x * m[7], m[8] - x * m[11]], b = [m[1] - y * m[3], m[5] - y * m[7], m[9] - y * m[11]];
    const d = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const ahead = Math.sign(m[3] * d[0] + m[7] * d[1] + m[11] * d[2]) / Math.hypot(...d);
    return d.map((v) => v * ahead);
  }

  // With ?bench, each frame's record: the gap since the last frame, Blood's step
  // and all of render() on the CPU, and the GPU's time for the scene (ground,
  // grass, particles) and for the bloom and finish passes. GPU times arrive a few
  // frames late, when the queries resolve; a disjoint GPU (a clock change, a
  // context switch) voids them.
  const timer = BENCH ? gl.getExtension("EXT_disjoint_timer_query_webgl2") : null;
  const record = BENCH ? { frames: [], gpu: !!timer, count: () => count, resolution: () => quality } : null;
  if (record) window.organismBench = record;
  let current = null, query = null;
  const waiting = [];
  const mark = (part) => {
    if (!timer) return;
    if (query) { gl.endQuery(timer.TIME_ELAPSED_EXT); waiting.push(query); query = null; }
    if (!part || !current) return;
    const q = gl.createQuery();
    gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
    query = { q, part, of: current };
  };
  const collect = () => {
    if (!timer) return;
    const voided = gl.getParameter(timer.GPU_DISJOINT_EXT);
    while (waiting.length && gl.getQueryParameter(waiting[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const { q, part, of } = waiting.shift();
      if (!voided) of[part] = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
    }
  };

  function render(dt) {
    const started = BENCH ? performance.now() : 0;
    resize();
    const shape = canvas.clientWidth / canvas.clientHeight;
    blood.organism_scene(scene.ptr, scene.count, at, time, shape, lookX, lookY);
    const s = scene.read().slice();
    const d = pointer ? ray(s, pointer[0], pointer[1]) : [0, 1, 0];
    const eye = pointer ? s.slice(16, 19) : [90, 90, 90];
    const begun = performance.now();
    blood.organism_step(body.ptr, body.count, seeds.ptr, seeds.count, motion.ptr, motion.count, drawn.ptr, drawn.count, count, at, time, dt, lookX, lookY, ...eye, ...d, shock);
    const stepped = performance.now() - begun;
    blooded += stepped;
    if (current) current.blood = stepped;

    gl.bindVertexArray(cloud);
    gl.bindBuffer(gl.ARRAY_BUFFER, drawBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, drawn.read(count * 6));
    mark("scene");
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets[0].fbo);
    gl.viewport(0, 0, wide, high);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // The ground and its grass, while the moose is the form; they grow in with it.
    const mooseness = Math.min(1, Math.max(0, 1 - at, at - (stops.length - 2)));
    const show = mooseness * Math.min(1, time / 2.5), clock = still.matches ? 0 : time;
    const blades = Math.round(BLADES * Math.sqrt(count / most));
    // Which way the lake and the skyline lie: straight ahead of the camera as it
    // rests at this form, so the pointer turns the view across them.
    blood.organism_scene(level.ptr, level.count, at, time, shape, 0, 0);
    const rest = level.read();
    const ax = .35 - rest[16], az = -rest[18], al = Math.hypot(ax, az) || 1;
    const ahead = [ax / al, az / al];
    const lawn = () => {
      gl.useProgram(grass.p);
      gl.uniformMatrix4fv(grass.u("view"), false, s.subarray(0, 16));
      gl.uniform3fv(grass.u("eye"), s.subarray(16, 19));
      gl.uniform1f(grass.u("clock"), clock);
      gl.uniform1f(grass.u("show"), show);
      gl.uniform1f(grass.u("grid"), blades);
      gl.uniform1f(grass.u("across"), 8.5);
      gl.uniform2fv(grass.u("ahead"), ahead);
      gl.uniform1f(grass.u("shore"), SHORE);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, blades * blades);
    };
    if (show > 0) {
      gl.bindVertexArray(empty);
      gl.useProgram(backdrop.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, skyline);
      gl.uniform1i(backdrop.u("skyline"), 0);
      gl.uniformMatrix4fv(backdrop.u("unview"), false, invert(s.subarray(0, 16)));
      gl.uniform3fv(backdrop.u("eye"), s.subarray(16, 19));
      gl.uniform2fv(backdrop.u("ahead"), ahead);
      gl.uniform1f(backdrop.u("show"), show);
      gl.uniform1f(backdrop.u("clock"), clock);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.useProgram(ground.p);
      gl.uniform2fv(ground.u("ahead"), ahead);
      gl.uniform1f(ground.u("shore"), SHORE);
      gl.uniformMatrix4fv(ground.u("view"), false, s.subarray(0, 16));
      gl.uniform3fv(ground.u("eye"), s.subarray(16, 19));
      gl.uniform1f(ground.u("show"), show);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      lawn();
      gl.bindVertexArray(cloud);
      // The particles are hidden behind grass but leave no depth of their own.
      gl.depthMask(false);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(points.p);
    gl.uniformMatrix4fv(points.u("view"), false, s.subarray(0, 16));
    gl.uniform3fv(points.u("eye"), s.subarray(16, 19));
    if (focus >= 0) lit = focus;
    const spot = 22 + lit * 5;
    gl.uniform4f(points.u("focus"), s[spot], s[spot + 1], s[spot + 2], s[37]);
    gl.uniform1f(points.u("seen"), seen);
    // On the ground, the moose's reflection gives way to the grass.
    gl.uniform1f(points.u("mirror"), 1 - show);
    gl.uniform1f(points.u("yaw"), s[20]);
    // Fewer particles are each a little larger, so the moose keeps its brightness.
    gl.uniform1f(points.u("high"), high * 1.5625 * Math.sqrt(80000 / count) ** .8);
    for (const flip of show < .99 ? [1, -1] : [1]) { gl.uniform1f(points.u("flip"), flip); gl.drawArrays(gl.POINTS, 0, count); }

    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.bindVertexArray(empty);
    mark("post");
    for (let i = 1; i <= LEVELS; i++) { pass(shrink, targets[i], targets[i - 1]); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.enable(gl.BLEND);
    gl.blendColor(.75, .75, .75, 1);
    gl.blendFunc(gl.ONE, gl.CONSTANT_COLOR);
    for (let i = LEVELS; i > 1; i--) { pass(grow, targets[i - 1], targets[i]); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.disable(gl.BLEND);
    pass(finish, null, targets[0]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, targets[1].tex);
    gl.uniform1i(finish.u("bloom"), 1);
    gl.uniform1f(finish.u("time"), still.matches ? 0 : time);
    gl.uniform1f(finish.u("beat"), s[19]);
    gl.uniform1f(finish.u("awake"), Math.min(1, time / 1.2));
    // The faint light behind the form follows the heart, or the middle of a project.
    const moose = stop === 0 || stop === stops.length - 1, ease = dt ? 1 - Math.exp(-dt * 3) : 1;
    glowX += ((moose ? s[30] * .5 + .5 : shape < 1 ? .5 : .62) - glowX) * ease;
    glowY += ((moose ? s[31] * .5 + .5 : shape < 1 ? .7 : .52) - glowY) * ease;
    gl.uniform2f(finish.u("heart"), glowX, glowY);
    gl.uniform1f(finish.u("shape"), shape);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    mark(null);
    collect();
    label(s, dt);
    trace(s[19]);
    if (current) current.cpu = performance.now() - started;
  }

  // Finds how many stops down the page the reader is.
  function place() {
    const middle = innerHeight / 2;
    const rest = stops.map((el, i) => {
      const b = el.getBoundingClientRect();
      return i === 0 || i === stops.length - 1 ? b.bottom - middle : (b.top + b.bottom) / 2;
    });
    let i = 0;
    while (i < rest.length - 2 && rest[i + 1] < middle) i++;
    goal = i + Math.min(1, Math.max(0, (middle - rest[i]) / (rest[i + 1] - rest[i])));
  }

  // Shows the words of the stop the reader is at, and marks it on the pulse.
  function caption() {
    const now = Math.round(at);
    stops.forEach((el, i) => {
      const seen = still.matches ? +(i === now) : Math.min(1, Math.max(0, (.37 - Math.abs(at - i)) / .11));
      el.style.setProperty("--seen", seen.toFixed(3));
      el.classList.toggle("away", seen < .4);
      if (i === now) leads[0].parentNode.style.setProperty("--seen", seen.toFixed(3));
    });
    if (now === stop && marks[now].hasAttribute("aria-current")) return;
    marks[stop].removeAttribute("aria-current");
    marks[now].setAttribute("aria-current", "true");
    stop = now; ends = null; focus = -1;
  }

  // Where the notes sit, as parts of the window: beside the moose, then beside a project.
  const MOOSE = [[.8, .14], [.85, .37], [.85, .68]], PROJECT = [[.86, .17], [.86, .7]];
  // Keeps each note's line on the part of the form that it describes.
  function label(s, dt) {
    if (stacked.matches || !onstage) { for (const n of notes[0]) n.style.transform = ""; return; }
    const w = innerWidth, h = innerHeight, seats = stop ? PROJECT : MOOSE, follow = dt ? 1 - Math.exp(-dt * 7) : 1;
    const to = leads.map((_, i) => [(s[25 + i * 5] * .5 + .5) * w, (.5 - s[26 + i * 5] * .5) * h]);
    ends = ends?.map((p, i) => stop ? [p[0] + (to[i][0] - p[0]) * follow, p[1] + (to[i][1] - p[1]) * follow] : to[i]) ?? to;
    leads.forEach((lead, i) => {
      const note = notes[stop][i];
      if (!note) { lead.setAttribute("d", ""); return; }
      const x = Math.min(seats[i][0] * w, w - (stop ? 190 : 212)), y = Math.max(84, seats[i][1] * h), [px, py] = ends[i];
      note.style.transform = `translate(${x}px, ${y}px)`;
      const from = x - 14, bend = from - Math.min(60, Math.max(16, (from - px) * .3));
      lead.setAttribute("d", `M${from} ${y + 13}H${bend}L${px} ${py}m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0`);
    });
  }
  leads.forEach((l) => l.setAttribute("pathLength", 1));

  // The pulse along the bottom has one heartbeat for each stop.
  const [ahead, done] = document.querySelectorAll("#pulse path"), dot = document.querySelector("#pulse circle");
  const bump = (x, at, wide) => Math.exp(-(((x - at) / wide) ** 2));
  const pulse = (x) => {
    const u = (x - Math.floor(x) - .5) * innerWidth / stops.length;
    return 40 + 4 * bump(u, -9, 3) - 27 * bump(u, 0, 3.4) + 10 * bump(u, 8, 3) - 5 * bump(u, 24, 6);
  };
  let ruled = 0;
  function trace(beat) {
    const w = innerWidth, x = at + .5;
    if (ruled !== w) {
      let d = "";
      for (let i = 0; i <= w; i += 1.5) d += `${i ? "L" : "M"}${i} ${pulse(i / w * stops.length).toFixed(1)}`;
      ahead.setAttribute("d", d); done.setAttribute("d", d);
      ruled = w;
    }
    const px = x / stops.length * w;
    done.style.clipPath = `polygon(0 -20px, ${px}px -20px, ${px}px 100px, 0 100px)`;
    dot.setAttribute("cx", px); dot.setAttribute("cy", pulse(x)); dot.setAttribute("r", 4 + 2.5 * beat);
  }
  const reading = document.getElementById("reading");

  function frame(now) {
    queued = 0;
    const gap = (now - before) / 1000, dt = Math.min(.034, gap);
    before = now;
    time += dt;
    place();
    if (goal > .05) skip();
    at += (goal - at) * (1 - Math.exp(-dt * 6));
    if (Math.abs(goal - at) < .0004) at = goal;
    caption();
    lookX += (aimX - lookX) * (1 - Math.exp(-dt * 3));
    lookY += (aimY - lookY) * (1 - Math.exp(-dt * 3));
    seen += ((focus >= 0 ? 1 : 0) - seen) * (1 - Math.exp(-dt * 8));
    if (shock >= 0) shock = shock > 1.5 ? -1 : shock + dt;
    if (record) {
      current = { gap: gap * 1000, blood: 0, cpu: 0, scene: null, post: null, count, pixels: wide * high };
      record.frames.push(current);
      if (record.frames.length > 4000) record.frames.splice(0, 1000);
    }
    render(Math.max(.001, dt));
    if (time > TITLE) root.classList.remove("opening");
    if (time > FORMED) root.classList.add("formed");
    // Judge speed over half a second, then trade detail for smoothness if needed:
    // particles if Blood is the busy part, and resolution if drawing is.
    frames++; spent += gap;
    if (spent > .5) {
      reading.textContent = `Blood moves ${count.toLocaleString("en-US")} particles in ${(blooded / frames).toFixed(1)} ms a frame`;
      const busy = blooded / frames > 9;
      slow = spent / frames > .0215 && gap < .2 ? slow + 1 : 0;
      if (slow >= 3 && ADAPTIVE) {
        slow = 0;
        if (quality > .6 && !busy) quality *= .8; else if (count > 16000) count = Math.round(count * .7);
      }
      frames = spent = blooded = 0;
    }
    wake();
  }
  function wake() {
    if (still.matches) { settle(); return; }
    if (!queued && onstage && !document.hidden) queued = requestAnimationFrame((t) => { if (t - before > 250) before = t - 16; frame(t); });
  }
  // Shows the finished form without moving anything.
  function settle() {
    time = 30.125;
    place();
    at = Math.round(goal);
    caption();
    root.classList.remove("opening");
    root.classList.add("formed");
    render(0);
    reading.textContent = `${count.toLocaleString("en-US")} particles, placed by Blood`;
  }
  function open() {
    blood.organism_scatter(motion.ptr, motion.count);
    time = 0;
    root.classList.remove("formed");
    root.classList.add("opening");
    void root.offsetWidth;
    root.classList.add("playing");
  }
  // Any press during the opening jumps to the end of it.
  function skip() {
    if (still.matches || time >= FORMED) return false;
    time = FORMED + .1;
    root.classList.remove("opening");
    render(0);
    return true;
  }

  const spot = (e) => [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2];
  addEventListener("pointermove", (e) => { [aimX, aimY] = spot(e); if (e.pointerType === "mouse") pointer = [aimX, aimY]; }, { passive: true });
  document.addEventListener("pointerleave", () => { pointer = null; aimX = -.25; aimY = 0; });
  canvas.addEventListener("pointerdown", (e) => {
    [aimX, aimY] = spot(e);
    if (skip() || still.matches) return;
    pointer = [aimX, aimY]; shock = 0;
    if (e.pointerType !== "mouse") setTimeout(() => { pointer = null; }, 60);
  });
  addEventListener("keydown", (e) => { skip(); });
  document.getElementById("replay").addEventListener("click", () => { if (!still.matches) open(); });
  document.getElementById("replay").hidden = still.matches;
  notes.forEach((group) => group.forEach((note, i) => {
    const on = () => { focus = i; leads[i].classList.add("on"); }, off = () => { focus = -1; leads[i].classList.remove("on"); };
    note.addEventListener("pointerenter", on); note.addEventListener("pointerleave", off);
    note.addEventListener("focus", on); note.addEventListener("blur", off);
  }));
  // Tabbing to a stop's link brings its form along.
  stops.forEach((el) => el.addEventListener("focusin", () => {
    if (el.classList.contains("away")) setTimeout(() => el.scrollIntoView());
  }));
  addEventListener("scroll", () => { if (still.matches) requestAnimationFrame(wake); }, { passive: true });
  addEventListener("resize", wake);
  document.addEventListener("visibilitychange", wake);
  still.addEventListener("change", () => { document.getElementById("replay").hidden = still.matches; wake(); });
  canvas.addEventListener("webglcontextlost", () => { onstage = false; root.classList.remove("opening", "live"); document.getElementById("replay").hidden = true; reading.textContent = ""; });

  place();
  at = goal;
  if (!still.matches) { open(); if (goal > .05) skip(); }
  wake();
}

// Make room for the forms, and find the linked project again in the longer page.
root.classList.add("live");
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
// The words wait for their cue only if there is an opening to wait for.
if (!still.matches) root.classList.add("opening");
start().catch((error) => {
  root.classList.remove("opening", "live");
  console.error("Could not start the organism:", error);
});
