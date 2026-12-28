#!/bin/sh
# Builds the site into dist/, ready for any static host.
set -eu
cd "$(dirname "$0")"
mkdir -p dist
blood build moosecodes.root --emit cdylib --target wasm32-unknown-unknown -o dist/app.wasm
cp web/index.html web/host.js dist/
echo "Built dist/"
