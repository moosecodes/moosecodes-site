# Benchmark results: ab-sway-2

2026-12-30 on Apple M3, darwin 27.2.0, build `/private/tmp/claude-501/s/581693797102/scratchpad/ab/sway`. Median of 3 run(s) each; vsync and the frame-rate cap off; adaptive quality off.

- **gpu:** ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)
- **software:** ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)

| Renderer | Scene | Particles | Pixels drawn | fps | Frame p50 / p95 / p99 (ms) | Blood step (ms) | CPU frame (ms) | GPU scene + post (ms) |
| --- | --- | ---: | ---: | ---: | --- | ---: | ---: | --- |
| gpu | moose | 80,000 | 1.30 M | 330.3 | 3 / 3.7 / 4 | 2.4 | 2.6 | 0.87 + 1.12 |
| software | moose | 80,000 | 1.30 M | 6.4 | 138.6 / 164.8 / 188.1 | 3.1 | 139.7 | 93.63 + 44.48 |
