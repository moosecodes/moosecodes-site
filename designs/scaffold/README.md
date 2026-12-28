# Moosecodes

A landing page written in [Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly.

Building needs Blood 0.0.25, Clang and `wasm-ld` (`brew install llvm lld` on macOS).

```sh
blood test                           # run the tests
./build.sh                           # build the site into dist/
python3 -m http.server 8000 -d dist  # view it at http://localhost:8000
```

- `main.blood`: the app and its content
- `web/host.js`: loads the module and connects it to the page
- `web/index.html`: the page and its styles
