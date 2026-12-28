#!/bin/sh
# Builds the site into dist/, ready for any static host.
set -eu
cd "$(dirname "$0")"
rm -rf dist
mkdir -p dist
blood build moosecodes.city.root --emit cdylib --target wasm32-unknown-unknown -o dist/city.wasm
blood run moosecodes.site.main > dist/index.html
cp -R web/. dist/
echo "Built dist/"
