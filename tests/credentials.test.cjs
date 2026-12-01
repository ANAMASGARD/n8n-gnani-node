const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GnaniApi } = require('../dist/credentials/GnaniApi.credentials');

test('published credentials describe an authenticated, read-only Batch test in JSON', () => {
	const credential = JSON.parse(JSON.stringify(new GnaniApi()));
	const request = credential.test?.request;
	assert.ok(request, 'The credential must expose its HTTP request in the n8n catalog');
	assert.equal(request.method, 'GET');
	assert.equal(
		new URL(request.url, request.baseURL).href,
		'https://api.vachana.ai/stt/v3/batch/jobs',
	);
	assert.deepEqual(request.qs, { limit: 1 });
	assert.equal(request.disableFollowRedirect, true);
	assert.equal(
		credential.authenticate.properties.headers['X-API-Key-ID'],
		'={{$credentials.apiKey}}',
	);
});
