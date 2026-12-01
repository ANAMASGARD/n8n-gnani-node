#!/usr/bin/env bash
set -euo pipefail
umask 077
dir=$(mktemp -d)
trap 'if [[ -n "${pid:-}" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi; rm -rf "$dir"' EXIT
nodes="$dir/.n8n/nodes"
if [[ -n "${PACKAGE_TEST_NODES_DIR:-}" ]]; then
  mkdir -p "$dir/.n8n"
  ln -s "$(realpath "$PACKAGE_TEST_NODES_DIR")" "$nodes"
else
  tarball=$(npm pack --silent --pack-destination "$dir")
  mkdir -p "$nodes"
  npm install --prefix "$nodes" --ignore-scripts --legacy-peer-deps --no-audit --no-fund "$dir/$tarball" >/dev/null
fi
export N8N_USER_FOLDER="$dir" N8N_PORT="${PACKAGE_TEST_PORT:-15679}" N8N_LISTEN_ADDRESS=127.0.0.1 N8N_DIAGNOSTICS_ENABLED=false N8N_RUNNERS_BROKER_PORT="${PACKAGE_TEST_BROKER_PORT:-15680}"
runner=$(command -v "${N8N_BIN:-n8n}") || { echo 'Set N8N_BIN to the installed n8n executable' >&2; exit 1; }
export NODE_PATH=$(cd "$(dirname "$(realpath "$runner")")/../.." && pwd)
if curl -s --max-time 1 "http://127.0.0.1:$N8N_PORT/" >/dev/null; then echo 'Test port is already in use' >&2; exit 1; fi
env -u GNANI_API_KEY "$runner" start >"$dir/runtime.log" 2>&1 &
pid=$!
for ((attempt=0;attempt<120;attempt++)); do
  kill -0 "$pid" || { cat "$dir/runtime.log"; exit 1; }
  if curl -fsS "http://127.0.0.1:$N8N_PORT/healthz/readiness" >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -fsS -c "$dir/cookie" -H 'Content-Type: application/json' -d '{"email":"test@example.invalid","firstName":"Package","lastName":"Test","password":"TemporaryTest42!"}' "http://127.0.0.1:$N8N_PORT/rest/owner/setup" >/dev/null
# n8n can still be rewriting its type catalogs after the readiness check passes.
check_registered_type() {
  local kind=$1 name=$2 attempt
  local file="$dir/$kind.json"
  for attempt in {1..5}; do
    if curl -fsS -b "$dir/cookie" -o "$file" "http://127.0.0.1:$N8N_PORT/types/$kind.json" &&
      node -e '
        const [file, name] = process.argv.slice(1);
        const records = require(file);
        process.exitCode = records.some(record => record.name === name) ? 0 : 1;
      ' "$file" "$name"; then
      return 0
    fi
    if (( attempt < 5 )); then sleep 1; fi
  done
  echo "Could not find $name in a complete n8n $kind catalog" >&2
  return 1
}
check_registered_type nodes n8n-nodes-gnani.gnani
check_registered_type credentials gnaniApi
test -f "$nodes/node_modules/n8n-nodes-gnani/dist/nodes/Gnani/gnani.svg"
if [[ -n "${CHROME_BIN:-}" ]]; then node scripts/editor-check.cjs "$dir"; fi
if [[ "${RUN_GNANI_LIVE:-0}" == 1 ]]; then
  node -e 'process.stdout.write(JSON.stringify({credentials:{id:"",name:"Gnani test",type:"gnaniApi",data:{apiKey:process.env.GNANI_API_KEY,testTts:false}}}))' |
    curl -fsS -b "$dir/cookie" -H 'Content-Type: application/json' --data-binary @- "http://127.0.0.1:$N8N_PORT/rest/credentials/test" |
    node -e 'let data="";process.stdin.on("data",c=>data+=c).on("end",()=>{const r=JSON.parse(data).data;if(r?.status!=="OK")throw Error("Credential read test failed: "+r?.message); console.log(r.message)})'
  if [[ "${GNANI_CREDENTIAL_ONLY:-0}" == 1 ]]; then exit 0; fi
  kill "$pid"; wait "$pid" || true; unset pid
  node scripts/live.mjs "$dir" "$runner"
fi
