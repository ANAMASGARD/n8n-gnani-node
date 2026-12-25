![Gnani AI — The Frontier AI Company](https://raw.githubusercontent.com/ANAMASGARD/n8n-gnani-node/1d49dad1452e598ee9faee235c5ee8ee8abc29bb/docs/assets/gnani-banner.png)

# Gnani AI for n8n

Transcribe a recording with Prisma, ask Evon v3.5 to answer it, and turn the reply into a WAV file with Timbre. [Import the voice agent](https://github.com/ANAMASGARD/n8n-gnani-node/blob/main/examples/voice-agent.json) or [try the three-step workflow](#try-a-workflow).

[`n8n-nodes-gnani` 0.3.0](https://www.npmjs.com/package/n8n-nodes-gnani/v/0.3.0) includes two nodes that share one **Gnani AI API** credential.

| Choose | Connect it to | Use it for |
|---|---|---|
| **Gnani AI** | The main workflow | Transcribe audio, generate speech, manage Batch jobs or send messages to Evon |
| **Gnani Evon Chat Model** | The **Chat Model** input of an AI Agent or chain | Let Evon answer questions and request calls to tools connected to the agent |

The voice agent handles one uploaded recording per turn. **Stream Events** sends Evon’s reply as it arrives. Speech input and output use complete files. [See coverage and limits](#coverage-and-limits).

## Installation

In self-hosted n8n, open **Settings → Community Nodes → Install**, enter `n8n-nodes-gnani`, and select **Install**. Search for **Gnani AI** in the node picker or **Gnani Evon Chat Model** from an agent’s model input. [npm package](https://www.npmjs.com/package/n8n-nodes-gnani) · [n8n installation guide](https://docs.n8n.io/integrations/community-nodes/installation-and-management/gui-installation)

For a manual installation, run one of these commands in the `nodes` directory of your n8n user folder (usually `~/.n8n/nodes`), then restart n8n. All five clients install the same package from npm.

| Client | Install command |
|---|---|
| npm | `npm install n8n-nodes-gnani` |
| pnpm | `pnpm add n8n-nodes-gnani` |
| Bun | `bun add n8n-nodes-gnani` |
| Yarn | `yarn add n8n-nodes-gnani` |
| Deno | `deno add npm:n8n-nodes-gnani` |

n8n runs the package on Node.js. Version 0.3.0 uses the host's `n8n-workflow` and `@n8n/ai-node-sdk` peers and requires an n8n host with AI node SDK version 1. The package is tested on n8n 2.49.8. In a dedicated pnpm nodes directory, set `autoInstallPeers: false` in `pnpm-workspace.yaml` to use the host peers. For modern Yarn, set `nodeLinker: node-modules` in `.yarnrc.yml`. For Deno, set `"nodeModulesDir": "auto"` in `deno.json`. These layouts let n8n discover the package in `node_modules`.

If you see only speech actions, check the installed package version and the host’s AI node SDK support. Evon first shipped in 0.3.0. On n8n Cloud, check the version available in your workspace.

If a client reports that a new version is quarantined or too recent, retry after its configured minimum package age has elapsed.

## Credentials

Create a **Gnani AI API** credential with a key enabled for the services your workflow uses. Evon requires LLM access from Gnani. Saving or testing the credential checks Batch read access by requesting at most one job. This check uses no speech or LLM credits. To verify an LLM-only key, save it and run **Chat → Message a Model** with a short prompt.

A TTS-only key can show **Forbidden** on the Batch check. Save the credential, select it in **Generate Speech**, and run the node with a short phrase and **WAV** output. A successful execution returns a validated WAV file. Generating the sample uses speech credits. [Example workflow](https://github.com/ANAMASGARD/n8n-gnani-node/blob/main/examples/generate-speech.json)

## Operations

| Operation | Input | Output |
|---|---|---|
| Transcribe | Binary audio, field `data` by default, with its original filename. WAV, MP3, OGG, FLAC, AAC or M4A, up to 30 seconds. | Transcript JSON and the metadata supplied by Gnani |
| Generate Speech | Text, model and a voice from that model's catalog. Defaults to Timbre v3.0 and Shivani. | Binary audio plus model, voice and audio configuration |
| Message a Model | A prompt and optional system message, or an ordered JSON message history | By default, `text`, `finish_reason`, `usage` and any tool calls or web sources. Streaming returns an item per event. |
| Gnani Evon Chat Model | Connect to the **Chat Model** port of an n8n AI Agent or chain | Model replies and tool calls for the connected agent |
| Batch Speech to Text | Direct audio, a ZIP or public source paths. Create, then start the job explicitly. | Job ID, status, per-file results and downloaded transcript JSON |

### Coverage and limits

| Feature | Available in 0.3.0 | Limits |
|---|---|---|
| Prisma v2.5 and v3.0 | REST transcription in 10 languages. v3.0 supports automatic detection, context hints, mixed scripts and transliteration. | Use Batch for recordings over 30 seconds. Live microphone input over WebSocket is unavailable. |
| Timbre v2.5 and v3.0 | 42 v2.5 voices and 34 v3.0 voices. Choose WAV, MP3, OGG, raw PCM, A-law or µ-law. v3.0 accepts expressive audio tags. | One complete file per item. The node has no TTS streaming over SSE or WebSocket, speaker embedding creation or cloned-voice synthesis. |
| Batch Speech to Text | Long recordings, ZIP files, public URLs, speaker labels, denoising, polling, completion webhooks and transcript downloads | The node exposes a subset of the [Batch settings](docs/api-contract.md#batch-settings). Presigned uploads need live verification. |
| Evon v3.5 | Message history, reasoning controls, web search, tool calls and streaming. The Chat action also supports JSON output with an optional schema. | The agent can call connected tools. The main Gnani AI action is a workflow step and does not register itself as an agent tool. |

[Gnani Model APIs](https://docs.gnani.ai/api/introduction/introduction) also cover realtime speech and voice cloning. See the [realtime design](docs/realtime-design.md) for the proposed audio relay. This package does not manage Gnani Agent Builder resources.

### Batch jobs

1. Select **Batch Speech to Text → Create Job**. Supply one binary field per item (audio up to 10 MB or a ZIP up to 50 MB) or enter public storage URLs, one per line. For several recordings in one job, use a ZIP or multiple URLs.
2. Pass `{{ $json.job_id }}` to **Start Job**. Save the ID so you can resume a workflow. If a write times out, inspect the existing job before retrying it.
3. Poll **Get Job** or use a completion webhook. **Get Many Jobs** lists jobs and **Cancel Job** requests cancellation.
4. On `COMPLETED` or `PARTIAL_FAILURE`, use **Get Job Files** to inspect individual files or **Download Transcripts** to fetch the results. Read `transcript.full_transcript` on successful items and check the status of failed items.

For larger local files, **Create Upload Job → Upload Audio → Start Job** is available in the picker. The last recorded live test returned HTTP 404 before Gnani issued a URL. The upload step buffers up to 64 MiB. You can also pass an HTTPS URL that Gnani can read to **Create Job**. Keep signed URLs private.

To receive a completion notification, set **Completion Webhook URL** when creating the job. Use the production HTTPS URL of an active n8n Webhook workflow you control. Gnani sends a POST with the job ID, terminal event and available transcripts. A receiver can match the job ID to one it created and use **Get Job** to verify its status. Polling also works if delivery is delayed or interrupted. [Gnani Batch webhooks](https://docs.gnani.ai/api/STTBatch/Introduction#webhooks)

## Try a workflow

To answer a short recording without an agent, connect three **Gnani AI** actions in order. Select the same credential on all three and use a clip that contains speech.

1. In **Speech → Transcribe**, set **Input Binary Field** to the field containing your recording. The default is `data`.
2. In **Chat → Message a Model**, set **Prompt** to `{{ $json.transcript }}`. Leave **Simplify Output** on and **Stream Events** off. Check that `text` contains an answer.
3. In **Speech → Generate Speech**, set **Text** to `{{ $json.text }}`. Open the binary output field `data` to play or save the WAV.

### Use an AI Agent with memory and a calculator

Import the [conversational voice agent](https://github.com/ANAMASGARD/n8n-gnani-node/blob/main/examples/voice-agent.json) into n8n and select your credential on the Prisma, Evon and Timbre nodes. Open the workflow's test form, upload a short recording, and enter a private conversation ID. A question such as “What is seven times six?” exercises the calculator. The form returns a spoken WAV. Open the workflow execution to read the transcript and the agent's answer. Submit the form again with the same ID to ask a follow-up. The example uses n8n Simple Memory. Run it on one instance and restrict access to the form if you share it.

The agent returns its reply in `{{ $json.output }}`. Use that expression in **Generate Speech** when the upstream step is the AI Agent.

### Configure Evon chat

For a text workflow, select **Gnani AI → Chat → Message a Model**. Use **Messages (JSON)** to pass history, including tool results. Under **Additional Options**, set the reasoning effort, thinking budget or maximum output tokens. **Web Search** enables Gnani's built-in search. **API Parameters (JSON)** accepts the documented sampling controls, function definitions, tool choice and response formats. For example, set `{"response_format":{"type":"json_object"}}` and ask for JSON in the prompt. With **Simplify Output** on and **Stream Events** off, a complete JSON reply is available in `parsed`. Turn **Simplify Output** off to inspect the provider's full message. [Gnani Chat Completions](https://docs.gnani.ai/api/LLM/chat-completions)

**Stream Events** returns one item per server-sent event, including tool-call fragments, search progress and token usage. A streaming n8n trigger also receives answer text as it arrives.

When the Chat action requests a function, run it in your workflow and return its result in **Messages (JSON)**. For an AI Agent, attach the matching tool to the agent. [Gnani streaming](https://docs.gnani.ai/api/LLM/streaming) · [Tool calling](https://docs.gnani.ai/api/LLM/tool-calling)

### Example workflows

Import a workflow into n8n and select your own credential on each Gnani node.

| Example | What to check |
|---|---|
| [Transcribe](examples/transcribe.json) | Submit a recording through a form and read `transcript`. |
| [Generate speech](examples/generate-speech.json) | Open the generated WAV in the binary output. |
| [Round trip](examples/round-trip.json) | Pass the WAV directly back to Prisma and read the Hindi transcript. |
| [Multiple items](examples/multiple-items.json) | Check that an empty text item reports an error and the other items still generate audio. |
| [Batch](examples/batch.json) | Follow the job ID through 90-second polls. Inspect transcripts and failed files on partial success. |
| [Voice agent](examples/voice-agent.json) | Submit two questions with one conversation ID and listen to each reply. |

## Development and verification

Use Node.js 24.18.0, n8n 2.49.8, `n8n-workflow` 2.49.6, `@n8n/ai-node-sdk` 0.39.8 and `@n8n/node-cli` 0.58.8 to reproduce the local checks. Run `npm ci` and `npm run dev` to start the development editor. For the package test, set `N8N_BIN` to the executable for a separate n8n installation, or put `n8n` on PATH.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm pack --dry-run
npm run test:package
npm run scan
```

`npm test` builds the package and runs offline tests with simulated provider responses. The package test installs a tarball into a temporary n8n user folder and checks the editor's registered node and credential types. To test a package-manager installation, point `PACKAGE_TEST_NODES_DIR` at a test project containing the installed package in `node_modules`. The scanner uses npm 11 because its pack-file parser expects that version's JSON format.

### Live tests

The following commands send synthetic phrases to Gnani and create billable jobs. Run them in Bash with a test account.

```bash
read -rsp 'Gnani test key: ' GNANI_API_KEY
export GNANI_API_KEY
npm run test:live
unset GNANI_API_KEY
```

The default live suite covers speech and Batch. To verify Evon with a live account, run **Message a Model** and the voice agent example separately. The live suite makes one synthesis and one transcription request per model version, then runs one direct Batch job per version. Set `GNANI_SPEECH_ONLY=1` for REST round trips alone, or `GNANI_SMOKE_MODEL=3.0` for v3.0 alone. Set `GNANI_PRESIGNED_TEST=1` to exercise presigned upload on the v3.0 job. Set `GNANI_EXISTING_JOB_ID` to check a previously completed job's transcript. The suite also checks the selected credential's Batch read access and verifies that Gnani rejects a random key.

For credential checks alone, set `GNANI_CREDENTIAL_ONLY=1`. To also run **Generate Speech** once, set `GNANI_CREDENTIAL_SCOPE=batch-and-tts` for a key with both services or `GNANI_CREDENTIAL_SCOPE=tts-only` for a TTS-only key. The latter checks that Batch access is denied, verifies the generated WAV, and exits.

### Recorded live checks

These results come from previous development runs. Offline tests do not contact Gnani or confirm current account access.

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

Version [0.3.0](https://www.npmjs.com/package/n8n-nodes-gnani/v/0.3.0) was published on December 5, 2026. It adds the Evon chat action, the agent model and the voice agent example. See the [changelog](CHANGELOG.md) for release history and [contributor instructions](AGENTS.md) for checks before release.

`0.1.0` was published with npm provenance on December 1, 2026. In self-hosted n8n 2.49.8, the public package generated speech and transcribed it back with both v2.5 and v3.0. The release was also installed with npm, pnpm, Bun, Yarn and Deno. [Initial release](https://www.npmjs.com/package/n8n-nodes-gnani/v/0.1.0) · [Provenance](https://registry.npmjs.org/-/npm/v1/attestations/n8n-nodes-gnani@0.1.0)

To publish a new version, update the manifest, lockfile and changelog, then push the matching version tag from tested `main`. GitHub Actions authenticates to npm using Trusted Publishing (OIDC), runs the package checks and publishes with provenance. [Publish workflow](https://github.com/ANAMASGARD/n8n-gnani-node/blob/main/.github/workflows/publish.yml)

[MIT license](LICENSE)
