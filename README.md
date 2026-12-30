# moosecodes.net

**My portfolio site, run like a production service. *The Organism* is a Blood package compiled to WebAssembly: 80,000 particles that form a moose, then reshape into each of my projects as you scroll. This repo builds it, serves it from a locked-down container behind a strict Content-Security-Policy, emails its contact form through a second small container, and deploys from a git tag with automatic rollback.**

**Live:** [moosecodes.net](https://moosecodes.net)

![WebAssembly](https://img.shields.io/badge/WebAssembly-Blood-654FF0?logo=webassembly&logoColor=white)
![WebGL 2](https://img.shields.io/badge/WebGL-2-990000?logo=webgl&logoColor=white)
![Caddy](https://img.shields.io/badge/Caddy-2.10-1F88C0?logo=caddy&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-locked%20down-2496ED?logo=docker&logoColor=white)
![WCAG](https://img.shields.io/badge/WCAG%202.2-AA-2ea44f)
![CSP](https://img.shields.io/badge/CSP-self%20only%20%2B%20Trusted%20Types-2ea44f)

![The opening: a moose made of glowing particles beside the name MooseCodes, with notes on the right and a heartbeat line of projects along the bottom](docs/screenshot.jpg)

![Scrolled to Compete: the particles form a report surrounded by parallel researcher agents, beside the project's description and its 89.8% figure](docs/screenshot-compete.jpg)

![The last stop: the moose again, "Let's talk" with LinkedIn and GitHub links on the left, and the contact form on a dark glass panel on the right](docs/screenshot-contact.jpg)

## What this project shows

- **Performance measured, not guessed:** a benchmark harness (`npm run bench`) runs the page in a fresh browser per run, uncapped, with adaptive quality held off, and splits each frame into Blood's step, CPU and GPU time with WebGL timer queries. [docs/BENCHMARKING.md](docs/BENCHMARKING.md) chronicles what it found, including where an early guess was wrong.
- **Graphics engineering in the browser:** a simulation in WebAssembly moves 80,000 particles in a few milliseconds a frame (the page shows the live figure in its corner), and WebGL 2 lights them with depth of field, bloom and tone mapping. On a slow device the page lowers its resolution or its particle count, whichever is holding it back.
- **Security that holds with WebAssembly:** the page loads nothing from other sites. Scripts, styles, fonts and the module all come from this origin, with no inline scripts or styles, and Trusted Types are required. The policy's one addition for WebAssembly, `'wasm-unsafe-eval'`, lets the page compile its own module and nothing else.
- **Accessible as well as animated:** the words are ordinary HTML, so the page works without WebGL or JavaScript. With reduced motion on, each finished form is shown without moving. axe checks the page in CI for WCAG 2.2 AA.
- **Small:** about 42 KB gzipped for the page, styles, scripts, contact form and WebAssembly module, plus 100 KB for two fonts.
- **A contact form without a mail client:** the last section has a small form that posts to `/api/contact`, where a second locked-down container (Python's standard library, no packages) checks the message, applies a honeypot and rate limits, and emails it through Resend. The inbox address is a server setting, never sent to the page.
- **Deploys that can't take the site down:** a version tag runs the full CI, ships to the server and health-checks the new release. If the check fails, the previous release starts again. The CI key can run exactly one command on the server.

---

## System overview

One droplet hosts this site and my other apps. A shared Caddy at the edge handles TLS for every domain, and each app is a container listening only on `127.0.0.1`. The internet reaches the apps only through the edge.

```mermaid
flowchart LR
    V([Visitor]) -->|"HTTPS 443"| EDGE

    subgraph Droplet["DigitalOcean droplet"]
        EDGE["Edge Caddy<br/>TLS certificates, HSTS,<br/>compression, www redirect"]

        subgraph Web["moosecodes-web container"]
            direction TB
            C["Caddy as uid 65534<br/>security headers, cache rules,<br/>/health and /version.txt"]
            F[("dist/<br/>read-only")]
            C --> F
        end
        MAIL["moosecodes-contact container<br/>contact/server.py as uid 65534"]
        C -->|"/api/contact"| MAIL

        EDGE -->|"moosecodes.net<br/>127.0.0.1:8120"| C
        EDGE -.->|"other subdomains<br/>127.0.0.1:8080-8140"| OTHER["Other apps:<br/>Compete, Yesterbox,<br/>RAG Chatbot, Talent Match,<br/>Shortlinks, Cipher News"]
    end
    MAIL -->|"HTTPS"| RESEND(["Resend → admin inbox"])
```

| Layer | Owns |
| --- | --- |
| **Edge Caddy** (shared) | Certificates, HSTS, compression, the `www` → apex redirect. This site adds its block as one file in `/opt/caddy-sites/`. |
| **Container Caddy** | The CSP and other security headers, cache lifetimes, the 404 page, `/health` and `/version.txt`. They live in this repo, so they're versioned and tested with the site. |
| **The image** | The whole release. There are no volumes and no data: rolling back means starting an older image. |
| **The contact container** | `/api/contact` only: validation, a honeypot, a minimum fill-in time, rate limits per visitor (3 in 10 minutes) and overall (30 an hour), then Resend. Its one env file, `/opt/moosecodes/contact.env`, holds the Resend key and the admin inbox; without it the form answers 503 and the site carries on. |

---

## How the site works

The repo is a Blood workspace: `workspace.blood` pins the Blood release, and its one member, `designs/organism`, is a standard Blood package with its `.blood` files and tests, `web/` (the HTML, CSS and JavaScript around its WebAssembly) and a `build.sh` that builds it into its own `dist/`. The top-level `build.sh` (`site/assemble.py`) builds it, copies it to `dist/` and puts the contact form in place of the page's `<!-- contact -->` marker.

```mermaid
flowchart LR
    PKG["designs/organism<br/>(Blood package)"] -->|"blood test, check, lint"| OK{{"CI"}}
    PKG -->|"build.sh<br/>Clang + wasm-ld"| BUILD["organism.wasm,<br/>page, script, styles"]
    BUILD -->|"site/assemble.py:<br/>+ contact form"| SITE[("dist/")]
    SITE --> TESTS["browser tests"]
    SITE --> IMAGE["Docker image<br/>caddy:2.10.2-alpine"]
```

### The Organism

In the browser, each frame:

```mermaid
flowchart LR
    IN["Pointer and scroll<br/>(organism.js)"] --> STEP["organism_step<br/>(WebAssembly)"]
    STEP -->|"positions and colors<br/>in linear memory"| GL["WebGL 2: particles,<br/>bloom, depth of field,<br/>tone mapping"]
    GL --> SCREEN([The canvas])
    STEP -->|"where each note points"| SVG["SVG leader lines<br/>to the HTML notes"]
```

- **The module can only compute.** `organism.wasm` imports nothing, so it can't reach the network or the page. It allocates its own memory, grows the moose in 24 ms slices so the page stays responsive, and returns particle positions that `organism.js` uploads to the GPU.
- **Words stay HTML.** Headings, descriptions, figures and links are in `index.html`, so screen readers, search engines and visitors without WebGL get the whole page. The canvas and its leader lines are `aria-hidden`.
- **Motion is optional.** With `prefers-reduced-motion`, the page draws each finished form once, when it scrolls into view, and never animates.

### The contact form

```mermaid
sequenceDiagram
    actor V as Visitor
    participant P as The page (contact.js)
    participant C as Site Caddy
    participant S as Contact service
    participant R as Resend

    V->>P: name, email, message
    P->>C: POST /api/contact (JSON)
    Note over C: 16 KB body limit,<br/>sets X-Real-IP from the edge
    C->>S: forward
    Note over S: honeypot and fill-in time,<br/>validate fields,<br/>3 per visitor in 10 min, 30 an hour
    S->>R: email to the admin inbox,<br/>reply-to the visitor
    R-->>S: accepted
    S-->>P: 200 "Thanks! Your message is on its way."
```

- **Nothing to leak.** The inbox address and the Resend key are in `/opt/moosecodes/contact.env` on the server, read only by the contact container. The page posts to its own origin, so the security policy needs no change (`connect-src 'self'`, `form-action 'self'`).
- **Bots get a quiet no.** A filled honeypot or a form sent faster than a person types gets the same "Thanks!" as a real message, and nothing is sent.
- **Works without JavaScript.** It's an ordinary form that posts to `/api/contact`, which answers a plain page with a link back. With the script, the page stays put and shows the reply in a live region.
- **It sits beside the words.** On wide screens it stands to the right of "Let's talk"; on phones it goes under them, and that section scrolls like a page.

### Performance

The page runs on everything from a phone to a GPU-less CI runner, so it is measured
on both a real GPU and a software renderer, with the same harness
(`npm run bench`, [bench/bench.mjs](bench/bench.mjs)). The short version, from an M3:

| | GPU (Apple M3) | Software renderer (SwiftShader) |
| --- | --- | --- |
| Frame, 80,000 particles | 3.1 ms (321 fps uncapped) | 141 ms (6 fps) |
| What sets the pace | Blood's simulation (2.4 ms of the 3.1) | the grass (about 60 ms) and the full-screen passes (44 ms) |
| 80,000 → 16,000 particles | 3.1 → 2.3 ms; flat below 30,000 | 141 → 126 ms |
| A quarter of the pixels | no faster | 141 → 99 ms |
| Twice the pixel density | 3.1 → 6.6 ms | 141 → 309 ms |

The same page has two different bottlenecks depending on where it runs, which is why
its adaptive quality cuts particles when Blood is the busy part and resolution
otherwise. The full method, every result, the traps (frame caps, averages, adaptive
quality changing the workload mid-measurement, GPU timers on tile-based GPUs) and
the changes the numbers argue for are in [docs/BENCHMARKING.md](docs/BENCHMARKING.md).

---

## Release pipeline

Pushing a `vX.Y.Z` tag deploys it. The same workflow redeploys any older tag, which is how rollback works.

```mermaid
sequenceDiagram
    actor Dev as Me
    participant GH as GitHub Actions
    participant W as CI wrapper (server)
    participant D as remote-deploy.sh (server)
    participant Site as moosecodes.net

    Dev->>GH: git push origin v0.4.0
    par Full CI on the tagged commit
        Note over GH: Blood tests, then the page under the production CSP,<br/>axe, link and contact form checks
    and
        Note over GH: shellcheck, deploy-script harnesses,<br/>contact service unit tests
    and
        Note over GH: build and start both locked-down containers,<br/>check headers, the .wasm MIME type and /api/contact
    end
    Note over GH: tag is vX.Y.Z and its commit is on main
    GH->>W: ssh with git archive on stdin<br/>(the only argument is the release name)
    Note over W: validate the name, take the deploy lock,<br/>cap the archive at 50 MB
    W->>D: run this release's deploy script
    Note over D: preflight: the edge Caddy is up
    Note over D: unpack, docker compose build and up
    alt /health answers ok
        Note over D: point current at the new release,<br/>prune old releases and images
        Note over D: install the edge site file if it changed:<br/>validate, reload, restore on failure
    else health check fails
        Note over D: print logs, start the previous release again
    end
    loop up to 2 minutes
        GH->>Site: GET /version.txt and /health
    end
    Site-->>GH: v0.4.0-sha, ok
```

### Locking down the CI key

The GitHub Actions key isn't a shell login. On the server it is pinned to a single command:

```mermaid
flowchart LR
    K["CI SSH key<br/>authorized_keys: restrict,<br/>forced command"] --> SUDO["sudo rule<br/>for one script only"]
    SUDO --> WRAP["moosecodes-ci-deploy<br/>accepts vX.Y.Z-sha + a tarball"]
    WRAP --> RD["remote-deploy.sh<br/>from that release"]
    K -.->|"refused"| X["shell, port forwarding,<br/>any other command"]
```

`deploy/ci/install-ci-access.sh` sets all of this up in one run:

1. It makes a fresh key and pins the server's host key against my own trusted connection.
2. It installs the wrapper and the sudo rule, and stores the GitHub secrets.
3. It proves the key reaches the wrapper and nothing else.

Re-running it rotates the key.

---

## Container hardening

`deploy/compose.production.yaml` runs the site with the least it needs:

| Setting | Effect |
| --- | --- |
| `user: 65534:65534` | Runs as `nobody`. The site files are root-owned and read-only to it. |
| `read_only: true` | No writable filesystem, apart from two 1 MB tmpfs mounts Caddy expects. |
| `cap_drop: [ALL]` and `no-new-privileges` | No Linux capabilities. The Dockerfile strips the file capability from Caddy's binary, because the kernel won't run a capability-tagged binary under `no-new-privileges`. |
| `127.0.0.1:8120` only | Not reachable from the internet except through the edge. |
| `mem_limit: 64m`, `cpus: 0.25`, `pids_limit: 64` | One misbehaving container can't starve the other apps on the droplet. |
| Caddy `admin off` | No runtime config API inside the container. |
| The contact container | The same settings (uid 65534, read-only, no capabilities, 64 MB), and no published port at all: only the site's Caddy reaches it. |

The response headers. The container sets all but HSTS, which the edge adds, and CI checks them against a running container:

```text
Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self';
                         img-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none';
                         base-uri 'self'; form-action 'self'; frame-ancestors 'none';
                         require-trusted-types-for 'script'
Strict-Transport-Security: max-age=31536000
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), ...
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
```

`organism.wasm` is served as `application/wasm`, which `WebAssembly.instantiateStreaming` requires. The page and its script, styles and module keep their names from release to release, so they always revalidate; fonts, the icon and `robots.txt` are cached for a day.

---

## Testing

CI runs everything below on every push. The Deploy workflow runs it all again on the tagged commit before it ships.

| Check | What it proves |
| --- | --- |
| Blood (`blood test`, `check`, `lint`) | The forms stay inside their space, labels stay on screen, the camera ends where it began and never jumps, and the source checks and lints clean. Then the site is built, and every check below uses that build. |
| The page (`tests/site.spec.ts`) | The page loads in Chromium (WebGL 2 on SwiftShader, so CI needs no GPU) under the exact policy read from `deploy/Caddyfile`, with and without reduced motion, with zero violations, console errors or crashes; axe finds no WCAG 2.2 A or AA violations; every local file and in-page link works; every external link is `https`; the contact form passes axe, sends name, email, message and page to `/api/contact` and says so, and shows the server's reason when a message is refused; and on a wide screen the form stands to the right of the words, all on screen. Each test runs in a browser of its own. |
| The Organism (`tests/organism.spec.ts`) | Blood starts and moves the particles; the reduced-motion form; a stop and a pulse link for every project; the benchmark settings fix the particle count and resolution and record every frame, and without them the page keeps its defaults and records nothing. |
| Container | Builds both images, starts them with the production lockdown, then checks `/health`, `/version.txt`, the headers, the `.wasm` MIME type, cache lifetimes, the 404 page, and that `/api/contact` reaches the contact service (503 with no settings; 413 for an oversized body). |
| Contact service (`contact/test_server.py`) | A good message goes to the admin inbox with the visitor as reply-to; nothing is sent when unconfigured, for a filled honeypot or a too-quick form; bad fields are explained; a newline in the name can't reach the subject; rate limits per visitor and overall; JSON and plain-form replies; oversized and malformed bodies are refused. |
| shellcheck + harnesses | Every branch of the server deploy script and the CI wrapper, run in a throwaway container: bad names, missing edge, failed health checks, rollback, pruning, Caddy reload failures. |

---

## Updating the site

Needs Blood 0.0.26 (the version `workspace.blood` pins; `blood` switches to it), Clang 16+, `wasm-ld` and Python 3. The design is described in `designs/organism/README.md`.

```bash
blood test        # the Organism's Blood tests
./build.sh        # the site, in dist/
npm ci && npm test   # the page under the production CSP, in Chromium
npm run serve     # view it at http://localhost:8000 (static files only: the form can't send)
python3 -m unittest discover contact   # the contact service's tests
npm run bench     # frame times across particle counts, resolutions and renderers (docs/BENCHMARKING.md)
```

`cd designs/organism && ./build.sh` builds the design alone, into its own `dist/`, without the contact form.

Commit the source, push, and tag a release: CI builds and ships the site. To run the production container locally (after `./build.sh`):

```bash
MOOSECODES_VERSION=v0.0.0-local docker compose -f deploy/compose.production.yaml up -d --build
curl -s http://127.0.0.1:8120/health
```

Without a settings file the contact form answers 503 there, and sends nothing. To make it send, point `MOOSECODES_CONTACT_ENV` at a file like the server's (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#4-the-contact-forms-settings)).

## Project layout

```text
workspace.blood       the Blood workspace: designs/organism, and the toolchain pin
designs/organism/     the Organism: a Blood package (.blood files and tests, web/, build.sh, README)
site/
  assemble.py         builds the Organism into dist/ and adds the contact form
  contact.js, .css    the contact form (its markup: assemble.py)
contact/              the contact form's backend (server.py), its tests and Dockerfile
bench/
  bench.mjs           the benchmark harness (npm run bench)
  results/            its latest report, as JSON and a Markdown table
build.sh              ./build.sh: the whole site into dist/ (build output, not committed)
tests/
  site.spec.ts        the page: production CSP, axe, links, the contact form
  organism.spec.ts    the Organism's own checks
scripts/pack-release.sh  a release archive: the ref's files plus dist/
.github/actions/      installing Blood in CI; base images with a cache and fallbacks
deploy/
  Dockerfile, Caddyfile, compose.production.yaml   the container
  404.html, robots.txt                             served alongside dist/
  moosecodes.caddy                                 the edge site block
  remote-deploy.sh, deploy.sh                      server deploy and manual deploy
  ci/                                              the forced-command wrapper and its installer
  tests/                                           harnesses for the deploy scripts
docs/BENCHMARKING.md  how the page is measured, the results, and what they changed
docs/DEPLOYMENT.md    first-time setup (including the contact form's settings), rollback, operations
docs/*.jpg            the screenshots above
```

## Design decisions

| Decision | Why |
| --- | --- |
| **Built in CI, from source in this repo** | What ships always matches the source: CI tests the Blood package, builds the site once, and every later check and the release use that same build. The toolchain stays out of the image and off the server, which only copy and serve files. |
| **`'wasm-unsafe-eval'`, and nothing looser** | It is the narrowest grant WebAssembly needs: it allows compiling modules, not `eval()` or inline scripts, and `connect-src 'self'` means the only module that can load is this site's own. |
| **Static pages, plus one small service** | A portfolio has nothing to compute per request, so the site is static files: no runtime to patch and almost nothing to attack. The contact form is the one thing that needs a server, so it gets its own container with one endpoint, no packages (Python's standard library) and no published port. |
| **Self-hosted on my own server, not a static host** | I run my other apps on the same droplet, so this site uses the same edge, deploy model and rollback. |
| **Headers set in the app container, not at the edge** | The policy is versioned with the site it protects, and the browser tests read it straight from `deploy/Caddyfile`. A change to either is tested against the other. |
| **Email through Resend, not a mail server** | Running SMTP means deliverability, DNS reputation and abuse handling. Resend sends from `moosecodes.net` with DKIM and SPF, and the service only needs an HTTPS call. |
| **Releases are immutable images** | Rollback is starting an older image, which takes seconds. No migration or data to reconcile. |

Operational details (first-time setup, rolling back, manual deploys) are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## The design branches

The site once had six designs behind a theme switch (releases `v0.3.0` to `v0.3.3`); only the Organism remains on `main`. The others live on as branches, with the layout `main` had then (one Blood package at the top), and in `main`'s history.

| Branch | The design |
| --- | --- |
| `city-landing-page` | A 3D city of portfolio projects |
| `matrix-theme` | The city, in a Matrix theme |
| `control-room` | The Control Room |
| `soundstage` | The Soundstage |
| `blood-scaffold` | The first scaffold, before any of them |

They're archives. **Actions → Deploy a branch** can still put any of them live, and rolling back to `v0.3.3` brings back all six at their own paths. The tag `blood-start` marks where the Blood site replaced the Astro one.

## The previous site: the `matrix` branch

The site before The Organism, an Astro build with four themes (the neon terminal one live), lives on the `matrix` branch, exactly as it was at its last release, `v0.1.20`. To preview it:

```bash
git switch matrix
npm ci            # its own dependencies (Astro); run it again after switching back
npm run dev       # http://localhost:4321, with a theme switcher in the corner
```

`git switch main && npm ci` comes back. It isn't a Blood package, so it can't go live through **Deploy a branch**; rolling back to `v0.1.20` puts it live.
