'use strict';

const logger = require('./logger');
const cloud = require('./tuyaCloud');
const cli = require('./tuyaCLI');

const MOCK_MODE = String(process.env.MOCK_MODE || 'false').toLowerCase() === 'true';

const devices = [
	{
		id: process.env.DEVICE_1_ID,
		name: process.env.DEVICE_1_NAME || 'Device 1',
		key: process.env.DEVICE_1_KEY || '',
		status: {
			power: false,
			workMode: 'white',
			brightness: 0,
			color: '#ffffff',
			colorTemp: 0
		},
		lastUpdated: 0
	},
	{
		id: process.env.DEVICE_2_ID,
		name: process.env.DEVICE_2_NAME || 'Device 2',
		key: process.env.DEVICE_2_KEY || '',
		status: {
			power: false,
			workMode: 'white',
			brightness: 0,
			color: '#ffffff',
			colorTemp: 0
		},
		lastUpdated: 0
	}
];

function getDevices() {
	return devices.map(({ key, ...rest }) => rest);
}

function findDevice(id) {
	return devices.find((d) => d.id === id);
}

function tuyaColourToHex(colourDataV2) {
	if (!colourDataV2 || typeof colourDataV2 !== 'string' || colourDataV2.length < 6) return '#ffffff';
	const rr = colourDataV2.slice(0, 2);
	const gg = colourDataV2.slice(2, 4);
	const bb = colourDataV2.slice(4, 6);
	return `#${rr}${gg}${bb}`;
}

function hsvToHex(h, s, v) {
	// Tuya v2 often uses h:0..360, s/v:0..1000
	const hh = Number(h) % 360;
	const ss = Math.max(0, Math.min(1000, Number(s))) / 1000;
	const vv = Math.max(0, Math.min(1000, Number(v))) / 1000;
	const c = vv * ss;
	const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
	const m = vv - c;
	let r = 0, g = 0, b = 0;
	if (0 <= hh && hh < 60) { r = c; g = x; b = 0; }
	else if (60 <= hh && hh < 120) { r = x; g = c; b = 0; }
	else if (120 <= hh && hh < 180) { r = 0; g = c; b = x; }
	else if (180 <= hh && hh < 240) { r = 0; g = x; b = c; }
	else if (240 <= hh && hh < 300) { r = x; g = 0; b = c; }
	else { r = c; g = 0; b = x; }
	const R = Math.round((r + m) * 255);
	const G = Math.round((g + m) * 255);
	const B = Math.round((b + m) * 255);
	const toHex = (n) => n.toString(16).padStart(2, '0');
	return `#${toHex(R)}${toHex(G)}${toHex(B)}`;
}

function normalizeStatusFromCloud(statusMap) {
	const power = !!statusMap['switch_led'];
	const workMode = statusMap['work_mode'] || (statusMap['colour_data_v2'] ? 'colour' : 'white');
	const brightness = statusMap['bright_value_v2'] ?? 0;
	const colorTemp = statusMap['temp_value_v2'] ?? 0;
	let color = '#ffffff';
	const colourData = statusMap['colour_data_v2'];
	if (typeof colourData === 'string' && colourData.startsWith('{')) {
		try {
			const parsed = JSON.parse(colourData);
			if (parsed && typeof parsed.h !== 'undefined') {
				color = hsvToHex(parsed.h, parsed.s ?? 1000, parsed.v ?? 1000);
			}
		} catch (_) {
			color = '#ffffff';
		}
	} else if (typeof colourData === 'string') {
		color = tuyaColourToHex(colourData);
	}
	return { power, workMode, brightness, color, colorTemp };
}

function normalizeStatusFromCli(json) {
	// @tuyapi/cli returns DPS map. Common DPS for Tuya bulbs:
	// 20 power, 21 work_mode, 22 bright_value_v2, 23 temp_value_v2, 24 colour_data_v2
	const dps = (json && (json.dps || json.status || json)) || {};
	const power = !!(dps['20'] ?? dps['1'] ?? false);
	const workMode = dps['21'] || 'white';
	const brightness = dps['22'] ?? 0;
	const colorTemp = dps['23'] ?? 0;
	const color = dps['24'] ? tuyaColourToHex(String(dps['24'])) : '#ffffff';
	return { power, workMode, brightness, color, colorTemp };
}

