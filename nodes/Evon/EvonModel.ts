import {
	BaseChatModel,
	getParametersJsonSchema,
	type ChatModelConfig,
	type FinishReason,
	type GenerateResult,
	type Message,
	type MessageContent,
	type StreamChunk,
	type TokenUsage,
} from '@n8n/ai-node-sdk';
import type { IDataObject, ISupplyDataFunctions } from 'n8n-workflow';
import { getCompletion } from '../Gnani/completions';
import { evonModel } from '../Gnani/evon';
import { completionEvents } from '../Gnani/streamChat';
import { object } from '../Gnani/transport';

function historyEntries(message: Message): IDataObject[] {
	if (message.role === 'tool') {
		const results = message.content.filter((part) => part.type === 'tool-result');
		if (!results.length) throw new Error('Missing the tool result for an Evon follow-up');
		return results.map((result) => ({
			role: 'tool',
			tool_call_id: result.toolCallId,
			content: typeof result.result === 'string' ? result.result : JSON.stringify(result.result),
		}));
	}
	if (message.content.some((part) => part.type === 'file'))
		throw new Error('Transcribe audio with Prisma before sending it to Evon');
	const text = message.content
		.flatMap((part) => (part.type === 'text' ? [part.text] : []))
		.join('');
	const calls = message.content
		.filter((part) => part.type === 'tool-call')
		.map((part) => ({
			id: part.toolCallId,
			type: 'function',
			function: { name: part.toolName, arguments: part.input },
		}));
	if (calls.length) return [{ role: message.role, content: text || null, tool_calls: calls }];
	return [{ role: message.role, content: text }];
}

function usage(data: unknown): TokenUsage | undefined {
	if (!object(data)) return undefined;
	return {
		promptTokens: Number(data.prompt_tokens ?? 0),
		completionTokens: Number(data.completion_tokens ?? 0),
		totalTokens: Number(data.total_tokens ?? 0),
	};
}

function finish(reason: unknown): FinishReason {
	switch (reason) {
		case 'stop':
		case 'length':
			return reason;
		case 'tool_calls':
			return 'tool-calls';
		case 'content_filter':
			return 'content-filter';
		default:
			return 'other';
	}
}

export class EvonModel extends BaseChatModel {
	constructor(
		private readonly ctx: ISupplyDataFunctions,
		private readonly index: number,
		private readonly settings: IDataObject,
		private readonly webSearch: boolean,
	) {
		super('gnani', evonModel);
	}

	private requestBody(messages: Message[], config?: ChatModelConfig): IDataObject {
		const tools = this.tools.map((tool) => {
			if (tool.type === 'function')
				return {
					type: 'function',
					function: {
						name: tool.name,
						description: tool.description,
						parameters: getParametersJsonSchema(tool),
					},
				};
			if (tool.name === 'web_search') return { type: 'web_search' };
			throw new Error('Evon supports function tools and web search');
		});
		if (this.webSearch && !tools.some((tool) => tool.type === 'web_search'))
			tools.push({ type: 'web_search' });
		const body: IDataObject = {
			...this.settings,
			model: evonModel,
			messages: messages.flatMap(historyEntries),
		};
		if (tools.length) body.tools = tools;
		if (config?.stopSequences?.length) body.stop = config.stopSequences;
		if (config?.temperature != null) body.temperature = config.temperature;
		if (config?.maxTokens != null) body.max_tokens = config.maxTokens;
		return body;
	}

	private signal(config?: ChatModelConfig) {
		const execution = this.ctx.getExecutionCancelSignal();
		const call = config?.abortSignal;
		return execution && call ? AbortSignal.any([execution, call]) : (execution ?? call);
	}

	async generate(messages: Message[], config?: ChatModelConfig): Promise<GenerateResult> {
		const { completion, message, finishReason } = await getCompletion(
			this.ctx,
			this.index,
			this.requestBody(messages, config),
			this.signal(config),
		);
		const content: MessageContent[] = [];
		if (typeof message.content === 'string' && message.content)
			content.push({ type: 'text', text: message.content });
		if (Array.isArray(message.tool_calls)) {
			for (const call of message.tool_calls) {
				if (
					!object(call) ||
					typeof call.id !== 'string' ||
					!object(call.function) ||
					typeof call.function.name !== 'string' ||
					typeof call.function.arguments !== 'string'
				)
					throw new Error('Evon returned an invalid tool call');
				content.push({
					type: 'tool-call',
					toolCallId: call.id,
					toolName: call.function.name,
					input: call.function.arguments,
				});
			}
		}
		return {
			message: { role: 'assistant', content },
			finishReason: finish(finishReason),
			usage: usage(completion.usage),
			rawResponse: completion,
		};
	}

	async *stream(messages: Message[], config?: ChatModelConfig): AsyncIterable<StreamChunk> {
		const calls = new Map<number, { id: string; name: string; args: string }>();
		let finishReason: FinishReason = 'other';
		let tokenUsage: TokenUsage | undefined;
		for await (const { chunk, choice } of completionEvents(
			this.ctx,
			this.index,
			this.requestBody(messages, config),
			this.signal(config),
		)) {
			if (chunk.usage) tokenUsage = usage(chunk.usage);
			if (choice?.finish_reason) finishReason = finish(choice.finish_reason);
			const delta = choice?.delta;
			if (!object(delta)) continue;
			if (typeof delta.reasoning === 'string')
				yield { type: 'reasoning-delta', delta: delta.reasoning };
			if (typeof delta.content === 'string' && delta.content)
				yield { type: 'text-delta', delta: delta.content };
			if (!Array.isArray(delta.tool_calls)) continue;
			for (const part of delta.tool_calls) {
				if (
					!object(part) ||
					typeof part.index !== 'number' ||
					!Number.isInteger(part.index) ||
					part.index < 0
				)
					throw new Error('Evon returned an invalid streamed tool index');
				const call = calls.get(part.index) ?? { id: '', name: '', args: '' };
				if (typeof part.id === 'string') call.id = part.id;
				if (object(part.function)) {
					if (typeof part.function.name === 'string') call.name += part.function.name;
					if (typeof part.function.arguments === 'string') call.args += part.function.arguments;
				}
				calls.set(part.index, call);
			}
		}
		for (const [, call] of [...calls].sort(([a], [b]) => a - b)) {
			if (!call.id || !call.name) throw new Error('Evon streamed an incomplete tool call');
			yield { type: 'tool-call-delta', id: call.id, name: call.name, argumentsDelta: call.args };
		}
		yield { type: 'finish', finishReason, usage: tokenUsage };
	}
}
