import { NodeApiError, NodeOperationError, sleepUnlessExecutionCancelled } from 'n8n-workflow';
import type {
	IExecuteFunctions,
	IHttpRequestOptions,
	IDataObject,
	ISupplyDataFunctions,
} from 'n8n-workflow';
export type RequestContext = IExecuteFunctions | ISupplyDataFunctions;
export const origin = 'https://api.vachana.ai';
export function object(value: unknown): value is IDataObject {
	return (
		typeof value === 'object' && value !== null && !Array.isArray(value) && !Buffer.isBuffer(value)
	);
}
export async function request(
	ctx: RequestContext,
	index: number,
	path: string,
	opts: Omit<IHttpRequestOptions, 'url'> = {},
	storage = false,
) {
	const url = storage ? new URL(path) : new URL(origin + path);
	if (
		url.protocol !== 'https:' ||
		url.username ||
		url.password ||
		(!storage && url.origin !== origin)
	)
		throw new NodeOperationError(ctx.getNode(), 'Invalid request destination', {
			itemIndex: index,
		});
	const options = {
		...opts,
		url: url.href,
		timeout: 90000,
		disableFollowRedirect: true,
		abortSignal: opts.abortSignal ?? ctx.getExecutionCancelSignal(),
		maxResponseBodyBytes: 64 * 1024 * 1024,
		ignoreHttpStatusErrors: true,
		returnFullResponse: true,
	};
	const read = !opts.method || opts.method === 'GET';
	for (let attempt = 0; ; attempt++) {
		let result;
		try {
			result = storage
				? await ctx.helpers.httpRequest(options)
				: await ctx.helpers.httpRequestWithAuthentication.call(ctx, 'gnaniApi', options);
		} catch {
			throw new NodeApiError(
				ctx.getNode(),
				{ message: 'Network request failed or timed out. Check service status before retrying.' },
				{ itemIndex: index },
			);
		}
		const status = Number(result.statusCode);
		if (read && attempt < 2 && status === 429) {
			const retryAfter = Number(result.headers?.['retry-after']);
			const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 2 ** (attempt + 1);
			if (delay <= 10) {
				await sleepUnlessExecutionCancelled(ctx, delay * 1000);
				continue;
			}
		}
		if (status >= 200 && status < 300 && result.body?.success !== false) return result;
		if (opts.encoding === 'stream') result.body?.destroy?.();
		let details = result.body;
		if (Buffer.isBuffer(details)) {
			try {
				details = JSON.parse(details.toString('utf8', 0, 8192));
			} catch {
				details = undefined;
			}
		}
		const category = details?.error?.type ?? details?.detail?.error_code;
		const code =
			typeof category === 'string' && /^[A-Z_]{2,64}$/.test(category) ? ' (' + category + ')' : '';
		const reasons: Record<number, string> = {
			400: 'Invalid request or settings',
			401: 'Authentication failed',
			403: 'Check service permissions and available credits',
			422: 'Check the supplied fields',
			429: 'Account rate limit reached',
		};
		const message = (reasons[status] ?? 'Provider request failed') + code;
		throw new NodeApiError(
			ctx.getNode(),
			{ message },
			{ message, httpCode: String(status), itemIndex: index },
		);
	}
}
export async function audioInput(ctx: IExecuteFunctions, i: number, name: string, limit: number) {
	const file = ctx.helpers.assertBinaryData(i, name);
	const size = file.id
		? (await ctx.helpers.getBinaryMetadata(file.id)).fileSize
		: Buffer.byteLength(file.data, 'base64');
	if (size > limit || !size) throw new Error('Audio is empty or exceeds the transfer limit');
	const bytes = await ctx.helpers.getBinaryDataBuffer(i, name);
	if (!bytes.length || bytes.length > limit) throw new Error('Invalid audio size');
	if (!file.fileName || /[\r\n]/.test(file.fileName))
		throw new Error('Supply an audio filename with its original extension');
	return { file, bytes, name: file.fileName };
}
