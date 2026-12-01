// Optional browser check against the same temporary instance as test:package.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
(async () => {
	const [dir] = process.argv.slice(2),
		origin = 'http://127.0.0.1:' + process.env.N8N_PORT;
	const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, headless: true });
	try {
		const page = await browser.newPage();
		for (const line of fs.readFileSync(dir + '/cookie', 'utf8').split('\n')) {
			const fields = line.split('\t');
			if (fields.length === 7)
				await page.context().addCookies([{ name: fields[5], value: fields[6], url: origin }]);
		}
		const saved = await page.request.post(origin + '/rest/workflows', {
			data: {
				name: 'Node picker test',
				active: false,
				settings: {},
				nodes: [
					{
						id: 'trigger',
						name: 'Manual Trigger',
						type: 'n8n-nodes-base.manualTrigger',
						typeVersion: 1,
						position: [0, 0],
						parameters: {},
					},
				],
				connections: {},
			},
		});
		if (!saved.ok()) throw Error('Could not create isolated editor workflow: ' + saved.status());
		const flow = (await saved.json()).data;
		await page.goto(origin + '/workflow/' + flow.id);
		await page.locator('[data-test-id="canvas-node"]').first().waitFor();
		await page
			.locator('[data-test-id="node-creator-plus-button"], [data-test-id="canvas-plus-button"]')
			.filter({ visible: true })
			.first()
			.click({ timeout: 10000 });
		const search = page
			.locator(
				'input[data-test-id="node-creator-search-bar"],input[placeholder*="Search" i]:visible',
			)
			.last();
		await search.fill('Gnani AI', { timeout: 8000 });
		await page.getByText('Gnani AI', { exact: true }).first().waitFor();
		console.log('Gnani AI appears in the editor search results');
	} finally {
		await browser.close();
	}
})().catch((e) => {
	console.error(e.message);
	process.exitCode = 1;
});
