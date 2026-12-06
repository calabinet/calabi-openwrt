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
		await page.route('https://luci.test/', route => route.fulfill({ body: '<main class="calabi-workspace calabi-main"></main>', contentType: 'text/html' }));
		await page.goto('https://luci.test/');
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
			window.L = { hasViewPermission: () => false, url: (...parts) => '/' + parts.join('/') };
			window.execCalls = [];
			window.fs = { exec_direct: async (...args) => { window.execCalls.push(args); return { code: 0 }; } };
			window.calls = 0;
			window.response = { ok: true, data: { nat_type: 'full_cone', hole_punch: 'supported', public_ip: '203.0.113.1', public_port: 1234, local_ips: ['192.168.1.1'], probed_at: '2026-12-01T12:00:00Z' } };
			const baseclass = { extend: x => x };
			const netcheck = new Function('baseclass', sources.netcheck)(baseclass);
			const rpc = { declare: () => op => { window.lastRead = op; return Promise.resolve(window.response); } };
			const dashboard = { formatBytes: n => String(n || 0) };
			const exported = sources.ui.replace('return baseclass.extend({', 'return { identityPanels, toolsPage, peerTable, meshPage, privateEndpoint, section, metrics, notice, updateSettings };\nreturn baseclass.extend({');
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
		// Self-hosted meshPage has platform=null and must still render Online/Offline presence,
		// hide stale relay path/address on offline peers, and avoid labeling the relay "Platform relay".
		await page.evaluate(() => {
			window.poll = { add: () => {} };
			const mesh = { ok: true, data: { up: true, enabled: true, name: 'OpenWrt', overlay: '100.64.0.5', peers: [
				{ name: 'Phone', os: 'android', overlay: '100.64.0.1', path: 'relay', endpoint: '192.168.1.5:3340', relay_region: 'default', relay_rtt_micros: 700 },
				{ name: 'Laptop', os: 'windows', overlay: '100.64.0.2', path: 'relay', endpoint: '192.168.1.5:3340', relay_region: 'default', relay_rtt_micros: 700 }
			] } };
			const nodes = { ok: true, data: { items: [
				{ overlay: '100.64.0.1', online: true },
				{ overlay: '100.64.0.2', online: false }
			] } };
			document.querySelector('main').replaceChildren(...api.meshPage(mesh, { ok: true, data: { items: [] } }, null, true, nodes));
		});
		const shText = await page.locator('main').innerText();
		assert.ok(shText.includes('Online') && shText.includes('Offline'), 'self-hosted peers must show Online/Offline');
		assert.ok(!shText.includes('Platform relay'), 'self-hosted relay must not be labeled Platform relay');
		const laptopRow = await page.locator('tbody tr', { hasText: 'Laptop' }).innerText();
		assert.ok(laptopRow.includes('Offline') && !laptopRow.includes('192.168.1.5:3340') && !laptopRow.includes('Relay'), 'offline self-hosted peer must hide stale relay path and address: ' + laptopRow);
		const phoneRow = await page.locator('tbody tr', { hasText: 'Phone' }).innerText();
		assert.ok(phoneRow.includes('Online') && phoneRow.includes('Relay · 0.7 ms') && phoneRow.includes('192.168.1.5:3340'), 'online self-hosted peer must show Relay path: ' + phoneRow);
		// Disabled self-hosted device must show Disabled (not Connecting or Connected), hide stale peers,
		// and mark declared subnets as Disabled (not Published) inside the Subnets tab.
		for (const up of [false, true]) {
			await page.evaluate(up => {
				window.poll = { add: () => {} };
				const mesh = { ok: true, data: { up, enabled: true, netmap_seen: up, name: 'OpenWrt', overlay: '100.64.0.6',
					published_routes: up ? ['192.168.23.3/32'] : [],
					peers: up ? [
						{ overlay: '100.64.0.1', path: 'relay', endpoint: '192.168.1.5:3340', relay_region: 'default', relay_rtt_micros: 700 }
					] : [] } };
				const identity = { ok: true, data: { mode: 'self_hosted', mesh: { server: '192.168.1.5:7012', state: 'disabled' } } };
				const routes = { ok: true, data: { routes: ['192.168.23.3/32'], alias_hosts: [], accept_routes: true } };
				const firewall = { ok: true, data: { selected: ['lan'], networks: [{ interface: 'lan', l3_device: 'br-lan' }], fw4_available: true } };
				document.querySelector('main').replaceChildren(...api.meshPage(mesh, { ok: true, data: { items: [] } }, null, true, null, identity, routes, firewall));
			}, up);
			const disabledText = await page.locator('main').innerText();
			assert.ok(disabledText.includes('Disabled') && disabledText.includes('The device or key is disabled.'), 'disabled self-hosted meshPage must show Disabled state: ' + disabledText);
			assert.ok(!disabledText.includes('Connecting') && !disabledText.includes('Connected') && !disabledText.includes('192.168.1.5:3340'), 'disabled self-hosted meshPage must not show Connecting/Connected or stale peers: ' + disabledText);
			await page.getByRole('tab', { name: /Mesh settings/ }).click();
			const subnetsText = await page.locator('#calabi-mesh-panel-subnets').innerText();
			assert.ok(subnetsText.includes('192.168.23.3/32') && subnetsText.includes('Disabled') && !subnetsText.includes('Published'), 'disabled subnets tab must not show Published: ' + subnetsText);
		}
		// Exit node offer must visibly distinguish Awaiting approval, Published, and Pending save.
		await page.evaluate(() => {
			window.language = 'zh';
			window.poll = { add: () => {} };
			L.hasViewPermission = () => true;
			const mesh = { ok: true, data: { up: true, enabled: true, netmap_seen: true, name: 'OpenWrt', overlay: '100.64.0.6', published_routes: ['192.168.23.0/24'], peers: [] } };
			const identity = { ok: true, data: { mode: 'self_hosted', mesh: { server: '192.168.1.5:7012', state: 'connected' } } };
			const routes = { ok: true, data: { routes: ['192.168.23.0/24'], alias_hosts: [], accept_routes: true, advertise_exit_node: true } };
			const firewall = { ok: true, data: { selected: ['lan'], networks: [{ interface: 'lan', l3_device: 'br-lan' }], fw4_available: true } };
			document.querySelector('main').replaceChildren(...api.meshPage(mesh, { ok: true, data: { items: [] } }, null, true, null, identity, routes, firewall, 'subnets'));
		});
		const pendingExitText = await page.locator('#calabi-mesh-panel-subnets .calabi-exit-offer').innerText();
		assert.ok(pendingExitText.includes('待审批') && pendingExitText.includes('自建管理台'), 'pending exit offer must show 待审批 + approval hint: ' + pendingExitText);
		await page.evaluate(() => {
			const mesh = { ok: true, data: { up: true, enabled: true, netmap_seen: true, name: 'OpenWrt', overlay: '100.64.0.6', published_routes: ['192.168.23.0/24', '0.0.0.0/0'], peers: [] } };
			const identity = { ok: true, data: { mode: 'self_hosted', mesh: { server: '192.168.1.5:7012', state: 'connected' } } };
			const routes = { ok: true, data: { routes: ['192.168.23.0/24'], alias_hosts: [], accept_routes: true, advertise_exit_node: true } };
			const firewall = { ok: true, data: { selected: ['lan'], networks: [{ interface: 'lan', l3_device: 'br-lan' }], fw4_available: true } };
			document.querySelector('main').replaceChildren(...api.meshPage(mesh, { ok: true, data: { items: [] } }, null, true, null, identity, routes, firewall, 'subnets'));
		});
		const approvedExitText = await page.locator('#calabi-mesh-panel-subnets .calabi-exit-offer').innerText();
		assert.ok(approvedExitText.includes('已发布') && approvedExitText.includes('管理员已批准'), 'approved exit offer must show 已发布: ' + approvedExitText);
		await page.locator('#calabi-mesh-panel-subnets .calabi-exit-offer input[type="checkbox"]').uncheck();
		const unsavedExitText = await page.locator('#calabi-mesh-panel-subnets .calabi-exit-offer').innerText();
		assert.ok(unsavedExitText.includes('待保存'), 'toggled exit offer must show 待保存: ' + unsavedExitText);
		await page.evaluate(() => { window.language = 'en'; L.hasViewPermission = () => false; });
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
		await page.evaluate(() => {
			window.language = 'zh';
			window.response = { ok: false, status: 403 };
			document.querySelector('main').replaceChildren(...api.toolsPage());
		});
		assert.notEqual(await page.evaluate(() => window.lastRead), 'probe_ports');
		await page.getByRole('button', { name: '扫描端口', exact: true }).click();
		assert.equal(await page.evaluate(() => window.lastRead), 'probe_ports');
		await page.evaluate(() => { window.response = { ok: true, data: { items: [
			{ port: 8080, bind_addrs: ['127.0.0.1'], mesh_probed: false, latency_ms: 0 }
		] } }; });
		await page.getByRole('button', { name: '扫描端口', exact: true }).click();
		await page.getByText('127.0.0.1', { exact: true }).waitFor();
		assert.ok(await page.getByText('未检测', { exact: true }).isVisible());
		assert.equal(await page.locator('tbody button:disabled').count(), 2);
		await page.evaluate(() => { window.response.data.items = []; });
		await page.getByRole('button', { name: '重新扫描' }).click();
		await page.getByText('未发现监听中的 TCP 端口。').waitFor();
		await page.evaluate(() => {
			window.language = 'zh';
			L.hasViewPermission = () => true;
			window.renderIdentity = mesh => document.querySelector('main').replaceChildren(
				...api.identityPanels({ ok: true, data: { mode: 'self_hosted', can_join: true, mesh } }, {})
			);
			renderIdentity({ server: 'coord.example.com:7012', state: 'connected' });
		});
		await page.getByRole('heading', { name: '当前自建服务器' }).waitFor();
		await page.getByText('coord.example.com:7012', { exact: true }).waitFor();
		for (const width of [390, 980]) {
			await page.setViewportSize({ width, height: 900 });
			assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
		}
		assert.equal(await page.locator('input:visible').count(), 0);
		await page.locator('summary').click();
		assert.deepEqual(await page.locator('input:visible').evaluateAll(inputs => inputs.map(input => input.value)), ['', '', '']);
		await page.evaluate(() => { L.hasViewPermission = () => false; renderIdentity({ server: 'coord.example.com:7012', state: 'paused' }); });
		await page.getByRole('heading', { name: '当前自建服务器' }).waitFor();
		assert.equal(await page.locator('summary').count(), 0);
		await page.evaluate(() => { L.hasViewPermission = () => true; renderIdentity(null); });
		assert.equal(await page.locator('input:visible').count(), 3);
		await page.evaluate(() => { L.hasViewPermission = () => false; });
		for (const modern of [false, true]) {
			await page.evaluate(modern => {
				window.language = 'en';
				const versions = { ok: true, data: { software_manager: modern ? 'package-manager' : 'opkg' } };
				window.renderUpdates = (read, refresh) => document.querySelector('main').replaceChildren(api.updateSettings(versions, read, refresh, {}, false));
				renderUpdates(modern ? [false, true] : [true, false], modern ? [false, true] : [true, false]);
			}, modern);
			assert.equal(await page.getByRole('link', { name: 'Open software manager' }).getAttribute('href'), '/admin/system/' + (modern ? 'package-manager' : 'opkg') + '?query=calabi');
			await page.getByRole('button', { name: 'Check for updates', exact: true }).click();
			assert.deepEqual(await page.evaluate(() => execCalls.at(-1)), modern ? ['/usr/libexec/package-manager-call', ['update'], 'json'] : ['/usr/libexec/opkg-call', ['update', '--'], 'json']);
			await page.evaluate(modern => renderUpdates(modern ? [true, false] : [false, true], modern ? [true, false] : [false, true]), modern);
			assert.equal(await page.getByRole('button', { name: 'Check for updates', exact: true }).count(), 0);
			assert.equal(await page.getByRole('link', { name: 'Open software manager' }).count(), 0);
		}
		console.log('OpenWrt UI: diagnostics, layouts, opkg/apk software manager routing and separate ACLs passed.');
	} finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
