# Gnani speech contracts

Reviewed November 30, 2026. Both resources use the Speech API at `https://api.vachana.ai`. Authenticated requests send `X-API-Key-ID`. Storage requests use the signed URL alone.

| Operation | Wire contract | Result |
|---|---|---|
| [Transcribe](https://docs.gnani.ai/api/STT/speech-to-text) | POST /stt/v3, multipart audio_file with its original filename and explicit model | Transcript JSON, including an empty transcript for silence |
| [Generate Speech](https://docs.gnani.ai/api/TTS/tts-inference) | POST /api/v1/tts/inference, JSON with model, text, voice, language, speed and audio_config | Binary audio. WAV headers of completed responses can contain unknown sizes. |
| [Create](https://docs.gnani.ai/api/STTBatch/Create_Job) | POST /stt/v3/batch/jobs with multipart files/config or JSON public paths | Job ID, initially CREATED |
| Create Upload Job | POST /stt/v3/batch/v2/jobs, then PUT bytes to the returned upload URL | Upload one named file per node item; Start remains a separate operation |
| [Monitor](https://docs.gnani.ai/api/STTBatch/Introduction) | POST start or cancel, GET job, list jobs or list files | Cursor pagination, terminal status and per-file results |
| Download | GET the transcript URL from the authenticated file listing | Transcript document linked to job and file |

Use the endpoint-specific Prisma settings. REST v2.5 takes one language and Batch v2.5 takes up to three. V3 accepts indic-auto or up to four hints. Batch v3 context has stricter combinations and supports three output styles. File URLs expire; retrieve them from the file listing when downloading. Read the [error reference](https://docs.gnani.ai/api/introduction/errors) when diagnosing account permissions or limits.

Refresh the [voice catalog](https://docs.gnani.ai/api/TTS/available-voices) by editing nodes/Gnani/voices.json. The picker and request validation read that same file. Keep the exact case of each identifier and record the review date here.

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
