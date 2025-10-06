'use strict';

const { exec } = require('child_process');
const os = require('os');
const logger = require('./logger');

function escapeForWindowsCmd(str) {
	return str
		.replace(/\^/g, '^^')
		.replace(/&/g, '^&')
		.replace(/\|/g, '^|')
		.replace(/>/g, '^>')
		.replace(/</g, '^<')
		.replace(/"/g, '\\"');
}

function buildCli(cmd) {
	// Use npx to ensure CLI availability; prefer non-interactive
	return `npx --yes @tuyapi/cli ${cmd}`;
}

function runCli(command, options = {}) {
	const start = Date.now();
	return new Promise((resolve, reject) => {
		exec(command, { timeout: 15000, windowsHide: true, ...options }, (err, stdout, stderr) => {
			const ms = Date.now() - start;
			if (err) {
				logger.error('CLI error', { command, error: err.message, stderr, ms });
				return reject(err);
			}
			let out = (stdout || '').trim();
			// Normalize single quotes to double quotes for JSON parsing if needed
			let parsed = null;
			try {
				parsed = JSON.parse(out);
			} catch (_) {
				try {
					parsed = JSON.parse(out.replace(/'/g, '"'));
				} catch (e2) {
					// return raw
				}
			}
			resolve({ stdout: out, json: parsed, ms });
		});
	});
}

async function getDeviceStatus(deviceId, localKey) {
	const keyArg = os.platform() === 'win32' ? escapeForWindowsCmd(localKey) : localKey.replace(/"/g, '\\"');
	const cmd = buildCli(`get --id ${deviceId} --key "${keyArg}" --all`);
	return runCli(cmd);
}

async function setPower(deviceId, localKey, on) {
	const keyArg = os.platform() === 'win32' ? escapeForWindowsCmd(localKey) : localKey.replace(/"/g, '\\"');
	const dps = JSON.stringify({ '20': !!on });
	const cmd = buildCli(`set --id ${deviceId} --key "${keyArg}" --dps '${dps}'`);
	return runCli(cmd);
}

async function setBrightness(deviceId, localKey, value) {
	const keyArg = os.platform() === 'win32' ? escapeForWindowsCmd(localKey) : localKey.replace(/"/g, '\\"');
	const v = Math.max(0, Math.min(1000, value));
	const dps = JSON.stringify({ '22': v });
	const cmd = buildCli(`set --id ${deviceId} --key "${keyArg}" --dps '${dps}'`);
	return runCli(cmd);
}

async function setColorTemp(deviceId, localKey, value) {
	const keyArg = os.platform() === 'win32' ? escapeForWindowsCmd(localKey) : localKey.replace(/"/g, '\\"');
	const v = Math.max(0, Math.min(1000, value));
	const dps = JSON.stringify({ '23': v });
	const cmd = buildCli(`set --id ${deviceId} --key "${keyArg}" --dps '${dps}'`);
	return runCli(cmd);
}

async function setColor(deviceId, localKey, colourDataV2) {
	const keyArg = os.platform() === 'win32' ? escapeForWindowsCmd(localKey) : localKey.replace(/"/g, '\\"');
	const dps = JSON.stringify({ '21': 'colour', '24': colourDataV2 });
	const cmd = buildCli(`set --id ${deviceId} --key "${keyArg}" --dps '${dps}'`);
	return runCli(cmd);
}

module.exports = {
	getDeviceStatus,
	setPower,
	setBrightness,
	setColorTemp,
	setColor
};

