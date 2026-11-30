import type { IDataObject } from 'n8n-workflow';
import { validateLanguages } from './catalog';
import { object } from './transport';
function stringList(value: unknown): string[] {
	const entries =
		typeof value === 'string'
			? value.trim().startsWith('[')
				? JSON.parse(value)
				: value.split(',')
			: value;
	if (!Array.isArray(entries) || entries.some((x) => typeof x !== 'string' || !x.trim()))
		throw new Error('Expected a list of non-empty strings');
	return entries.map((s) => s.trim());
}
export function validateSettings(config: IDataObject, batch: boolean) {
	const v3 = config.model === 'prisma-v3.0';
	validateLanguages(config.model, config.language_code, batch);
	const formats = [
		'verbatim',
		'transcribe',
		...(v3 ? ['codemix'] : []),
		...(v3 && !batch ? ['transliterate'] : []),
	];
	if (config.format !== undefined && (!formats.includes(String(config.format)) || (batch && !v3)))
		throw new Error('Unsupported transcription format');
	if (
		config.topic !== undefined &&
		(typeof config.topic !== 'string' ||
			config.topic.length < (batch ? 30 : 1) ||
			config.topic.length > 1600)
	)
		throw new Error('Topic is outside the documented length limit');
	if (config.keyterms !== undefined && stringList(config.keyterms).length > 200)
		throw new Error('Supply at most 200 keyterms');
	if (config.speaker_names !== undefined) {
		const names = stringList(config.speaker_names);
		if (!names.length || names.length > 4 || names.some((s) => s.includes('\n')))
			throw new Error('Supply one to four speaker names');
		if (batch && (config.keyterms !== undefined || config.topic !== undefined))
			throw new Error('Batch speaker names must be used without other context');
	}
	if (config.bias_score !== undefined && ![0, 0.5, 1, 1.5, 2].includes(Number(config.bias_score)))
		throw new Error('Unsupported boost strength');
	if (config.bias_list !== undefined && !v3) {
		const words = stringList(config.bias_list);
		if (words.length > 100 || words.some((w) => !/^\p{L}[\p{L}\p{M}]*$/u.test(w)))
			throw new Error('Boost words must contain only letters');
	}
	if (config.enable_substitution && config.substitution_map !== undefined) {
		const rules =
			typeof config.substitution_map === 'string'
				? JSON.parse(config.substitution_map)
				: config.substitution_map;
		if (
			!Array.isArray(rules) ||
			rules.length > 10 ||
			rules.some(
				(r) =>
					!object(r) ||
					typeof r.replacement !== 'string' ||
					!Array.isArray(r.patterns) ||
					!r.patterns.length ||
					r.patterns.some((p) => typeof p !== 'string' || !p.length),
			)
		)
			throw new Error('Invalid substitution rules');
	}
	if (batch) {
		const allowed = [
			'model',
			'language_code',
			'mode',
			'with_diarization',
			'num_speakers',
			'with_denoise',
			'is_multi_channel',
			'bias_list',
			'bias_score',
			...(v3 ? ['format', 'topic', 'speaker_names', 'keyterms'] : []),
		];
		if (Object.keys(config).some((k) => !allowed.includes(k)))
			throw new Error('Unsupported Batch configuration field for this model');
		if (
			config.num_speakers !== undefined &&
			(!Number.isInteger(config.num_speakers) ||
				Number(config.num_speakers) < 1 ||
				Number(config.num_speakers) > 8)
		)
			throw new Error('Speaker count must be between 1 and 8');
	}
}
