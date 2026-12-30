// Benchmarks the built site (dist/) in Chromium: frame times, Blood's simulation
// step, and GPU time, across particle counts, resolutions, scenes and renderers.
// The method, and what the numbers taught us, are in docs/BENCHMARKING.md.
//
//   ./build.sh && npm run bench                  # the standard matrix
//   npm run bench -- --renderers gpu --runs 5    # just the GPU, five runs each
//   npm run bench -- --quick                     # one run each, shorter samples
//   npm run bench -- --only base --dist /tmp/b --label b   # A/B: one config, another build
//
// Each configuration runs in a fresh browser process, so one run can't warm up
// or wedge the next. The page is opened with ?bench&adaptive=off, so it records
// every frame and keeps its particle count and resolution fixed. After a warm-up
// (the opening animation, shader compiles, JIT), it samples for a few seconds;
// the median run of each configuration is reported.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';

const flags = process.argv.slice(2);
const option = (name, fallback) => {
  const i = flags.indexOf(`--${name}`);
  return i >= 0 ? flags[i + 1] : fallback;
};
const quick = flags.includes('--quick');
const RUNS = Number(option('runs', quick ? 1 : 3));
const RENDERERS = option('renderers', 'gpu,software').split(',');
// --dist serves another build (an A/B variant); --label names its report;
// --only base runs just the first configuration (80,000 particles on the moose).
const DIST = option('dist', 'dist');
const LABEL = option('label', 'latest');
const ONLY = option('only', null);
const PORT = 4391;

// Renderers. "gpu" is the machine's own graphics (ANGLE on Metal on a Mac);
// "software" is SwiftShader, the CPU rasterizer CI and GPU-less machines get.
// Both run with vsync and the frame-rate cap off, so a fast machine shows its
// headroom instead of a flat 60.
const UNCAPPED = ['--disable-gpu-vsync', '--disable-frame-rate-limit'];
const ARGS = {
  gpu: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', ...UNCAPPED],
  software: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...UNCAPPED],
};
// Software frames are slow, and the page's clock advances at most 34 ms a frame,
// so its opening takes longer there: it needs a longer warm-up.
const WARMUP = { gpu: quick ? 5000 : 7000, software: quick ? 12000 : 16000 };
const SAMPLE = { gpu: quick ? 3000 : 5000, software: quick ? 5000 : 8000 };

// One question per group of rows: change one thing, hold the rest.
const BASE = { particles: 80000, resolution: 1, scene: 'moose', width: 1440, height: 900, dpr: 1 };
const MATRIX = [
  // How does frame time scale with the particle count?
  ...[80000, 50000, 30000, 16000].map((particles) => ({ ...BASE, particles, group: 'particles' })),
  // ...and with the number of pixels drawn?
  { ...BASE, resolution: 0.5, group: 'pixels' },
  { ...BASE, dpr: 2, group: 'pixels' },
  // What do the ground and grass cost? (A project has neither.)
  { ...BASE, scene: 'project', group: 'scene' },
];
const SCENES = { moose: '', project: '#compete' };
const CONFIGS = ONLY === 'base' ? [{ ...BASE, group: 'base' }] : MATRIX;

const median = (xs) => {
  const s = xs.filter((x) => x != null).sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : null;
};
const percentile = (xs, p) => {
  const s = xs.filter((x) => x != null).sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null;
};
const round = (x, places = 2) => (x == null ? null : Number(x.toFixed(places)));

