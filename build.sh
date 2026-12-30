#!/bin/sh
# Builds the site into dist/: the Organism (designs/organism/build.sh) plus the
# contact form (site/assemble.py).
set -eu
cd "$(dirname "$0")"
python3 site/assemble.py
