#!/usr/bin/env bash
# Writes a release archive to stdout: `git archive` of REF plus the built dist/,
# which isn't in git. Used by the Deploy workflow and deploy/deploy.sh.
#
#   scripts/pack-release.sh REF DIST_DIR > release.tar.gz
#
# DIST_DIR is the site built from REF (./build.sh, or CI's build).
set -euo pipefail
export COPYFILE_DISABLE=1   # no macOS ._ metadata files in the archive

REF="${1:?usage: pack-release.sh REF DIST_DIR}"
DIST="${2:?usage: pack-release.sh REF DIST_DIR}"
[ -f "$DIST/index.html" ] || { echo "No index.html in $DIST: run ./build.sh first." >&2; exit 1; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
git archive --format=tar "$REF" > "$WORK/release.tar"
# The archive gets dist/ at its root, where deploy/Dockerfile copies it from.
mkdir "$WORK/tree"
cp -R "$DIST" "$WORK/tree/dist"
tar -rf "$WORK/release.tar" -C "$WORK/tree" dist
gzip -c "$WORK/release.tar"
