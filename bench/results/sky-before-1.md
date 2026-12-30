# Benchmark results: sky-before-1

2026-12-30 on Apple M3, darwin 27.2.0, build `/private/tmp/claude-501/s/581693797102/scratchpad/ab2/before`. Median of 3 run(s) each; vsync and the frame-rate cap off; adaptive quality off.

- **gpu:** ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)
- **software:** ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)

| Renderer | Scene | Particles | Pixels drawn | fps | Frame p50 / p95 / p99 (ms) | Blood step (ms) | CPU frame (ms) | GPU scene + post (ms) |
| --- | --- | ---: | ---: | ---: | --- | ---: | ---: | --- |
| gpu | moose | 80,000 | 1.30 M | 320.3 | 3.1 / 4.1 / 4.5 | 2.4 | 2.6 | 0.94 + 1.24 |
| software | moose | 80,000 | 1.30 M | 6.3 | 136 / 162.4 / 185.9 | 3 | 137.7 | 92.87 + 45.32 |
