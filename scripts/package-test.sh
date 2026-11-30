#!/usr/bin/env bash
set -euo pipefail
umask 077
dir=$(mktemp -d)
trap 'if [[ -n "${pid:-}" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi; rm -rf "$dir"' EXIT
tarball=$(npm pack --silent --pack-destination "$dir")
nodes="$dir/.n8n/nodes"
mkdir -p "$nodes"
npm install --prefix "$nodes" --ignore-scripts --legacy-peer-deps --no-audit --no-fund "$dir/$tarball" >/dev/null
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
for kind in nodes credentials; do curl -b "$dir/cookie" -fsS "http://127.0.0.1:$N8N_PORT/types/$kind.json" > "$dir/$kind.json"; done
node - "$dir" <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict'),dir=process.argv[2];
for(const [kind,name] of [['nodes','n8n-nodes-gnani.gnani'],['credentials','gnaniApi']]){
 const records=JSON.parse(fs.readFileSync(dir+'/'+kind+'.json'));
 assert.ok(records.some(x=>x.name===name),'missing '+name);
}
assert.ok(fs.existsSync(dir+'/.n8n/nodes/node_modules/n8n-nodes-gnani/dist/nodes/Gnani/gnani.svg'));
JS
if [[ -n "${CHROME_BIN:-}" ]]; then node scripts/editor-check.cjs "$dir"; fi
if [[ "${RUN_GNANI_LIVE:-0}" == 1 ]]; then
  node -e 'process.stdout.write(JSON.stringify({credentials:{id:"",name:"Gnani test",type:"gnaniApi",data:{apiKey:process.env.GNANI_API_KEY,testTts:false}}}))' |
    curl -fsS -b "$dir/cookie" -H 'Content-Type: application/json' --data-binary @- "http://127.0.0.1:$N8N_PORT/rest/credentials/test" |
    node -e 'let data="";process.stdin.on("data",c=>data+=c).on("end",()=>{const r=JSON.parse(data).data;if(r?.status!=="OK")throw Error("Credential read test failed: "+r?.message); console.log(r.message)})'
  if [[ "${GNANI_CREDENTIAL_ONLY:-0}" == 1 ]]; then exit 0; fi
  kill "$pid"; wait "$pid" || true; unset pid
  node scripts/live.mjs "$dir" "$runner"
fi
