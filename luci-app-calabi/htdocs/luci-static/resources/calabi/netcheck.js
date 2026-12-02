'use strict';
'require baseclass';

function card(read, explain, section, metrics, notice) {
	const result = E('div', { 'aria-live': 'polite', 'aria-atomic': 'true' });
	const button = E('button', { type: 'button', class: 'btn cbi-button-action' }, [_('Check network')]);
	const types = {
		open: _('Open network'), full_cone: _('NAT1 · Full cone'), restricted_cone: _('NAT2 · Restricted cone'),
		port_restricted_cone: _('NAT3 · Port restricted cone'), cone: _('Cone NAT · subtype unknown'),
		symmetric: _('NAT4 · Symmetric'), udp_blocked: _('UDP unavailable'), unknown: _('Unknown')
	};
	const verdicts = {
		direct: _('Direct connection available'), supported: _('Hole punching supported'),
		limited: _('Hole punching limited'), blocked: _('Hole punching unavailable'), unknown: _('Not determined')
	};
	button.addEventListener('click', async () => {
		if (button.disabled) return;
		button.disabled = true;
		result.replaceChildren(notice(_('Checking network…'), 'info'));
		try {
			const response = await read();
			if (!result.isConnected) return;
			if (!response?.ok) {
				result.replaceChildren(notice(response?.status === 404 || response?.status === 501 ?
					_('Upgrade the Calabi core to use network diagnostics.') : explain(response), 'warning'));
				return;
			}
			const d = response.data || {};
			const addresses = Array.isArray(d.local_ips) && d.local_ips.length ? d.local_ips : [d.local_ip].filter(Boolean);
			const stamp = new Date(d.probed_at);
			result.replaceChildren(metrics([
				[_('NAT type'), types[d.nat_type] || types.unknown],
				[_('Connectivity'), verdicts[d.hole_punch] || verdicts.unknown],
				[_('Overlay address'), d.overlay_ip], [_('Local addresses'), addresses.join(' · ')],
				[_('Public address'), d.public_ip ? d.public_ip + (d.public_port ? ':' + d.public_port : '') : '—'],
				[_('IPv6 address'), d.ipv6],
				[_('Checked at'), Number.isNaN(stamp.getTime()) ? '—' : stamp.toLocaleString()]
			]));
			if (d.nat_type === 'unknown' || d.nat_type === 'cone')
				result.append(notice(_('The available STUN servers could not fully determine the NAT type. This does not mean mesh connectivity is unavailable.'), 'info'));
			button.textContent = _('Check again');
		} catch (e) {
			if (result.isConnected) result.replaceChildren(notice(_('The network check failed. Try again.'), 'warning'));
		} finally { button.disabled = false; }
	});
	return section(_('Network diagnostics'), [
		E('p', { class: 'calabi-access-hint' }, [_('Checks run only when requested. Results stay on this device. Platform mode may contact public STUN servers; self-hosted mode uses only its configured servers.')]), result
	], { actions: button });
}

return baseclass.extend({ card });
