import { NodeConnectionTypes, NodeOperationError, NodeApiError } from 'n8n-workflow';
import type {
	INodeType,
	INodeTypeDescription,
	IExecuteFunctions,
	INodeExecutionData,
	ICredentialTestFunction,
} from 'n8n-workflow';
import { fields } from './fields';
import { speech } from './speech';
import { batch } from './batch';
import { origin } from './transport';
const testKey: ICredentialTestFunction = async function (credential) {
	const tts = credential.data?.testTts === true;
	try {
		// The credential-test context in n8n 2.49 exposes only the request helper.
		const { request } = this.helpers;
		const result = await request({
			method: tts ? 'POST' : 'GET',
			uri: origin + (tts ? '/api/v1/tts/inference' : '/stt/v3/batch/jobs?limit=1'),
			headers: {
				'X-API-Key-ID': credential.data?.apiKey,
				...(tts ? { 'Content-Type': 'application/json' } : {}),
			},
			body: tts
				? JSON.stringify({
						text: 'Hello',
						model: 'timbre-v3.0',
						voice: 'Shivani',
						language: 'en-IN',
						audio_config: { container: 'wav' },
					})
				: undefined,
			encoding: null,
			timeout: 30000,
			followRedirect: false,
			followAllRedirects: false,
			simple: false,
			resolveWithFullResponse: true,
		});
		if (result.statusCode !== 200)
			return {
				status: 'Error',
				message:
					'Service test returned HTTP ' +
					result.statusCode +
					'. Check key, service access and credits.',
			};
		const valid = tts
			? Buffer.isBuffer(result.body) &&
				result.body.toString('ascii', 0, 4) === 'RIFF' &&
				result.body.toString('ascii', 8, 12) === 'WAVE'
			: Array.isArray(JSON.parse(result.body.toString()).data);
		return valid
			? { status: 'OK', message: tts ? 'Speech generation verified' : 'Batch read access verified' }
			: { status: 'Error', message: 'Unexpected service response' };
	} catch {
		return { status: 'Error', message: 'Could not verify access to the selected service' };
	}
};
export class Gnani implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Gnani AI',
		name: 'gnani',
		group: ['transform'],
		version: 1,
		icon: { light: 'file:gnani.svg', dark: 'file:gnani.svg' },
		usableAsTool: undefined,
		description: 'Transcribe recordings and generate speech with Gnani AI',
		defaults: { name: 'Gnani AI' },
		subtitle: '={{$parameter["operation"]}}',
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'gnaniApi', required: true, testedBy: 'testKey' }],
		properties: fields,
	};
	methods = { credentialTest: { testKey } };
	async execute(this: IExecuteFunctions) {
		const out: INodeExecutionData[] = [];
		for (let i = 0; i < this.getInputData().length; i++) {
			try {
				const op = String(this.getNodeParameter('operation', i));
				if (this.getNodeParameter('resource', i) === 'batch')
					out.push(...(await batch(this, i, op)));
				else out.push(await speech(this, i, op));
			} catch (err) {
				const message = err instanceof Error ? err.message : 'Operation failed';
				if (this.continueOnFail()) {
					out.push({ json: { error: message }, pairedItem: { item: i } });
					continue;
				}
				const nodeError =
					err instanceof NodeApiError
						? err
						: new NodeOperationError(this.getNode(), message, { itemIndex: i });
				throw nodeError;
			}
		}
		return [out];
	}
}
