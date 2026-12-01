#!/usr/bin/env bash
set -euo pipefail

runtime_dir=$1
mkdir -p "$runtime_dir"
# These native modules are needed by the isolated n8n speech test instance.
printf '%s\n' '{"private":true,"allowScripts":{"sqlite3":true,"isolated-vm":true}}' > "$runtime_dir/package.json"
npm exec --yes --package=npm@12.2.0 -- npm install --prefix "$runtime_dir" n8n@2.49.8 --no-audit --no-fund
