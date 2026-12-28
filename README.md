# MooseCodes: The Control Room

The visitor sits at the console of a fictional machine. A selector switches between projects, a round tube draws each
one as a moving picture, and the needle points to the project's published figure. It is written in
[Blood](https://github.com/anomalyco/blood) and drawn with WebGL 2.

Building needs Blood 0.0.25, Clang and `wasm-ld` (`brew install llvm lld` on macOS).

```sh
blood test                           # run the tests
./build.sh                           # build the site into dist/
python3 -m http.server 8000 -d dist  # view it at http://localhost:8000
```

- `programs.blood`: the picture that each project draws on the tube
- `beam.blood`: strokes of the beam
- `console.blood`: the tube's warm-up, the needle and the knobs
- `web/index.html`: the projects and controls. Every control is a real button, link or slider.
- `web/console.js`: lights the hardware behind those controls, and makes the sounds
- `web/fonts/`: Barlow Condensed and Courier Prime (SIL Open Font License)

Sound is off until the visitor turns it on. With reduced motion on, each picture is drawn once and holds still.
Without WebGL 2, the page keeps the project list and the typed notes.