async function measure(renderer, config) {
  const browser = await chromium.launch({ headless: true, args: ARGS[renderer] });
  try {
    const page = await browser.newPage({
      viewport: { width: config.width, height: config.height },
      deviceScaleFactor: config.dpr,
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const url = `http://127.0.0.1:${PORT}/?bench&adaptive=off&particles=${config.particles}&resolution=${config.resolution}${SCENES[config.scene]}`;
    await page.goto(url);
    await page.waitForFunction(() => window.organismBench, null, { timeout: 30000 });
    await page.waitForTimeout(WARMUP[renderer]);
    const result = await page.evaluate(async (ms) => {
      const bench = window.organismBench;
      bench.frames.length = 0;
      const start = performance.now();
      await new Promise((done) => setTimeout(done, ms));
      const elapsed = performance.now() - start;
      const frames = bench.frames.slice();
      // Let the last GPU queries resolve.
      await new Promise((done) => setTimeout(done, 400));
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        elapsed,
        frames,
        gpuTimer: bench.gpu,
        count: bench.count(),
        pixels: frames.at(-1)?.pixels ?? null,
        renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown',
      };
    }, SAMPLE[renderer]);
    if (errors.length) throw new Error(errors.join('; '));
    const f = result.frames;
    const gpu = f.map((x) => (x.scene != null && x.post != null ? x.scene + x.post : null));
    return {
      fps: round(f.length / (result.elapsed / 1000), 1),
      frames: f.length,
      frameP50: round(median(f.map((x) => x.gap))),
      frameP95: round(percentile(f.map((x) => x.gap), 0.95)),
      frameP99: round(percentile(f.map((x) => x.gap), 0.99)),
      bloodP50: round(median(f.map((x) => x.blood))),
      cpuP50: round(median(f.map((x) => x.cpu))),
      gpuP50: round(median(gpu)),
      gpuSceneP50: round(median(f.map((x) => x.scene))),
      gpuPostP50: round(median(f.map((x) => x.post))),
      gpuTimer: result.gpuTimer,
      particles: result.count,
      pixels: result.pixels,
      renderer: result.renderer,
    };
  } finally {
    await browser.close();
  }
}

function table(rows) {
  const cell = (x) => (x == null ? 'n/a' : String(x));
  const lines = [
    '| Renderer | Scene | Particles | Pixels drawn | fps | Frame p50 / p95 / p99 (ms) | Blood step (ms) | CPU frame (ms) | GPU scene + post (ms) |',
    '| --- | --- | ---: | ---: | ---: | --- | ---: | ---: | --- |',
  ];
  for (const r of rows) {
    const m = r.median;
    lines.push(
      `| ${r.renderer} | ${r.config.scene} | ${r.config.particles.toLocaleString('en-US')} | ` +
        `${m.pixels ? (m.pixels / 1e6).toFixed(2) + ' M' : 'n/a'} | ${cell(m.fps)} | ` +
        `${cell(m.frameP50)} / ${cell(m.frameP95)} / ${cell(m.frameP99)} | ${cell(m.bloodP50)} | ${cell(m.cpuP50)} | ` +
        `${m.gpuSceneP50 == null ? 'n/a' : `${m.gpuSceneP50} + ${m.gpuPostP50}`} |`,
    );
  }
  return lines.join('\n');
}

async function main() {
  if (!existsSync(`${DIST}/index.html`)) throw new Error(`No ${DIST}/index.html: run ./build.sh first.`);
  const server = spawn('python3', ['tests/serve.py', String(PORT), DIST], { stdio: 'ignore' });
  await new Promise((done) => setTimeout(done, 700));
  const rows = [];
  try {
    for (const renderer of RENDERERS) {
      for (const config of CONFIGS) {
        const runs = [];
        for (let i = 0; i < RUNS; i++) runs.push(await measure(renderer, config));
        // The run with the median frame rate stands for the configuration.
        const sorted = [...runs].sort((a, b) => a.fps - b.fps);
        const row = { renderer, config, median: sorted[Math.floor((sorted.length - 1) / 2)], runs };
        rows.push(row);
        const m = row.median;
        console.log(
          `${renderer.padEnd(8)} ${config.scene.padEnd(7)} ${String(config.particles).padStart(5)} res ${config.resolution} dpr ${config.dpr}: ` +
            `${m.fps} fps, frame p50 ${m.frameP50} ms, Blood ${m.bloodP50} ms, GPU ${m.gpuP50 ?? 'n/a'} ms`,
        );
      }
    }
  } finally {
    server.kill();
  }
  const machine = `${os.cpus()[0]?.model ?? 'unknown CPU'}, ${os.platform()} ${os.release()}`;
  const stamp = new Date().toISOString().slice(0, 10);
  mkdirSync('bench/results', { recursive: true });
  const report = {
    date: stamp,
    machine,
    build: DIST,
    renderers: Object.fromEntries(rows.map((r) => [r.renderer, r.median.renderer])),
    runs: RUNS,
    warmupMs: WARMUP,
    sampleMs: SAMPLE,
    rows,
  };
  writeFileSync(`bench/results/${LABEL}.json`, JSON.stringify(report, null, 2) + '\n');
  const md = `# Benchmark results: ${LABEL}\n\n${stamp} on ${machine}, build \`${DIST}\`. Median of ${RUNS} run(s) each; ` +
    `vsync and the frame-rate cap off; adaptive quality off.\n\n` +
    Object.entries(report.renderers).map(([k, v]) => `- **${k}:** ${v}`).join('\n') +
    `\n\n${table(rows)}\n`;
  writeFileSync(`bench/results/${LABEL}.md`, md);
  console.log(`\n${table(rows)}\n\nWrote bench/results/${LABEL}.json and ${LABEL}.md`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
