# Gnani API contract for n8n

This describes `n8n-nodes-gnani` 0.3.0, checked against the published package and Gnani’s documentation on December 25, 2026. The [live observations](#recorded-batch-checks) have their own dates.

Gnani requests use `https://api.vachana.ai` and the `X-API-Key-ID` header from the n8n credential. Storage requests use the signed URL and any required storage headers. The credential test reads at most one Batch job. An account with only LLM or TTS access can fail that check. Test the intended operation separately.

## Requests and results

| Operation | Request | Result |
|---|---|---|
| [Transcribe](https://docs.gnani.ai/api/STT/speech-to-text) | `POST /stt/v3` with multipart `audio_file`, original filename, model and language settings | JSON with `transcript`. Silence can produce an empty string. |
| [Generate Speech](https://docs.gnani.ai/api/TTS/tts-inference) | `POST /api/v1/tts/inference` with model, text, voice, language, speed and `audio_config` | A complete binary file. The node fills unknown WAV sizes from the received bytes. |
| [Message a Model](https://docs.gnani.ai/api/LLM/chat-completions) | `POST /v1/chat/completions` with `evon-v3.5`, ordered messages and generation options | Simplified answer, full response or one item per streamed event |
| Gnani Evon Chat Model | The same chat endpoint with agent history and any connected tools | Model messages, tool calls and usage via the n8n AI node SDK |
| [Create Job](https://docs.gnani.ai/api/STTBatch/Create_Job) | `POST /stt/v3/batch/jobs` with multipart `files` and `config`, or JSON with public paths | `job_id` in the initial `CREATED` state |
| Create Upload Job and Upload Audio | `POST /stt/v3/batch/v2/jobs`, then `PUT` one file to its signed URL | Pass the resulting job ID to Start Job. See the [recorded 404](#recorded-batch-checks). |
| [Manage Batch jobs](https://docs.gnani.ai/api/STTBatch/Introduction) | POST to start or cancel. GET to read a job, list jobs or list files. | Job status, progress and paginated results |
| Download Transcripts | GET each available transcript URL from the authenticated file listing | `transcript.full_transcript` on success. Files without a transcript URL retain their file metadata. |

## Evon outputs

- **Message a Model** accepts a prompt with an optional system message or an ordered JSON message history. With **Simplify Output**, read `text`, `model`, `finish_reason` and `usage`. Function calls can return `tool_calls` with no text. Web search can return `web_search`.
- Use **API Parameters (JSON)** on the action for `tools`, `tool_choice` or `response_format`. For `json_object` and `json_schema`, a completed answer with finish reason `stop` is parsed into `parsed`. A truncated answer may lack this field.
- **Stream Events** requests [server-sent events](https://docs.gnani.ai/api/LLM/streaming) with usage. The action returns event objects and forwards answer text to a streaming trigger. This setting applies only to chat.
- **Gnani Evon Chat Model** supplies an agent or chain. The agent executes connected tools and passes results back with the matching tool call IDs. See the [voice agent](../examples/voice-agent.json) for a calculator and memory example.

## Speech settings

Prisma v2.5 takes one language for short recordings and up to three in Batch. Prisma v3.0 accepts `indic-auto` or up to four language hints. The v3.0 REST action supports `verbatim`, `transcribe`, `codemix` and `transliterate`. Transliteration changes the script while preserving the language.

The Timbre picker and validation share [voices.json](../nodes/Gnani/voices.json). Check case-sensitive identifiers against the [voice catalog](https://docs.gnani.ai/api/TTS/available-voices). Output uses one channel and a sample width of two bytes. A-law and µ-law force 8 kHz. The package exposes only preset voices and completed speech files. See the [realtime notes](realtime-design.md) for the separate audio relay proposal.

## Batch settings

The [Create Job reference](https://docs.gnani.ai/api/STTBatch/Create_Job) lists more settings than the 0.3.0 [picker](../nodes/Gnani/fields.ts) and [validator](../nodes/Gnani/validation.ts) accept.

| Area | Behavior in 0.3.0 |
|---|---|
| Shared options | Both models expose diarization, maximum speakers (1–8), denoising and multichannel input. Batch has no substitution or explicit number-formatting switches. |
| Prisma v2.5 | Boost words and strength are available. Batch rejects an explicit `format` or `itn_native_numerals`. |
| Prisma v3.0 | Select `verbatim`, `transcribe` or `codemix`. Batch rejects `transliterate` and combining speaker names with keyterms or a topic. The topic must be 30–1,600 characters. |
| Uploads | A direct item carries one audio file up to 10 MB or a ZIP up to 50 MB. Use a ZIP or multiple public paths to group recordings. The node buffers a presigned upload up to 64 MiB. |
| Job lookup | Get Many Jobs and Get Job Files follow cursors automatically. Get Many Jobs has no status filter. Download Transcripts can select a file by ID and refreshes an expired link after a 401 or 403. |

For account and request errors, see the [Gnani error reference](https://docs.gnani.ai/api/introduction/errors). After a timeout on a write, check whether the job already exists before repeating the request.

## Recorded Batch checks

On November 30, 2026, an authenticated POST directly to the documented presigned creation URL returned HTTP 404 with `{"detail":"Not Found"}` for Prisma v3.0, `indic-auto`, and one filename. The same key received HTTP 200 from Batch List Jobs. The failure occurs before Gnani returns an upload URL. The provider-side reason and availability on other accounts are unknown.

On December 1, the public npm package `0.1.0` ran the following jobs in self-hosted n8n 2.49.8. Completed jobs were started, polled to their terminal state and downloaded through the node.

| Model and input | Result |
|---|---|
| v2.5, direct two-voice WAV | Gnani rate-limited two start requests. The same job later completed and returned two speaker labels. |
| v3.0, direct WAV | One completed file and one transcript. |
| v3.0, ZIP containing two WAVs | Two completed files and two transcripts. One synthetic sample was transcribed only as “Yes.” |
| v2.5, public HTTPS WAV | The transcript of the spoken digits was `123`. [Public test recording](https://github.com/Uberi/speech_recognition/blob/336c156d49115077531b5192574a75627515c27a/tests/english.wav) |
| v3.0, cancellation before start | Get Job confirmed `CANCELLED`. |
| v3.0, presigned job creation | The node failed at creation. A direct POST to the documented route using the same key, `en-IN` and one filename returned HTTP 404 with `{"detail":"Not Found"}`. |

The optional HTTPS `callback_url` is a separate multipart field for a file or ZIP and a top-level property for public-path and presigned JSON requests. Contract tests cover all three request shapes. A Prisma v3.0 direct upload through the packed 0.2.0 candidate delivered a `job.completed` event to a second workflow in local n8n through a temporary HTTPS tunnel. Its job ID and `COMPLETED` status matched Get Job, and the SHA-256 of the callback transcript matched Download Transcripts. Other terminal webhook events remain unverified. [Create Job](https://docs.gnani.ai/api/STTBatch/Create_Job)
