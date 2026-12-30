# Benchmark results

2026-12-30 on Apple M3, darwin 27.2.0. Median of 3 run(s) each; vsync and the frame-rate cap off; adaptive quality off.

- **gpu:** ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)
- **software:** ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)

| Renderer | Scene | Particles | Pixels drawn | fps | Frame p50 / p95 / p99 (ms) | Blood step (ms) | CPU frame (ms) | GPU scene + post (ms) |
| --- | --- | ---: | ---: | ---: | --- | ---: | ---: | --- |
| gpu | moose | 80,000 | 1.30 M | 321.3 | 3.1 / 3.9 / 4.1 | 2.4 | 2.7 | 0.85 + 1.1 |
| gpu | moose | 50,000 | 1.30 M | 413.9 | 2.4 / 3.2 / 3.6 | 1.7 | 1.9 | 0.86 + 1.07 |
| gpu | moose | 30,000 | 1.30 M | 462.3 | 2.2 / 3.5 / 4.2 | 1 | 2 | 0.84 + 1.05 |
| gpu | moose | 16,000 | 1.30 M | 474.7 | 2.3 / 3.9 / 4.4 | 0.5 | 2.1 | 0.77 + 1.04 |
| gpu | moose | 80,000 | 0.32 M | 332.7 | 3 / 3.8 / 4.1 | 2.3 | 2.6 | 1.03 + 0.73 |
| gpu | moose | 80,000 | 5.18 M | 148.8 | 6.6 / 9 / 10 | 2.9 | 6 | 7.02 + 5.33 |
| gpu | project | 80,000 | 1.30 M | 181.9 | 5.4 / 6 / 6.7 | 5 | 5.2 | 1.43 + 2.04 |
| software | moose | 80,000 | 1.30 M | 6.1 | 140.5 / 181.9 / 184.6 | 3 | 142.6 | 96.35 + 44.48 |
| software | moose | 50,000 | 1.30 M | 6.6 | 133.7 / 154.4 / 165.6 | 1.9 | 136.5 | 90.13 + 44.67 |
| software | moose | 30,000 | 1.30 M | 6.9 | 126.7 / 160.7 / 170.4 | 1.1 | 127.7 | 85.74 + 45.77 |
| software | moose | 16,000 | 1.30 M | 7.6 | 125.9 / 148.5 / 183.6 | 0.6 | 127.4 | 85.4 + 46.95 |
| software | moose | 80,000 | 0.32 M | 9.5 | 99.3 / 205.8 / 208.5 | 2.3 | 98.8 | 86.67 + 12.13 |
| software | moose | 80,000 | 5.18 M | 3.1 | 16 / 16 / 16 | 2.7 | 308.6 | 136.38 + 174.75 |
| software | project | 80,000 | 1.30 M | 12.2 | 82.1 / 143.6 / 148.7 | 5.1 | 72.1 | 28.41 + 44.52 |
