const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Gnani } = require('../dist/nodes/Gnani/Gnani.node');
const { speech, finalizeWav } = require('../dist/nodes/Gnani/speech');
function context(params, response) {
	return {
		getNodeParameter: (name, i, f) => params[i][name] ?? f,
		getNode: () => ({ name: 'Gnani AI', type: 'gnani' }),
		getExecutionCancelSignal: () => undefined,
		getInputData: () => params.map(() => ({ json: {} })),
		continueOnFail: () => true,
		helpers: {
			httpRequestWithAuthentication: async (type, options) => {
				assert.equal(type, 'gnaniApi');
				assert.equal(options.disableFollowRedirect, true);
				return { statusCode: 200, headers: {}, body: await response(options) };
			},
			assertBinaryData: () => ({ id: 'managed', fileName: 'sample.wav', mimeType: 'audio/wav' }),
			getBinaryMetadata: async () => ({ fileSize: 3 }),
			getBinaryDataBuffer: async () => Buffer.from([255, 0, 128]),
			prepareBinaryData: async (b, fileName, mimeType) => ({
				data: b.toString('base64'),
				fileName,
				mimeType,
			}),
		},
	};
}
for (const model of ['prisma-v2.5', 'prisma-v3.0'])
	test(model + ' accepts managed binary and empty transcript', async () => {
		const ctx = context(
			[
				{
					sttModel: model,
					languageCode: 'en-IN',
					languageHints: 'indic-auto',
					inputField: 'audio',
					sttOptions: { topic: 'विषय' },
				},
			],
			async ({ body, url }) => {
				assert.equal(new URL(url).pathname, '/stt/v3');
				assert.deepEqual(
					Buffer.from(await body.get('audio_file').arrayBuffer()),
					Buffer.from([255, 0, 128]),
				);
				assert.equal(body.get('topic'), model === 'prisma-v3.0' ? 'विषय' : null);
				return { transcript: '' };
			},
		);
		assert.equal((await speech(ctx, 0, 'transcribe')).json.transcript, '');
	});
test('multiple items retain their order across an invalid voice', async () => {
	const params = ['timbre-v3.0', 'timbre-v3.0', 'timbre-v2.5'].map((model, i) => ({
		resource: 'speech',
		operation: 'generateSpeech',
		ttsModel: model,
		text: 'item ' + i,
		voiceV3: i === 1 ? 'Nalini' : 'Shivani',
		voiceV2: 'Nalini',
		audioOptions: { container: 'raw' },
		outputField: 'sound',
	}));
	const calls = [];
	const ctx = context(params, ({ body }) => {
		calls.push(body.text);
		return Buffer.from([255, 0]);
	});
	const [items] = await new Gnani().execute.call(ctx);
	assert.deepEqual(calls, ['item 0', 'item 2']);
	assert.deepEqual(
		items.map((x) => x.pairedItem.item),
		[0, 1, 2],
	);
	assert.match(items[1].json.error, /voice/);
	assert.equal(items[2].binary.sound.fileName, 'speech.raw');
});
test('completed WAV with unknown sizes preserves sample bytes', () => {
	const b = Buffer.concat([
		Buffer.from('RIFF'),
		Buffer.alloc(4, 255),
		Buffer.from('WAVEdata'),
		Buffer.alloc(4, 255),
		Buffer.from([0, 128]),
	]);
	finalizeWav(b);
	assert.equal(b.readUInt32LE(4), 14);
	assert.equal(b.readUInt32LE(16), 2);
	assert.equal(b[21], 128);
});
test('an error object returned as audio never becomes a binary item', async () => {
	const ctx = context(
		[
			{
				ttsModel: 'timbre-v3.0',
				voiceV3: 'Shivani',
				text: 'Hello',
				audioOptions: { container: 'raw' },
				outputField: 'data',
			},
		],
		() => Buffer.from('{"success":false}'),
	);
	await assert.rejects(speech(ctx, 0, 'generateSpeech'), /Expected audio/);
});
