#!/bin/sh
# Builds the site into dist/, ready for any static host.
set -eu
cd "$(dirname "$0")"
rm -rf dist
mkdir -p dist
blood build moosecodes.organism.root --emit cdylib --target wasm32-unknown-unknown -o dist/organism.wasm
cp -R web/. dist/
echo "Built dist/"
