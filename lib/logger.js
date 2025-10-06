'use strict';

const fs = require('fs');
const path = require('path');
const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');

const LOG_DIR = process.env.LOG_DIR || './logs';

// Ensure log directory exists
if (!fs.existsSync(LOG_DIR)) {
	fs.mkdirSync(LOG_DIR, { recursive: true });
}

const logFormat = winston.format.printf((info) => {
	const { level, message, timestamp, ...meta } = info;
	const base = `${timestamp} [${level}] ${message}`;
	const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
	return base + metaStr;
});

const logger = winston.createLogger({
	level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
	format: winston.format.combine(
		winston.format.timestamp(),
		winston.format.errors({ stack: true }),
		winston.format.splat(),
		logFormat
	),
	transports: [
		new winston.transports.Console({
			format: winston.format.combine(
				winston.format.colorize(),
				winston.format.timestamp(),
				logFormat
			)
		}),
		new DailyRotateFile({
			dirname: LOG_DIR,
			filename: 'app-%DATE%.log',
			datePattern: 'YYYY-MM-DD',
			zippedArchive: true,
			maxSize: '10m',
			maxFiles: '14d'
		})
	]
});

module.exports = logger;

