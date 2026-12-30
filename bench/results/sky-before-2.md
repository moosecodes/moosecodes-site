# Benchmark results: sky-before-2

2026-12-30 on Apple M3, darwin 27.2.0, build `/private/tmp/claude-501/s/581693797102/scratchpad/ab2/before`. Median of 3 run(s) each; vsync and the frame-rate cap off; adaptive quality off.

- **gpu:** ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)
- **software:** ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)

| Renderer | Scene | Particles | Pixels drawn | fps | Frame p50 / p95 / p99 (ms) | Blood step (ms) | CPU frame (ms) | GPU scene + post (ms) |
| --- | --- | ---: | ---: | ---: | --- | ---: | ---: | --- |
| gpu | moose | 80,000 | 1.30 M | 321.2 | 3.1 / 3.9 / 4.2 | 2.4 | 2.7 | 0.99 + 1.24 |
| software | moose | 80,000 | 1.30 M | 6.2 | 134 / 155.3 / 184.9 | 3.1 | 141 | 93.53 + 44.07 |
