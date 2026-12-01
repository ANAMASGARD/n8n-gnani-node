const test = require('node:test');
const assert = require('node:assert/strict');
const { batch } = require('../dist/nodes/Gnani/batch');
function context(p, send, store) {
	return {
		getExecutionCancelSignal: () => undefined,
		getNodeParameter: (n) => p[n],
		getNode: () => ({ name: 'Gnani' }),
		helpers: {
			httpRequestWithAuthentication: async (_, o) => ({ statusCode: 200, body: await send(o) }),
			httpRequest: async (o) => ({ statusCode: 200, body: await store(o) }),
		},
	};
}
test('paged file downloads preserve failures, links and storage isolation', async () => {
	const ctx = context(
		{ jobId: 'test-job' },
		(o) =>
			o.qs.cursor
				? { data: [{ file_id: 'f2', status: 'FAILED' }], pagination: { has_more: false } }
				: {
						data: [
							{
								file_id: 'f1',
								status: 'COMPLETED',
								transcript_url: 'https://storage.example/result',
							},
						],
						pagination: { has_more: true, next_cursor: 'second' },
					},
		(o) => {
			assert.equal(o.headers, undefined);
			assert.equal(o.disableFollowRedirect, true);
			return { full_transcript: 'hello' };
		},
	);
	const items = await batch(ctx, 3, 'download');
	assert.deepEqual(
		items.map((x) => x.pairedItem.item),
		[3, 3],
	);
	assert.equal(items[0].json.transcript.full_transcript, 'hello');
	assert.equal(items[1].json.status, 'FAILED');
});
test('a job is created without starting it', async () => {
	const paths = [];
	const ctx = context(
		{
			source: 'url',
			batchModel: 'prisma-v3.0',
			batchHints: 'indic-auto',
			paths: 'https://media.example/a.wav',
		},
		(o) => {
			paths.push(new URL(o.url).pathname);
			return { job_id: 'job' };
		},
	);
	await batch(ctx, 0, 'create');
	assert.deepEqual(paths, ['/stt/v3/batch/jobs']);
});
test('rejects a modified upload reference before transferring audio', async () => {
	const ctx = context(
		{},
		() => assert.fail(),
		() => assert.fail(),
	);
	ctx.getInputData = () => [
		{
			json: {
				job_id: 'job',
				filename: 'a.wav',
				url: 'https://other.example/',
				signature: 'f'.repeat(64),
			},
		},
	];
	ctx.getCredentials = async () => ({ apiKey: 'test' });
	await assert.rejects(batch(ctx, 0, 'upload'), /Invalid upload reference/);
});
test('expired transcript link is refreshed for the original file only', async () => {
	let lists = 0,
		downloads = 0;
	const ctx = context({ jobId: 'job' }, () => ({
		data: [
			{ file_id: 'f1', status: 'COMPLETED', transcript_url: 'https://store.example/' + ++lists },
		],
		pagination: { has_more: false },
	}));
	ctx.helpers.httpRequest = async () =>
		++downloads === 1
			? { statusCode: 403, body: {} }
			: { statusCode: 200, body: { full_transcript: 'updated' } };
	const [result] = await batch(ctx, 0, 'download');
	assert.equal(result.json.transcript.full_transcript, 'updated');
	assert.equal(lists, 2);
});

test('Create Upload Job sends the documented Prisma v3 presigned request', async () => {
	const ctx = context(
		{ batchModel: 'prisma-v3.0', batchHints: 'indic-auto', filename: 'speech.wav' },
		({ method, url, body }) => {
			assert.equal(method, 'POST');
			assert.equal(url, 'https://api.vachana.ai/stt/v3/batch/v2/jobs');
			assert.deepEqual(body, {
				config: { model: 'prisma-v3.0', language_code: 'indic-auto' },
				source: { type: 'direct_upload_url', files: [{ filename: 'speech.wav' }] },
			});
			return { job_id: 'job', uploads: [{ url: 'https://storage.example/upload' }] };
		},
	);
	ctx.getCredentials = async () => ({ apiKey: 'test' });
	ctx.getInputData = () => [{ json: {} }];
	const [result] = await batch(ctx, 0, 'createUpload');
	assert.equal(result.json.job_id, 'job');
});

test('public URL and presigned jobs send the webhook beside the Batch config', async () => {
	const callbackUrl = 'https://workflow.example/finished?job=batch';
	for (const op of ['create', 'createUpload']) {
		const ctx = context(
			{
				source: 'url',
				paths: 'https://media.example/test.wav',
				filename: 'test.wav',
				batchModel: 'prisma-v3.0',
				batchHints: 'en-IN',
				callbackUrl,
				batchV3Options: { keyterms: 'Perumal, Kaveri' },
			},
			({ body }) => {
				assert.equal(body.callback_url, callbackUrl);
				assert.deepEqual(body.config, {
					model: 'prisma-v3.0',
					language_code: 'en-IN',
					keyterms: ['Perumal', 'Kaveri'],
				});
				return { job_id: 'job', uploads: [{ url: 'https://storage.example/upload' }] };
			},
		);
		ctx.getCredentials = async () => ({ apiKey: 'test' });
		ctx.getInputData = () => [{ json: {} }];
		await batch(ctx, 0, op);
	}
});

test('multipart jobs send the optional callback and preserve the uploaded bytes', async () => {
	const callbackUrl = 'https://workflow.example/done';
	for (const value of ['', callbackUrl]) {
		const bytes = Buffer.from('fixture');
		const ctx = context(
			{
				source: 'binary',
				batchModel: 'prisma-v2.5',
				batchLanguages: 'en-IN',
				batchInput: 'data',
				batchV2Options: { bias_list: '["Gnani"]' },
				callbackUrl: value,
			},
			async ({ body }) => {
				assert.ok(body instanceof FormData);
				assert.equal(body.get('callback_url'), value || null);
				assert.deepEqual(JSON.parse(body.get('config')).bias_list, ['Gnani']);
				const file = body.get('files');
				assert.equal(file.name, 'speech.zip');
				assert.deepEqual(Buffer.from(await file.arrayBuffer()), bytes);
				return { job_id: 'job' };
			},
		);
		ctx.helpers.assertBinaryData = () => ({
			data: bytes.toString('base64'),
			fileName: 'speech.zip',
			mimeType: 'application/zip',
		});
		ctx.helpers.getBinaryDataBuffer = async () => bytes;
		await batch(ctx, 0, 'create');
	}
});

test('invalid webhook URLs fail before a job is created', async () => {
	for (const callbackUrl of [
		'bad url',
		'http://workflow.example',
		'https://user@workflow.example',
	]) {
		const ctx = context({ batchModel: 'prisma-v3.0', batchHints: 'indic-auto', callbackUrl }, () =>
			assert.fail(),
		);
		await assert.rejects(batch(ctx, 0, 'create'), /HTTPS completion webhook URL/);
	}
});
