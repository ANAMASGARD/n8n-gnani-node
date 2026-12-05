const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { Gnani } = require('../dist/nodes/Gnani/Gnani.node');
const { EvonModel } = require('../dist/nodes/Evon/EvonModel');

function execution(items, response, streaming = false) {
	const chunks = [];
	return {
		chunks,
		getNodeParameter: (key, index, fallback) => items[index][key] ?? fallback,
		getInputData: () => items.map(() => ({ json: {} })),
		getNode: () => ({ name: 'Gnani AI', type: 'gnani' }),
		getExecutionCancelSignal: () => undefined,
		continueOnFail: () => false,
		isStreaming: () => streaming,
		sendChunk: (...args) => chunks.push(args),
		helpers: {
			httpRequestWithAuthentication: async (credential, options) => {
				assert.equal(credential, 'gnaniApi');
				assert.equal(options.url, 'https://api.vachana.ai/v1/chat/completions');
				assert.equal(options.method, 'POST');
				assert.equal(options.disableFollowRedirect, true);
				assert.equal(options.body.model, 'evon-v3.5');
				return { statusCode: 200, headers: {}, body: await response(options) };
			},
		},
	};
}
const action = { resource: 'chat', operation: 'message' };
function complete(message, finish_reason = 'stop') {
	return {
		id: 'chatcmpl-example',
		model: 'evon-v3.5',
		choices: [{ message: { role: 'assistant', ...message }, finish_reason }],
		usage: { prompt_tokens: 8, completion_tokens: 2, total_tokens: 10 },
	};
}
function events(entries) {
	const data = Buffer.from(
		entries
			.map((e) => 'data: ' + (typeof e === 'string' ? e : JSON.stringify(e)) + '\r\n\r\n')
			.join(''),
	);
	return Readable.from(Array.from(data, (b) => Buffer.from([b])));
}
const event = (delta, finish_reason = null) => ({ choices: [{ delta, finish_reason }] });
const execute = async (ctx) => (await new Gnani().execute.call(ctx))[0];

test('chat sends prompt and system text in order and retains multi-item pairing', async () => {
	const items = ['नमस्ते', 'வணக்கம்'].map((prompt) => ({
		...action,
		prompt,
		systemMessage: 'Be brief',
		chatOptions: { temperature: 0, maxTokens: 64, reasoningEffort: 'none' },
	}));
	const ctx = execution(items, ({ body }) => {
		assert.equal(body.reasoning_effort, 'none');
		assert.equal(body.temperature, 0);
		assert.equal(body.max_tokens, 64);
		assert.equal(body.messages[0].role, 'system');
		assert.equal(body.messages[1].role, 'user');
		return complete({ content: body.messages[1].content });
	});
	const out = await execute(ctx);
	assert.deepEqual(
		out.map((x) => x.json.text),
		items.map((x) => x.prompt),
	);
	assert.deepEqual(
		out.map((x) => x.pairedItem.item),
		[0, 1],
	);
});

test('structured replies support JSON strings and native n8n expression values', async () => {
	const messages = [{ role: 'user', content: [{ type: 'text', text: 'Classify this.' }] }];
	const params = {
		n: 1,
		max_tokens: 64,
		max_completion_tokens: 64,
		response_format: {
			type: 'json_schema',
			json_schema: { name: 'intent', schema: { type: 'object' } },
		},
	};
	for (const encode of [(x) => x, JSON.stringify]) {
		const ctx = execution(
			[
				{
					...action,
					chatInput: 'messages',
					messages: encode(messages),
					chatOptions: { apiParameters: encode(params) },
				},
			],
			({ body }) => {
				assert.deepEqual(body.messages, messages);
				assert.deepEqual(body.response_format, params.response_format);
				return complete({ content: '{"intent":"support"}' });
			},
		);
		assert.deepEqual((await execute(ctx))[0].json.parsed, { intent: 'support' });
	}
});

