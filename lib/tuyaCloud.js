'use strict';

const crypto = require('crypto');
const axios = require('axios');
const logger = require('./logger');

const REGION_BASE_URLS = {
	us: 'https://openapi.tuyaus.com',
	eu: 'https://openapi.tuyaeu.com',
	cn: 'https://openapi.tuyacn.com',
	in: 'https://openapi.tuyain.com'
};

const accessId = (process.env.TUYA_ACCESS_ID || '').trim();
const accessSecret = (process.env.TUYA_ACCESS_SECRET || '').trim();
const region = (process.env.TUYA_REGION || 'us').toLowerCase().trim();
const baseURL = REGION_BASE_URLS[region];

if (!baseURL) {
	throw new Error(`Unsupported TUYA_REGION: ${region}`);
}

let cachedToken = null;
let cachedTokenExpireTs = 0; // epoch ms

function hmacSha256UppercaseHex(key, content) {
	return crypto
		.createHmac('sha256', key)
		.update(content, 'utf8')
		.digest('hex')
		.toUpperCase();
}

function sha256HexLower(input) {
	return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function buildHeaders({ accessToken, method, path, bodyString }) {
	const nowMs = Date.now().toString();
	const contentHash = sha256HexLower(bodyString || '');
	const stringToSign = [
		(method || 'GET').toUpperCase(),
		contentHash,
		'',
		path
	].join('\n');
	const base = accessId + (accessToken || '') + nowMs + stringToSign;
	const sign = hmacSha256UppercaseHex(accessSecret, base);
	const headers = {
		client_id: accessId,
		t: nowMs,
		sign_method: 'HMAC-SHA256',
		sign,
		// Optional hint headers some examples include
		mode: 'cors',
		'Content-Type': 'application/json',
		// 'sign_headers': '' // not including extra signed headers
	};
	if (accessToken) headers.access_token = accessToken;
	return headers;
}

async function getAccessToken() {
	const now = Date.now();
	// reuse with 60s buffer
	if (cachedToken && now < cachedTokenExpireTs - 60_000) {
		return cachedToken;
	}
	const pathOnly = `/v1.0/token?grant_type=1`;
	const url = `${baseURL}${pathOnly}`;
	const headers = buildHeaders({ accessToken: null, method: 'GET', path: pathOnly, bodyString: '' });
	const start = Date.now();
	try {
		const res = await axios.get(url, { headers, timeout: 5000 });
		const elapsed = Date.now() - start;
		if (!res.data || res.data.success === false) {
			throw new Error(`Token error: ${JSON.stringify(res.data)}`);
		}
		const data = res.data.result || res.data;
		cachedToken = data.access_token;
		const expireSec = data.expire_time || data.expire || 3600; // seconds
		cachedTokenExpireTs = now + expireSec * 1000;
		logger.info(`Tuya token acquired in ${elapsed}ms`);
		return cachedToken;
	} catch (err) {
		logger.error('Tuya token request failed', { error: err.message, response: err.response?.data });
		throw err;
	}
}

async function tuyaGet(pathOnly) {
	const token = await getAccessToken();
	const headers = buildHeaders({ accessToken: token, method: 'GET', path: pathOnly, bodyString: '' });
	const url = `${baseURL}${pathOnly}`;
	const start = Date.now();
	try {
		const res = await axios.get(url, { headers, timeout: 5000 });
		return { data: res.data, ms: Date.now() - start };
	} catch (err) {
		logger.error('Tuya GET failed', { path: pathOnly, error: err.message, response: err.response?.data });
		throw err;
	}
}

async function tuyaPost(pathOnly, body) {
	const token = await getAccessToken();
	const bodyString = JSON.stringify(body || {});
	const headers = buildHeaders({ accessToken: token, method: 'POST', path: pathOnly, bodyString });
	const url = `${baseURL}${pathOnly}`;
	const start = Date.now();
	try {
		const res = await axios.post(url, body || {}, { headers, timeout: 8000 }); // Increased timeout for rainbow calls
		return { data: res.data, ms: Date.now() - start };
	} catch (err) {
		logger.error('Tuya POST failed', { path: pathOnly, error: err.message, response: err.response?.data, body });
		throw err;
	}
}

function hexToTuyaColour(hex) {
	// Convert hex to HSV format (matching device format)
	const clean = hex.replace('#', '').toLowerCase();
	const r = parseInt(clean.slice(0, 2), 16) / 255;
	const g = parseInt(clean.slice(2, 4), 16) / 255;
	const b = parseInt(clean.slice(4, 6), 16) / 255;
	
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const delta = max - min;
	
	let h = 0;
	if (delta !== 0) {
		if (max === r) h = ((g - b) / delta) % 6;
		else if (max === g) h = (b - r) / delta + 2;
		else h = (r - g) / delta + 4;
	}
	h = Math.round(h * 60);
	if (h < 0) h += 360;
	
	const s = max === 0 ? 0 : Math.round((delta / max) * 1000);
	const v = Math.round(max * 1000);
	
	return JSON.stringify({ h, s, v });
}

function parseTuyaStatusArray(arr) {
	const map = {};
	for (const item of arr || []) {
		map[item.code] = item.value;
	}
	return map;
}

async function getDeviceStatus(deviceId) {
	const { data, ms } = await tuyaGet(`/v1.0/devices/${deviceId}/status`);
	if (data && data.success === false) {
		throw new Error(`Tuya status error: ${JSON.stringify(data)}`);
	}
	const statusArr = (data && data.result) || [];
	const statusMap = parseTuyaStatusArray(statusArr);
	return { ms, statusMap };
}

async function sendDeviceCommand(deviceId, commands) {
	const body = { commands };
	const { data, ms } = await tuyaPost(`/v1.0/devices/${deviceId}/commands`, body);
	if (data && data.success === false) {
		throw new Error(`Tuya command error: ${JSON.stringify(data)}`);
	}
	return { ms, data: data?.result ?? data };
}

async function setPower(deviceId, on) {
	return sendDeviceCommand(deviceId, [{ code: 'switch_led', value: !!on }]);
}

async function setBrightness(deviceId, value) {
	return sendDeviceCommand(deviceId, [
		{ code: 'work_mode', value: 'white' },
		{ code: 'bright_value_v2', value }
	]);
}

async function setColorTemp(deviceId, value) {
	// CCT (Color Temperature) only works for WHITE light
	// When changing CCT, we switch to white mode and set the temperature
	return sendDeviceCommand(deviceId, [
		{ code: 'work_mode', value: 'white' },
		{ code: 'temp_value_v2', value }
	]);
}

async function setColor(deviceId, hex) {
	const colour = hexToTuyaColour(hex);
	return sendDeviceCommand(deviceId, [
		{ code: 'work_mode', value: 'colour' },
		{ code: 'colour_data_v2', value: colour }
	]);
}

async function setWorkMode(deviceId, workMode) {
	return sendDeviceCommand(deviceId, [
		{ code: 'work_mode', value: workMode }
	]);
}

module.exports = {
	getAccessToken,
	getDeviceStatus,
	setPower,
	setBrightness,
	setColorTemp,
	setColor,
	setWorkMode,
	sendDeviceCommand,
	hexToTuyaColour
};

