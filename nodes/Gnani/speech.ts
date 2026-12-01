import { validateSettings } from './validation';
import { rates, bitrates, speechLanguages } from './catalog';
import type { IDataObject, IExecuteFunctions, INodeExecutionData } from 'n8n-workflow';
import voices from './voices.json';
import { request, audioInput, object } from './transport';
export const formats = {
	wav: 'audio/wav',
	raw: 'application/octet-stream',
	mp3: 'audio/mpeg',
	ogg: 'audio/ogg',
	mulaw: 'audio/basic',
	alaw: 'audio/alaw',
};
export function finalizeWav(b: Buffer) {
	if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE')
		throw new Error('Invalid WAV response');
	if (b.readUInt32LE(4) === 0xffffffff) b.writeUInt32LE(b.length - 8, 4);
	for (let pos = 12; pos + 8 <= b.length; ) {
		const size = b.readUInt32LE(pos + 4);
		if (b.toString('ascii', pos, pos + 4) === 'data') {
			const remaining = b.length - pos - 8;
			if (!remaining || !size || (size !== 0xffffffff && size > remaining)) break;
			if (size === 0xffffffff) b.writeUInt32LE(remaining, pos + 4);
			return;
		}
		pos += 8 + size + (size % 2);
	}
	throw new Error('WAV response has no complete audio data');
}
export async function speech(
	ctx: IExecuteFunctions,
	i: number,
	op: string,
): Promise<INodeExecutionData> {
	const param = (n: string) => String(ctx.getNodeParameter(n, i));
	if (op === 'transcribe') {
		const model = param('sttModel'),
			language = param(model === 'prisma-v3.0' ? 'languageHints' : 'languageCode');
		const { file, bytes, name } = await audioInput(ctx, i, param('inputField'), 32 * 1024 * 1024);
		if (!/\.(wav|mp3|ogg|flac|aac|m4a)$/i.test(name))
			throw new Error('Unsupported recording extension');
		const form = new FormData();
		form.append('audio_file', new Blob([new Uint8Array(bytes)], { type: file.mimeType }), name);
		form.append('model', model);
		form.append('language_code', language);
		const extra = ctx.getNodeParameter('sttOptions', i, {}) as IDataObject;
		const fields =
			model === 'prisma-v3.0'
				? [
						'format',
						'keyterms',
						'topic',
						'previous_text',
						'speaker_names',
						'enable_substitution',
						'substitution_map',
					]
				: [
						'format',
						'bias_list',
						'bias_score',
						'itn_native_numerals',
						'enable_substitution',
						'substitution_map',
					];
		validateSettings(
			{
				model,
				language_code: language,
				...Object.fromEntries(
					fields.filter((k) => extra[k] !== undefined).map((k) => [k, extra[k]]),
				),
			},
			false,
		);
		for (const key of fields) {
			const value = extra[key];
			if (value === undefined) continue;
			const field =
				key === 'substitution_map' && Array.isArray(value) ? JSON.stringify(value) : String(value);
			form.append(key, field);
		}
		const { body } = await request(ctx, i, '/stt/v3', { method: 'POST', body: form });
		if (!object(body) || typeof body.transcript !== 'string')
			throw new Error('Expected a transcript in the response');
		return { json: body, pairedItem: { item: i } };
	}
	if (op !== 'generateSpeech') throw new Error('Unknown speech operation');
	const model = param('ttsModel');
	if (model !== 'timbre-v2.5' && model !== 'timbre-v3.0') throw new Error('Unknown Timbre model');
	const voice = param(model === 'timbre-v3.0' ? 'voiceV3' : 'voiceV2'),
		text = param('text');
	const opts = ctx.getNodeParameter('audioOptions', i, {}) as Record<string, string | number>;
	const container = String(opts.container ?? 'wav') as keyof typeof formats,
		speed = Number(opts.speed ?? 1);
	if (
		!Object.prototype.hasOwnProperty.call(formats, container) ||
		!voices[model].includes(voice) ||
		!text.trim() ||
		!(model === 'timbre-v3.0' ? [0.8, 1, 1.2].includes(speed) : speed >= 0.85 && speed <= 1.15)
	)
		throw new Error('Check text, model, voice, speed and format');
	const language = String(opts.language ?? 'auto'),
		audio_config = {
			container,
			sample_rate: ['mulaw', 'alaw'].includes(container) ? 8000 : Number(opts.sampleRate ?? 48000),
			num_channels: 1,
			sample_width: 2,
			...(container === 'mp3' ? { bitrate: String(opts.bitrate ?? '128k') } : {}),
		};
	if (
		!speechLanguages.includes(language) ||
		!rates.includes(audio_config.sample_rate) ||
		(container === 'mp3' && !bitrates.includes(String(opts.bitrate ?? '128k')))
	)
		throw new Error('Unsupported speech language, sample rate or bitrate');
	const { body, headers } = await request(ctx, i, '/api/v1/tts/inference', {
		method: 'POST',
		body: { text, model, voice, language, speed, audio_config },
		encoding: 'arraybuffer',
	});
	if (
		!Buffer.isBuffer(body) ||
		!body.length ||
		/json|text\//i.test(String(headers['content-type'])) ||
		/^\s*\{"/.test(body.toString('utf8', 0, 32))
	)
		throw new Error('Expected audio bytes from Timbre');
	if (container === 'wav') finalizeWav(body);
	return {
		json: { model, voice, language, audio_config },
		binary: {
			[param('outputField')]: await ctx.helpers.prepareBinaryData(
				body,
				'speech.' + container,
				formats[container],
			),
		},
		pairedItem: { item: i },
	};
}