test('chat preserves tool-only results, citations and complete provider output', async () => {
	const tools = [{ type: 'function', function: { name: 'clock', parameters: { type: 'object' } } }];
	const call = { id: 'call1', type: 'function', function: { name: 'clock', arguments: '{}' } };
	const msg = {
		content: null,
		tool_calls: [call],
		web_search: { sources: [] },
		reasoning: 'example',
	};
	for (const simplify of [true, false]) {
		const ctx = execution(
			[
				{
					...action,
					prompt: 'Check',
					simplify,
					chatOptions: { webSearch: true, apiParameters: { tools } },
				},
			],
			({ body }) => {
				assert.deepEqual(body.tools, [...tools, { type: 'web_search' }]);
				return complete(msg, 'tool_calls');
			},
		);
		const [{ json }] = await execute(ctx);
		if (simplify) {
			assert.equal(json.text, null);
			assert.deepEqual(json.tool_calls, [call]);
			assert.deepEqual(json.web_search, msg.web_search);
		} else assert.deepEqual(json, complete(msg, 'tool_calls'));
	}
});

test('invalid inputs fail before making a request and continue-on-fail isolates the item', async () => {
	const bad = [
		{ prompt: '' },
		{ chatInput: 'messages', messages: [] },
		{ chatInput: 'messages', messages: 'broken' },
		{ prompt: 'ok', chatOptions: { maxTokens: -1 } },
		{ prompt: 'ok', chatOptions: { apiParameters: { stream: true } } },
		{ prompt: 'ok', chatOptions: { apiParameters: { n: 2 } } },
		{ prompt: 'ok', chatOptions: { maxTokens: 4, apiParameters: { max_completion_tokens: 8 } } },
	];
	let calls = 0;
	const ctx = execution(
		[...bad, { prompt: 'ok' }].map((p) => ({ ...action, ...p })),
		() => {
			calls++;
			return complete({ content: 'ok' });
		},
	);
	ctx.continueOnFail = () => true;
	const out = await execute(ctx);
	assert.equal(calls, 1);
	assert.ok(out.slice(0, -1).every((item, i) => item.json.error && item.pairedItem.item === i));
	assert.equal(out.at(-1).json.text, 'ok');
});

test('truncated JSON is returned with its finish reason', async () => {
	const ctx = execution(
		[
			{
				...action,
				prompt: 'JSON',
				chatOptions: { apiParameters: { response_format: { type: 'json_object' } } },
			},
		],
		() => complete({ content: '{"unfinished":' }, 'length'),
	);
	const [{ json }] = await execute(ctx);
	assert.equal(json.finish_reason, 'length');
	assert.equal(json.parsed, undefined);
});

test('streaming relays only spoken answer text and preserves reasoning, sources and final usage', async () => {
	const entries = [
		event({ role: 'assistant' }),
		event({ reasoning: 'sample' }),
		event({ web_search: { status: 'searching' } }),
		event({ content: 'नमस्ते' }),
		event({ web_search: { status: 'completed', sources: [] } }),
		event({}, 'stop'),
		{ choices: [], usage: { total_tokens: 8 } },
	];
	const ctx = execution(
		[{ ...action, prompt: 'Hello', streamEvents: true }],
		({ body }) => {
			assert.equal(body.stream, true);
			assert.deepEqual(body.stream_options, { include_usage: true });
			return events([...entries, '[DONE]']);
		},
		true,
	);
	assert.deepEqual(
		(await execute(ctx)).map((x) => x.json),
		entries,
	);
	assert.deepEqual(ctx.chunks, [
		['begin', 0],
		['item', 0, 'नमस्ते'],
		['end', 0],
	]);
});

test('partial or failed streams cannot look like successful answers', async () => {
	for (const input of [
		[event({ content: 'part' })],
		[event({ content: 'part' }), '[DONE]'],
		[event({}, 'stop'), '{'],
		[{ error: { code: 'upstream_error', message: 'private text' } }],
	]) {
		const ctx = execution(
			[{ ...action, prompt: 'test', streamEvents: true }],
			() => events(input),
			true,
		);
		await assert.rejects(
			execute(ctx),
			(e) => !e.message.includes('private text') && /Evon/.test(e.message),
		);
		assert.equal(ctx.chunks.at(-1)[0], 'error');
	}
});

