![Gnani AI — The Frontier AI Company](https://raw.githubusercontent.com/ANAMASGARD/n8n-gnani-node/1d49dad1452e598ee9faee235c5ee8ee8abc29bb/docs/assets/gnani-banner.png)

# Gnani AI for n8n

Build a voice workflow in n8n with Gnani AI. Prisma transcribes recordings, Evon v3.5 reasons over the conversation and calls tools, and Timbre speaks the reply. The speech APIs support 10 languages and 76 voices across Timbre v2.5 and v3.0.

## Installation

In self-hosted n8n, open **Settings → Community Nodes → Install**, enter `n8n-nodes-gnani`, and select **Install**. Search for **Gnani AI** in the node picker. [npm package](https://www.npmjs.com/package/n8n-nodes-gnani) · [n8n installation guide](https://docs.n8n.io/integrations/community-nodes/installation/gui-install/)

For a manual installation, run one of these commands in the `nodes` directory of your n8n user folder (usually `~/.n8n/nodes`), then restart n8n. All five clients install the same package from npm.

| Client | Install command |
|---|---|
| npm | `npm install n8n-nodes-gnani` |
| pnpm | `pnpm add n8n-nodes-gnani` |
| Bun | `bun add n8n-nodes-gnani` |
| Yarn | `yarn add n8n-nodes-gnani` |
| Deno | `deno add npm:n8n-nodes-gnani` |

n8n runs the package on Node.js. Version 0.3.0 uses the host's `n8n-workflow` and `@n8n/ai-node-sdk` peers and requires an n8n host with AI node SDK version 1. The package is tested on n8n 2.49.8. In a dedicated pnpm nodes directory, set `autoInstallPeers: false` in `pnpm-workspace.yaml` to use the host peers. For modern Yarn, set `nodeLinker: node-modules` in `.yarnrc.yml`. For Deno, set `"nodeModulesDir": "auto"` in `deno.json`. These layouts let n8n discover the package in `node_modules`.

If a client reports that a new version is quarantined or too recent, retry after its configured minimum package age has elapsed.

## Credentials

Create a **Gnani AI API** credential with a key enabled for the services your workflow uses. Evon requires LLM access from Gnani. Saving or testing the credential checks Batch read access by requesting at most one job. This check uses no speech or LLM credits. To verify an LLM-only key, save it and run **Chat → Message a Model** with a short prompt.

A TTS-only key can show **Forbidden** on the Batch check. Save the credential, select it in **Generate Speech**, and run the node with a short phrase and **WAV** output. A successful execution returns a validated WAV file. Generating the sample uses speech credits. [Example workflow](https://github.com/ANAMASGARD/n8n-gnani-node/blob/main/examples/generate-speech.json)

## Operations

| Operation | Input | Output |
|---|---|---|
| Transcribe | Binary audio, field `data` by default, with its original filename. WAV, MP3, OGG, FLAC, AAC or M4A, up to 30 seconds. | Transcript JSON and the metadata supplied by Gnani |
| Generate Speech | Text, model and a voice from that model's catalog. Defaults to Timbre v3.0 and Shivani. | Binary audio plus model, voice and audio configuration |
| Message a Model | A prompt and optional system message, or an ordered JSON message history | Evon's answer in `text`, finish reason, usage and any function calls or web sources |
| Gnani Evon Chat Model | Connect to the **Chat Model** port of an n8n AI Agent or chain | Model replies and tool calls for the connected agent |
| Batch Speech to Text | Direct audio, a ZIP or public source paths. Create, then start the job explicitly. | Job ID, status, per-file results and downloaded transcript JSON |

Both speech operations support v2.5 and v3.0. Prisma v3.0 defaults to automatic detection. Use Additional Options for context, language, speed or output format. Timbre v3.0 supports expressive tags in the text. WAV, MP3 and OGG include container headers. Raw PCM and G.711 need an appropriately configured player. Bulk TTS processes one input item at a time.

Direct Batch uploads accept up to 10 MB per audio file or 50 MB per ZIP. For larger inputs, the node can submit public storage paths. The node caps buffered presigned uploads at 64 MiB. Keep signed storage URLs private. If a write times out, inspect the job before using n8n's Retry On Fail setting.

To receive a completion notification, set **Completion Webhook URL** when creating the job. Use the production HTTPS URL of an active n8n Webhook workflow you control. Gnani sends a POST with the job ID, terminal event and available transcripts. A receiver can match the job ID to one it created and use **Get Job** to verify its status. Polling also works if delivery is delayed or interrupted. [Gnani Batch webhooks](https://docs.gnani.ai/api/STTBatch/Introduction#webhooks)

## Try a workflow

Import the [conversational voice agent](https://github.com/ANAMASGARD/n8n-gnani-node/blob/main/examples/voice-agent.json) into n8n and select your credential on the Prisma, Evon and Timbre nodes. Open the workflow's test form, upload a short recording, and enter a private conversation ID. A question such as “What is seven times six?” exercises the calculator. The form returns a spoken WAV. Open the workflow execution to read the transcript and the agent's answer. Submit the form again with the same ID to ask a follow-up. The example uses n8n Simple Memory. Run it on one instance and restrict access to the form if you share it.

For a text workflow, select **Gnani AI → Chat → Message a Model**. Use **Messages (JSON)** to pass history, including tool results. Under **Additional Options**, set the reasoning effort, thinking budget or maximum output tokens. **Web Search** enables Gnani's built-in search. **API Parameters (JSON)** accepts the documented sampling controls, function definitions, tool choice and response formats. For example, set `{"response_format":{"type":"json_object"}}` and ask for JSON in the prompt. A complete JSON reply is available in `parsed`. Turn **Simplify Output** off to inspect the provider's full message. [Gnani Chat Completions](https://docs.gnani.ai/api/LLM/chat-completions)

**Stream Events** returns one item per server-sent event, including tool-call fragments, search progress and token usage. With a streaming n8n trigger, it also forwards answer text as it arrives. When a model requests a function, connect the corresponding n8n tool to the AI Agent, or handle the tool result explicitly in your workflow. [Gnani streaming](https://docs.gnani.ai/api/LLM/streaming) · [Tool calling](https://docs.gnani.ai/api/LLM/tool-calling)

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

The default suite makes one synthesis and one transcription request per model version, then runs one direct Batch job per version. Set `GNANI_SPEECH_ONLY=1` for REST round trips alone, or `GNANI_SMOKE_MODEL=3.0` for v3.0 alone. Set `GNANI_PRESIGNED_TEST=1` to exercise presigned upload on the v3.0 job. Set `GNANI_EXISTING_JOB_ID` to check a previously completed job's transcript. The suite also checks the selected credential's Batch read access and verifies that Gnani rejects a random key.

For credential checks alone, set `GNANI_CREDENTIAL_ONLY=1`. To also run **Generate Speech** once, set `GNANI_CREDENTIAL_SCOPE=batch-and-tts` for a key with both services or `GNANI_CREDENTIAL_SCOPE=tts-only` for a TTS-only key. The latter checks that Batch access is denied, verifies the generated WAV, and exits.

| Capability | Evidence from local development |
|---|---|
| Evon v3.5 | The packaged node returned plain text and a schema-constrained JSON answer. A streaming web search returned five sources and a citation on retry. |
| Conversational voice agent | Prisma transcribed two voice questions in the same session. Evon used the calculator to answer seven times six, then recalled the speaker's name and the answer. Timbre returned a playable 24 kHz WAV for each turn. |
| REST STT and TTS | All 76 voices completed a round trip through the packaged node in local n8n 2.49.8. See the [per-voice test report](docs/gnani-voice-results.csv) for transcripts and retry history. |
| Direct Batch v2.5 | A synthetic two-voice recording completed from upload to transcript download. Gnani returned two distinct speaker labels with diarization enabled. |
| Direct Batch v3.0 | An audio file completed from upload through transcript download. A two-file ZIP returned two completed file records and two transcripts. |
| Other Batch inputs and controls | A public HTTPS recording completed on v2.5. Cancelling a newly created v3.0 job returned a terminal cancelled state. |
| Presigned Batch v3.0 | Job creation returned HTTP 404 through the node and in a direct authenticated request. Gnani never issued an upload URL, so the upload and subsequent job steps remain unverified. See the [recorded request](docs/api-contract.md). |
| Catalog and formats | Each voice generated a non-silent 16 kHz mono PCM WAV. Each v2.5 voice used its preferred language. The v3.0 samples covered all ten languages, with one language per voice. |
| Realtime | [Architecture assessment and reference client](docs/realtime-design.md). Browser-to-provider streaming is unverified. |

With the 0.2.0 candidate, a Prisma v3.0 job sent a `job.completed` event to an active n8n Webhook workflow over HTTPS. The job ID and terminal status matched **Get Job**, and the transcript matched **Download Transcripts**. Contract tests also cover pagination, expired links and partial file results.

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

## Releases

`0.1.0` was published with npm provenance on December 1, 2026. In self-hosted n8n 2.49.8, the public package generated speech and transcribed it back with both v2.5 and v3.0. The release was also installed with npm, pnpm, Bun, Yarn and Deno. [Initial release](https://www.npmjs.com/package/n8n-nodes-gnani/v/0.1.0) · [Provenance](https://registry.npmjs.org/-/npm/v1/attestations/n8n-nodes-gnani@0.1.0)

To publish a new version, update the manifest, lockfile and changelog, then push the matching version tag from tested `main`. GitHub Actions authenticates to npm using Trusted Publishing (OIDC), runs the package checks and publishes with provenance. [Publish workflow](https://github.com/ANAMASGARD/n8n-gnani-node/blob/main/.github/workflows/publish.yml)

[MIT license](LICENSE)
