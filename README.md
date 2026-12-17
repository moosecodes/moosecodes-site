# moosecodes.net

**My portfolio site, built and run like a production service: a static Astro site that ships 2.6 KB of JavaScript, sets a strict Content-Security-Policy with no exceptions, passes WCAG 2.2 AA in every theme, and deploys from a git tag to a hardened container on a server I run, with automatic rollback.**

**Live:** [moosecodes.net](https://moosecodes.net)

![Astro](https://img.shields.io/badge/Astro-static-FF5D01?logo=astro&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Caddy](https://img.shields.io/badge/Caddy-2.10-1F88C0?logo=caddy&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-locked%20down-2496ED?logo=docker&logoColor=white)
![WCAG](https://img.shields.io/badge/WCAG%202.2-AA-2ea44f)
![CSP](https://img.shields.io/badge/CSP-self%20only%20%2B%20Trusted%20Types-2ea44f)

![The moosecodes.net home page in the terminal theme](docs/screenshot.png)

A portfolio page is small, so I used it to show how I build software: every claim on this page is enforced by a test, a header or a script.

## What this project shows

- **Security by default:** the page loads nothing from other sites. The policy allows only same-origin files, with no inline scripts or styles, and Trusted Types are required. There is no backend, no cookies, no tracking and no secrets on the server.
- **Accessibility you can check:** axe runs on the production build in all 4 themes, in light and dark mode, and the build fails on any WCAG 2.2 AA violation, including color contrast.
- **Performance by design:** 11 KB of gzipped HTML, 7.6 KB of CSS and 2.6 KB of JavaScript. Screenshots are converted to AVIF and WebP at the sizes the layout needs, and everything in `/assets` is cached for a year.
- **Deploys that can't take the site down:** a version tag runs the full CI, ships to the server and health-checks the new release. If the check fails, the previous release starts again. The CI key can run exactly one command on the server.
- **Infrastructure tested like code:** the deploy scripts are checked with shellcheck, and every branch runs in a throwaway container in CI. CI also builds the production container with the production lockdown and checks its headers.

---

## System overview

One droplet hosts this site and my other apps. A shared Caddy at the edge handles TLS for every domain, and each app is a container listening only on `127.0.0.1`. The internet can reach the apps only through the edge.

```mermaid
flowchart LR
    V([Visitor]) -->|"HTTPS 443"| EDGE

    subgraph Droplet["DigitalOcean droplet"]
        EDGE["Edge Caddy<br/>TLS certificates, HSTS,<br/>compression, www redirect"]

        subgraph Web["moosecodes-web container"]
            direction TB
            C["Caddy as uid 65534<br/>security headers, cache rules,<br/>/health and /version.txt"]
            F[("Static build<br/>read-only")]
            C --> F
        end

        EDGE -->|"moosecodes.net<br/>127.0.0.1:8120"| C
        EDGE -.->|"other subdomains<br/>127.0.0.1:8080-8140"| OTHER["Other apps:<br/>Compete, Yesterbox,<br/>RAG Chatbot, Talent Match,<br/>Shortlinks, Cipher News"]
    end
```

Each layer has one job:

| Layer | Owns |
| --- | --- |
| **Edge Caddy** (shared) | Certificates, HSTS, compression, the `www` → apex redirect. This site adds its block as one file in `/opt/caddy-sites/`. |
| **Container Caddy** | The CSP and other security headers, cache lifetimes, the 404 page, `/health` and `/version.txt`. These live in the repo, so they're versioned and tested with the code. |
| **The image** | The whole release. There are no volumes, no env file and no data: rolling back means starting an older image. |

---

## How the page is built

All the content lives in two typed data files. Astro renders them to static HTML at build time, and the build also generates the images the page needs.

```mermaid
flowchart LR
    subgraph Source
        P["src/data/projects.ts<br/>project cards"]
        S["src/data/site.ts<br/>name, bio, links"]
        SH["src/assets/projects/<br/>screenshots"]
        T["src/styles/themes/<br/>4 themes as CSS variables"]
    end

    subgraph Build["astro build"]
        R["Static HTML<br/>no inline script or style"]
        IMG["sharp: AVIF and WebP<br/>at responsive sizes"]
        OG["og.png: a 1200x630<br/>collage of 4 screenshots"]
        ICONS["favicons and<br/>sitemap.xml"]
    end

    P & S --> R
    SH --> IMG
    SH --> OG
    T --> R
    R & IMG & OG & ICONS --> DIST[("dist/<br/>3.1 MB, hashed assets")]
    DIST --> IMAGE["Docker image<br/>caddy:2.10.2-alpine"]
```

- **Data checked before it renders.** `tests/data.test.ts` checks that slugs and orders are unique, that every URL is well-formed `https`, that Source links point at GitHub, and that every screenshot exists and has alt text.
- **Placeholders can't ship.** Any text still wrapped in `placeholder(...)` is highlighted in development, and the Deploy workflow refuses to release it.
- **The social preview is generated, not maintained.** `og.png` is drawn at build time from the first four project screenshots, so it never goes stale.

### Themes

There are four themes (**editorial**, **terminal**, **bold** and **warm**), each with light and dark modes. Every color, font, radius and spacing value is a CSS custom property: `tokens.css` names them, each theme sets them, and components use only the variables. Changing the production theme is one line in `src/config.ts`.

A small blocking script, about 700 bytes, applies `?theme=` and `?mode=` before the first paint, so there's no flash of the wrong theme. It's a same-origin file rather than an inline snippet, so the CSP never needs `'unsafe-inline'`. The terminal theme's falling-characters effect is a 1.9 KB script with these limits:

- It is off for visitors who prefer reduced motion.
- It starts only when the browser is idle and runs at about 20 frames a second.
- It pauses when it scrolls off screen or the tab is hidden.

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

    Dev->>GH: git push origin v0.1.15
    par Full CI on the tagged commit
        Note over GH: types, lint, data tests, build,<br/>axe + CSP + link checks
        Note over GH: shellcheck + deploy-script harnesses
        Note over GH: build and start the locked-down container
    and Release checks
        Note over GH: no placeholder text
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
    Site-->>GH: v0.1.15-sha, ok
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
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self';
                         font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self';
                         form-action 'self'; frame-ancestors 'none'; require-trusted-types-for 'script'
Strict-Transport-Security: max-age=31536000
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), ...
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
```

---

## Testing

CI runs everything below on every push. The Deploy workflow runs it all again on the tagged commit before it ships.

| Check | What it proves |
| --- | --- |
| `astro check` | TypeScript in strict mode across components and data. |
| ESLint, with the `jsx-a11y` rules | Accessibility mistakes are caught in the markup before it renders. |
| Vitest (`tests/data.test.ts`) | Every project has valid URLs, a real screenshot with alt text, and no duplicate slugs, orders or tags. |
| Playwright + axe | No WCAG 2.2 AA violations on the home and 404 pages in every theme and mode (16 runs). Also checks that `?mode=` overrides the system setting, that terminal stays dark, that an unknown `?theme=` is ignored, the skip link, and no horizontal scrolling on a 360 px phone. |
| Production CSP in the browser | The page loads under the exact policy read from `deploy/Caddyfile` in every theme, with zero violations and zero console errors, including the canvas animation. |
| Link checks | Every local `href`, `src` and `srcset` on the built page loads. Every external link comes from the data files. Images below the fold load lazily, as AVIF or WebP. |
| Motion | The effect runs only in the terminal theme, stops when you switch away, and never runs for visitors who prefer reduced motion. |
| shellcheck + harnesses | Every branch of the server deploy script and the CI wrapper, run in a throwaway container: bad names, missing edge, failed health checks, rollback, pruning, Caddy reload failures. |
| Container | Builds the image, starts it with the production lockdown, then checks `/health`, `/version.txt` and the headers. |

---

## Run it locally

Requires Node.js 24.

```bash
npm install
npm run dev       # http://localhost:4321, with a theme switcher in the corner
npm run check     # everything CI runs on the site: types, lint, data tests, build, browser tests
```

Preview any theme on any URL with `?theme=terminal&mode=dark`.

To run the production container:

```bash
MOOSECODES_VERSION=v0.0.0-local docker compose -f deploy/compose.production.yaml up -d --build
curl -s http://127.0.0.1:8120/health
```

## Project layout

```text
src/
  data/           projects.ts and site.ts: all the content
  components/     project card, icons, generated patterns, theme switcher
  styles/         tokens.css, base.css, themes/ (one file per theme)
  scripts/        theme.js (before first paint), rain.js (terminal effect)
  pages/          index, 404, and build-time og.png, favicons, sitemap
tests/
  data.test.ts    content checks
  e2e/            axe, CSP, links and motion, on the production build
deploy/
  Dockerfile, Caddyfile, compose.production.yaml   the container
  moosecodes.caddy                                 the edge site block
  remote-deploy.sh, deploy.sh                      server deploy and manual deploy
  ci/                                              the forced-command wrapper and its installer
  tests/                                           harnesses for the deploy scripts
docs/DEPLOYMENT.md                                 first-time setup, rollback, operations
```

## Design decisions

| Decision | Why |
| --- | --- |
| **A static site, not a framework app** | A portfolio has nothing to compute per request. Static files have no runtime to patch and almost nothing to attack, and they're fast everywhere. |
| **Self-hosted on my own server, not a static host** | I run my other apps on the same droplet, so this site uses the same edge, deploy model and rollback. It shows I can operate the infrastructure, not just push to a platform. |
| **Headers set in the app container, not at the edge** | The policy is versioned with the code it protects, and the browser tests read it straight from `deploy/Caddyfile`. A change to either is tested against the other. |
| **Fonts bundled, not loaded from a CDN** | No third-party requests and a CSP that's `'self'` everywhere. The default theme's fonts are preloaded so text doesn't shift. |
| **Releases are immutable images** | Rollback is starting an older image, which takes seconds. No migration or data to reconcile. |
| **Content in typed data files** | Adding a project is one object, checked by the type system and the data tests. No CMS to secure. |

Operational details (first-time setup, rolling back, manual deploys) are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