test('the AI Agent can send a tool-only assistant message and return the matching result', async () => {
	const call = {
		id: 'calc-1',
		type: 'function',
		function: { name: 'calculator', arguments: '{"input":"7*6"}' },
	};
	const tool = { type: 'function', name: 'calculator', inputSchema: { type: 'object' } };
	const ctx = execution([], ({ body }) => {
		assert.equal(body.reasoning_effort, 'low');
		assert.equal(body.tools[0].function.name, 'calculator');
		if (body.messages.length === 1)
			return complete({ content: null, tool_calls: [call] }, 'tool_calls');
		assert.deepEqual(body.messages.slice(1), [
			{ role: 'assistant', content: null, tool_calls: [call] },
			{ role: 'tool', tool_call_id: 'calc-1', content: '42' },
		]);
		return complete({ content: 'Forty-two.' });
	});
	const model = new EvonModel(ctx, 0, { reasoning_effort: 'low' }, false).withTools([tool]);
	const messages = [{ role: 'user', content: [{ type: 'text', text: 'Seven times six?' }] }];
	const first = await model.generate(messages);
	assert.equal(first.finishReason, 'tool-calls');
	const next = await model.generate([
		...messages,
		first.message,
		{ role: 'tool', content: [{ type: 'tool-result', toolCallId: 'calc-1', result: 42 }] },
	]);
	assert.equal(next.message.content[0].text, 'Forty-two.');
	assert.equal(next.usage.totalTokens, 10);
});

test('multiple tool results in one SDK message retain their order and tool call IDs', async () => {
	const ctx = execution([], ({ body }) => {
		assert.deepEqual(body.messages, [
			{ role: 'tool', tool_call_id: 'a', content: '42' },
			{ role: 'tool', tool_call_id: 'b', content: '{"zone":"IST"}' },
		]);
		return complete({ content: 'Done.' });
	});
	await new EvonModel(ctx, 0, {}, false).generate([
		{
			role: 'tool',
			content: [
				{ type: 'tool-result', toolCallId: 'a', result: 42 },
				{ type: 'tool-result', toolCallId: 'b', result: { zone: 'IST' } },
			],
		},
	]);
});

test('an HTTP failure when opening an event stream retains the provider status', async () => {
	const ctx = execution([{ ...action, prompt: 'Hello', streamEvents: true }], () => {}, true);
	ctx.helpers.httpRequestWithAuthentication = async () => ({
		statusCode: 403,
		headers: {},
		body: Readable.from([]),
	});
	await assert.rejects(execute(ctx), (error) => error.httpCode === '403');
	assert.equal(ctx.chunks.at(-1)[0], 'error');
});

test('parallel streamed tool calls retain distinct IDs and fragmented arguments', async () => {
	const fragments = [
		{ index: 0, id: 'a', function: { name: 'first', arguments: '{"a":' } },
		{ index: 1, id: 'b', function: { name: 'second', arguments: '{' } },
		{ index: 0, function: { arguments: '1}' } },
		{ index: 1, function: { arguments: '}' } },
	];
	const ctx = execution([], () =>
		events([
			...fragments.map((f) => event({ tool_calls: [f] })),
			event({}, 'tool_calls'),
			{ choices: [], usage: { prompt_tokens: 2, completion_tokens: 3, total_tokens: 5 } },
			'[DONE]',
		]),
	);
	const stream = new EvonModel(ctx, 0, {}, false).stream([
		{ role: 'user', content: [{ type: 'text', text: 'Test' }] },
	]);
	const output = [];
	for await (const chunk of stream) output.push(chunk);
	assert.deepEqual(output, [
		{ type: 'tool-call-delta', id: 'a', name: 'first', argumentsDelta: '{"a":1}' },
		{ type: 'tool-call-delta', id: 'b', name: 'second', argumentsDelta: '{}' },
		{
			type: 'finish',
			finishReason: 'tool-calls',
			usage: { promptTokens: 2, completionTokens: 3, totalTokens: 5 },
		},
	]);
});
