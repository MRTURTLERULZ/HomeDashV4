module.exports = {
	apps: [
		{
			name: 'smart-home-dashboard',
			script: 'server.js',
			env: {
				NODE_ENV: 'production'
			},
			error_file: 'logs/pm2-error.log',
			out_file: 'logs/pm2-out.log',
			merge_logs: true,
			exec_mode: 'fork',
			restart_delay: 2000
		}
	]
};


