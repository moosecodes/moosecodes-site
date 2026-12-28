#!/bin/sh
# Builds every design (designs/*/build.sh) into one site in dist/: the scaffold at
# /, each other design at /<design>/, every page with the theme switch.
set -eu
cd "$(dirname "$0")"
python3 site/assemble.py
