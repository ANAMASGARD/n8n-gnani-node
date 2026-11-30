# Gnani AI for n8n

Use your own Gnani API key to transcribe short recordings with Prisma, generate audio with Timbre, or process long recordings with Batch. This community package is in development. To try it locally, use Node 24, run `npm ci`, then `npm run dev`. Open the editor URL printed by the CLI and search for **Gnani AI**.

## Credentials

Create a **Gnani AI API** credential and enter your Speech API key. The default connection test reads one Batch job and reports Batch access. For a TTS-only key, turn on **Test Using Speech Generation**. Each test or save can then generate a short sample and consume credits.

## Operations

| Operation | Input | Output |
|---|---|---|
| Transcribe | Binary audio, field `data` by default, with its original filename. WAV, MP3, OGG, FLAC, AAC or M4A, up to 30 seconds. | Transcript JSON and the metadata supplied by Gnani |
| Generate Speech | Text, model and a voice from that model's catalog. Defaults to Timbre v3.0 and Shivani. | Binary audio plus model, voice and audio configuration |
| Batch Speech to Text | Direct audio, a ZIP or public source paths. Create, then start the job explicitly. | Job ID, status, per-file results and downloaded transcript JSON |

Both speech operations support v2.5 and v3.0. Prisma v3.0 defaults to automatic detection. Use Additional Options for context, language, speed or output format. Timbre v3.0 supports expressive tags in the text. WAV, MP3 and OGG include container headers. Raw PCM and G.711 need an appropriately configured player. Bulk TTS processes one input item at a time.

Direct Batch uploads accept up to 10 MB per audio file or 50 MB per ZIP. Use public storage paths for large audio. The documented presigned-upload creation endpoint returned HTTP 404 during live testing; use direct uploads or public paths when that endpoint is unavailable. The node caps buffered presigned uploads at 64 MiB. Keep signed storage URLs private. If a write times out, inspect the job or account before using n8n's Retry On Fail setting.

## Try a workflow

Import one of the [example workflows](examples/) and select your own credential on each Gnani node. Start with [the round trip](examples/round-trip.json) to generate a WAV and feed it directly into transcription. The [Batch example](examples/batch.json) waits 90 seconds between checks and reports the job ID on timeout. It downloads available transcripts on partial success and preserves failed-file records.

## Development and verification

Use Node 24.18.0, n8n 2.49.8, n8n-workflow 2.49.6 and node CLI 0.58.8 to reproduce the local checks. Set `N8N_BIN` to the executable for a separate n8n installation, or put `n8n` on PATH.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm pack --dry-run
npm run test:package
npm run scan
```

The package test installs a tarball into a temporary n8n user folder and checks the editor's registered node and credential types. The scanner uses npm 11 because its pack-file parser expects that version's JSON format. Live tests run separately with small synthetic phrases. They create billable requests and jobs. To opt in locally:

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
| Batch | A direct v2.5 job completed and its transcript was downloaded through the packed node. Presigned v3.0 job creation returned 404. Pagination, expired links, and partial files have offline tests. |
| Catalog and formats | Each voice generated a non-silent 16 kHz mono PCM WAV. Each v2.5 voice used its preferred language. The v3.0 samples covered all ten languages, with one language per voice. |
| Realtime | [Architecture assessment and reference client](docs/realtime-design.md). Browser-to-provider streaming is unverified. |

### Voice test results

The run completed on December 1, 2026, using package commit `03353b9`. Each test sent a short phrase to Timbre and passed the resulting WAV to the matching Prisma version.

| Timbre and Prisma version | First attempt | Final result including retries |
|---|---:|---:|
| v2.5 | 36/42 | 42/42 |
| v3.0 | 34/34 | 34/34 |
| **Total** | **70/76** | **76/76** |

**Noopur and Trisha passed after retries.** Both returned the expected Tamil phrase, `இன்று வானிலை நன்றாக இருக்கிறது`, from their saved WAVs. Noopur passed on the first follow-up transcription. Trisha returned HTTP 504 once more before the same audio succeeded through both a direct API call and the unchanged n8n node. The final execution IDs for these two voices refer to the follow-up n8n instance.

Across all 76 transcripts, 66 matched the source after normalizing punctuation and case. Nine differed only in Telugu word spacing, and Poorvi rendered the English word “nice” in Devanagari as “नाइस”.

See the [API contract](docs/api-contract.md) for endpoint-specific settings. For release, configure npm Trusted Publishing for `ANAMASGARD/n8n-gnani-node` and `publish.yml`, review the version and changelog, and publish through the repository's tag-triggered workflow with provenance. Verify the published version with the scanner before submission to the n8n Creator Portal.

[MIT license](LICENSE)
