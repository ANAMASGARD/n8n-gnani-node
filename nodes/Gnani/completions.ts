import type { IDataObject } from 'n8n-workflow';
import { object, request, type RequestContext } from './transport';

export async function getCompletion(
	ctx: RequestContext,
	index: number,
	body: IDataObject,
	signal?: AbortSignal,
) {
	const { body: completion } = await request(ctx, index, '/v1/chat/completions', {
		method: 'POST',
		body,
		json: true,
		abortSignal: signal,
	});
	const choice =
		object(completion) && Array.isArray(completion.choices) ? completion.choices[0] : undefined;
	if (
		!object(choice) ||
		!object(choice.message) ||
		choice.message.role !== 'assistant' ||
		typeof choice.finish_reason !== 'string'
	)
		throw new Error('Expected an Evon chat completion with an assistant message');
	return {
		completion: completion as IDataObject,
		message: choice.message,
		finishReason: choice.finish_reason,
	};
}
