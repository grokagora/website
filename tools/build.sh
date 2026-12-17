#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
python3 -m venv output/build-env
output/build-env/bin/python -m pip install --disable-pip-version-check --only-binary=:all: -r tools/requirements.txt
output/build-env/bin/python -I tools/build_site.py
