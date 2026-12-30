# Benchmarking the Organism

The home page simulates 80,000 particles in WebAssembly and draws them with WebGL 2,
every frame, on whatever device opens it: a phone, an old laptop, a GPU-less CI
runner, an M3. This document is how that is measured, what the measurements showed,
and what they changed. It is written as it happened, wrong guesses included, because
how a wrong guess gets caught is most of the lesson.

**In short:** on a real GPU, the frame follows Blood's simulation, and particles are
the lever; in a software renderer (and on weak GPUs), the frame follows the pixels,
and resolution is the lever. The page's adaptive quality already chooses between the
two, and the numbers below are why.

- [What a frame does](#what-a-frame-does)
- [The harness](#the-harness)
- [Chronicle](#chronicle)
- [Results](#results)
- [Pitfalls](#pitfalls-what-would-have-given-wrong-numbers)
- [Not measured yet](#not-measured-yet)

---

## What a frame does

```mermaid
flowchart LR
    subgraph CPU["CPU (main thread)"]
        JS["organism.js:<br/>scroll, pointer,<br/>labels, pulse"] --> STEP["Blood step<br/>(WebAssembly):<br/>every particle"]
        STEP --> UP["upload positions<br/>(24 bytes a particle)"]
    end
    subgraph GPU
        SCENE["scene: ground, grass,<br/>particles as soft dots"] --> POST["post: 6 shrinks,<br/>5 grows (bloom),<br/>finish (lens, tone map)"]
    end
    UP --> SCENE
    POST --> SCREEN([screen])
```

Three things can set the pace:

| Part | Scales with | Measured by |
| --- | --- | --- |
| Blood's step | particles | `performance.now()` around `organism_step` |
| The rest of the frame's JavaScript (labels, the pulse, layout reads) | roughly fixed | the CPU frame time minus Blood's step |
| The GPU's scene and post passes | pixels (the post passes are full-screen), then particles | `EXT_disjoint_timer_query_webgl2`, one query per part |

The CPU and the GPU work in parallel, so the frame takes about as long as the slower
of the two, not their sum.

---

## The harness

`npm run bench` (after `./build.sh`) runs [bench/bench.mjs](../bench/bench.mjs). Every
choice in it removes a way to get a wrong number:

| Control | Why |
| --- | --- |
| The page's benchmark settings: `?particles=N`, `?resolution=R`, `?adaptive=off`, `?bench` | The page adapts to slow frames by cutting resolution and particles. Left on, it changes the workload mid-measurement, so every configuration converges on "whatever runs at 46 fps". `adaptive=off` holds the workload still; `bench` records each frame. Without the settings the page behaves as it always has, and a test proves it. |
| `--disable-gpu-vsync --disable-frame-rate-limit` | Headless Chromium otherwise caps frames, so a fast machine reports the cap (60, or about 50 in our first try) instead of its headroom. |
| A fresh browser process per run | One run can't warm the next (shader caches, JIT) or wedge it (a lesson from CI, below). |
| A warm-up before sampling (7 s on a GPU, 16 s in software) | The first seconds hold shader compiles, JIT tiers and the opening animation, which is a different workload. |
| Medians and percentiles (p50, p95, p99), not means | One 40 ms hitch hides in an average. p95 and p99 are what stutter feels like. |
| CPU and GPU time recorded separately | Frame time alone says *that* a frame is slow, not *where*. |
| Three runs, the median reported | Run-to-run noise on a laptop is 3–5% (thermal state, background work). |
| One question per group of rows | Particles change with everything else fixed; then pixels; then the scene. |

Its output is `bench/results/latest.json` (every run, every number) and
`bench/results/latest.md` (the table). The settings are checked by
`tests/organism.spec.ts`, so the harness can't silently measure the wrong thing.

---

## Chronicle

### 1. The guess (v0.4.2)

Asked whether fewer particles would make the page faster, the first answer was a
guess from reading the code: *the simulation is a fraction of the frame; on fast GPUs
the full-screen passes are the larger share; fewer particles would barely help.* The
evidence was the page's own readout (Blood: 2–4 ms a frame on an M3) and a frame rate
of about 50 fps in headless Chromium.

Both pieces of evidence were weak. The readout says nothing about the rest of the
frame, and 50 fps was Chromium's cap, not the M3's limit. The guess was half wrong,
and the next steps show which half.

### 2. The grass that cost 83% of the frame rate (v0.4.2, during development)

The first version of the grass drew 36,100 blades in two passes (behind the moose,
then in front of it), so that blades could hide its hooves without a depth buffer.
In the software renderer the page went from **16 fps to 2.7 fps**, and stayed in its
opening state: the page's clock advances at most 34 ms a frame, so at 2.7 fps the
animation ran in slow motion.

Finding the cost by elimination:

| Version | Software renderer |
| --- | ---: |
| No grass (v0.4.1) | 16.0 fps |
| Grass, 36,100 blades, two passes | 2.7 fps |
| Ground plane only, no blades | 17.7 fps (faster than before: the moose's mirror reflection is skipped on the ground) |
| Depth buffer, one pass, 14,400 blades | 9.7 fps |
| Disco lighting on blade tips only, 10,000 blades | 11.7 fps |

The ground was free and the blades were everything: per-vertex hashing and lighting on
216,600 vertices a frame. A depth buffer let the grass draw once, in front of and
behind the moose alike, and the lighting moved to the one vertex in three that shows
it. On the M3's GPU the final version runs at the frame cap either way.

### 3. The blind spot in adaptive quality

At 2.7 fps the page should have lowered its resolution and particle count. It never
did. The check that decides is:

```js
slow = spent / frames > .0215 && gap < .2 ? slow + 1 : 0;
```

`gap < .2` ignores frames longer than 200 ms, so that a tab switch or a debugger pause
doesn't count as slowness. But it also means **a device below 5 fps never adapts**:
exactly the devices that most need it. The lighter grass keeps frames under 200 ms
on the software renderer, so the scaling works there now, but the blind spot is
still in the code. The better rule is to ignore only the gaps the page knows about
(the tab was hidden; `visibilitychange`), or to count persistent long frames and
ignore a single one. See [Not measured yet](#not-measured-yet).

### 4. Patched copies, three runs each

To answer the particle question properly, four copies of the built site were patched
with fixed counts and adaptation off, served, and measured three times each, uncapped.
The median runs:

| Particles | GPU (M3), fps | Blood step | Software renderer, fps |
| ---: | ---: | ---: | ---: |
| 80,000 | 315 | 3.0 ms | 6.6 |
| 50,000 | 407 | 1.9 ms | 6.9 |
| 30,000 | 459 | 1.2 ms | 7.5 |
| 16,000 | 470 | 0.6 ms | 7.9 |

This overturned half the guess. Uncapped, the M3 runs a frame in about 3.2 ms, of
which Blood's step is 3.0 ms: **on a real GPU, the frame follows the simulation**,
and fewer particles help almost in proportion until about 30,000. In the software
renderer the opposite holds: five times fewer particles buy 20% more frames, because
**the frame follows the pixels**. The same page has two different bottlenecks
depending on where it runs, and the guess had picked one of them for both.

The same run explained the v0.4.2 number: with adaptive quality on, the software
renderer reached 11.7 fps by lowering the resolution; with it off, 6.6.

### 5. The harness, and what it showed first

Patching copies doesn't scale and can't see inside a frame, so the page gained its
benchmark settings and per-frame records, and `bench/bench.mjs` replaced the patching.
Its first quick pass (one run each, GPU) found three things the frame rate alone had
hidden:

- **Diminishing returns.** From 80,000 to 30,000 particles the frame drops from about
  3 ms to about 2.2 ms, and then stops: 16,000 is no faster. The floor is the rest of
  the frame's JavaScript (labels, the pulse, layout reads), about 1.5–2 ms that no
  particle count removes.
- **Pixels dominate the GPU.** At 2× device pixel ratio (5.2 million pixels instead of
  1.3 million) GPU time rises about sixfold and the frame rate halves. Every retina
  Mac and modern phone draws at that density, capped at 2× by the page.
- **The moose isn't the worst case.** On a project (Compete), Blood's step took
  about 5 ms against 2.2 ms on the moose: a project's form costs more to compute per
  particle, and the grass, which only the moose has, costs the GPU little.

It also found a limit of the instrument: at 2× pixels the two GPU timers added up to
more than the whole frame. Apple's GPUs are tile-based and overlap the passes of
consecutive frames, so a timer around one pass also counts work from its neighbours.
**GPU timer queries on these GPUs are for comparing configurations, not for absolute
budgets.**

### 6. The full run

Three runs of every configuration on both renderers, on the build with the grass and
without the disco lights or the skyline. The GPU half so far (median runs):

| GPU (M3) | Pixels | fps | Frame p50 | Blood step | GPU |
| --- | ---: | ---: | ---: | ---: | ---: |
| 80,000 particles | 1.3 M | 321 | 3.1 ms | 2.4 ms | 2.0 ms |
| 50,000 particles | 1.3 M | 414 | 2.4 ms | 1.7 ms | 2.0 ms |
| 30,000 particles | 1.3 M | 462 | 2.2 ms | 1.0 ms | 2.0 ms |
| 16,000 particles | 1.3 M | 475 | 2.3 ms | 0.5 ms | 1.9 ms |
| 80,000, half resolution | 0.3 M | 333 | 3.0 ms | 2.3 ms | 1.9 ms |
| 80,000, 2× density | 5.2 M | 149 | 6.6 ms | 2.9 ms | 12.6 ms |
| 80,000, on a project (Compete) | 1.3 M | 182 | 5.4 ms | 5.0 ms | 3.5 ms |

Half resolution gains almost nothing on the M3 (the frame is the simulation's), while
2× density more than doubles it: on a fast GPU, extra pixels are the expensive
direction, not fewer ones the cheap one.

The project row confirms the quick pass with three runs: on Compete, Blood's step
doubles (5.0 ms against 2.4 ms on the moose) and sets a frame rate of 182, the slowest
of any 1×-density configuration. The page's busiest moment for the simulation is not
its opening.

The software half (SwiftShader, the same 1440×900 page, medians of three runs):

| Software renderer | Pixels | fps | Frame p50 | Blood step | GPU scene | GPU post |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 80,000 particles | 1.3 M | 6.1 | 141 ms | 3.0 ms | 96 ms | 44 ms |
| 50,000 particles | 1.3 M | 6.6 | 134 ms | 1.9 ms | 90 ms | 45 ms |
| 30,000 particles | 1.3 M | 6.9 | 127 ms | 1.1 ms | 86 ms | 46 ms |
| 16,000 particles | 1.3 M | 7.6 | 126 ms | 0.6 ms | 85 ms | 47 ms |
| 80,000, half resolution | 0.3 M | 9.5 | 99 ms | 2.3 ms | 87 ms | 12 ms |
| 80,000, 2× density | 5.2 M | 3.1 | (see below) | 2.7 ms | 136 ms | 175 ms |
| 80,000, on a project | 1.3 M | 12.2 | 82 ms | 5.1 ms | 28 ms | 45 ms |

Chapter 4's verdict ("in software the frame follows the pixels") was only half right,
and splitting the frame into its GPU parts shows which half:

- **The post passes follow the pixels**, exactly: 44 ms at 1.3 M pixels, 12 ms at a
  quarter of them, 175 ms at four times as many.
- **The scene pass follows neither.** Five times fewer particles take it from 96 to
  85 ms; a quarter of the pixels leave it at 87 ms. What it does follow is the grass:
  on a project, which has no ground or grass, the scene takes 28 ms. **In a software
  renderer the grass is about 60 ms of a 141 ms frame, the largest single cost on the
  page**: ten thousand blades are thirty thousand vertices, each hashed, swayed and
  lit, and a CPU rasterizer pays for every one.
- So the page's adaptive quality, which lowers the resolution first, recovers the post
  passes' 44 ms and leaves the grass's 60 ms alone. On a device like this, thinning the
  grass first would be the better first move. (Chapter 7.)
- **Metrics disagree, sometimes.** At 2× density in software, the frame-gap percentiles
  read 16 ms while the frame rate (3.1 fps) and the CPU frame time (309 ms) agree with
  each other. Frames that slow arrive irregularly enough that the gap record no longer
  describes them; the cause isn't pinned down. Cross-checking three measures of the
  same thing is what caught it, which is why the harness records all three.

### 7. What the numbers change

The measurements turn into three changes, in order of value:

1. **Thin the grass before lowering the resolution** when frames are slow and Blood
   isn't the busy part, and drop it entirely as a last step before cutting particles.
   On the software renderer that recovers up to 60 ms of a 141 ms frame; on a GPU the
   grass is under a millisecond, so nothing is lost where it's cheap.
2. **Close the blind spot from chapter 3**: count persistent long frames as slow, and
   ignore only the gaps the page can explain (a hidden tab).
3. **Treat a project as the simulation's worst case**: Blood's step is twice the
   moose's there, so any particle budget should be set on a project, not the opening.

These are proposals with evidence attached, not yet changes; each will be measured
again with the same harness when it lands.

### 8. Should the grass stop swaying? An A/B that said no

A request to make the grass still came with a condition: measure it first. The
change is one line of the grass shader (the blade's lean loses its two sine terms
and keeps its fixed random tilt), so it made a clean A/B: two copies of the same
build, differing only in that line, measured with `npm run bench -- --only base
--dist <copy>` (80,000 particles on the moose, three runs each). To catch drift
(a laptop warming up over the session), the swaying build ran twice, before and
after the still one:

| Grass | GPU fps | GPU time | Software fps | Software frame p50 |
| --- | ---: | ---: | ---: | ---: |
| Swaying | 327.4 | 1.94 ms | 6.0 | 135 ms |
| Still | 325.6 | 1.94 ms | 6.4 | 133 ms |
| Swaying, again | 330.3 | 2.04 ms | 6.4 | 139 ms |

The still build falls between the two swaying runs on both renderers: the
difference is noise. Chapter 6 showed why it had to be: the grass's cost is that it
has thirty thousand vertices at all, and a blade's sway is two sines on one of its
three. The bracketing run is what makes "no difference" a result rather than a
guess: a single A then B would have shown a 1.5% gain on the software renderer
that the second A erased.

So the choice is the design's, not the frame budget's. (With reduced motion the
grass is already still: the page's clock stops.)

### 9. The skyline and the planes, measured before they ship

The skyline and lake (v0.4.3) add a full-screen pass behind the moose; the planes
add a little arithmetic to it per pixel. Three builds of the main configuration
(80,000 particles on the moose, three runs each), bracketed by a repeat of the
first to catch drift:

| Build | GPU fps | GPU frame p50 | Software fps | Software frame p50 |
| --- | ---: | ---: | ---: | ---: |
| No skyline (v0.4.2's grass) | 320.3 | 3.1 ms | 6.3 | 136 ms |
| Skyline and lake (v0.4.3) | 318.6 | 3.1 ms | 5.9 | 150 ms |
| Skyline, lake and planes | 296.6 | 3.4 ms | 5.9 | 151 ms |
| No skyline, again | 321.2 | 3.1 ms | 6.2 | 134 ms |

Two readings, one of them misleading:

- **The skyline costs about 14 ms a frame on the software renderer** (136 → 150 ms,
  10%), as chapter 6 predicted for any full-screen pass there, and nothing measurable
  on the GPU. It draws only behind the moose, so the projects don't pay it.
- **The planes seemed to cost 9% on the GPU**, but the evidence didn't fit: their GPU
  time and Blood's step were unchanged, and the bracketing run showed no drift. So the
  GPU half was run again, interleaved, twice each:

| GPU only, interleaved | fps | Frame p50 |
| --- | ---: | ---: |
| Skyline | 327.0 | 3.1 ms |
| Skyline and planes | 325.0 | 3.1 ms |
| Skyline | 320.9 | 3.1 ms |
| Skyline and planes | 323.2 | 3.1 ms |

  No difference: the 296.6 was an outlier. A median of three runs still lets one bad
  stretch through when the whole stretch is slow (here, likely something else on the
  machine for a minute), and only re-measuring caught it. **A result that disagrees
  with its own breakdown gets measured again before it gets written up.**

So both ship: the skyline at a known 10% on software renderers, the planes free.

### 10. A more anatomical moose, and the cost that moved to load time

The moose was reshaped to read as a moose rather than a deer: a tall hump over the
shoulders, a deep and narrow body (each torso capsule squeezed side to side), a short
thick neck with a mane, a heavy overhanging muzzle, a longer bell, bigger hooves. That
took 27 capsules instead of 22, and squeezing them made the skin's distance an
estimate, which is scaled down to stay a lower bound so particles settle onto the
skin without overshooting, at the price of more steps to settle.

None of it touches the frame: the particle count is the same, and each frame only
moves particles toward points chosen once. The cost moved to **load time**, where
every particle's place on the skin is found. Measured as the time from navigation to
the first drawn frame (three fresh browsers each, median):

| Build | GPU | Software renderer |
| --- | ---: | ---: |
| Before (22 capsules, 4 settling steps) | 217 ms | 261 ms |
| After, 6 settling steps | 316 ms | 366 ms |
| After, 5 settling steps | 289 ms | 345 ms |

Six steps were the first that passed the skin test (every particle within 0.02 of
the skin); five pass it too and save 25 ms, so the page ships with five. Growth runs
in 24 ms slices between frames of the browser, so the page stays responsive either
way; what a visitor waits for is the first frame, 75 ms later than before.

The lesson is about where to look: a frame-rate benchmark would have reported no
change at all. Work that happens once has its own budget, and its own measurement.

---

## Results

The full table from the latest run is in
[bench/results/latest.md](../bench/results/latest.md), with every run in
`latest.json`.

### What they mean for the page

| Finding | So the page |
| --- | --- |
| On a GPU, Blood's step sets the pace; particles are the lever. | Cuts particles when Blood is the busy part (over 9 ms a frame). |
| In software, and on weak GPUs, pixels set the pace. | Lowers the resolution first otherwise, down to 60%, before touching particles. |
| Below about 30,000 particles, fixed costs dominate. | Stops cutting at 16,000: lower buys nothing measurable. |
| 2× pixel density is the costliest common case. | Caps the device pixel ratio at 2. |
| The grass is free on a GPU and the largest cost in software (about 60 ms of 141). | Draws it in one pass with a depth buffer, and thins it with the particles; chapter 7 proposes thinning it first. |

---

## Pitfalls: what would have given wrong numbers

- **Measuring the frame cap.** Headless Chromium and every real display cap frames.
  Uncap them, or report frame *time* under the cap instead of frame rate.
- **Letting the page adapt.** Adaptive quality is a feature for visitors and a bug for
  measurement: it moves the workload to wherever runs at 46 fps.
- **Averages.** They hide the hitches visitors feel; use p95 and p99.
- **Cold starts.** Shader compiles and JIT tiers make the first seconds unlike the rest.
- **Clocks that slow down.** The page's animation clock advances at most 34 ms a frame,
  so on a slow renderer "nine seconds in" is not nine seconds of animation. Screenshots
  and tests that wait for a moment in the animation must wait longer there.
- **Shared browsers.** In CI, one design wedged the software renderer and every test
  after it in the same browser failed; each test (and each benchmark run) now gets a
  browser process of its own.
- **Trusting GPU timers absolutely.** They resolve asynchronously, can be voided (the
  `GPU_DISJOINT_EXT` flag), and on tile-based GPUs overlap neighbouring work.
- **Software rendering as a stand-in for "slow".** SwiftShader is right about being
  pixel-bound and wrong about everything else; it is a proxy for a weak GPU, not a
  model of one.
- **Guessing.** See chapter 1.

---

## Not measured yet

- **Real phones**, where thermal throttling over minutes matters more than a 5-second
  sample. Chromium's remote debugging can drive the same harness on an Android phone.
- **Other browsers.** Safari has no timer queries, and Firefox exposes them differently.
- **Memory and power.** The CPU side holds 26 floats a particle (104 bytes: 8.3 MB
  at 80,000), plus the GPU's copy of what it draws; battery cost is unmeasured.
- **The changes in chapter 7** are proposed with evidence, not yet made.
- **A performance budget in CI.** GitHub's runners are too noisy for a pass/fail
  frame-rate check; a trend (the harness on a schedule, results kept as artifacts)
  would catch regressions without failing builds on noise.
