import { DatabaseSync } from 'node:sqlite';
import { parse } from 'flatted';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const [dir, runner] = process.argv.slice(2);
const apiKey = process.env.GNANI_API_KEY;
if (!apiKey || process.env.RUN_GNANI_LIVE !== '1')
	throw Error('Set RUN_GNANI_LIVE=1 and GNANI_API_KEY for isolated live tests');
const credential = { id: 'gnaniSmokeKey', name: 'Gnani smoke', type: 'gnaniApi', data: { apiKey } };
const save = (name, value) => {
	const file = dir + '/' + name;
	writeFileSync(file, JSON.stringify(value), { mode: 0o600 });
	return file;
};
function cli(args) {
	const env = { ...process.env, N8N_LOG_LEVEL: 'error' };
	delete env.GNANI_API_KEY;
	const r = spawnSync(runner, args, {
		env,
		encoding: 'utf8',
		timeout: 600000,
		maxBuffer: 10 * 1024 * 1024,
	});
	if ((r.status !== 0 && args[0] !== 'execute') || r.error)
		throw Error('Isolated n8n command failed: ' + args[0]);
	return r.stdout;
}
const credFile = save('credential.json', [credential]);
try {
	cli(['import:credentials', '--input=' + credFile]);
} finally {
	unlinkSync(credFile);
}
function executeWorkflow(workflow) {
	cli(['import:workflow', '--input=' + save('workflow.json', workflow)]);
	cli(['execute', '--rawOutput', '--id=' + workflow.id]);
	const db = new DatabaseSync(dir + '/.n8n/database.sqlite', { readOnly: true });
	const row = db
		.prepare(
			'SELECT d.data FROM execution_data d JOIN execution_entity e ON e.id=d.executionId WHERE e.workflowId=? ORDER BY e.id DESC LIMIT 1',
		)
		.get(workflow.id);
	db.close();
	if (!row) throw Error('No saved execution for ' + workflow.name);
	const result = parse(row.data).resultData;
	if (result.error)
		throw Error(
			'Workflow failed at ' +
				result.lastNodeExecuted +
				' (HTTP ' +
				(result.error.httpCode ?? 'unknown') +
				')',
		);
	return result;
}
const scope = process.env.GNANI_CREDENTIAL_SCOPE;
if (scope === 'tts-only' || scope === 'batch-and-tts') {
	const workflow = JSON.parse(readFileSync('examples/generate-speech.json', 'utf8'));
	workflow.id = 'gnaniTestSpeechKey';
	const generate = workflow.nodes.find((node) => node.parameters.operation === 'generateSpeech');
	generate.credentials = { gnaniApi: { id: credential.id, name: credential.name } };
	generate.parameters.text = 'Hello';
	generate.parameters.audioOptions = { language: 'en-IN', container: 'wav' };
	const result = executeWorkflow(workflow);
	const [item] = result.runData[generate.name].at(-1).data.main[0];
	assert.equal(item.binary?.data?.mimeType, 'audio/wav');
	console.log('Generate Speech verified the key and produced a WAV');
	if (scope === 'tts-only' || process.env.GNANI_CREDENTIAL_ONLY === '1') process.exit(0);
}
if (process.env.GNANI_EXISTING_JOB_ID) {
	const workflow = JSON.parse(readFileSync('examples/batch.json', 'utf8'));
	workflow.id = 'gnaniReadResults';
	workflow.nodes = workflow.nodes.filter((n) => ['Run', 'Download transcripts'].includes(n.name));
	const download = workflow.nodes[1];
	download.parameters.jobId = process.env.GNANI_EXISTING_JOB_ID;
	download.credentials = { gnaniApi: { id: credential.id, name: credential.name } };
	workflow.connections = { Run: { main: [[{ node: download.name, type: 'main', index: 0 }]] } };
	const result = executeWorkflow(workflow);
	assert.ok(
		result.runData[download.name]
			.at(-1)
			.data.main[0].some((i) => i.json.transcript?.full_transcript),
	);
	console.log('Existing batch transcript downloaded through the packed node');
	process.exit(0);
}
for (const [index, version] of ['2.5', '3.0'].entries()) {
	if (process.env.GNANI_SMOKE_MODEL && process.env.GNANI_SMOKE_MODEL !== version) continue;
	const skipBatch =
		process.env.GNANI_SPEECH_ONLY === '1' || (!index && process.env.GNANI_SKIP_V25_BATCH === '1');
	const workflow = JSON.parse(readFileSync('examples/batch.json', 'utf8'));
	workflow.id = 'gnaniSmoke' + index;
	workflow.name += ' ' + version;
	const get = (name) => workflow.nodes.find((n) => n.name === name);
	const phrase = index ? 'आज मौसम अच्छा है।' : 'The weather is good today.';
	Object.assign(get('Generate speech').parameters, {
		text: phrase,
		ttsModel: 'timbre-v' + version,
		voiceV2: 'Kaveri',
		voiceV3: 'Shivani',
		audioOptions: { language: index ? 'hi-IN' : 'en-IN' },
	});
	const transcribe = JSON.parse(readFileSync('examples/round-trip.json', 'utf8')).nodes.at(-1);
	Object.assign(transcribe.parameters, { sttModel: 'prisma-v' + version, languageCode: 'en-IN' });
	transcribe.position = [480, -200];
	workflow.nodes.push(transcribe);
	workflow.connections['Generate speech'].main[0].push({
		node: 'Transcribe',
		type: 'main',
		index: 0,
	});
	Object.assign(get('Create job').parameters, {
		batchModel: 'prisma-v' + version,
		batchHints: 'indic-auto',
		batchLanguages: 'en-IN',
	});
	if (index && process.env.GNANI_PRESIGNED_TEST === '1') {
		Object.assign(get('Create job').parameters, {
			operation: 'createUpload',
			filename: 'speech.wav',
		});
		const upload = {
			...structuredClone(get('Create job')),
			name: 'Upload audio',
			id: randomUUID(),
			parameters: { resource: 'batch', operation: 'upload', batchInput: 'data' },
		};
		workflow.nodes.push(upload);
		workflow.connections['Upload audio'] = workflow.connections['Create job'];
		workflow.connections['Create job'] = {
			main: [[{ node: 'Upload audio', type: 'main', index: 0 }]],
		};
	}
	get('Wait').parameters.amount = 10;
	for (const n of workflow.nodes)
		if (n.type === 'n8n-nodes-gnani.gnani')
			n.credentials = { gnaniApi: { id: credential.id, name: credential.name } };
	if (skipBatch) {
		workflow.nodes = workflow.nodes.filter((n) =>
			['Run', 'Generate speech', 'Transcribe'].includes(n.name),
		);
		workflow.connections = {
			Run: workflow.connections.Run,
			'Generate speech': { main: [[{ node: 'Transcribe', type: 'main', index: 0 }]] },
		};
	}
	// Leave time between paid requests on accounts with a single active slot.
	for (const name of ['Transcribe', 'Create job', 'Start job']) {
		if (!workflow.nodes.some((n) => n.name === name)) continue;
		const delay = {
			...structuredClone(
				get('Wait') ?? { type: 'n8n-nodes-base.wait', typeVersion: 1.1, position: [350, -200] },
			),
			name: 'Pause before ' + name,
			id: randomUUID(),
			webhookId: randomUUID(),
			parameters: { amount: 12, unit: 'seconds' },
		};
		for (const edges of Object.values(workflow.connections))
			for (const targets of edges.main)
				for (const target of targets) if (target.node === name) target.node = delay.name;
		workflow.nodes.push(delay);
		workflow.connections[delay.name] = { main: [[{ node: name, type: 'main', index: 0 }]] };
	}
	const result = executeWorkflow(workflow);
	for (const step of [
		'Generate speech',
		'Transcribe',
		'Create job',
		'Upload audio',
		'Start job',
		'Download transcripts',
	]) {
		const data = result.runData?.[step]?.at(-1)?.data?.main?.[0];
		if (data?.length) console.log(version + ' completed ' + step);
	}
	const items = (name) => result.runData[name].at(-1).data.main[0];
	const transcript = items('Transcribe')[0].json.transcript;
	assert.match(transcript, index ? /मौसम|mausam/i : /weather/i);
	assert.ok(items('Generate speech')[0].binary.data);
	if (!skipBatch)
		assert.ok(items('Download transcripts').some((i) => i.json.transcript?.full_transcript));
	console.log(
		'Passed real n8n TTS, STT ' + (skipBatch ? '' : 'and Batch ') + 'for model version ' + version,
	);
}
