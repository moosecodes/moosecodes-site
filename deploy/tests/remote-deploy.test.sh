#!/usr/bin/env bash
# Exercises deploy/remote-deploy.sh as root in a throwaway Debian container,
# with fake `docker`, `curl` and `sleep` commands, so every branch (edge down,
# failed health check, invalid or unreloadable site file, pruning) is tested
# without a droplet.
#
#   deploy/tests/remote-deploy.test.sh
#
# Needs Docker locally. Nothing outside the container is touched.
set -euo pipefail

if [ "${INSIDE_TEST_CONTAINER:-}" != "1" ]; then
  cd "$(dirname "$0")/../.."
  exec docker run --rm -e INSIDE_TEST_CONTAINER=1 -v "$PWD:/src:ro" -w /src "${MOOSECODES_REGISTRY:-docker.io/library}/debian:stable-slim" \
    bash /src/deploy/tests/remote-deploy.test.sh
fi

# ------------------------------------------------------------------ fakes
useradd -m deploy
FAKE=/fake; mkdir -p "$FAKE/bin"
export PATH="$FAKE/bin:$PATH" FAKE
LOG="$FAKE/calls.log"; : > "$LOG"

cat > "$FAKE/bin/docker" <<'FAKEDOCKER'
#!/usr/bin/env bash
echo "docker $* [cwd=$PWD version=${MOOSECODES_VERSION:-} port=${MOOSECODES_PORT:-}]" >> "$FAKE/calls.log"
case "$1" in
  inspect) [ -f "$FAKE/edge-down" ] && exit 1; echo true ;;
  images)  ls /opt/moosecodes/releases 2>/dev/null | sed 's/^/moosecodes-web:/'; echo "moosecodes-web:old-gone"; echo "compete-web:v1"; echo "other-app:1" ;;
  exec)
    site=/opt/caddy-sites/moosecodes.caddy
    case "$4" in
      validate) ! grep -q INVALID "$site" 2>/dev/null || { echo "Error: bad site"; exit 1; } ;;
      reload)   ! grep -q BADRELOAD "$site" 2>/dev/null || { echo "Error: reload refused"; exit 1; } ;;
    esac ;;
