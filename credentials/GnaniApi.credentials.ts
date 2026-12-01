import type {
	IAuthenticateGeneric,
	ICredentialTestFunction,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';
import { origin } from '../nodes/Gnani/transport';

export class GnaniApi implements ICredentialType {
	name = 'gnaniApi';
	displayName = 'Gnani AI API';
	documentationUrl = 'https://docs.gnani.ai/api/introduction/introduction';
	icon = 'file:../nodes/Gnani/gnani.svg' as const;
	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
		},
		{
			displayName: 'Test Using Speech Generation',
			name: 'testTts',
			type: 'boolean',
			default: false,
			description:
				'Whether to generate a short speech sample when testing or saving this credential. This can consume credits. Otherwise the test checks Batch read access.',
		},
	];
	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: { headers: { 'X-API-Key-ID': '={{$credentials.apiKey}}' } },
	};

	test: ICredentialTestFunction = async function (credential) {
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
				? {
						status: 'OK',
						message: tts ? 'Speech generation verified' : 'Batch read access verified',
					}
				: { status: 'Error', message: 'Unexpected service response' };
		} catch {
			return { status: 'Error', message: 'Could not verify access to the selected service' };
		}
	};
}
