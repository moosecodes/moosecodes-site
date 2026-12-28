# MooseCodes: The Soundstage

One unbroken camera move through a dark film studio. Each project is a miniature set that lights up as the camera
arrives, from an investigator's evidence wall to a quiz show. It is written in
[Blood](https://github.com/anomalyco/blood) and drawn with WebGL 2.

Building needs Blood 0.0.25, Clang and `wasm-ld` (`brew install llvm lld` on macOS).

```sh
blood test                           # run the tests
./build.sh                           # build the site into dist/
python3 -m http.server 8000 -d dist  # view it at http://localhost:8000
```

- `sets.blood`: the opening sign, the seven sets and the finale. Every prop is built from boxes, drums and balls.
- `stage.blood`: the camera's path, the lamps and their cues
- `shop.blood`: the tools that build and place props
- `web/index.html`: the captions for each scene
- `web/stage.js`: shadows, light beams, reflections, lens blur and film grade
- `web/fonts/`: Archivo (SIL Open Font License)

With reduced motion on, the picture cuts between still scenes. Without WebGL 2, the page shows the captions as
ordinary text. On a slow computer the page lowers its resolution.
