'use strict';

require('dotenv').config({ path: './config.env' });
const cloud = require('../lib/tuyaCloud');
const crypto = require('crypto');
const REGION_BASE_URLS = {
	us: 'https://openapi.tuyaus.com',
	eu: 'https://openapi.tuyaeu.com',
	cn: 'https://openapi.tuyacn.com',
	in: 'https://openapi.tuyain.com'
};

(async () => {
	try {
		const region = (process.env.TUYA_REGION || 'us').toLowerCase();
		const baseURL = REGION_BASE_URLS[region];
		const accessId = (process.env.TUYA_ACCESS_ID || '').trim();
		const accessSecret = (process.env.TUYA_ACCESS_SECRET || '').trim();
		const signVersion = (process.env.TUYA_SIGN_VERSION || '1').trim();
		const t = Date.now().toString();
		const sign = crypto.createHmac('sha256', accessSecret).update(accessId + t, 'utf8').digest('hex').toUpperCase();
		console.log(JSON.stringify({
			region,
			baseURL,
			signVersion,
			headers: { client_id: accessId, t, sign_method: 'HMAC-SHA256', sign },
			stringToSign: accessId + t
		}, null, 2));
		const token = await cloud.getAccessToken();
		console.log(JSON.stringify({ ok: true, token: String(token).slice(0, 8) + '...', region }, null, 2));
	} catch (e) {
		const data = e.response?.data;
		console.error(JSON.stringify({ ok: false, error: e.message, data }, null, 2));
		process.exit(1);
	}
})();


