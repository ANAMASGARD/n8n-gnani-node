import type { IAuthenticateGeneric, ICredentialType, INodeProperties } from 'n8n-workflow';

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
}
