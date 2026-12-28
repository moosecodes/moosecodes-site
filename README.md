# moosecodes.net: portfolio

A portfolio landing page set in a small 3D city made of falling code. Each project's screenshot is a rooftop billboard, and scrolling flies the camera from one to the next. It is written in [Blood](https://github.com/anomalyco/blood) and drawn with WebGL 2.

This is a design branch, `matrix-theme`, with the same layout as `main`: the Blood package at the top (`package.blood`, the `.blood` files, `web/` and `build.sh`, which builds the site into `dist/`), with the same deploy setup, CI and shared tests. What it draws and how: [docs/DESIGN.md](docs/DESIGN.md). The full project README, with the architecture and the deploy pipeline, is on `main`.

```bash
blood test           # the Blood package's tests
./build.sh           # the site, into dist/
npm ci && npm test   # dist/ under the production CSP (tests/shared, tests/design)
npm run serve        # view it at http://localhost:8000
```

To put this design live: **Actions → Deploy a branch** with `matrix-theme`. To go back: **Actions → Deploy** with the latest tag.
