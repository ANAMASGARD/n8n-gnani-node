import { NodeConnectionTypes, NodeOperationError, NodeApiError } from 'n8n-workflow';
import type {
	INodeType,
	INodeTypeDescription,
	IExecuteFunctions,
	INodeExecutionData,
} from 'n8n-workflow';
import { fields } from './fields';
import { speech } from './speech';
import { batch } from './batch';
import { chat } from './chat';
export class Gnani implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Gnani AI',
		name: 'gnani',
		group: ['transform'],
		version: 1,
		icon: { light: 'file:gnani.svg', dark: 'file:gnani.svg' },
		usableAsTool: undefined,
		description: 'Transcribe audio, generate speech, and chat with Gnani AI',
		defaults: { name: 'Gnani AI' },
		subtitle: '={{$parameter["operation"]}}',
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'gnaniApi', required: true }],
		properties: fields,
	};
	async execute(this: IExecuteFunctions) {
		const out: INodeExecutionData[] = [];
		for (let i = 0; i < this.getInputData().length; i++) {
			try {
				const op = String(this.getNodeParameter('operation', i));
				switch (this.getNodeParameter('resource', i)) {
					case 'batch':
						out.push(...(await batch(this, i, op)));
						break;
					case 'chat':
						out.push(...(await chat(this, i)));
						break;
					default:
						out.push(await speech(this, i, op));
				}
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
