// Draws the city. Blood (city.wasm) builds it and flies the camera; this file
// loads the module, passes it the scroll position and hands its numbers to WebGL.
const root = document.documentElement;
const canvas = document.getElementById("city");
const stops = [...document.querySelectorAll("[data-stop]")];
const narrow = matchMedia("(max-width: 900px), (max-aspect-ratio: 11/10)");
const still = matchMedia("(prefers-reduced-motion: reduce)");

const SKY = `
vec3 sky(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(vec3(1.0, .82, .60), vec3(1.0, .60, .38), smoothstep(0.0, .22, h));
  c = mix(c, vec3(.96, .42, .27), smoothstep(.16, .62, h));
  float sun = dot(d, normalize(vec3(-.13, .10, -1.0)));
  c = mix(c, vec3(1.0, .87, .62), .8 * smoothstep(.90, 1.0, sun));
  return mix(c, vec3(1.0, .96, .80), smoothstep(.9958, .9963, sun));
}
vec3 haze(vec3 c, vec3 way) {
  float far = length(way);
  return mix(sky(normalize(vec3(way.x, 0.0, way.z)) + vec3(0.0, .02, 0.0)), c, exp(-far * far * .0000165 - far * .0012));
}`;

const SHADERS = {
  sky: [`
in vec3 corner; uniform mat4 view; uniform vec3 eye; out vec3 way;
void main() { way = corner; gl_Position = view * vec4(eye + corner * 600.0, 1.0); }`, `
in vec3 way; out vec4 color;
void main() { color = vec4(sky(normalize(way)), 1.0); }`],

  ground: [`
in vec3 corner; uniform mat4 view; uniform vec3 eye; out vec3 spot;
void main() { spot = vec3(corner.x * 4000.0, 0.0, corner.z * 4000.0); gl_Position = view * vec4(spot, 1.0); }`, `
in vec3 spot; uniform vec3 eye; uniform float time; out vec4 color;
void main() {
  vec3 way = spot - eye;
  vec3 c = vec3(.20, .045, .07);
  if (spot.z < -198.0) {
    // The lake mirrors the sky, with a path of light under the sun.
    float wave = sin(spot.z * .9 + time * 1.1 + sin(spot.x * .21 + time * .4) * 2.0);
    c = mix(vec3(.80, .27, .20), vec3(1.0, .66, .42), smoothstep(-200.0, -620.0, spot.z));
    float calm = smoothstep(-260.0, -700.0, spot.z);
    c -= .035 * wave * (1.0 - calm);
    c = mix(c, haze(c, way), .5);
    float path = abs(way.x - way.z * .13) / (5.0 - way.z * .075);
    float glint = mix(smoothstep(-.4, .6, wave), .7, calm);
    color = vec4(mix(c, vec3(1.0, .95, .78), smoothstep(1.0, .1, path) * glint * .85), 1.0);
    return;
  } else if (spot.z > -192.0) {
    vec2 lane = abs(fract(vec2(spot.x / 8.0, (104.0 - spot.z) / 8.0)) - .5) * 8.0;
    float road = 1.0 - smoothstep(1.0, 1.1, min(4.0 - lane.x, 4.0 - lane.y));
    c = mix(vec3(.25, .06, .08), vec3(.33, .08, .09), road);
  }
  color = vec4(haze(c, way), 1.0);
}`],

  blocks: [`
in vec3 corner; in vec3 side; in vec3 at; in vec3 size; in vec2 kind;
uniform mat4 view; uniform vec3 eye; uniform float rise;
out vec3 spot; out vec3 face; out vec2 wall; flat out vec2 look; out float high;
void main() {
  spot = at + vec3(corner.x * size.x * .5, (corner.y * .5 + .5) * size.y, corner.z * size.z * .5);
  // Buildings grow out of the ground, nearest first.
  float wait = clamp((100.0 - at.z) / 300.0, 0.0, 1.0);
  spot.y *= smoothstep(wait * .55, wait * .55 + .45, rise);
  face = side;
  high = spot.y;
  wall = vec2(abs(side.x) > .5 ? corner.z * size.z * .5 : corner.x * size.x * .5, spot.y);
  look = kind;
  gl_Position = view * vec4(spot, 1.0);
}`, `
in vec3 spot; in vec3 face; in vec2 wall; flat in vec2 look; in float high;
uniform vec3 eye; out vec4 color;
float dice(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 way = spot - eye;
  float top = max(face.y, 0.0), west = max(-face.x, 0.0), east = max(face.x, 0.0), sunny = max(-face.z, 0.0);
  int m = int(look.x + .5);
  vec3 c;
  if (m == 0) {
    vec3 tone = mix(vec3(.36, .08, .12), vec3(.50, .13, .13), look.y);
    c = tone * (1.0 + west * .75 + east * .28 + sunny * 1.3);
    c = mix(c, vec3(.93, .42, .27), top * .8);
    if (top < .5) {
      vec2 cell = wall / vec2(.95, 1.25);
      vec2 f = fract(cell);
      vec2 soft = fwidth(cell);
      float pane = smoothstep(.22, .22 + soft.x, f.x) * smoothstep(.78, .78 - soft.x, f.x)
                 * smoothstep(.25, .25 + soft.y, f.y) * smoothstep(.75, .75 - soft.y, f.y);
      float lit = step(.70, dice(vec3(floor(cell), look.y * 91.0 + face.x * 3.0 + face.z)));
      float near = 1.0 - smoothstep(.35, .9, max(soft.x, soft.y));
      vec3 window = mix(c * .62, vec3(1.0, .80, .46), lit);
      c = mix(mix(c, vec3(.62, .27, .19), .25), mix(c, window, pane), near);
      c *= .62 + .38 * smoothstep(0.0, 9.0, high);
    }
  } else if (m == 1) c = vec3(.17, .03, .06) * (1.0 + top * 2.0 + west);
  else if (m == 2) c = mix(vec3(.95, .74, .56), vec3(1.0, .93, .80), clamp(top + west * .7, 0.0, 1.0)) * (1.0 - east * .16);
  else if (m == 3) c = vec3(1.0, .93, .74);
  else if (m == 4) c = vec3(1.0, .90, .66);
  else c = vec3(1.0, .30, .20);
  color = vec4(m > 2 ? c : haze(c, way), 1.0);
}`],

  boards: [`
in vec3 corner; in vec2 uv; uniform mat4 view; uniform vec3 eye; out vec2 at; out vec3 way;
void main() { at = uv; way = corner - eye; gl_Position = view * vec4(corner, 1.0); }`, `
in vec2 at; in vec3 way; uniform sampler2D picture; out vec4 color;
void main() { color = vec4(mix(haze(texture(picture, at).rgb, way), texture(picture, at).rgb, .75), 1.0); }`],
};

