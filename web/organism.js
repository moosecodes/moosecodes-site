// Draws the organism. Blood (organism.wasm) shapes the moose and moves every
// particle; this file loads it, reads the pointer and lights the result with WebGL.
const root = document.documentElement;
const canvas = document.getElementById("stage");
const notes = [...document.querySelectorAll(".notes li")];
const leads = [...document.querySelectorAll("#leads path")];
const still = matchMedia("(prefers-reduced-motion: reduce)");
const stacked = matchMedia("(max-width: 1099px), (max-aspect-ratio: 1/1)");
const FORMED = 5.4, TITLE = 3.7;

const POINTS = [`
in vec4 draw; in vec4 facing; in float kind;
uniform mat4 view; uniform vec3 eye; uniform vec4 focus; uniform float yaw, high, flip, seen, beat;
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
  // Out-of-focus particles spread into larger, fainter discs.
  float blur = abs(far - focus.w) * .0052 + (kind > 3.5 ? .004 : 0.0);
  float px = size * high / far * 1.55, wide = px + blur * high / far;
  soft = clamp(blur * high / far / wide, 0.0, 1.0);
  float near = exp(-dot(draw.xyz - focus.xyz, draw.xyz - focus.xyz) * 14.0) * seen;
  light = c1 * draw.w * (px * px) / (wide * wide) * (1.0 + near * 2.2) + blood * near * .12 * draw.w;
  if (flip < 0.0) light *= .22 * exp(p.y * 1.5);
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

async function start() {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("WebGL 2 is not available");
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("This device cannot draw to float textures");
  const { instance } = await WebAssembly.instantiateStreaming(fetch(new URL("./organism.wasm", import.meta.url)));
  const blood = instance.exports;
  blood.__wasm_call_ctors?.();

  const most = stacked.matches ? 36000 : 80000;
  const body = floats(blood, most * 8), motion = floats(blood, most * 6), drawn = floats(blood, most * 4), scene = floats(blood, 40);

  const points = program(gl, POINTS), shrink = program(gl, SHRINK), grow = program(gl, GROW), finish = program(gl, FINISH);
  const bodyBuffer = gl.createBuffer(), drawBuffer = gl.createBuffer(), cloud = gl.createVertexArray(), empty = gl.createVertexArray();
  gl.bindVertexArray(cloud);
  const attribute = (name, size, stride, offset) => {
    const where = points.a(name);
    gl.enableVertexAttribArray(where);
    gl.vertexAttribPointer(where, size, gl.FLOAT, false, stride * 4, offset * 4);
  };
  gl.bindBuffer(gl.ARRAY_BUFFER, drawBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, most * 16, gl.DYNAMIC_DRAW);
  attribute("draw", 4, 4, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, bodyBuffer);
  attribute("facing", 4, 8, 3);
  attribute("kind", 1, 8, 7);

  // Grow the moose a few milliseconds at a time so that the page stays responsive.
  for (let done = 0; done < most;) {
    const until = performance.now() + 24;
    while (done < most && performance.now() < until) {
      const next = Math.min(most, done + 1000);
      if (!blood.organism_grow(body.ptr, body.count, done, next)) throw new Error("Blood could not grow the moose");
      done = next;
    }
    await new Promise((r) => setTimeout(r));
  }
  gl.bufferData(gl.ARRAY_BUFFER, body.read(), gl.STATIC_DRAW);

  const LEVELS = 6;
  let targets = [], wide = 0, high = 0, quality = 1;
  function resize() {
    const ratio = Math.min(devicePixelRatio, 2) * quality;
    const w = Math.max(2, Math.round(canvas.clientWidth * ratio)), h = Math.max(2, Math.round(canvas.clientHeight * ratio));
    if (w === wide && h === high) return;
    wide = canvas.width = w; high = canvas.height = h;
    for (const t of targets) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); }
    targets = Array.from({ length: LEVELS + 1 }, (_, i) => {
      const t = { w: Math.max(1, w >> i), h: Math.max(1, h >> i), tex: gl.createTexture(), fbo: gl.createFramebuffer() };
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, t.w, t.h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
      return t;
    });
  }

  let time = 0, before = 0, queued = 0, count = most, shock = -1, aimX = -.25, aimY = 0, lookX = -.25, lookY = 0, focus = -1, seen = 0, lit = 0;
  let blooded = 0, frames = 0, spent = 0, slow = 0, onstage = true;
  let pointer = null;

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

  function render(dt) {
    resize();
    const shape = canvas.clientWidth / canvas.clientHeight;
    blood.organism_scene(scene.ptr, scene.count, time, shape, lookX, lookY);
    const s = scene.read().slice();
    const d = pointer ? ray(s, pointer[0], pointer[1]) : [0, 1, 0];
    const eye = pointer ? s.slice(16, 19) : [90, 90, 90];
    const begun = performance.now();
    blood.organism_step(body.ptr, body.count, motion.ptr, motion.count, drawn.ptr, drawn.count, count, time, dt, lookX, lookY, ...eye, ...d, shock);
    blooded += performance.now() - begun;

    gl.bindVertexArray(cloud);
    gl.bindBuffer(gl.ARRAY_BUFFER, drawBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, drawn.read(count * 4));
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets[0].fbo);
    gl.viewport(0, 0, wide, high);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(points.p);
    gl.uniformMatrix4fv(points.u("view"), false, s.subarray(0, 16));
    gl.uniform3fv(points.u("eye"), s.subarray(16, 19));
    if (focus >= 0) lit = focus;
    const spot = 22 + lit * 5, away = Math.hypot(s[16] - .9, s[17] - 1.7, s[18] + .1);
    gl.uniform4f(points.u("focus"), s[spot], s[spot + 1], s[spot + 2], away);
    gl.uniform1f(points.u("seen"), seen);
    gl.uniform1f(points.u("yaw"), s[20]);
    // Fewer particles are each a little larger, so the moose keeps its brightness.
    gl.uniform1f(points.u("high"), high * 1.5625 * Math.sqrt(80000 / count) ** .8);
    for (const flip of [1, -1]) { gl.uniform1f(points.u("flip"), flip); gl.drawArrays(gl.POINTS, 0, count); }

    gl.disable(gl.BLEND);
    gl.bindVertexArray(empty);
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
    gl.uniform2f(finish.u("heart"), s[30] * .5 + .5, s[31] * .5 + .5);
    gl.uniform1f(finish.u("shape"), shape);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    label(s);
    return s[19];
  }

  // Keeps each note beside the part of the moose that it describes.
  function label(s) {
    if (stacked.matches || !onstage) { for (const n of notes) n.style.transform = ""; return; }
    const w = innerWidth, h = innerHeight, at = [[.8, .14], [.85, .37], [.85, .68]];
    notes.forEach((note, i) => {
      const x = Math.min(at[i][0] * w, w - 212), y = Math.max(84, at[i][1] * h), px = (s[25 + i * 5] * .5 + .5) * w, py = (.5 - s[26 + i * 5] * .5) * h;
      note.style.transform = `translate(${x}px, ${y}px)`;
      const from = x - 14, bend = from - Math.min(60, Math.max(16, (from - px) * .3));
      leads[i].setAttribute("d", `M${from} ${y + 13}H${bend}L${px} ${py}m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0`);
    });
  }
  leads.forEach((l) => l.setAttribute("pathLength", 1));

  // The heartbeat monitor plots the same beat that pushes the blood.
  const pen = document.getElementById("pulse").getContext("2d"), trace = new Array(220).fill(0);
  function monitor(beat) {
    trace.push(beat); trace.shift();
    pen.clearRect(0, 0, 440, 72);
    pen.strokeStyle = "#e5383b"; pen.lineWidth = 3; pen.lineJoin = "round";
    pen.beginPath();
    trace.forEach((v, i) => { const slope = v - (trace[i - 1] ?? v); pen.lineTo(i * 2, 44 - v * 26 - slope * 60); });
    pen.stroke();
  }
  const reading = document.getElementById("reading");

  function frame(now) {
    queued = 0;
    const gap = (now - before) / 1000, dt = Math.min(.034, gap);
    before = now;
    time += dt;
    lookX += (aimX - lookX) * (1 - Math.exp(-dt * 3));
    lookY += (aimY - lookY) * (1 - Math.exp(-dt * 3));
    seen += ((focus >= 0 ? 1 : 0) - seen) * (1 - Math.exp(-dt * 8));
    if (shock >= 0) shock = shock > 1.5 ? -1 : shock + dt;
    monitor(render(Math.max(.001, dt)));
    if (time > TITLE) root.classList.remove("opening");
    if (time > FORMED) root.classList.add("formed");
    // Judge speed over half a second, then trade detail for smoothness if needed.
    frames++; spent += gap;
    if (spent > .5) {
      reading.textContent = `Blood moves ${count.toLocaleString("en-US")} particles in ${(blooded / frames).toFixed(1)} ms a frame`;
      slow = spent / frames > .0215 && gap < .2 ? slow + 1 : 0;
      if (slow >= 3) {
        slow = 0;
        if (quality > .6) quality *= .8; else if (count > 16000) count = Math.round(count * .7);
      }
      frames = spent = blooded = 0;
    }
    wake();
  }
  function wake() {
    if (still.matches) { settle(); return; }
    if (!queued && onstage && !document.hidden) queued = requestAnimationFrame((t) => { if (t - before > 250) before = t - 16; frame(t); });
  }
  // Shows the finished moose without moving anything.
  function settle() {
    time = 30.125;
    root.classList.remove("opening");
    root.classList.add("formed");
    render(0);
    monitor(0);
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
  notes.forEach((note, i) => {
    const on = () => { focus = i; leads[i].classList.add("on"); }, off = () => { focus = -1; leads[i].classList.remove("on"); };
    note.addEventListener("pointerenter", on); note.addEventListener("pointerleave", off);
    note.addEventListener("focus", on); note.addEventListener("blur", off);
  });
  addEventListener("resize", wake);
  document.addEventListener("visibilitychange", wake);
  still.addEventListener("change", () => { document.getElementById("replay").hidden = still.matches; wake(); });
  canvas.addEventListener("webglcontextlost", () => { onstage = false; root.classList.remove("opening", "live"); label(); document.getElementById("monitor").hidden = true; });

  document.getElementById("monitor").hidden = false;
  root.classList.add("live");
  if (!still.matches) open();
  wake();
}

// The words wait for their cue only if there is an opening to wait for.
if (!still.matches) root.classList.add("opening");
start().catch((error) => {
  root.classList.remove("opening");
  console.error("Could not start the organism:", error);
});
