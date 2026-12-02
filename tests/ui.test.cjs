// Run with Node.js and Playwright available through NODE_PATH.
// Uses the real LuCI modules with only the host API and daemon responses mocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../luci-app-calabi/htdocs/luci-static/resources/calabi');
const sources = Object.fromEntries(['ui', 'netcheck'].map(name => [name, fs.readFileSync(path.join(root, name + '.js'), 'utf8')]));
sources.translations = Object.fromEntries([...fs.readFileSync(path.resolve(root, '../../../../po/zh_Hans/calabi.po'), 'utf8')
	.matchAll(/^msgid (".*")\r?\nmsgstr (".*")/gm)].map(match => [JSON.parse(match[1]), JSON.parse(match[2])]));

(async () => {
	const browser = await chromium.launch({ channel: process.env.CALABI_TEST_BROWSER || 'chrome', headless: true });
	try {
		const page = await browser.newPage();
		await page.setContent('<main class="calabi-workspace calabi-main"></main>');
		await page.addStyleTag({ path: path.join(root, 'client.css') });
		await page.evaluate(sources => {
			window.language = 'en';
			window._ = s => window.language === 'zh' ? sources.translations[s] || s : s;
			window.E = (tag, attrs = {}, children = []) => {
				const e = document.createElement(tag);
				for (const [key, val] of Object.entries(attrs)) if (val != null) e.setAttribute(key, val);
				for (const child of children.flat()) if (child != null) e.append(child instanceof Node ? child : String(child));
				return e;
			};
			window.L = { hasViewPermission: () => false };
			window.calls = 0;
			window.response = { ok: true, data: { nat_type: 'full_cone', hole_punch: 'supported', public_ip: '203.0.113.1', public_port: 1234, local_ips: ['192.168.1.1'], probed_at: '2026-12-01T12:00:00Z' } };
			const baseclass = { extend: x => x };
			const netcheck = new Function('baseclass', sources.netcheck)(baseclass);
			const rpc = { declare: () => () => Promise.resolve({}) };
			const dashboard = { formatBytes: n => String(n || 0) };
			const exported = sources.ui.replace('return baseclass.extend({', 'return { peerTable, privateEndpoint, section, metrics, notice };\nreturn baseclass.extend({');
			const api = new Function('baseclass', 'rpc', 'dashboard', 'netcheck', exported)(baseclass, rpc, dashboard, netcheck);
			window.api = api;
			window.renderCard = () => {
				document.querySelector('main').replaceChildren(netcheck.card(async () => {
					window.calls++;
					await new Promise(resolve => setTimeout(resolve, 80));
					if (window.response === 'throw') throw Error('fixture');
					return window.response;
				}, () => 'Request failed', api.section, api.metrics, api.notice));
			};
			window.renderCard();
		}, sources);
		assert.equal(await page.evaluate(() => calls), 0, 'page rendering must not trigger STUN');
		await page.getByRole('button', { name: 'Check network', exact: true }).click();
		await page.getByText('NAT1 · Full cone', { exact: true }).waitFor();
		assert.equal(await page.evaluate(() => calls), 1);
		assert.ok(await page.getByText('203.0.113.1:1234', { exact: true }).isVisible());
		// Read-only LuCI users may run diagnostics; a second in-flight click is ignored.
		await page.evaluate(() => { const b = document.querySelector('button'); b.click(); b.click(); });
		await page.getByText('NAT1 · Full cone', { exact: true }).waitFor();
		assert.equal(await page.evaluate(() => calls), 2);
		for (const response of [{ ok: false, status: 404 }, { ok: false, status: 501 }, { ok: false, status: 403 }, 'throw']) {
			await page.evaluate(response => { window.response = response; }, response);
			await page.getByRole('button', { name: 'Check again', exact: true }).click();
			await page.waitForFunction(() => !document.querySelector('button').disabled);
			assert.match(await page.locator('main').innerText(), typeof response === 'object' && [404, 501].includes(response.status) ? /Upgrade the Calabi core/ : /Request failed|network check failed/);
			assert.doesNotMatch(await page.locator('main').innerText(), /203\.0\.113\.1/);
		}
		await page.evaluate(() => { window.response = { ok: true, data: { nat_type: 'cone', hole_punch: 'supported' } }; });
		await page.getByRole('button', { name: 'Check again', exact: true }).click();
		await page.getByText('Cone NAT · subtype unknown', { exact: true }).waitFor();
		assert.match(await page.locator('main').innerText(), /does not mean mesh connectivity is unavailable/);
		await page.evaluate(() => {
			const peers = [
				{ name: '<script>unsafe</script>', overlay: '100.64.0.1', path: 'direct', endpoint: '192.168.1.2:1234', rtt_micros: 1000 },
				{ name: 'Public', overlay: '100.64.0.2', path: 'direct', endpoint: '203.0.113.2:1234' },
				{ name: 'Self', overlay: '100.64.0.3', path: 'relay', endpoint: '[2001:db8::1]:443', relay_region: 'self-region-1' },
				{ name: 'Platform', overlay: '100.64.0.4', path: 'relay', endpoint: '203.0.113.4:443', relay_region: 'region-1' },
				{ name: 'Offline', overlay: '100.64.0.5', path: 'direct', endpoint: '192.168.1.5:1234' },
				{ name: 'Old core', overlay: '100.64.0.6', path: 'relay' }
			];
			document.querySelector('main').append(api.peerTable(peers, [{ overlay: '100.64.0.5', online: false }]));
		});
		const text = await page.locator('main').innerText();
		for (const label of ['Direct · LAN', 'Direct · Public network', 'Self-hosted relay', 'Platform relay', '[2001:db8::1]:443']) assert.ok(text.includes(label), label);
		assert.ok(!text.includes('192.168.1.5:1234'), 'offline peers must not show a stale address');
		assert.equal(await page.locator('script').count(), 0, 'peer names must remain text');
		assert.deepEqual(await page.evaluate(() => ['[fd00::1]:443', '[fe80::1%eth0]:443', '[2001:db8::1]:443', 'host.example:443', '999.1.1.1:80', 'bad:443'].map(api.privateEndpoint)), [true, true, false, null, null, null]);
		for (const width of [390, 980]) {
			await page.setViewportSize({ width, height: 900 });
			assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page overflow at ' + width);
			if (process.env.CALABI_TEST_SCREENSHOTS) await page.screenshot({ path: path.join(process.env.CALABI_TEST_SCREENSHOTS, `openwrt-${width}.png`), fullPage: true });
		}
		await page.evaluate(() => {
			window.language = 'zh';
			window.response = { ok: true, data: { nat_type: 'port_restricted_cone', hole_punch: 'supported', overlay_ip: '100.64.0.1', local_ips: ['192.168.1.1'], public_ip: '203.0.113.1', public_port: 1234, probed_at: '2026-12-01T12:00:00Z' } };
			window.renderCard();
		});
		await page.getByRole('button', { name: '检测网络', exact: true }).click();
		await page.getByText('NAT3 · 端口受限圆锥型', { exact: true }).waitFor();
		for (const width of [390, 980]) {
			await page.setViewportSize({ width, height: 900 });
			assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Chinese page overflow at ' + width);
			if (process.env.CALABI_TEST_SCREENSHOTS) await page.screenshot({ path: path.join(process.env.CALABI_TEST_SCREENSHOTS, `openwrt-zh-${width}.png`), fullPage: true });
		}
		console.log('OpenWrt UI: on-demand diagnostics, read-only access, errors, legacy core, path classification, offline state, escaping and 390/980px layouts passed.');
	} finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