function program(gl, [vertex, fragment]) {
  const p = gl.createProgram();
  const head = "#version 300 es\nprecision highp float;\n";
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, SKY + fragment]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, head + code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return { p, u: (name) => gl.getUniformLocation(p, name), a: (name) => gl.getAttribLocation(p, name) };
}

// A cube with outward normals, as position and normal for each of 36 corners.
function cube() {
  const out = [];
  for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
    const square = s > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] : [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]];
    for (const [a, b] of square) {
      const p = [0, 0, 0], n = [0, 0, 0];
      p[axis] = n[axis] = s; p[(axis + 1) % 3] = a; p[(axis + 2) % 3] = b;
      out.push(...p, ...n);
    }
  }
  return new Float32Array(out);
}

// A block of Blood's memory that holds 32-bit floats.
function floats(blood, count) {
  const ptr = blood.blood_alloc(count * 4, 16) >>> 0;
  if (!ptr) throw new Error("Blood is out of memory");
  return { ptr, count, read: (n) => new Float32Array(blood.memory.buffer, ptr, n) };
}

async function start() {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("WebGL 2 is not available");
  const { instance } = await WebAssembly.instantiateStreaming(fetch(new URL("./city.wasm", import.meta.url)));
  const blood = instance.exports;
  blood.__wasm_call_ctors?.();

  const cityOut = floats(blood, 65536), boardOut = floats(blood, 84), frameOut = floats(blood, 4096);
  const blockCount = blood.city_blocks(cityOut.ptr, cityOut.count) >>> 0;
  const boardCount = blood.city_boards(boardOut.ptr, boardOut.count) >>> 0;
  if (!blockCount || !boardCount) throw new Error("Blood returned no city");

  const sky = program(gl, SHADERS.sky), ground = program(gl, SHADERS.ground);
  const blocks = program(gl, SHADERS.blocks), boards = program(gl, SHADERS.boards);
  const buffer = (data, use = gl.STATIC_DRAW) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, use);
    return b;
  };
  const attribute = (where, size, stride, offset, every = 0) => {
    if (where < 0) return;
    gl.enableVertexAttribArray(where);
    gl.vertexAttribPointer(where, size, gl.FLOAT, false, stride * 4, offset * 4);
    gl.vertexAttribDivisor(where, every);
  };
  const shape = (setup) => {
    const v = gl.createVertexArray();
    gl.bindVertexArray(v);
    setup();
    return v;
  };

  const cubeBuffer = buffer(cube());
  const blockBuffer = buffer(cityOut.read(blockCount * 8));
  const carBuffer = buffer(4096 * 4, gl.DYNAMIC_DRAW);
  const instances = (source) => shape(() => {
    gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuffer);
    attribute(blocks.a("corner"), 3, 6, 0);
    attribute(blocks.a("side"), 3, 6, 3);
    gl.bindBuffer(gl.ARRAY_BUFFER, source);
    attribute(blocks.a("at"), 3, 8, 0, 1);
    attribute(blocks.a("size"), 3, 8, 3, 1);
    attribute(blocks.a("kind"), 2, 8, 6, 1);
  });
  const blockShape = instances(blockBuffer), carShape = instances(carBuffer);
  const plain = (prog) => shape(() => { gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuffer); attribute(prog.a("corner"), 3, 6, 0); });
  const skyShape = plain(sky), groundShape = plain(ground);

  const corners = boardOut.read(boardCount * 12), quads = [];
  for (let i = 0; i < boardCount * 4; i++) quads.push(...corners.subarray(i * 3, i * 3 + 3), i % 2, i % 4 < 2 ? 1 : 0);
  const quadBuffer = buffer(new Float32Array(quads));
  const boardShape = shape(() => {
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    attribute(boards.a("corner"), 3, 5, 0);
    attribute(boards.a("uv"), 2, 5, 3);
  });

  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  const pictures = stops.filter((s) => s.dataset.image).map((s) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([42, 7, 16, 255]));
    const image = new Image();
    image.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      wake();
    };
    // Try once more after a dropped connection.
    image.onerror = () => {
      image.onerror = null;
      setTimeout(() => { image.src = `${s.dataset.image}?retry`; }, 1500);
    };
    image.src = s.dataset.image;
    return t;
  });

  // How many stops down the page the reader is, with fractions in between.
  function place() {
    const middle = innerHeight / 2;
    let last = 0;
    // The camera rests while a stop taller than usual scrolls past.
    for (let i = 0; i < stops.length; i++) {
      const box = stops[i].getBoundingClientRect();
      // The page opens on the first stop and ends on the last.
      const center = i === 0 ? box.top + middle : i === stops.length - 1 ? box.bottom - middle : box.top + box.height / 2;
      const rest = stops[i].dataset.image ? Math.max(0, box.height / 2 - innerHeight * .8) : 0;
      if (center - rest > middle) return i === 0 ? 0 : i - 1 + (middle - last) / (center - rest - last);
      if (center + rest > middle) return i;
      last = center + rest;
    }
    return stops.length - 1;
  }

  let at = place(), begun = 0, before = 0, queued = 0;
  let aimX = 0, aimY = 0, leanX = 0, leanY = 0;
  const visible = new Set(stops);

  function draw(now) {
    queued = 0;
    begun ||= now;
    const step = Math.min(.1, (now - before) / 1000);
    before = now;
    const ratio = Math.min(devicePixelRatio, 2);
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

    const calm = still.matches, goal = place();
    at = calm ? Math.round(goal) : at + (goal - at) * (1 - Math.exp(-step * 9));
    leanX += (aimX - leanX) * (1 - Math.exp(-step * 4));
    leanY += (aimY - leanY) * (1 - Math.exp(-step * 4));
    const time = calm ? 20 : (now - begun) / 1000;
    const cars = blood.city_frame(frameOut.ptr, frameOut.count, at, time, w / h, narrow.matches ? 1 : 0, calm ? 0 : leanX, calm ? 0 : leanY) >>> 0;
    const frame = frameOut.read(20 + cars * 8);
    const use = (prog, vao) => {
      gl.useProgram(prog.p);
      gl.uniformMatrix4fv(prog.u("view"), false, frame.subarray(0, 16));
      gl.uniform3fv(prog.u("eye"), frame.subarray(16, 19));
      gl.uniform1f(prog.u("time"), time);
      gl.uniform1f(prog.u("rise"), calm ? 1 : Math.min(1, time / 2.6));
      gl.bindVertexArray(vao);
    };

    gl.viewport(0, 0, w, h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    use(sky, skyShape);
    gl.drawArrays(gl.TRIANGLES, 0, 36);
    gl.enable(gl.DEPTH_TEST);
    use(blocks, blockShape);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, blockCount);
    use(blocks, carShape);
    gl.bindBuffer(gl.ARRAY_BUFFER, carBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, frame.subarray(20));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, cars);
    use(boards, boardShape);
    for (let i = 0; i < boardCount; i++) {
      gl.bindTexture(gl.TEXTURE_2D, pictures[i]);
      gl.drawArrays(gl.TRIANGLE_STRIP, i * 4, 4);
    }
    use(ground, groundShape);
    gl.drawArrays(gl.TRIANGLES, 12, 12);
    if (!calm) wake();
  }

  // Draw only while the city can be seen.
  function wake() {
    if (!queued && visible.size && !document.hidden) queued = requestAnimationFrame(draw);
  }
  const watcher = new IntersectionObserver((entries) => {
    for (const e of entries) e.isIntersecting ? visible.add(e.target) : visible.delete(e.target);
    wake();
  });
  stops.forEach((s) => watcher.observe(s));
  addEventListener("scroll", wake, { passive: true });
  addEventListener("resize", wake);
  document.addEventListener("visibilitychange", wake);
  still.addEventListener("change", wake);
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    aimX = e.clientX / innerWidth * 2 - 1;
    aimY = 1 - e.clientY / innerHeight * 2;
  }, { passive: true });
  canvas.addEventListener("webglcontextlost", () => {
    visible.clear();
    root.classList.remove("live");
  });

  // This changes the page's height, so return to the section in the address.
  root.classList.add("live");
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
  at = place();
  wake();
}

// Without WebGL or WebAssembly, the page shows the screenshots beside the text.
start().catch((error) => {
  root.classList.remove("live");
  console.error("Could not start the city:", error);
});
