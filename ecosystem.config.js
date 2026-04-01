/**
 * PM2 Ecosystem Config — FuelETH
 *
 * Start all processes:   pm2 start ecosystem.config.js
 * Save process list:     pm2 save
 * Auto-start on reboot:  pm2 startup  (follow the printed command)
 * Logs:                  pm2 logs
 * Status:                pm2 status
 */

module.exports = {
  apps: [
    {
      name: "fueleth-bot",
      script: "bot.js",
      cwd: __dirname,

      // Restart if it crashes; give up after 10 restarts in 60 s (likely a bad config)
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: "60s",

      // Kill timeout: give Telegraf time to finish in-flight updates
      kill_timeout: 8000,

      // Log files
      out_file: "logs/bot-out.log",
      error_file: "logs/bot-err.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss",
      merge_logs: false,

      // Rotate logs when they exceed 10 MB (requires pm2-logrotate module)
      max_size: "10M",

      // Node env
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
