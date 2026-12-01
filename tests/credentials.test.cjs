const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Gnani } = require('../dist/nodes/Gnani/Gnani.node');
const testKey = new Gnani().methods.credentialTest.testKey;
test('default credential test reads one job without spending credits', async () => {
	let request;
	const result = await testKey.call(
		{
			helpers: {
				request: async (o) => {
					request = o;
					return { statusCode: 200, body: Buffer.from('{"data":[]}') };
				},
			},
		},
		{ data: { apiKey: 'synthetic' } },
	);
	assert.equal(request.method, 'GET');
	assert.equal(request.followRedirect, false);
	assert.equal(request.headers['X-API-Key-ID'], 'synthetic');
	assert.equal(result.status, 'OK');
	assert.match(result.message, /Batch/);
});
test('credential test distinguishes restricted access from a successful speech test', async () => {
	const test = (statusCode, body, testTts) =>
		testKey.call(
			{ helpers: { request: async () => ({ statusCode, body }) } },
			{ data: { apiKey: 'synthetic', testTts } },
		);
	assert.equal((await test(403, '', false)).status, 'Error');
	assert.equal((await test(200, Buffer.from('RIFF0000WAVE'), true)).status, 'OK');
	assert.equal((await test(200, Buffer.from('RIFF0000WEBP'), true)).status, 'Error');
	assert.equal((await test(200, Buffer.from('error'), true)).status, 'Error');
});
