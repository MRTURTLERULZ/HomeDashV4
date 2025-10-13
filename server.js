'use strict';

require('dotenv').config({ path: './config.env' });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const logger = require('./lib/logger');
const deviceManager = require('./lib/deviceManager');
const MACPresenceChecker = require('./lib/macScanner');

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';

const macChecker = new MACPresenceChecker();

const app = express();

app.use(helmet({
	contentSecurityPolicy: {
		directives: {
			defaultSrc: ["'self'"],
			styleSrc: ["'self'", "'unsafe-inline'"],
			scriptSrc: ["'self'"],
			imgSrc: ["'self'", "data:", "https:"],
		},
	},
	crossOriginOpenerPolicy: false,
	originAgentCluster: false,
	// Disable HTTPS enforcement for local development
	forceHTTPS: false,
	hsts: false
}));
app.use(cors({
	origin: true, // Allow all origins for local development
	credentials: true,
	methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
	allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Force HTTP-only middleware
app.use((req, res, next) => {
	// Remove any HTTPS-related headers
	res.removeHeader('Strict-Transport-Security');
	res.removeHeader('Content-Security-Policy');
	
	// Add headers to prevent HTTPS enforcement
	res.setHeader('X-Content-Type-Options', 'nosniff');
	res.setHeader('X-Frame-Options', 'SAMEORIGIN');
	
	// Log the request for debugging
	logger.debug(`${req.method} ${req.url} - Protocol: ${req.protocol}`);
	
	next();
});

// Static frontend with explicit HTTP headers
app.use(express.static(path.join(__dirname, 'public'), {
	setHeaders: (res, path) => {
		// Force HTTP-only headers
		res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
		res.setHeader('Pragma', 'no-cache');
		res.setHeader('Expires', '0');
		// Prevent any HTTPS redirects
		res.setHeader('Strict-Transport-Security', '');
	}
}));

// Simple request logging
app.use((req, res, next) => {
	const start = Date.now();
	res.on('finish', () => {
		const ms = Date.now() - start;
		logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`);
	});
	next();
});

// Health check
app.get('/healthz', (req, res) => {
	res.json({ ok: true, time: Date.now() });
});

// Debug endpoint to check protocol
app.get('/debug', (req, res) => {
	res.json({
		protocol: req.protocol,
		secure: req.secure,
		headers: req.headers,
		url: req.url,
		method: req.method
	});
});

// API routes
app.get('/api/devices', (req, res, next) => {
	try {
		res.json({ devices: deviceManager.getDevices() });
	} catch (e) { next(e); }
});

app.get('/api/devices/:id/status', async (req, res, next) => {
	try {
		const id = req.params.id;
		const result = await deviceManager.refreshDeviceStatus(id);
		res.json({ id, source: result.source, ms: result.ms, status: result.status });
	} catch (e) { next(e); }
});

app.get('/api/devices/refresh', async (req, res, next) => {
	try {
		const devices = deviceManager.getDevices();
		const refreshedDevices = [];
		for (const d of devices) {
			const { status, source, ms } = await deviceManager.refreshDeviceStatus(d.id);
			refreshedDevices.push({ ...d, status, source, ms });
		}
		res.json({ devices: refreshedDevices });
	} catch (e) { next(e); }
});

app.post('/api/devices/:id/power', async (req, res, next) => {
	try {
		const id = req.params.id; const { power } = req.body;
		const result = await deviceManager.sendDeviceCommand(id, 'power', !!power);
		res.json({ id, ...result });
	} catch (e) { next(e); }
});

app.post('/api/devices/:id/brightness', async (req, res, next) => {
	try {
		const id = req.params.id; const { value } = req.body;
		const v = Math.max(0, Math.min(1000, Number(value)));
		const result = await deviceManager.sendDeviceCommand(id, 'brightness', v);
		res.json({ id, ...result });
	} catch (e) { next(e); }
});

app.post('/api/devices/:id/mode', async (req, res, next) => {
	try {
		const id = req.params.id; const { workMode } = req.body;
		const result = await deviceManager.sendDeviceCommand(id, 'mode', workMode);
		res.json({ id, ...result });
	} catch (e) { next(e); }
});

app.post('/api/devices/:id/color', async (req, res, next) => {
	try {
		const id = req.params.id; const { hex } = req.body;
		const clean = String(hex || '#ffffff');
		const result = await deviceManager.sendDeviceCommand(id, 'color', clean);
		res.json({ id, ...result });
	} catch (e) { next(e); }
});

app.post('/api/devices/:id/command', async (req, res, next) => {
	try {
		const id = req.params.id; const { commands } = req.body;
		const result = await deviceManager.sendDeviceCommand(id, 'commands', commands);
		res.json({ id, ...result });
	} catch (e) { next(e); }
});

// MAC presence checking endpoint
app.get('/api/presence/check', async (req, res, next) => {
	try {
		const result = await macChecker.checkPresence();
		res.json(result);
	} catch (e) { next(e); }
});

// Real-time MAC presence checking with live updates
app.get('/api/presence/scan-live', async (req, res, next) => {
	try {
		// Set up Server-Sent Events
		res.writeHead(200, {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache',
			'Connection': 'keep-alive',
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Headers': 'Cache-Control'
		});

		// Send initial status
		res.write(`data: ${JSON.stringify({ type: 'start', message: 'Starting live scan...' })}\n\n`);

		// Run live scanning
		const result = await macChecker.checkPresenceLive((update) => {
			res.write(`data: ${JSON.stringify(update)}\n\n`);
		});

		// Send final result
		res.write(`data: ${JSON.stringify({ type: 'complete', result })}\n\n`);
		res.end();

	} catch (e) { 
		res.write(`data: ${JSON.stringify({ type: 'error', error: e.message })}\n\n`);
		res.end();
	}
});

// Error handler
app.use((err, req, res, next) => {
	logger.error('Request error', { error: err.message, stack: err.stack });
	res.status(500).json({ error: err.message });
});

function startServer() {
	const server = app.listen(PORT, HOST, () => {
		logger.info(`Server listening on http://${HOST}:${PORT}`);
		
		// Display network access information
		const os = require('os');
		const networkInterfaces = os.networkInterfaces();
		
		logger.info('Network Access URLs:');
		logger.info(`  Local:    http://localhost:${PORT}`);
		logger.info(`  Local:    http://127.0.0.1:${PORT}`);
		
		// Find and display local network IPs
		Object.keys(networkInterfaces).forEach(interfaceName => {
			const interfaces = networkInterfaces[interfaceName];
			interfaces.forEach(netInterface => {
				if (netInterface.family === 'IPv4' && !netInterface.internal) {
					logger.info(`  Network:  http://${netInterface.address}:${PORT}`);
				}
			});
		});
		
		logger.info('');
		logger.info('To access from other devices:');
		logger.info('1. Ensure devices are on the same WiFi network');
		logger.info('2. Use the Network URL above (not localhost)');
		logger.info('3. Make sure firewall allows connections on port ' + PORT);
	});
	server.on('error', (err) => {
		if (err.code === 'EADDRINUSE') {
			logger.error(`Port ${PORT} in use. Ensure only one server instance.`);
		} else {
			logger.error('Server error', { error: err.message });
		}
		process.exit(1);
	});
}

startServer();


