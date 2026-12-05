import type { IDataObject, IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { jsonParse } from 'n8n-workflow';
import { evonModel, evonParameters } from './evon';
import { object } from './transport';
import { getCompletion } from './completions';
import { streamChat } from './streamChat';

function readJson(value: unknown, field: string): unknown {
	if (typeof value !== 'string') return value;
	return jsonParse(value, { errorMessage: field + ' must contain valid JSON' });
}

function conversation(ctx: IExecuteFunctions, index: number): IDataObject[] {
	if (ctx.getNodeParameter('chatInput', index, 'prompt') === 'messages') {
		const messages = readJson(ctx.getNodeParameter('messages', index), 'Messages');
		if (!Array.isArray(messages) || !messages.length || !messages.every(object))
			throw new Error('Supply a non-empty JSON array of messages');
		return messages;
	}
	const prompt = ctx.getNodeParameter('prompt', index);
	if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Enter a text prompt');
	const system = ctx.getNodeParameter('systemMessage', index, '') as string;
	const messages = [];
	if (system.trim()) messages.push({ role: 'system', content: system });
	messages.push({ role: 'user', content: prompt });
	return messages;
}

const allowedParameters = new Set([
	'n',
	'max_tokens',
	'max_completion_tokens',
	'temperature',
	'top_p',
	'stop',
	'seed',
	'frequency_penalty',
	'presence_penalty',
	'reasoning_effort',
	'enable_thinking',
	'reasoning_budget',
	'tools',
	'tool_choice',
	'parallel_tool_calls',
	'response_format',
	'top_k',
	'min_p',
	'typical_p',
	'repetition_penalty',
	'no_repeat_ngram_size',
	'user',
]);

export async function chat(ctx: IExecuteFunctions, index: number): Promise<INodeExecutionData[]> {
	const options = ctx.getNodeParameter('chatOptions', index, {}) as IDataObject;
	const extra = readJson(options.apiParameters ?? {}, 'API Parameters');
	if (!object(extra) || Object.keys(extra).some((key) => !allowedParameters.has(key)))
		throw new Error('Supply a JSON object of supported Evon generation parameters');
	const settings = evonParameters(options);
	if (Object.keys(settings).some((key) => Object.prototype.hasOwnProperty.call(extra, key)))
		throw new Error('Set each generation parameter once');
	const maxTokens = settings.max_tokens ?? extra.max_tokens;
	if (
		maxTokens != null &&
		extra.max_completion_tokens != null &&
		maxTokens !== extra.max_completion_tokens
	)
		throw new Error('Maximum token values must agree');
	if (extra.n !== undefined && extra.n !== 1)
		throw new Error('Evon supports one reply per request');

	const body: IDataObject = {
		...extra,
		...settings,
		model: evonModel,
		messages: conversation(ctx, index),
	};
	if (options.webSearch) {
		const tools = body.tools ?? [];
		if (!Array.isArray(tools)) throw new Error('Tools must be an array');
		if (!tools.some((tool) => object(tool) && tool.type === 'web_search'))
			body.tools = [...tools, { type: 'web_search' }];
	}
	if (ctx.getNodeParameter('streamEvents', index, false)) return await streamChat(ctx, index, body);

	const { completion, message, finishReason } = await getCompletion(ctx, index, body);
	const pairedItem = { item: index };
	if (!ctx.getNodeParameter('simplify', index, true)) return [{ json: completion, pairedItem }];
	const result: IDataObject = {
		text: message.content ?? null,
		model: completion.model,
		finish_reason: finishReason,
		usage: completion.usage,
	};
	if (message.tool_calls) result.tool_calls = message.tool_calls;
	if (message.web_search) result.web_search = message.web_search;
	if (
		object(body.response_format) &&
		['json_object', 'json_schema'].includes(String(body.response_format.type)) &&
		finishReason === 'stop' &&
		typeof message.content === 'string'
	) {
		result.parsed = readJson(message.content, 'Evon response') as IDataObject;
	}
	return [{ json: result, pairedItem }];
}
