# MooseCodes portfolio

A portfolio landing page set in a small 3D city made of falling code. Each project's screenshot is a rooftop
billboard, and scrolling flies the camera from one to the next. It is written in
[Blood](https://github.com/anomalyco/blood) and drawn with WebGL 2.

Building needs Blood 0.0.25, Clang and `wasm-ld` (`brew install llvm lld` on macOS).

```sh
blood test                           # run the tests
./build.sh                           # build the site into dist/
python3 -m http.server 8000 -d dist  # view it at http://localhost:8000
```

- `content.blood`: the projects, bio and links. Edit this to change the text.
- `page.blood`: turns the content into `index.html` at build time
- `city.blood`: builds the city, billboards, moose and traffic
- `camera.blood`: where each billboard stands and how the camera flies
- `web/city.js`: loads the WebAssembly module and draws what it returns
- `web/style.css`, `web/img/`, `web/fonts/`: styles, screenshots and fonts (SIL Open Font License)

Without WebGL 2 or WebAssembly, the page shows the screenshots beside the text. With reduced motion
on, the camera jumps between stops and nothing else moves.

To add a project with a screenshot, add it to `tour()` in `content.blood`, give it a billboard in
`camera.blood`, and raise `STOPS` and `BOARD_COUNT`. The tests check that every billboard fits on
screen and that no building hides it.
