import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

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
			description:
				'The connection test checks Batch read access. For a service-only key, save the credential and run Generate Speech or Message a Model to check access to that service.',
		},
	];
	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: { headers: { 'X-API-Key-ID': '={{$credentials.apiKey}}' } },
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.vachana.ai',
			url: '/stt/v3/batch/jobs',
			method: 'GET',
			qs: { limit: 1 },
			disableFollowRedirect: true,
		},
		rules: [
			{
				type: 'responseSuccessBody',
				properties: {
					key: 'data.length',
					value: undefined,
					message: 'Gnani returned an unexpected response to the Batch jobs request.',
				},
			},
		],
	};
}
