import type { IDataObject, INodeProperties } from 'n8n-workflow';

export const evonModel = 'evon-v3.5';
export const evonOptionFields: INodeProperties[] = [
	{
		displayName: 'Maximum Output Tokens',
		name: 'maxTokens',
		type: 'number',
		default: 512,
		typeOptions: { minValue: 1 },
		description: 'Maximum tokens for the answer and thinking combined',
	},
	{
		displayName: 'Reasoning Budget',
		name: 'reasoningBudget',
		type: 'number',
		default: 1024,
		typeOptions: { minValue: 0, maxValue: 65536 },
		description: 'Maximum tokens Evon may spend thinking. Zero removes the reasoning budget.',
	},
	{
		displayName: 'Reasoning Effort',
		name: 'reasoningEffort',
		type: 'options',
		default: 'none',
		options: [
			{ name: 'High', value: 'high' },
			{ name: 'Low', value: 'low' },
			{ name: 'Medium', value: 'medium' },
			{ name: 'Minimal', value: 'minimal' },
			{ name: 'None', value: 'none' },
		],
	},
	{
		displayName: 'Temperature',
		name: 'temperature',
		type: 'number',
		default: 0.6,
		typeOptions: { minValue: 0, maxValue: 2, numberPrecision: 2 },
	},
];

export function evonParameters(options: IDataObject) {
	const params: IDataObject = {};
	if (options.maxTokens !== undefined) {
		if (!Number.isInteger(options.maxTokens) || Number(options.maxTokens) < 1)
			throw new Error('Maximum output tokens must be a positive integer');
		params.max_tokens = options.maxTokens;
	}
	if (options.reasoningBudget !== undefined) {
		const budget = options.reasoningBudget;
		if (!Number.isInteger(budget) || Number(budget) < 0 || Number(budget) > 65536)
			throw new Error('Reasoning budget must be an integer from 0 to 65536');
		params.reasoning_budget = budget;
	}
	if (options.reasoningEffort !== undefined) {
		if (!['none', 'minimal', 'low', 'medium', 'high'].includes(String(options.reasoningEffort)))
			throw new Error('Unknown reasoning effort');
		params.reasoning_effort = options.reasoningEffort;
	}
	if (options.temperature !== undefined) {
		const value = options.temperature;
		if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 2)
			throw new Error('Temperature must be a number from 0 to 2');
		params.temperature = value;
	}
	return params;
}
