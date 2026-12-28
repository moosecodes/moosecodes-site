#!/usr/bin/env bash
# Copies the built site from the Blood project into site/, which is what deploys.
#
#   scripts/sync-site.sh                 # from ~/Developer/Blood Lang/Moosecodes.net/dist
#   scripts/sync-site.sh path/to/dist    # from another build
#
# Build it there first (./build.sh in the Blood project). site/ is replaced
# exactly: files that are gone from the build are removed here too.
set -euo pipefail

SRC="${1:-$HOME/Developer/Blood Lang/Moosecodes.net/dist}"
DEST="$(cd "$(dirname "$0")/.." && pwd)/site"

for f in index.html organism.js organism.wasm style.css; do
  [ -f "$SRC/$f" ] || { echo "No $f in $SRC: run ./build.sh in the Blood project first." >&2; exit 1; }
done

mkdir -p "$DEST"
rsync -a --delete --exclude '.DS_Store' "$SRC/" "$DEST/"
echo "site/ now matches $SRC:"
(cd "$DEST" && find . -type f | sort | sed 's|^\./|  |')