esac
exit 0
FAKEDOCKER
cat > "$FAKE/bin/curl" <<'FAKECURL'
#!/usr/bin/env bash
echo "curl $*" >> "$FAKE/calls.log"
[ -f "$FAKE/unhealthy" ] && exit 7
echo ok
FAKECURL
printf '#!/bin/sh\nexit 0\n' > "$FAKE/bin/sleep"
chmod +x "$FAKE"/bin/*

mkdir -p /opt/caddy-sites
echo "compete.moosecodes.net { }" > /opt/caddy-sites/compete.caddy   # another app's file
UPLOADS=/home/deploy/moosecodes-uploads
mkdir -p "$UPLOADS"

# Build a release tarball from the repo, optionally with a modified site block.
release() {
  local name="$1" site_extra="${2:-}" dir
  dir="$(mktemp -d)"
  cp -R /src/deploy "$dir/deploy"
  [ -z "$site_extra" ] || echo "# $site_extra" >> "$dir/deploy/moosecodes.caddy"
  tar -czf "$UPLOADS/$name.tar.gz" -C "$dir" .
}
deploy() {  # deploy <name>; captures output and exit status
  set +e
  OUT="$(SUDO_USER=deploy bash /src/deploy/remote-deploy.sh "$1" "$UPLOADS/$1.tar.gz" 2>&1)"
  STATUS=$?
  set -e
}

PASS=0
check() {  # check <description> <command...>
  local desc="$1"; shift
  if "$@"; then PASS=$((PASS + 1)); echo "  ok   $desc"
  else echo "  FAIL $desc"; echo "----- output -----"; echo "$OUT"; exit 1; fi
}
reloads() { grep -c "caddy reload" "$LOG" || true; }
current() { basename "$(readlink -f /opt/moosecodes/current)"; }
site_is() { cmp -s /opt/caddy-sites/moosecodes.caddy "$1"; }

# ------------------------------------------------------------------ tests
echo "bad release names"
for bad in "" "../etc" ".hidden" "a b" 'v1;rm'; do
  set +e; OUT="$(bash /src/deploy/remote-deploy.sh "$bad" /nonexistent 2>&1)"; STATUS=$?; set -e
  check "refuses '${bad:-<empty>}'" bash -c "[ $STATUS -ne 0 ] && grep -q 'Bad release name' <<<\"\$0\"" "$OUT"
done

echo "edge Caddy not running"
touch "$FAKE/edge-down"; release v0.0.1-aaaaaaa
deploy v0.0.1-aaaaaaa
check "exits non-zero" [ "$STATUS" -ne 0 ]
check "says nothing changed" grep -q "Nothing was changed" <<<"$OUT"
check "/opt/moosecodes not created" [ ! -e /opt/moosecodes ]
check "no compose calls" bash -c "! grep -q 'docker compose' $LOG"
rm "$FAKE/edge-down"

echo "sites dir missing"
mv /opt/caddy-sites /opt/caddy-sites.off
deploy v0.0.1-aaaaaaa
check "exits non-zero" [ "$STATUS" -ne 0 ]
check "says nothing changed" grep -q "Nothing was changed" <<<"$OUT"
check "/opt/moosecodes not created" [ ! -e /opt/moosecodes ]
mv /opt/caddy-sites.off /opt/caddy-sites

echo "first deploy"
release v0.1.0-1111111; deploy v0.1.0-1111111
check "succeeds" [ "$STATUS" -eq 0 ]
check "current -> v0.1.0-1111111" [ "$(current)" = v0.1.0-1111111 ]
check "release owned by deploy" [ "$(stat -c %U /opt/moosecodes/releases/v0.1.0-1111111)" = deploy ]
check "builds and starts with the release's version on port 8120" grep -q "compose -f deploy/compose.production.yaml up -d --remove-orphans \[cwd=/opt/moosecodes/releases/v0.1.0-1111111 version=v0.1.0-1111111 port=8120\]" "$LOG"
check "health checked on 127.0.0.1:8120/health" grep -q "curl -fsS http://127.0.0.1:8120/health" "$LOG"
check "site file installed" site_is /opt/moosecodes/releases/v0.1.0-1111111/deploy/moosecodes.caddy
check "site file is root-owned 644" [ "$(stat -c '%U %a' /opt/caddy-sites/moosecodes.caddy)" = "root 644" ]
check "Caddy validated then reloaded once" [ "$(reloads)" -eq 1 ]
check "tarball removed" [ ! -e "$UPLOADS/v0.1.0-1111111.tar.gz" ]
check "no env file or shared dir created" [ ! -e /opt/moosecodes/shared ]
check "other app's site file untouched" grep -qx "compete.moosecodes.net { }" /opt/caddy-sites/compete.caddy
ORIGINAL_SITE="$(mktemp)"; cp /opt/caddy-sites/moosecodes.caddy "$ORIGINAL_SITE"

echo "redeploy with an unchanged site file"
release v0.1.1-2222222; deploy v0.1.1-2222222
check "succeeds" [ "$STATUS" -eq 0 ]
check "skips Caddy" grep -q "Caddy already serves" <<<"$OUT"
check "no extra reload" [ "$(reloads)" -eq 1 ]
check "current -> v0.1.1-2222222" [ "$(current)" = v0.1.1-2222222 ]
check "image of a deleted release removed" grep -q "docker rmi moosecodes-web:old-gone" "$LOG"
check "other apps' images untouched" bash -c "! grep -qE 'rmi (other-app|compete-web)' $LOG"

echo "health check fails"
touch "$FAKE/unhealthy"; release v0.1.2-3333333 "changed but never installed"; deploy v0.1.2-3333333; rm "$FAKE/unhealthy"
check "exits non-zero" [ "$STATUS" -ne 0 ]
check "prints the logs" grep -q "compose -f deploy/compose.production.yaml logs --tail 60 \[cwd=/opt/moosecodes/releases/v0.1.2-3333333" "$LOG"
check "starts the previous release again" grep -q "up -d --remove-orphans \[cwd=/opt/moosecodes/releases/v0.1.1-2222222 version=v0.1.1-2222222" "$LOG"
check "current still v0.1.1-2222222" [ "$(current)" = v0.1.1-2222222 ]
check "site file untouched" site_is "$ORIGINAL_SITE"

echo "new site file fails validation"
release v0.1.3-4444444 "INVALID"; deploy v0.1.3-4444444
check "exits non-zero" [ "$STATUS" -ne 0 ]
check "reports the validation failure" grep -q "failed validation" <<<"$OUT"
check "previous site file restored" site_is "$ORIGINAL_SITE"
check "Caddy not reloaded" [ "$(reloads)" -eq 1 ]
check "the release itself is live (it passed health)" [ "$(current)" = v0.1.3-4444444 ]

echo "Caddy reload fails"
release v0.1.4-5555555 "BADRELOAD"; deploy v0.1.4-5555555
check "exits non-zero" [ "$STATUS" -ne 0 ]
check "reports the reload failure" grep -q "Caddy reload failed" <<<"$OUT"
check "previous site file restored" site_is "$ORIGINAL_SITE"
check "reloaded again with the restored file" [ "$(reloads)" -eq 3 ]

echo "invalid site file with no previous one"
rm /opt/caddy-sites/moosecodes.caddy
release v0.1.5-6666666 "INVALID"; deploy v0.1.5-6666666
check "exits non-zero" [ "$STATUS" -ne 0 ]
check "new site file removed" [ ! -e /opt/caddy-sites/moosecodes.caddy ]

echo "changed, valid site file"
release v0.1.6-7777777 "harmless comment"; deploy v0.1.6-7777777
check "succeeds" [ "$STATUS" -eq 0 ]
check "site file updated" site_is /opt/moosecodes/releases/v0.1.6-7777777/deploy/moosecodes.caddy
check "no backup files left in /tmp" bash -c "[ -z \"\$(find /tmp -maxdepth 1 -name 'tmp.*' -newer $ORIGINAL_SITE -type f)\" ]"

echo "release pruning"
release v0.1.7-8888888; deploy v0.1.7-8888888
check "keeps 5 releases" [ "$(find /opt/moosecodes/releases -mindepth 1 -maxdepth 1 -type d | wc -l)" -eq 5 ]
check "keeps current" [ -d "/opt/moosecodes/releases/$(current)" ]
check "keeps previous" [ -d /opt/moosecodes/releases/v0.1.6-7777777 ]
check "oldest removed" [ ! -e /opt/moosecodes/releases/v0.1.0-1111111 ]

echo
echo "All $PASS checks passed."
