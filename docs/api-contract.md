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
