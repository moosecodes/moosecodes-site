# MooseCodes: The Organism

One living thing made of light. A heartbeat in the dark gathers 80,000 particles into a moose that breathes,
turns its head toward the pointer and scatters when clicked. It is written in
[Blood](https://github.com/anomalyco/blood) and drawn with WebGL 2.

As the page scrolls, the same particles leave the moose and form each of nine projects: agents gathering a report,
mail falling into order, a question finding its passages, candidates sorting themselves, clicks crossing a globe,
feeds filling a front page, a chat solving a phrase, a password sealed into a vault and likes rising from a LIVE
stream. Then they flow back into the moose. The camera circles once
on the way, so the last view matches the first.

Building needs Blood 0.0.26, which the workspace pins (`workspace.blood` at the top of the repo), Clang and `wasm-ld` (`brew install llvm lld` on macOS).

```sh
blood test                           # run the tests
./build.sh                           # build the site into dist/
python3 -m http.server 8000 -d dist  # view it at http://localhost:8000
```

- `anatomy.blood`: the moose's bones, antlers and blood vessels
- `organism.blood`: the particles, heartbeat, head, camera and the change from one form to the next
- `forms.blood`: the nine projects' shapes and what their notes point to
- `globe.blood`, `glyphs.blood`: the world's land, and letters made of strokes
- `web/organism.js`: loads the WebAssembly module and lights what it returns
- `web/index.html`, `web/style.css`: the words and their layout
- `web/fonts/`: Bodoni Moda and Schibsted Grotesk (SIL Open Font License)

To add a project, add its section and pulse link in `index.html`, raise `FORMS`, and give it a shape in `mark` and
`form_anchor`.

With reduced motion on, each finished form is shown without moving. Without WebGL 2, the page shows the words alone.
On a slow computer the page lowers its resolution or its particle count, whichever is holding it back.
