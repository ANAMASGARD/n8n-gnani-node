import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const cookie = readFileSync(process.argv[2], 'utf8')
	.split('\n')
	.map((line) => line.split('\t'))
	.find((fields) => fields[5] === 'n8n-auth');
assert.ok(cookie?.[6], 'Missing isolated n8n owner session');

async function check(apiKey, testTts = false) {
	const response = await fetch(`http://127.0.0.1:${process.env.N8N_PORT}/rest/credentials/test`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Cookie: `n8n-auth=${cookie[6]}` },
		body: JSON.stringify({
			credentials: { id: '', name: 'Gnani test', type: 'gnaniApi', data: { apiKey, testTts } },
		}),
	});
	assert.equal(response.status, 200, 'n8n credential test endpoint');
	return (await response.json()).data;
}

assert.ok(process.env.GNANI_API_KEY, 'Set GNANI_API_KEY for the live tests');
const scope = process.env.GNANI_CREDENTIAL_SCOPE ?? 'batch';
assert.ok(['batch', 'tts-only', 'batch-and-tts'].includes(scope), 'Unsupported test key scope');
const batch = await check(process.env.GNANI_API_KEY);
if (scope === 'tts-only') {
	assert.equal(batch.status, 'Error', 'A TTS-only key must lack Batch access');
	assert.match(batch.message, /HTTP (401|403)\b/);
} else {
	assert.equal(batch.status, 'OK', batch.message);
}
console.log(batch.message);
if (scope !== 'batch') {
	const speech = await check(process.env.GNANI_API_KEY, true);
	assert.equal(speech.status, 'OK', speech.message);
	console.log(speech.message);
}
const invalid = await check(randomUUID());
assert.equal(invalid.status, 'Error', 'A random credential must fail');
assert.match(invalid.message, /HTTP (401|403)\b/);
console.log('Invalid key rejected by the Batch credential test');
