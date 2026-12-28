#!/usr/bin/env bash
# Writes a release archive to stdout: `git archive` of REF plus the built site/,
# which isn't in git. Used by the Deploy workflow and deploy/deploy.sh.
#
#   scripts/pack-release.sh REF SITE_DIR > release.tar.gz
#
# SITE_DIR must be the site built from REF (scripts/build-site.sh, or CI's build).
set -euo pipefail
export COPYFILE_DISABLE=1   # no macOS ._ metadata files in the archive

REF="${1:?usage: pack-release.sh REF SITE_DIR}"
SITE="${2:?usage: pack-release.sh REF SITE_DIR}"
for f in index.html organism.js organism.wasm style.css; do
  [ -f "$SITE/$f" ] || { echo "No $f in $SITE: build the site first." >&2; exit 1; }
done

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
git archive --format=tar "$REF" > "$WORK/release.tar"
# The archive gets site/ at its root, where deploy/Dockerfile copies it from.
mkdir "$WORK/tree"
cp -R "$SITE" "$WORK/tree/site"
tar -rf "$WORK/release.tar" -C "$WORK/tree" site
gzip -c "$WORK/release.tar"
