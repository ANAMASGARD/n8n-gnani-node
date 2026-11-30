# Realtime assessment on n8n 2.49.8

The action node accepts workflow items and returns completed binary files. Gnani's [live STT](https://docs.gnani.ai/api/STT/stt-websocket) requires an authenticated WebSocket and paced raw PCM frames. Its [live TTS](https://docs.gnani.ai/api/TTS/tts-websocket) also authenticates at the WebSocket handshake. The n8n execution context exposes HTTP request helpers and a workflow cancellation signal. Its main input carries workflow items; it has no browser microphone channel or WebSocket upgrade callback.

[TTS over SSE](https://docs.gnani.ai/api/TTS/tts-sse) can be read with the HTTP helper's stream encoding. A streaming n8n webhook could relay ordered audio events to a custom browser client. In this runtime sendChunk serializes content as text and exposes no writable-stream drain signal to the node. The built-in Respond to Webhook binary mode sends completed binary data. Progressive playback, downstream backpressure, and upstream cancellation on browser disconnect remain unverified. Realtime operations are omitted from the public picker.

## Reference client and relay

Serve browser-demo.html from the same origin as a media relay. The client expects newline-delimited JSON records from POST /speech/session using an authenticated browser session. The first implementation should support mono signed 16-bit little-endian PCM at 16 kHz, and label its content type explicitly. The relay must authenticate and authorize the user, restrict the request origin and model, assign a session ID, and keep the Gnani key server-side. Split SSE events on complete frame boundaries and verify consecutive chunk indexes. Send records with type audio and base64 data, followed by a complete record only after the provider signals completion. OGG may arrive entirely in the final chunk.

For live transcription, acquire microphone permission on user action and send paced PCM frames to a session-owned WebSocket. Return transcript events as speech segments finish. Stop on provider close, timeout, browser disconnect, user cancellation or quota exhaustion. Use per-session byte and duration limits and suspend reads when the client cannot drain its queue. In a multi-worker deployment the relay owns the media session; n8n receives the job ID and final transcript.

Acceptance requires a measured browser playback or transcription event before provider completion, ordered chunks across fragmented reads, bounded queued audio, and prompt resource cleanup on disconnect. Record the tested browser, format and runtime. The reference client is development material; a deployed relay and a live browser demonstration are outstanding.

A headless Chromium check played a synthetic 16 kHz PCM fixture through the reference client's Web Audio path. The client scheduled the first buffer before the HTTP server sent its completion record. This checks browser framing and scheduling only. Gnani and n8n were outside that fixture test.
