# Changelog

## Unreleased

### Documentation

- Add a three-step recording-to-reply guide and explain when to use the Evon chat action or the AI Agent model.
- Clarify which speech and Batch features ship in 0.3.0 and separate earlier live test results from offline checks.
- Map both nodes, the shared credential, tests and release checks in the contributor guide.

## 0.3.0 – December 5, 2026

- Add Evon v3.5 chat completions with prompt or message history, reasoning controls, structured output, function calling, web search and server-sent events.
- Add a Gnani Evon Chat Model for n8n AI Agents and chains using the host's AI node SDK. The model carries tool-call IDs and results across conversation turns.
- Add an importable voice assistant with Prisma v3.0 transcription, Evon, conversation memory, a calculator and Timbre v3.0 WAV replies.

## 0.2.2 – December 1, 2026

- Declare the read-only Batch connection test in the credential metadata used by n8n. Saving a credential checks Batch access even if speech testing was enabled in an earlier release.
- Verify TTS-only keys by running **Generate Speech** with WAV output. Speech generation now runs only when a workflow requests it.

## 0.2.1 – December 1, 2026

- Register the connection test on the Gnani AI API credential so n8n can discover it directly. The default test reads one Batch job. The optional speech test checks that Gnani returned a WAV.

## 0.2.0 – December 1, 2026

- Add the Gnani banner and a description of the supported speech APIs to the repository and npm README.
- Support an optional HTTPS completion webhook when creating Batch jobs. Send keyterms, speaker names and boost words as lists.
- Verify direct and ZIP uploads on Prisma v3.0, public HTTPS input and diarization on v2.5, cancellation before start, and delivery of a v3.0 completion webhook to n8n. Presigned job creation still returns HTTP 404 for the tested account.

## 0.1.1 – December 1, 2026

- Use npm Trusted Publishing for tagged releases and remove the fallback publishing token from the workflow.
- Link to the published package and document live REST round trips for both model versions using the registry copy of 0.1.0.
- Add a speech-only live test mode and check rejection of an invalid credential through n8n.
- Check the WAVE format identifier before reporting a successful speech-generation credential test.

## 0.1.0 – December 1, 2026

- Add a Gnani AI credential for use with your own Speech API key.
- Add Prisma REST transcription and Timbre speech generation for v2.5 and v3.0. All 42 v2.5 voices and 34 v3.0 voices completed a WAV round trip through local n8n.
- Add Batch job creation, upload, start, cancellation, status checks, and transcript downloads. A direct v2.5 audio job completed end to end. Direct v3.0 still needs a full live test. Presigned v3.0 job creation returned HTTP 404 before an upload URL was issued.
