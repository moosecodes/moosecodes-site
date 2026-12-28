#!/bin/sh
# Builds the site into dist/, ready for any static host.
set -eu
cd "$(dirname "$0")"
rm -rf dist
mkdir -p dist
blood build moosecodes.console.root --emit cdylib --target wasm32-unknown-unknown -o dist/console.wasm
cp -R web/. dist/
echo "Built dist/"
