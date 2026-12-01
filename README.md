# Gnani AI for n8n

Use your own Gnani API key to transcribe short recordings with Prisma, generate audio with Timbre, or process long recordings with Batch.

## Installation

In self-hosted n8n, open **Settings → Community Nodes → Install**, enter `n8n-nodes-gnani`, and select **Install**. Search for **Gnani AI** in the node picker. [n8n installation guide](https://docs.n8n.io/integrations/community-nodes/installation/gui-install/)

For a manual installation, run one of these commands in the `nodes` directory of your n8n user folder (usually `~/.n8n/nodes`), then restart n8n. All five clients install the same package from npm.

| Client | Install command |
|---|---|
| npm | `npm install n8n-nodes-gnani` |
| pnpm | `pnpm add n8n-nodes-gnani` |
| Bun | `bun add n8n-nodes-gnani` |
| Yarn | `yarn add n8n-nodes-gnani` |
| Deno | `deno add npm:n8n-nodes-gnani` |

n8n runs the installed node on Node.js and provides the `n8n-workflow` peer. In a dedicated pnpm nodes directory, set `autoInstallPeers: false` in `pnpm-workspace.yaml` to use that peer. For modern Yarn, set `nodeLinker: node-modules` in `.yarnrc.yml`. For Deno, set `"nodeModulesDir": "auto"` in `deno.json`. These layouts let n8n discover the package in `node_modules`.

If a client reports that a new version is quarantined or too recent, retry after its configured minimum package age has elapsed.

## Credentials

Create a **Gnani AI API** credential and enter your Speech API key. The default connection test reads one Batch job and reports Batch access. For a TTS-only key, turn on **Test Using Speech Generation**. Each test or save can then generate a short sample and consume credits.

## Operations

| Operation | Input | Output |
|---|---|---|
| Transcribe | Binary audio, field `data` by default, with its original filename. WAV, MP3, OGG, FLAC, AAC or M4A, up to 30 seconds. | Transcript JSON and the metadata supplied by Gnani |
| Generate Speech | Text, model and a voice from that model's catalog. Defaults to Timbre v3.0 and Shivani. | Binary audio plus model, voice and audio configuration |
| Batch Speech to Text | Direct audio, a ZIP or public source paths. Create, then start the job explicitly. | Job ID, status, per-file results and downloaded transcript JSON |

Both speech operations support v2.5 and v3.0. Prisma v3.0 defaults to automatic detection. Use Additional Options for context, language, speed or output format. Timbre v3.0 supports expressive tags in the text. WAV, MP3 and OGG include container headers. Raw PCM and G.711 need an appropriately configured player. Bulk TTS processes one input item at a time.

Direct Batch uploads accept up to 10 MB per audio file or 50 MB per ZIP. For larger inputs, the node can submit public storage paths. The node caps buffered presigned uploads at 64 MiB. Keep signed storage URLs private. If a write times out, inspect the job before using n8n's Retry On Fail setting.

## Try a workflow

Import one of the [example workflows](examples/) and select your own credential on each Gnani node. Start with [the round trip](examples/round-trip.json) to generate a WAV and feed it directly into transcription. The [Batch example](examples/batch.json) waits 90 seconds between checks and reports the job ID on timeout. It downloads available transcripts on partial success and preserves failed-file records.

## Development and verification

Use Node 24.18.0, n8n 2.49.8, n8n-workflow 2.49.6 and node CLI 0.58.8 to reproduce the local checks. Run `npm ci` and `npm run dev` to start the development editor. For the package test, set `N8N_BIN` to the executable for a separate n8n installation, or put `n8n` on PATH.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm pack --dry-run
npm run test:package
npm run scan
```

The package test installs a tarball into a temporary n8n user folder and checks the editor's registered node and credential types. To test a package-manager installation, point `PACKAGE_TEST_NODES_DIR` at a test project containing the installed package in `node_modules`. The scanner uses npm 11 because its pack-file parser expects that version's JSON format. Live tests run separately with small synthetic phrases. They create billable requests and jobs. To opt in locally:

```bash
read -rsp 'Gnani test key: ' GNANI_API_KEY
export GNANI_API_KEY
npm run test:live
unset GNANI_API_KEY
```

The default suite uses two REST calls in each direction and one direct Batch job per Prisma version. Set `GNANI_SMOKE_MODEL=3.0` to run just v3.0. To exercise the presigned route in place of direct upload on that job, set `GNANI_PRESIGNED_TEST=1`. Set `GNANI_EXISTING_JOB_ID` for a read-only result-download check.

| Capability | Evidence from local development |
|---|---|
| REST STT and TTS | All 76 voices completed a round trip through the packaged node in local n8n 2.49.8. See the [per-voice test report](docs/gnani-voice-results.csv) for transcripts and retry history. |
| Direct Batch v2.5 | A single audio file completed the full workflow in local n8n, from upload and job start to transcript download. |
| Direct Batch v3.0 | Live verification from job creation through transcript download is still pending. |
| Presigned Batch v3.0 | Job creation returned HTTP 404 through the node and in a direct authenticated request. Gnani never issued an upload URL, so the upload and subsequent job steps remain unverified. See the [recorded request](docs/api-contract.md). |
| Catalog and formats | Each voice generated a non-silent 16 kHz mono PCM WAV. Each v2.5 voice used its preferred language. The v3.0 samples covered all ten languages, with one language per voice. |
| Realtime | [Architecture assessment and reference client](docs/realtime-design.md). Browser-to-provider streaming is unverified. |

ZIP and public-path Batch submissions also lack a recorded live end-to-end run. Offline tests cover pagination, expired links and partial file results.

### Voice test results

The run completed on December 1, 2026, using package commit `03353b9`. Each test sent a short phrase to Timbre and passed the resulting WAV to the matching Prisma version.

| Timbre and Prisma version | First attempt | Final result including retries |
|---|---:|---:|
| v2.5 | 36/42 | 42/42 |
| v3.0 | 34/34 | 34/34 |
| **Total** | **70/76** | **76/76** |

**Noopur and Trisha passed after retries.** Both returned the expected Tamil phrase, `இன்று வானிலை நன்றாக இருக்கிறது`, from their saved WAVs. Noopur passed on the first follow-up transcription. Trisha returned HTTP 504 once more before the same audio succeeded through both a direct API call and the unchanged n8n node. The final execution IDs for these two voices refer to the follow-up n8n instance.

Across all 76 transcripts, 66 matched the source after normalizing punctuation and case. Nine differed only in Telugu word spacing, and Poorvi rendered the English word “nice” in Devanagari as “नाइस”.

See the [API contract](docs/api-contract.md) for endpoint-specific settings.

## First release

The package already declares version `0.1.0`. When ready to publish, tag the tested `main` commit `0.1.0` and push that tag. GitHub Actions checks the tag against the package version, runs the tests and package scan, and publishes with npm provenance. Configure either the `NPM_TOKEN` Actions secret or an npm trusted publisher for `publish.yml`. [Publish workflow](https://github.com/ANAMASGARD/n8n-gnani-node/blob/main/.github/workflows/publish.yml)

After publication, verify the registry provenance and scan `n8n-nodes-gnani@0.1.0` before submitting it for verification. [n8n Creator Portal](https://creators.n8n.io/nodes)

[MIT license](LICENSE)
