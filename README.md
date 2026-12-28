# MooseCodes: The Organism

One living thing made of light. A heartbeat in the dark gathers 80,000 particles into a moose that breathes,
turns its head toward the pointer and scatters when clicked. It is written in
[Blood](https://github.com/anomalyco/blood) and drawn with WebGL 2.

This branch holds the opening. The next step is the scroll, where the particles leave the moose and form each project.

Building needs Blood 0.0.25, Clang and `wasm-ld` (`brew install llvm lld` on macOS).

```sh
blood test                           # run the tests
./build.sh                           # build the site into dist/
python3 -m http.server 8000 -d dist  # view it at http://localhost:8000
```

- `anatomy.blood`: the moose's bones, antlers and blood vessels
- `organism.blood`: the particles, heartbeat, head and camera
- `web/organism.js`: loads the WebAssembly module and lights what it returns
- `web/index.html`, `web/style.css`: the words and their layout
- `web/fonts/`: Bodoni Moda and Schibsted Grotesk (SIL Open Font License)

With reduced motion on, the finished moose is shown without moving. Without WebGL 2, the page shows the words alone.
On a slow computer the page lowers its resolution, then its particle count.
