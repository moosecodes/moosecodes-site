#!/usr/bin/env bash
# Runs ON THE DROPLET as root, started by deploy/deploy.sh (manual, via sudo) or by
# /usr/local/sbin/moosecodes-ci-deploy (GitHub Actions):
#
#   sudo bash remote-deploy.sh <release-name> <path-to-release.tar.gz>
#
# 0. Stops before changing anything if the edge Caddy (edge-caddy-1) isn't running
#    or /opt/caddy-sites is missing
# 1. Unpacks the release to /opt/moosecodes/releases/<release-name>
# 2. Builds and starts it (docker compose, project "moosecodes")
# 3. Waits for /health on 127.0.0.1:8120, then points `current` at the release
#    (or starts the previous release again if the health check fails)
# 4. Keeps the newest 5 releases (plus current and previous) and their images
# 5. If deploy/moosecodes.caddy changed, installs it as /opt/caddy-sites/moosecodes.caddy,
#    validates and reloads Caddy, and puts the previous file back if either fails
#
# The app keeps no data. Its one secret is the contact form's settings,
# /opt/moosecodes/contact.env (Resend key, admin inbox), which deploys leave alone.
set -euo pipefail

RELEASE_NAME="${1:-}"
TARBALL="${2:-}"
BASE=/opt/moosecodes
OWNER="${SUDO_USER:-deploy}"
BIND=127.0.0.1               # the edge Caddy uses host networking
PORT=8120
HEALTH_URL="http://$BIND:$PORT/health"
EDGE=edge-caddy-1            # the Caddy container, from /opt/edge
EDGE_CONFIG=/etc/caddy/Caddyfile
SITES_DIR=/opt/caddy-sites   # imported by the edge Caddy
SITE_FILE="$SITES_DIR/moosecodes.caddy"
DOMAIN=moosecodes.net
KEEP=5

[ "$(id -u)" -eq 0 ] || { echo "Run with sudo."; exit 1; }
log() { printf '\n==> %s\n' "$*"; }

# The name becomes a directory and an image tag: allow only plain names.
if [[ ! "$RELEASE_NAME" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$ ]]; then
  echo "Bad release name: '$RELEASE_NAME'. Nothing was changed."
  exit 1
fi

# ------------------------------------------------------------ 0. preflight
# Nothing below is safe without the edge: the app only listens on 127.0.0.1.
if [ "$(docker inspect -f '{{.State.Running}}' "$EDGE" 2>/dev/null)" != "true" ]; then
  echo "$EDGE isn't running. This app needs the /opt/edge Caddy; start it first."
  echo "Nothing was changed."
  exit 1
fi
[ -d "$SITES_DIR" ] || { echo "$SITES_DIR is missing (it should come with /opt/edge). Nothing was changed."; exit 1; }
[ -f "$TARBALL" ] || { echo "Release archive not found: $TARBALL. Nothing was changed."; exit 1; }

# --------------------------------------------------------------- 1. release
log "Unpacking $RELEASE_NAME"
install -d -o "$OWNER" -g "$OWNER" "$BASE" "$BASE/releases"
RELEASE="$BASE/releases/$RELEASE_NAME"
rm -rf "$RELEASE"
install -d -o "$OWNER" -g "$OWNER" "$RELEASE"
tar -xzf "$TARBALL" -C "$RELEASE"
chown -R "$OWNER:$OWNER" "$RELEASE"
touch "$RELEASE"   # tar can restore an older mtime on the dir; pruning sorts by mtime
rm -f "$TARBALL"

PREVIOUS=""
[ -L "$BASE/current" ] && PREVIOUS="$(readlink -f "$BASE/current")"

compose() {
  local dir="$1"; shift
  (cd "$dir" && MOOSECODES_VERSION="$(basename "$dir")" MOOSECODES_BIND="$BIND" MOOSECODES_PORT="$PORT" \
    docker compose -f deploy/compose.production.yaml "$@")
}

# ------------------------------------------------------------ 2. build, run
log "Building the images"
compose "$RELEASE" build
log "Starting the containers"
compose "$RELEASE" up -d --remove-orphans

# ---------------------------------------------------------- 3. health check
log "Waiting for health check on $HEALTH_URL"
healthy=""
for _ in $(seq 1 30); do
  if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then healthy=1; break; fi
  sleep 2
done

if [ -z "$healthy" ]; then
  echo "Health check failed. Recent logs:"
  compose "$RELEASE" logs --tail 60 || true
  if [ -n "$PREVIOUS" ] && [ -d "$PREVIOUS" ]; then
    log "Restoring previous release $(basename "$PREVIOUS")"
    compose "$PREVIOUS" up -d --remove-orphans
  else
    echo "No previous release to restore; the failed container is left running for debugging."
  fi
  exit 1
fi
ln -sfn "$RELEASE" "$BASE/current"
echo "Live: $(curl -fsS "http://$BIND:$PORT/version.txt" 2>/dev/null || echo "$RELEASE_NAME")"
[ -f "$BASE/contact.env" ] || echo "Note: $BASE/contact.env is missing, so the contact form answers 503 (docs/DEPLOYMENT.md)."

# ------------------------------------------------------------ 4. pruning
# Keep the newest $KEEP releases (never this one or the one it replaced), and
# only the images that belong to them.
# shellcheck disable=SC2012  # release names are checked above: no odd characters
ls -1dt "$BASE"/releases/* | tail -n +$((KEEP + 1)) | while read -r old; do
  [ "$old" = "$RELEASE" ] || [ "$old" = "$PREVIOUS" ] || rm -rf "$old"
done
docker images --format '{{.Repository}}:{{.Tag}}' | { grep -E '^moosecodes-(web|contact):' || true; } | while read -r image; do
  [ -d "$BASE/releases/${image#*:}" ] || docker rmi "$image" >/dev/null 2>&1 || true
done
docker image prune -f >/dev/null

# ----------------------------------------------------------------- 5. Caddy
# The edge Caddy imports every /opt/caddy-sites/*.caddy file. Install this
# site's block there, never in /opt/edge or another app's file.
SITE_SRC="$RELEASE/deploy/moosecodes.caddy"
if cmp -s "$SITE_SRC" "$SITE_FILE"; then
  log "Caddy already serves $DOMAIN"
else
  log "Installing $SITE_FILE"
  BACKUP=""
  if [ -f "$SITE_FILE" ]; then
    BACKUP="$(mktemp)"
    cp -p "$SITE_FILE" "$BACKUP"
  fi
  restore_site() {
    if [ -n "$BACKUP" ]; then mv "$BACKUP" "$SITE_FILE"; else rm -f "$SITE_FILE"; fi
  }
  install -m 644 -o root -g root "$SITE_SRC" "$SITE_FILE"

  if ! output="$(docker exec "$EDGE" caddy validate --config "$EDGE_CONFIG" --adapter caddyfile 2>&1)"; then
    echo "$output" | tail -20
    echo "New site file failed validation; restored the previous one. Caddy was not reloaded."
    restore_site
    exit 1
  fi
  if ! output="$(docker exec "$EDGE" caddy reload --config "$EDGE_CONFIG" --adapter caddyfile 2>&1)"; then
    echo "$output" | tail -20
    echo "Caddy reload failed; restored the previous site file."
    restore_site
    # Reload again so Caddy runs exactly the restored files.
    docker exec "$EDGE" caddy reload --config "$EDGE_CONFIG" --adapter caddyfile >/dev/null 2>&1 || true
    exit 1
  fi
  [ -z "$BACKUP" ] || rm -f "$BACKUP"
  echo "Caddy reloaded."
fi

log "Deployed $RELEASE_NAME"
