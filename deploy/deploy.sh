#!/usr/bin/env bash
# Deploy a git ref to moosecodes.net by hand, from your Mac.
#
#   deploy/deploy.sh            # deploy HEAD
#   deploy/deploy.sh v0.1.0     # deploy a tag (the usual case)
#
# Builds the site from the ref's organism/ (needs Blood, Clang and wasm-ld), uploads
# `git archive` of the ref plus that build (scripts/pack-release.sh) to the deploy
# user's home over the `yesterbox` SSH alias (override with DEPLOY_HOST), then runs
# deploy/remote-deploy.sh with sudo. You'll be asked for the deploy user's sudo
# password once.
#
# Normally you don't need this: pushing a vX.Y.Z tag deploys from GitHub Actions
# (docs/DEPLOYMENT.md).
# $UPLOADS is expanded by the remote shell on purpose (~ is the deploy user's home there).
# shellcheck disable=SC2088,SC2029
set -euo pipefail

REF="${1:-HEAD}"
HOST="${DEPLOY_HOST:-yesterbox}"   # SSH alias or user@host
cd "$(git rev-parse --show-toplevel)"
git rev-parse --verify --quiet "$REF^{commit}" >/dev/null || { echo "Unknown ref: $REF"; exit 1; }
SHA="$(git rev-parse --short "$REF^{commit}")"  # the commit, not an annotated tag object
if [[ "$REF" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  NAME="$REF-$SHA"                               # same name a CI deploy uses
else
  NAME="$(git describe --tags --always "$REF" | tr -c 'A-Za-z0-9._\n-' '-')-$SHA"
fi
UPLOADS='~/moosecodes-uploads'

if [ "$REF" = "HEAD" ] && [ -n "$(git status --porcelain)" ]; then
  echo "Note: uncommitted changes are NOT deployed (git archive uses the commit)."
fi

echo "Uploading $NAME to $HOST"
ssh "$HOST" "mkdir -p $UPLOADS && chmod 700 $UPLOADS"
EXPORT="$(mktemp -d)"
trap 'rm -rf "$EXPORT"' EXIT
git archive "$REF" | tar -x -C "$EXPORT"
echo "Building the site from $REF's organism/"
(cd "$EXPORT/organism" && ./build.sh >/dev/null)
scripts/pack-release.sh "$REF" "$EXPORT/organism/dist" | ssh "$HOST" "cat > $UPLOADS/$NAME.tar.gz"
git show "$REF:deploy/remote-deploy.sh" | ssh "$HOST" "cat > $UPLOADS/remote-deploy.sh"

echo "Running the deploy on $HOST (sudo password needed)"
ssh -t "$HOST" "sudo bash $UPLOADS/remote-deploy.sh '$NAME' \$HOME/moosecodes-uploads/$NAME.tar.gz"
