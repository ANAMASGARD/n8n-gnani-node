import { locales, speechLanguages, rates, bitrates } from './catalog';
import type { INodeProperties } from 'n8n-workflow';
import voices from './voices.json';
import { evonOptionFields } from './evon';
type Field = INodeProperties;
const text = (displayName: string, name: string, value = ''): Field => ({
	displayName,
	name,
	type: 'string',
	default: value,
});
const options = (
	displayName: string,
	name: string,
	values: string[],
	value = values[0],
): Field => ({
	displayName,
	name,
	type: 'options',
	options: values.map((v) => ({ name: v, value: v })),
	default: value,
});
const show = (field: Field, conditions: Record<string, (string | boolean)[]>): Field => ({
	...field,
	displayOptions: { show: conditions },
});
const op = (
	resource: string,
	defaultOperation: string,
	entries: [string, string, string][],
): Field =>
	show(
		{
			displayName: 'Operation',
			name: 'operation',
			type: 'options',
			noDataExpression: true,
			options: entries.map(([name, value, action]) => ({ name, value, action })),
			default: defaultOperation,
		},
		{ resource: [resource] },
	);
const stt = { operation: ['transcribe'] },
	tts = { operation: ['generateSpeech'] };
const collection = (name: string, fields: Field[]): Field => ({
	displayName: 'Additional Options',
	name,
	type: 'collection',
	placeholder: 'Add Option',
	default: {},
	options: fields.sort((a, b) => a.displayName.localeCompare(b.displayName)),
});
export const fields: Field[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Batch Speech to Text', value: 'batch' },
			{ name: 'Chat', value: 'chat' },
			{ name: 'Speech', value: 'speech' },
		],
		default: 'speech',
	},
	op('speech', 'transcribe', [
		['Transcribe', 'transcribe', 'Transcribe audio'],
		['Generate Speech', 'generateSpeech', 'Generate speech'],
	]),
	op('chat', 'message', [['Message a Model', 'message', 'Message Evon v3.5']]),
	show(
		{
			displayName: 'Input',
			name: 'chatInput',
			type: 'options',
			default: 'prompt',
			options: [
				{ name: 'Prompt', value: 'prompt' },
				{ name: 'Messages (JSON)', value: 'messages' },
			],
		},
		{ resource: ['chat'] },
	),
	show(
		{ ...text('Prompt', 'prompt'), required: true, typeOptions: { rows: 3 } },
		{ resource: ['chat'], chatInput: ['prompt'] },
	),
	show(
		{ ...text('System Message', 'systemMessage'), typeOptions: { rows: 2 } },
		{ resource: ['chat'], chatInput: ['prompt'] },
	),
	show(
		{
			displayName: 'Messages',
			name: 'messages',
			type: 'json',
			required: true,
			default: '[{"role":"user","content":"Hello"}]',
			description:
				'Conversation in chronological order, including any assistant tool calls and tool results',
		},
		{ resource: ['chat'], chatInput: ['messages'] },
	),
	show(
		{
			displayName: 'Stream Events',
			name: 'streamEvents',
			type: 'boolean',
			default: false,
			description:
				'Whether to return each server-sent event as a workflow item and forward answer text to a streaming trigger',
		},
		{ resource: ['chat'] },
	),
	show(
		{
			displayName: 'Simplify Output',
			name: 'simplify',
			type: 'boolean',
			default: true,
			description:
				'Whether to return the answer, finish reason, token usage, and any tool calls or citations in a single item',
		},
		{ resource: ['chat'], streamEvents: [false] },
	),
	show(
		collection('chatOptions', [
			...evonOptionFields,
			{
				displayName: 'Web Search',
				name: 'webSearch',
				type: 'boolean',
				default: false,
				description:
					'Whether to let Evon search the web and cite sources using your Gnani search quota',
			},
			{
				displayName: 'API Parameters (JSON)',
				name: 'apiParameters',
				type: 'json',
				default: '{}',
				description:
					'Additional Chat Completions parameters such as response_format, tools, tool_choice, top_p, and stop',
			},
		]),
		{ resource: ['chat'] },
	),
	op('batch', 'create', [
		['Create Job', 'create', 'Create a job'],
		['Create Upload Job', 'createUpload', 'Create an upload job'],
		['Upload Audio', 'upload', 'Upload audio'],
		['Start Job', 'start', 'Start a job'],
		['Get Job', 'get', 'Get a job'],
		['Get Many Jobs', 'list', 'Get many jobs'],
		['Get Job Files', 'files', 'Get job files'],
		['Download Transcripts', 'download', 'Download transcripts'],
		['Cancel Job', 'cancel', 'Cancel a job'],
	]),
	show(text('Input Binary Field', 'inputField', 'data'), stt),
	show(options('Model', 'sttModel', ['prisma-v2.5', 'prisma-v3.0'], 'prisma-v3.0'), stt),
	show(text('Language Hints', 'languageHints', 'indic-auto'), {
		...stt,
		sttModel: ['prisma-v3.0'],
	}),
	show(options('Language Code', 'languageCode', locales, 'hi-IN'), {
		...stt,
		sttModel: ['prisma-v2.5'],
	}),
	...['prisma-v2.5', 'prisma-v3.0'].map((model) =>
		show(
			collection('sttOptions', [
				options(
					'Format',
					'format',
					model === 'prisma-v3.0'
						? ['verbatim', 'transcribe', 'codemix', 'transliterate']
						: ['verbatim', 'transcribe'],
				),
				...(model === 'prisma-v3.0'
					? [
							text('Keyterms', 'keyterms'),
							text('Topic', 'topic'),
							text('Previous Text', 'previous_text'),
							text('Speaker Names', 'speaker_names'),
						]
					: [
							text('Boost Words', 'bias_list'),
							options('Boost Strength', 'bias_score', ['0', '0.5', '1', '1.5', '2']),
							{
								displayName: 'Native Numerals',
								name: 'itn_native_numerals',
								type: 'boolean' as const,
								default: false,
							},
						]),
				{
					displayName: 'Enable Substitution',
					name: 'enable_substitution',
					type: 'boolean',
					default: false,
				},
				text('Substitution Rules (JSON)', 'substitution_map'),
			]),
			{ ...stt, sttModel: [model] },
		),
	),
	show(text('Text', 'text'), tts),
	show(options('Model', 'ttsModel', Object.keys(voices), 'timbre-v3.0'), tts),
	...(['timbre-v2.5', 'timbre-v3.0'] as const).map((m, j) =>
		show(options('Voice', j ? 'voiceV3' : 'voiceV2', voices[m], j ? 'Shivani' : 'Nalini'), {
			...tts,
			ttsModel: [m],
		}),
	),
	show(text('Output Binary Field', 'outputField', 'data'), tts),
	show(
		collection('audioOptions', [
			options('Language', 'language', speechLanguages),
			options('Container', 'container', ['wav', 'mp3', 'ogg', 'raw', 'alaw', 'mulaw']),
			options('Sample Rate', 'sampleRate', rates.map(String), '48000'),
			options('MP3 Bitrate', 'bitrate', bitrates, '128k'),
			{ displayName: 'Speed', name: 'speed', type: 'number', default: 1 },
		]),
		tts,
	),
	show(options('Model', 'batchModel', ['prisma-v2.5', 'prisma-v3.0'], 'prisma-v3.0'), {
		operation: ['create', 'createUpload'],
	}),
	...(['prisma-v2.5', 'prisma-v3.0'] as const).flatMap((model) => {
		const visible = { operation: ['create', 'createUpload'], batchModel: [model] };
		const v3 = model === 'prisma-v3.0';
		const toggle = (displayName: string, name: string): Field => ({
			displayName,
			name,
			type: 'boolean',
			default: false,
		});
		const advanced: Field[] = [
			toggle('Diarization', 'with_diarization'),
			toggle('Denoise', 'with_denoise'),
			toggle('Multichannel', 'is_multi_channel'),
			{
				displayName: 'Maximum Speakers',
				name: 'num_speakers',
				type: 'number',
				default: 5,
				typeOptions: { minValue: 1, maxValue: 8 },
			},
		];
		if (v3)
			advanced.push(
				options('Format', 'format', ['verbatim', 'transcribe', 'codemix']),
				text('Keyterms', 'keyterms'),
				text('Speaker Names', 'speaker_names'),
				text('Topic', 'topic'),
			);
		else
			advanced.push(text('Boost Words', 'bias_list'), {
				displayName: 'Boost Strength',
				name: 'bias_score',
				type: 'number',
				default: 1,
				typeOptions: { minValue: 0, maxValue: 2, numberPrecision: 1 },
			});
		return [
			show(
				text('Language Codes', v3 ? 'batchHints' : 'batchLanguages', v3 ? 'indic-auto' : 'en-IN'),
				visible,
			),
			show(collection(v3 ? 'batchV3Options' : 'batchV2Options', advanced), visible),
		];
	}),
	show(options('Source', 'source', ['url', 'binary']), { operation: ['create'] }),
	show(
		{
			...text('Completion Webhook URL', 'callbackUrl'),
			description:
				'Optional HTTPS endpoint that receives the terminal job status and transcripts from Gnani',
		},
		{ operation: ['create', 'createUpload'] },
	),
	show(
		{ ...text('Source URLs (One per Line)', 'paths'), typeOptions: { rows: 3 } },
		{ operation: ['create'], source: ['url'] },
	),
	show(text('Filename', 'filename'), { operation: ['createUpload'] }),
	show(text('Input Binary Field', 'batchInput', 'data'), {
		operation: ['create'],
		source: ['binary'],
	}),
	show(text('Input Binary Field', 'batchInput', 'data'), { operation: ['upload'] }),
	show(
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: true,
			description: 'Whether to return all results or only up to a given limit',
		},
		{ operation: ['files', 'list'] },
	),
	show(
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			default: 50,
			typeOptions: { minValue: 1, maxValue: 10000 },
			description: 'Max number of results to return',
		},
		{ operation: ['files', 'list'], returnAll: [false] },
	),
	show(text('File ID (Optional)', 'fileId'), { operation: ['download'] }),
	show(text('Job ID', 'jobId', '={{ $json.job_id }}'), {
		operation: ['start', 'cancel', 'get', 'files', 'download'],
	}),
];
