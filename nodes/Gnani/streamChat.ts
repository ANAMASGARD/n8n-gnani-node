import { parseSSEStream } from '@n8n/ai-node-sdk';
import type { IDataObject, IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { jsonParse, NodeApiError, NodeOperationError } from 'n8n-workflow';
import { object, request, type RequestContext } from './transport';

async function* boundedStream(stream: AsyncIterable<Uint8Array>) {
	let bytes = 0;
	for await (const chunk of stream) {
		bytes += chunk.byteLength;
		if (bytes > 64 * 1024 * 1024) throw new Error('Evon stream exceeds the response size limit');
		yield chunk;
	}
}

export async function* completionEvents(
	ctx: RequestContext,
	index: number,
	body: IDataObject,
	signal?: AbortSignal,
) {
	const response = await request(ctx, index, '/v1/chat/completions', {
		method: 'POST',
		encoding: 'stream',
		abortSignal: signal,
		body: { ...body, stream: true, stream_options: { include_usage: true } },
	});
	const stream = response.body;
	if (!stream || typeof stream[Symbol.asyncIterator] !== 'function')
		throw new Error('Expected an event stream from Evon');
	try {
		let finished = false;
		for await (const event of parseSSEStream(boundedStream(stream))) {
			if (!event.data) continue;
			if (event.data === '[DONE]') {
				if (!finished) throw new Error('Evon stream ended without a finish reason');
				return;
			}
			const chunk = jsonParse<unknown>(event.data, {
				errorMessage: 'Evon returned invalid stream JSON',
			});
			if (object(chunk) && object(chunk.error)) {
				const code = String(chunk.error.code ?? '');
				const detail = /^[a-z_]{2,40}$/.test(code) ? ' (' + code + ')' : '';
				throw new Error('Evon reported a stream error' + detail);
			}
			if (!object(chunk) || !Array.isArray(chunk.choices))
				throw new Error('Evon stream event is missing its choices array');
			const choice = chunk.choices[0];
			if (object(choice) && typeof choice.finish_reason === 'string') finished = true;
			yield { chunk, choice: object(choice) ? choice : undefined };
		}
		throw new Error('Evon stream ended before the completion marker');
	} finally {
		stream.destroy?.();
	}
}

export async function streamChat(
	ctx: IExecuteFunctions,
	index: number,
	body: IDataObject,
): Promise<INodeExecutionData[]> {
	const output: INodeExecutionData[] = [];
	const forward = ctx.isStreaming();
	if (forward) ctx.sendChunk('begin', index);
	try {
		for await (const { chunk, choice } of completionEvents(ctx, index, body)) {
			output.push({ json: chunk, pairedItem: { item: index } });
			const delta = choice?.delta;
			if (forward && object(delta) && typeof delta.content === 'string' && delta.content)
				ctx.sendChunk('item', index, delta.content);
		}
	} catch (error) {
		if (forward) ctx.sendChunk('error', index, 'Evon did not complete the stream');
		const nodeError =
			error instanceof NodeApiError
				? error
				: new NodeOperationError(ctx.getNode(), error as Error, { itemIndex: index });
		throw nodeError;
	}
	if (forward) ctx.sendChunk('end', index);
	return output;
}
