import { supplyModel } from '@n8n/ai-node-sdk';
import { NodeConnectionTypes } from 'n8n-workflow';
import type {
	IDataObject,
	INodeType,
	INodeTypeDescription,
	ISupplyDataFunctions,
	SupplyData,
} from 'n8n-workflow';
import { evonModel, evonOptionFields, evonParameters } from '../Gnani/evon';
import { EvonModel } from './EvonModel';

export class GnaniEvonChatModel implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Gnani Evon Chat Model',
		name: 'gnaniEvonChatModel',
		icon: { light: 'file:../Gnani/gnani.svg', dark: 'file:../Gnani/gnani.svg' },
		group: ['transform'],
		version: 1,
		subtitle: 'Evon v3.5',
		description: 'Use Evon v3.5 for conversation and tool calling with an AI agent or chain',
		defaults: { name: 'Gnani Evon Chat Model' },
		inputs: [],
		outputs: [NodeConnectionTypes.AiLanguageModel],
		outputNames: ['Model'],
		credentials: [{ name: 'gnaniApi', required: true }],
		properties: [
			{
				displayName: 'Model',
				name: 'model',
				type: 'options',
				noDataExpression: true,
				options: [{ name: 'Evon v3.5', value: evonModel }],
				default: evonModel,
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				default: {},
				placeholder: 'Add Option',
				options: [
					...evonOptionFields,
					{
						displayName: 'Web Search',
						name: 'webSearch',
						type: 'boolean',
						default: false,
						description: 'Whether to allow Gnani to search the web when answering',
					},
				],
			},
		],
	};

	async supplyData(this: ISupplyDataFunctions, itemIndex: number): Promise<SupplyData> {
		const options = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
		return supplyModel(
			this,
			new EvonModel(this, itemIndex, evonParameters(options), options.webSearch === true),
		);
	}
}
