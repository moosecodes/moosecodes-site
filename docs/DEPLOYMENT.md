# Deploying moosecodes.net

The site is `dist/`: every design in the Blood workspace (`designs/`), each compiled to
WebAssembly and assembled by `./build.sh` into one site (the Organism at `/`, each other
design at `/<design>/`), built by CI for every release, served by one small, locked-down Caddy container
on the `yesterbox-prod-01` droplet, beside a second small container that emails the contact form. It deploys the same way as the other apps:
**push a `vX.Y.Z` tag and GitHub Actions does the rest.**

```
Internet ──443──> edge-caddy-1 (/opt/edge, host network)
                    └─ /opt/caddy-sites/moosecodes.caddy
                         moosecodes.net      → 127.0.0.1:8120 (this app)
                         www.moosecodes.net  → 301 to https://moosecodes.net
```

| What | Where |
|---|---|
| Releases | `/opt/moosecodes/releases/vX.Y.Z-<sha>` (newest 5, plus current and previous) |
| Live release | `/opt/moosecodes/current` (symlink) |
| Containers | `moosecodes-web-1`, image `moosecodes-web:<release>`, `127.0.0.1:8120`; `moosecodes-contact-1`, image `moosecodes-contact:<release>`, not published |
| Edge site file | `/opt/caddy-sites/moosecodes.caddy` (from `deploy/moosecodes.caddy`) |
| CI wrapper | `/usr/local/sbin/moosecodes-ci-deploy` |
| CI sudoers rule | `/etc/sudoers.d/moosecodes-ci` |
| CI key | `~deploy/.ssh/authorized_keys`, the line ending `moosecodes-github-actions` |
| Deploy lock | `/run/moosecodes-deploy.lock` |
| Secrets on the server | `/opt/moosecodes/contact.env` only (the contact form's Resend key and inbox); no data, no volumes |

## Files

| File | Runs where | Does |
|---|---|---|
| `deploy/Dockerfile` | droplet (build) | Copies `dist/`, `404.html` and `robots.txt` into `caddy:2.10.2-alpine` (nothing is compiled) and serves them as uid 65534 on :8080 |
| `deploy/Caddyfile` | in the container | Headers (CSP, nosniff, Referrer-, Permissions-Policy), cache lifetimes, `/health`, `/version.txt`, 404 page, `/api/contact` to the contact service |
| `contact/` | droplet (build), in the contact container | The contact form's backend (`server.py`, Python standard library): checks a message, rate-limits, sends it with Resend |
| `deploy/compose.production.yaml` | droplet | Read-only root, `cap_drop: [ALL]`, `no-new-privileges`, 64 MB, rotated logs, `127.0.0.1:8120` only |
| `deploy/moosecodes.caddy` | edge Caddy | `moosecodes.net` (HSTS, zstd/gzip, proxy) and the `www` redirect |
| `deploy/remote-deploy.sh` | droplet, as root | Preflight, unpack, build, start, health check, switch `current` or roll back, prune, install the site file |
| `deploy/deploy.sh` | your Mac | Manual deploy over the `yesterbox` alias (asks for your sudo password) |
| `deploy/ci/moosecodes-ci-deploy` | droplet, as root | The only command the CI key can run: a release name plus an archive on stdin |
| `deploy/ci/remote-install-ci.sh` | droplet, once, with sudo | Installs the wrapper, the sudoers rule and the CI key |
| `deploy/ci/install-ci-access.sh` | your Mac, once | Makes the CI key, runs the installer, sets the GitHub secrets, proves the lockdown |
| `deploy/tests/*.test.sh` | Docker (CI and local) | Test every branch of the two server scripts in a throwaway container |

## First-time setup

Do these once, in order.

### 1. DNS (GoDaddy)

At GoDaddy, in the DNS records for `moosecodes.net`:

1. Point the `@` A record at the droplet: the same address the subdomain
   records use. GoDaddy may show a new domain's record as "Parked"; replace
   that value. If there is more than one `@` A record, keep only this one.
2. Make sure domain Forwarding is off, or it can bring the parking records back.
3. Keep `www` as a CNAME to `@`.

Leave the subdomain records (compete, talent, rag-chatbot, yesterbox) alone.
Then wait until both of these print only the droplet's address:

```
dig +short moosecodes.net
dig +short www.moosecodes.net
```

Caddy can't get the TLS certificates until DNS points at the droplet. If you deploy
before it has propagated, Caddy keeps retrying on its own; watch it with:

```
ssh yesterbox 'docker logs edge-caddy-1 --since 10m 2>&1 | grep -i moosecodes'
```

### 2. The GitHub repo

```
gh repo create moosecodes/moosecodes-site --public --source . --remote origin \
  --description "Portfolio landing page for moosecodes.net" --homepage https://moosecodes.net
git push -u origin main
```

(For an existing repo: `gh repo edit moosecodes/moosecodes-site --homepage https://moosecodes.net`.)

### 3. CI access to the droplet (needs your sudo password once)

```
deploy/ci/install-ci-access.sh
```

It creates a fresh ed25519 key in a temp folder, pins the droplet's host key
(checked against your own trusted `yesterbox` connection), uploads the wrapper and
runs the installer with sudo (your one password prompt), stores the
`DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST` and `DEPLOY_USER` secrets on
`moosecodes/moosecodes-site`, and proves the key reaches the wrapper and nothing else.

It replaces only the `authorized_keys` line ending in `moosecodes-github-actions`;
Compete's `compete-github-actions` key and your own keys are left alone.
Re-run it any time to rotate the key.

### 4. The contact form's settings

The contact form emails messages through [Resend](https://resend.com), from an address
on `moosecodes.net` (a domain verified in Resend), to an admin inbox. The inbox address
and the key live only on the droplet, in one file that deploys never touch:

```bash
ssh yesterbox
umask 077
cat > /opt/moosecodes/contact.env <<'EOF'
RESEND_API_KEY=re_...                    # Resend → API Keys, "Sending access" to moosecodes.net
CONTACT_TO=you@example.com               # the admin inbox that receives messages
CONTACT_FROM=Moosecodes contact form <contact@moosecodes.net>
EOF
```

`/opt/moosecodes` belongs to `deploy`, so this needs no sudo. Compose reads it when it
starts the container, so apply a change with a deploy (or
`cd /opt/moosecodes/current && docker compose -f deploy/compose.production.yaml up -d contact`).
Without the file the form answers "isn't taking messages right now" and the rest of the
site is unaffected; each deploy notes it's missing. To test it, send a message from the
site and check `docker logs moosecodes-contact-1` for `contact: sent`.

## Deploy: push a tag

```
git switch main && git pull
git tag v0.1.0
git push origin v0.1.0
```

The **Deploy** workflow then:

1. Runs the full CI on the tagged commit, which includes `blood test` and building
   the site with `./build.sh` (the `dist` artifact).
2. Checks the tag is `vX.Y.Z`, exists, and its commit is on `main`.
3. Streams the tag's files plus that build (`scripts/pack-release.sh`) over SSH to
   the CI wrapper, with the release
   name `vX.Y.Z-<short sha>` as the only argument. The wrapper takes the lock,
   unpacks the archive in a root-owned temp dir and runs that release's
   `deploy/remote-deploy.sh`.
4. Polls `https://moosecodes.net/version.txt` until it reports that release and
   `/health` answers `ok`.

Only one deploy runs at a time, and a running deploy is never cancelled.

On the server, `remote-deploy.sh`:

- stops before changing anything if `edge-caddy-1` isn't running or `/opt/caddy-sites` is missing;
- unpacks to `/opt/moosecodes/releases/<name>`, builds and starts it with Docker Compose (project `moosecodes`);
- waits for `http://127.0.0.1:8120/health`. If healthy, points `current` at it; if not, prints the
  logs and starts the previous release again;
- keeps the newest 5 releases plus current and previous, and removes older ones and their images;
- if `deploy/moosecodes.caddy` changed, installs it, validates, reloads Caddy, and on either failure
  puts the previous file back and reloads again.

## Roll back

GitHub → **Actions** → **Deploy** → **Run workflow**, and enter an older tag
(for example `v0.1.3`). Tags with the Blood package at the top get today's CI first,
which builds their site. Older layouts ship as they were released: v0.2.2 and v0.2.3
kept the package in `organism/`, so the workflow builds it there with the Blood version
it pins; v0.2.0 and v0.2.1 have `site/` committed; v0.1.x build the Astro site in their
own Dockerfile. Each passed its own CI back then. A tag that was deployed recently still
has its image on the server, so it starts quickly.

From the terminal: `gh workflow run deploy.yml -f tag=v0.1.3 --repo moosecodes/moosecodes-site`.

## Deploy by hand

From this folder on your Mac (asks for the deploy user's sudo password):

```
deploy/deploy.sh v0.1.0    # a tag (same release name CI would use)
deploy/deploy.sh           # HEAD (uncommitted changes are not included)
```

It builds the ref's site with `./build.sh` (so it needs Blood, Clang and `wasm-ld`
locally), uploads the ref's files plus that build to `~/moosecodes-uploads` over the
`yesterbox` alias (set `DEPLOY_HOST` to use another) and runs `remote-deploy.sh` with sudo.

## Deploy a branch

GitHub → **Actions** → **Deploy a branch** → **Run workflow**, and enter a branch
(for example `control-room`). From the terminal:
`gh workflow run deploy-branch.yml -f branch=control-room --repo moosecodes/moosecodes-site`.

Every design is on `main` now, at its own path, so this is for a branch with
something new: a design branch (one Blood package at the top) or a branch of `main`
(the workspace). Either has a `./build.sh` that builds `dist/`, so the workflow runs
the same CI on the branch (its Blood tests,
`./build.sh`, then `tests/shared/` and the branch's own `tests/design/` under the
production CSP), and ships its `dist/` with **main's** deploy setup (Dockerfile,
Caddyfile, scripts), like a release, with the health check and rollback. A branch whose
CI fails isn't deployed. `matrix`, the old Astro site, isn't a Blood package and can't
be deployed this way (roll back to `v0.1.20` instead).

The live `version.txt` reads `<latest tag>-<the branch's commit>`. To go back to the
latest release, run **Deploy** with its tag.

## Checking on it

```
curl -s https://moosecodes.net/version.txt     # what's live
curl -s https://moosecodes.net/health          # ok
curl -sI https://www.moosecodes.net/           # 301 → https://moosecodes.net/
ssh yesterbox 'docker ps --filter name=moosecodes; ls -l /opt/moosecodes/current'
ssh yesterbox 'docker logs moosecodes-web-1 --since 1h'
```

## Running the container locally

```
MOOSECODES_VERSION=v0.0.0-local docker compose -f deploy/compose.production.yaml up -d --build
curl -s http://127.0.0.1:8120/health
curl -sD - -o /dev/null http://127.0.0.1:8120/
docker compose -f deploy/compose.production.yaml down
```
