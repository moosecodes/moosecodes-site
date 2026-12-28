# moosecodes.net

**My portfolio site, run like a production service. The page is *The Organism*: 80,000 particles, shaped by a WebAssembly module written in Blood and lit with WebGL 2, that form a moose and then each of my projects as you scroll. This repo serves it from a locked-down container behind a strict Content-Security-Policy, and deploys it from a git tag with automatic rollback.**

**Live:** [moosecodes.net](https://moosecodes.net)

![WebAssembly](https://img.shields.io/badge/WebAssembly-Blood-654FF0?logo=webassembly&logoColor=white)
![WebGL 2](https://img.shields.io/badge/WebGL-2-990000?logo=webgl&logoColor=white)
![Caddy](https://img.shields.io/badge/Caddy-2.10-1F88C0?logo=caddy&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-locked%20down-2496ED?logo=docker&logoColor=white)
![WCAG](https://img.shields.io/badge/WCAG%202.2-AA-2ea44f)
![CSP](https://img.shields.io/badge/CSP-self%20only%20%2B%20Trusted%20Types-2ea44f)

![The opening: a moose made of glowing particles beside the name MooseCodes, with notes on the right and a heartbeat line of projects along the bottom](docs/screenshot.jpg)

![Scrolled to Compete: the particles form a report surrounded by parallel researcher agents, beside the project's description and its 89.8% figure](docs/screenshot-compete.jpg)

## What this project shows

- **Graphics engineering in the browser:** a simulation in WebAssembly moves 80,000 particles in a few milliseconds a frame (the page shows the live figure in its corner), and WebGL 2 lights them with depth of field, bloom and tone mapping. On a slow device the page lowers its resolution or its particle count, whichever is holding it back.
- **Security that holds with WebAssembly:** the page loads nothing from other sites. Scripts, styles, fonts and the module all come from this origin, with no inline scripts or styles, and Trusted Types are required. The policy's one addition for WebAssembly, `'wasm-unsafe-eval'`, lets the page compile its own module and nothing else.
- **Accessible as well as animated:** the words are ordinary HTML, so the page works without WebGL or JavaScript. With reduced motion on, each finished form is shown without moving. axe checks the page in CI for WCAG 2.2 AA.
- **Small:** about 37 KB gzipped for the page, styles, script and WebAssembly module, plus 92 KB for two fonts.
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

        EDGE -->|"moosecodes.net<br/>127.0.0.1:8120"| C
        EDGE -.->|"other subdomains<br/>127.0.0.1:8080-8140"| OTHER["Other apps:<br/>Compete, Yesterbox,<br/>RAG Chatbot, Talent Match,<br/>Shortlinks, Cipher News"]
    end
```

| Layer | Owns |
| --- | --- |
| **Edge Caddy** (shared) | Certificates, HSTS, compression, the `www` → apex redirect. This site adds its block as one file in `/opt/caddy-sites/`. |
| **Container Caddy** | The CSP and other security headers, cache lifetimes, the 404 page, `/health` and `/version.txt`. They live in this repo, so they're versioned and tested with the site. |
| **The image** | The whole release. There are no volumes, no env file and no data: rolling back means starting an older image. |

---

## How the page works

The repo is a standard Blood package: `package.blood` and the `.blood` files at the top, with `web/` (the HTML, CSS and JavaScript around the WebAssembly) and `build.sh`, which builds the site into `dist/`. The deploy setup, tests and CI sit beside it. CI installs the Blood release `package.blood` pins (checksum-verified) with Clang and `wasm-ld`, runs the package's tests, and builds the site; every release ships that build. `dist/` is build output and never committed. Every design branch has this same layout (see below), so one CI and one deploy path serve them all.

```mermaid
flowchart LR
    subgraph Source["the Blood package"]
        SRC["anatomy, organism, forms,<br/>globe, glyphs (.blood)<br/>and their tests"]
        WEB["web/: index.html,<br/>style.css, organism.js, fonts"]
    end
    SRC -->|"blood test, check, lint"| OK{{"CI"}}
    SRC -->|"blood build<br/>Clang + wasm-ld"| WASM["organism.wasm<br/>no imports"]
    WASM & WEB -->|"./build.sh"| SITE[("dist/<br/>build output")]
    SITE --> TESTS["browser tests under<br/>the production CSP"]
    SITE --> IMAGE["Docker image<br/>caddy:2.10.2-alpine"]
```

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

    Dev->>GH: git push origin v0.2.0
    par Full CI on the tagged commit
        Note over GH: the live site under the production CSP,<br/>axe and link checks
    and
        Note over GH: shellcheck + deploy-script harnesses
    and
        Note over GH: build and start the locked-down container,<br/>check headers and the .wasm MIME type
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
    Site-->>GH: v0.2.0-sha, ok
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

The response headers, all checked in CI against a running container:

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
| Shared checks (`tests/shared/`, every design) | `dist/` loads in Chromium (WebGL 2 on SwiftShader, so CI needs no GPU) under the exact policy read from `deploy/Caddyfile`, with and without reduced motion, with zero violations and zero console errors; axe finds no WCAG 2.2 A or AA violations; every local file and in-page link works, and every external link is `https`. |
| Design checks (`tests/design/`, this design) | The Organism: Blood starts and moves the particles; with reduced motion the finished form shows without moving and the replay button is hidden; every project has a stop and a pulse link. |
| Container | Builds the image, starts it with the production lockdown, then checks `/health`, `/version.txt`, the headers, the `.wasm` MIME type, cache lifetimes and the 404 page. |
| shellcheck + harnesses | Every branch of the server deploy script and the CI wrapper, run in a throwaway container: bad names, missing edge, failed health checks, rollback, pruning, Caddy reload failures. |

---

## Updating the site

Needs Blood 0.0.26 (the version `package.blood` pins; `blood` switches to it), Clang 16+ and `wasm-ld`. The design itself is described in [docs/DESIGN.md](docs/DESIGN.md).

```bash
blood test        # the Blood package's tests
./build.sh        # the site, into dist/
npm ci && npm test   # dist/ under the production CSP: shared and design checks
npm run serve     # view it at http://localhost:8000
```

Commit the source, push, and tag a release: CI builds and ships the site. To run the production container locally (after `./build.sh`):

```bash
MOOSECODES_VERSION=v0.0.0-local docker compose -f deploy/compose.production.yaml up -d --build
curl -s http://127.0.0.1:8120/health
```

## Project layout

```text
package.blood         the Blood package: its manifest (pins the toolchain)
*.blood, *_tests.blood  the design's source and its Blood tests
web/                  the HTML, CSS, JavaScript and fonts around the WebAssembly
build.sh              builds the site into dist/ (build output, not committed)
tests/
  shared/             what every design passes: production CSP, axe, links
  design/             this design's own checks
scripts/pack-release.sh  a release archive: the ref's files plus dist/
.github/actions/      installing Blood in CI; base images with a cache and fallbacks
deploy/
  Dockerfile, Caddyfile, compose.production.yaml   the container
  404.html, robots.txt                             served alongside dist/
  moosecodes.caddy                                 the edge site block
  remote-deploy.sh, deploy.sh                      server deploy and manual deploy
  ci/                                              the forced-command wrapper and its installer
  tests/                                           harnesses for the deploy scripts
docs/DESIGN.md        this design: what it draws and how
docs/DEPLOYMENT.md    first-time setup, rollback, operations
```

## Design decisions

| Decision | Why |
| --- | --- |
| **Built in CI, from source in this repo** | What ships always matches the source: CI tests the Blood package, builds the site once, and every later check and the release use that same build. The toolchain stays out of the image and off the server, which only copy and serve files. |
| **`'wasm-unsafe-eval'`, and nothing looser** | It is the narrowest grant WebAssembly needs: it allows compiling modules, not `eval()` or inline scripts, and `connect-src 'self'` means the only module that can load is this site's own. |
| **A static site, not a framework app** | A portfolio has nothing to compute per request. Static files have no runtime to patch and almost nothing to attack, and they're fast everywhere. |
| **Self-hosted on my own server, not a static host** | I run my other apps on the same droplet, so this site uses the same edge, deploy model and rollback. |
| **Headers set in the app container, not at the edge** | The policy is versioned with the site it protects, and the browser tests read it straight from `deploy/Caddyfile`. A change to either is tested against the other. |
| **Releases are immutable images** | Rollback is starting an older image, which takes seconds. No migration or data to reconcile. |

Operational details (first-time setup, rolling back, manual deploys) are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Other designs, on their own branches

The other designs the Blood project explored are branches here too, each with its history and the same layout as `main`: its own Blood package, `web/`, `docs/DESIGN.md` and `tests/design/`, with the same deploy setup, CI and shared tests.

| Branch | The design |
| --- | --- |
| `city-landing-page` | A 3D city of portfolio projects |
| `matrix-theme` | The city, in a Matrix theme |
| `control-room` | The Control Room |
| `soundstage` | The Soundstage |
| `blood-scaffold` | The first scaffold, before any of them |

To preview one: `git switch control-room && ./build.sh && npm run serve`, then `git switch main` to come back. To put one live: **Actions → Deploy a branch** with its name (its CI must pass first), and **Actions → Deploy** with the latest tag to go back. The tag `blood-start` marks where the Blood site replaced the Astro one.

## The previous site: the `matrix` branch

The site before The Organism, an Astro build with four themes (the neon terminal one live), lives on the `matrix` branch, exactly as it was at its last release, `v0.1.20`. To preview it:

```bash
git switch matrix
npm ci            # its own dependencies (Astro); run it again after switching back
npm run dev       # http://localhost:4321, with a theme switcher in the corner
```

`git switch main && npm ci` comes back. It isn't a Blood package, so it can't go live through **Deploy a branch**; rolling back to `v0.1.20` puts it live.
