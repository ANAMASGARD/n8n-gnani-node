import { stringList, validateSettings } from './validation';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import type { IDataObject, IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import { request, audioInput, object } from './transport';
const base = '/stt/v3/batch/jobs';
function signature(key: string, job: string, file: string, url: string, headers: IDataObject) {
	return createHmac('sha256', key)
		.update(
			JSON.stringify([
				'gnani-upload-v1',
				job,
				file,
				url,
				Object.entries(headers).sort(([a], [b]) => a.localeCompare(b)),
			]),
		)
		.digest('hex');
}
// Only URLs issued by Create Upload Job may be used for a storage PUT.
async function createJob(
	ctx: IExecuteFunctions,
	i: number,
	op: 'create' | 'createUpload',
): Promise<INodeExecutionData[]> {
	const param = (n: string) => String(ctx.getNodeParameter(n, i));
	const item = (json: IDataObject): INodeExecutionData => ({ json, pairedItem: { item: i } });
	const model = param('batchModel');
	const v3 = model === 'prisma-v3.0';
	const extra = ctx.getNodeParameter(v3 ? 'batchV3Options' : 'batchV2Options', i, {});
	const config: IDataObject = {
		...(object(extra) ? extra : {}),
		model,
		language_code: param(v3 ? 'batchHints' : 'batchLanguages'),
	};
	for (const name of ['keyterms', 'speaker_names', 'bias_list']) {
		if (typeof config[name] === 'string') config[name] = stringList(config[name]);
	}
	validateSettings(config, true);
	const callback = String(ctx.getNodeParameter('callbackUrl', i, '') ?? '').trim();
	if (callback) {
		const url = URL.parse(callback);
		if (!url || url.protocol !== 'https:' || url.username || url.password || url.hash)
			throw new Error(
				'Supply an HTTPS completion webhook URL without user information or a fragment',
			);
	}
	const source = op === 'createUpload' ? 'presigned' : param('source');
	let body: FormData | IDataObject;
	if (source === 'binary') {
		const form = new FormData();
		form.append('config', JSON.stringify(config));
		if (callback) form.append('callback_url', callback);
		const field = param('batchInput');
		const isZip = /\.zip$/i.test(ctx.helpers.assertBinaryData(i, field).fileName ?? '');
		const { file, bytes, name } = await audioInput(ctx, i, field, isZip ? 50_000_000 : 10_000_000);

		form.append('files', new Blob([new Uint8Array(bytes)], { type: file.mimeType }), name);
		body = form;
	} else if (source === 'url') {
		body = {
			config,
			...(callback && { callback_url: callback }),
			source: {
				type: 'cloud_storage',
				auth: { mode: 'public' },
				paths: param('paths')
					.split('\n')
					.map((s) => s.trim())
					.filter(Boolean),
			},
		};
	} else
		body = {
			config,
			...(callback && { callback_url: callback }),
			source: { type: 'direct_upload_url', files: [{ filename: param('filename') }] },
		};
	const result = (
		await request(ctx, i, op === 'createUpload' ? '/stt/v3/batch/v2/jobs' : base, {
			method: 'POST',
			body,
		})
	).body;
	if (!object(result) || typeof result.job_id !== 'string') throw new Error('Missing job ID');
	if (op === 'createUpload') {
		const upload = Array.isArray(result.uploads) && result.uploads[0];
		if (!object(upload) || typeof upload.url !== 'string') throw new Error('Missing upload URL');
		const filename = param('filename'),
			{ apiKey } = await ctx.getCredentials<{ apiKey: string }>('gnaniApi', i);
		return [
			{
				...item({
					job_id: result.job_id,
					filename,
					url: upload.url,
					headers: object(upload.headers) ? upload.headers : {},
					signature: signature(
						apiKey,
						result.job_id,
						filename,
						upload.url,
						object(upload.headers) ? upload.headers : {},
					),
				}),
				binary: ctx.getInputData()[i].binary,
			},
		];
	}
	return [item(result)];
}
async function uploadAudio(ctx: IExecuteFunctions, i: number): Promise<INodeExecutionData[]> {
	const param = (n: string) => String(ctx.getNodeParameter(n, i));
	const item = (json: IDataObject): INodeExecutionData => ({ json, pairedItem: { item: i } });
	const { job_id, filename, url, headers = {}, signature: proof } = ctx.getInputData()[i].json;
	if (
		typeof job_id !== 'string' ||
		typeof filename !== 'string' ||
		typeof url !== 'string' ||
		!object(headers) ||
		typeof proof !== 'string' ||
		!/^[0-9a-f]{64}$/.test(proof)
	)
		throw new Error('Connect the Create Upload Job output');
	const { apiKey } = await ctx.getCredentials<{ apiKey: string }>('gnaniApi', i);
	if (
		!timingSafeEqual(
			Buffer.from(proof),
			Buffer.from(signature(apiKey, job_id, filename, url, headers)),
		)
	)
		throw new Error('Invalid upload reference');
	const audio = await audioInput(ctx, i, param('batchInput'), 64 * 1024 * 1024);
	if (audio.name !== filename) throw new Error('Filename must match the upload job');
	await request(ctx, i, url, { method: 'PUT', body: audio.bytes, headers }, true);
	return [item({ job_id, filename })];
}
export async function batch(
	ctx: IExecuteFunctions,
	i: number,
	op: string,
): Promise<INodeExecutionData[]> {
	const param = (n: string) => String(ctx.getNodeParameter(n, i));
	const item = (json: IDataObject): INodeExecutionData => ({ json, pairedItem: { item: i } });
	if (op === 'create' || op === 'createUpload') return await createJob(ctx, i, op);
	if (op === 'upload') return await uploadAudio(ctx, i);

	const job = op === 'list' ? '' : param('jobId');
	if (op !== 'list' && !/^[a-zA-Z0-9_-]+$/.test(job)) throw new Error('Invalid job ID');
	const path = base + '/' + job;
	if (['start', 'get', 'cancel'].includes(op)) {
		const { body } = await request(ctx, i, op === 'get' ? path : path + '/' + op, {
			method: op === 'get' ? 'GET' : 'POST',
		});
		if (!object(body)) throw new Error('Expected job details');
		return [item(body)];
	}
	if (!['list', 'files', 'download'].includes(op)) throw new Error('Unknown batch operation');
	const out: INodeExecutionData[] = [];
	const seen = new Set<string>();
	const requestedFile =
		op === 'download' ? String(ctx.getNodeParameter('fileId', i, '') ?? '') : '';
	const returnAll = op === 'download' || ctx.getNodeParameter('returnAll', i, true) !== false;
	const maxItems = returnAll ? 10000 : Number(ctx.getNodeParameter('limit', i, 50));
	if (!Number.isInteger(maxItems) || maxItems < 1 || maxItems > 10000)
		throw new Error('Limit must be between 1 and 10000');
	let downloadedBytes = 0;
	let cursor = '';
	for (let page = 0; page < 100; page++) {
		const { body } = await request(ctx, i, op === 'list' ? base : path + '/files', {
			qs: { limit: 100, ...(cursor ? { cursor } : {}) },
		});
		if (!Array.isArray(body.data)) throw new Error('Invalid paginated response');
		for (const row of body.data) {
			if (!object(row)) throw new Error('Invalid job or file record');
			if (requestedFile && row.file_id !== requestedFile) continue;
			if (op === 'download' && typeof row.transcript_url === 'string') {
				let transcript: unknown;
				try {
					transcript = (await request(ctx, i, row.transcript_url, {}, true)).body;
				} catch (error) {
					if (!(error instanceof NodeApiError) || !['401', '403'].includes(String(error.httpCode)))
						return Promise.reject(error);
					const refreshed = (
						await request(ctx, i, path + '/files', {
							qs: { limit: 100, ...(cursor ? { cursor } : {}) },
						})
					).body;
					const match =
						Array.isArray(refreshed.data) &&
						refreshed.data.find((file: unknown) => object(file) && file.file_id === row.file_id);
					if (!match || typeof match.transcript_url !== 'string')
						throw new NodeOperationError(
							ctx.getNode(),
							'Transcript URL expired. List the job files again.',
							{ itemIndex: i },
						);
					transcript = (await request(ctx, i, match.transcript_url, {}, true)).body;
				}
				if (!object(transcript) || typeof transcript.full_transcript !== 'string')
					throw new Error('Invalid transcript document');
				downloadedBytes += Buffer.byteLength(JSON.stringify(transcript));
				if (downloadedBytes > 64 * 1024 * 1024)
					throw new Error('Transcript results exceed 64 MiB. Download one file by ID.');
				out.push(item({ job_id: job, file_id: row.file_id, status: row.status, transcript }));
			} else out.push(item(op === 'list' ? row : { ...row, job_id: job }));
			if (requestedFile || (!returnAll && out.length === maxItems)) return out;
		}
		if (!body.pagination?.has_more) {
			if (requestedFile && !out.length) throw new Error('File ID was not found in this job');
			return out;
		}
		cursor = body.pagination.next_cursor;
		if (!cursor || seen.has(cursor)) throw new Error('Invalid pagination cursor');
		seen.add(cursor);
	}
	throw new Error('Pagination limit reached');
}
