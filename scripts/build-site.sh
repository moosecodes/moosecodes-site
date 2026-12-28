#!/usr/bin/env bash
# Builds the site from organism/ (the Blood source) into site/, which is what the
# Docker image serves and the tests load.
#
#   scripts/build-site.sh
#
# Needs Blood 0.0.26 (organism/package.blood pins it), Clang 16+ and wasm-ld. CI runs it for
# every push and release; site/ is never committed.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
(cd "$ROOT/organism" && ./build.sh)
rm -rf "$ROOT/site"
cp -R "$ROOT/organism/dist" "$ROOT/site"
echo "site/ built from organism/:"
(cd "$ROOT/site" && find . -type f | sort | sed 's|^\./|  |')