async function refreshDeviceStatus(id) {
	const dev = findDevice(id);
	if (!dev) throw new Error('Device not found');
	const start = Date.now();
	if (MOCK_MODE) {
		dev.lastUpdated = Date.now();
		return { source: 'mock', ms: Date.now() - start, status: dev.status };
	}
	
	// Check if CLI-only mode is enabled
	const CLI_ONLY_MODE = String(process.env.CLI_ONLY_MODE || 'false').toLowerCase() === 'true';
	
	if (CLI_ONLY_MODE) {
		// Skip cloud, go directly to CLI
		logger.info('CLI-only mode: skipping cloud API');
		try {
			const res = await cli.getDeviceStatus(dev.id, dev.key);
			const status = normalizeStatusFromCli(res.json || {});
			dev.status = status;
			dev.lastUpdated = Date.now();
			logger.info('Refreshed status via CLI', { id: dev.id, ms: res.ms });
			return { source: 'cli', ms: res.ms, status };
		} catch (e) {
			logger.error('CLI status failed', { id: dev.id, error: e.message });
			throw e;
		}
	}
	
	// Normal cloud-first behavior
	try {
		const { statusMap, ms } = await cloud.getDeviceStatus(dev.id);
		const status = normalizeStatusFromCloud(statusMap);
		dev.status = status;
		dev.lastUpdated = Date.now();
		logger.info('Refreshed status via Cloud', { id: dev.id, ms });
		return { source: 'cloud', ms, status };
	} catch (e) {
		logger.warn('Cloud status failed, trying CLI', { id: dev.id, error: e.message });
		try {
			const res = await cli.getDeviceStatus(dev.id, dev.key);
			const status = normalizeStatusFromCli(res.json || {});
			dev.status = status;
			dev.lastUpdated = Date.now();
			logger.info('Refreshed status via CLI', { id: dev.id, ms: res.ms });
			return { source: 'cli', ms: res.ms, status };
		} catch (e2) {
			logger.error('Both Cloud and CLI status failed', { id: dev.id, error: e2.message });
			throw e2;
		}
	}
}

async function sendDeviceCommand(id, type, value) {
	const dev = findDevice(id);
	if (!dev) throw new Error('Device not found');
	const optimistic = { ...dev.status };
	switch (type) {
		case 'power':
			optimistic.power = !!value;
			break;
		case 'brightness':
			optimistic.brightness = Number(value);
			optimistic.workMode = 'white';
			break;
		case 'colorTemp':
			optimistic.colorTemp = Number(value);
			optimistic.workMode = 'white';
			break;
		case 'color':
			optimistic.color = String(value);
			optimistic.workMode = 'colour';
			break;
		case 'mode':
			optimistic.workMode = String(value);
			break;
	}
	dev.status = optimistic; // optimistic update

	if (MOCK_MODE) {
		return { source: 'mock', ms: 0, status: dev.status };
	}

	// Check if CLI-only mode is enabled
	const CLI_ONLY_MODE = String(process.env.CLI_ONLY_MODE || 'false').toLowerCase() === 'true';
	
	if (CLI_ONLY_MODE) {
		// Skip cloud, go directly to CLI
		logger.info('CLI-only mode: skipping cloud API for command');
		try {
			let res;
			if (type === 'power') {
				res = await cli.setPower(dev.id, dev.key, value);
			} else if (type === 'brightness') {
				res = await cli.setBrightness(dev.id, dev.key, value);
			} else if (type === 'colorTemp') {
				res = await cli.setColorTemp(dev.id, dev.key, value);
			} else if (type === 'color') {
				const colour = cloud.hexToTuyaColour(value);
				res = await cli.setColor(dev.id, dev.key, colour);
			} else if (type === 'mode') {
				// CLI doesn't support mode changes directly, skip
				logger.warn('CLI mode change not supported, skipping', { id: dev.id, type });
				return { source: 'cli', ms: 0, status: dev.status };
			} else if (type === 'commands') {
				// CLI pass-through not supported; force refresh to reconcile
				logger.warn('CLI commands not supported, skipping', { id: dev.id, type });
				return { source: 'cli', ms: 0, status: dev.status };
			}
			logger.info('Command via CLI', { id: dev.id, type, ms: res?.ms });
			return { source: 'cli', ms: res?.ms ?? 0, status: dev.status };
		} catch (e) {
			logger.error('CLI command failed', { id: dev.id, type, error: e.message });
			throw e;
		}
	}

	// Normal cloud-first behavior
	try {
		let result;
		if (type === 'power') {
			result = await cloud.setPower(dev.id, value);
		} else if (type === 'brightness') {
			result = await cloud.setBrightness(dev.id, value);
		} else if (type === 'colorTemp') {
			result = await cloud.setColorTemp(dev.id, value);
		} else if (type === 'color') {
			result = await cloud.setColor(dev.id, value);
		} else if (type === 'mode') {
			result = await cloud.setWorkMode(dev.id, value);
		} else if (type === 'commands') {
			result = await cloud.sendDeviceCommand(dev.id, value);
		}
		logger.info('Command via Cloud', { id: dev.id, type, ms: result?.ms });
		return { source: 'cloud', ms: result?.ms ?? 0, status: dev.status };
	} catch (e) {
		logger.warn('Cloud command failed, trying CLI', { id: dev.id, type, error: e.message });
		try {
			let res;
			if (type === 'power') {
				res = await cli.setPower(dev.id, dev.key, value);
			} else if (type === 'brightness') {
				res = await cli.setBrightness(dev.id, dev.key, value);
			} else if (type === 'colorTemp') {
				res = await cli.setColorTemp(dev.id, dev.key, value);
			} else if (type === 'color') {
				const colour = cloud.hexToTuyaColour(value);
				res = await cli.setColor(dev.id, dev.key, colour);
			} else if (type === 'commands') {
				// CLI pass-through not supported; force refresh to reconcile
			}
			logger.info('Command via CLI', { id: dev.id, type, ms: res?.ms });
			return { source: 'cli', ms: res?.ms ?? 0, status: dev.status };
		} catch (e2) {
			logger.error('Both Cloud and CLI command failed', { id: dev.id, type, error: e2.message });
			throw e2;
		}
	}
}

module.exports = {
	getDevices,
	refreshDeviceStatus,
	sendDeviceCommand
};

