module.exports = {
  apps: [
    // ─── Python ML Service (HausRAGen) ───────────────────────────────────────
    {
      name: 'hausragen-ml',
      script: 'C:\\Users\\wblxr\\anaconda3\\envs\\used_pytorch\\python.exe',
      args: 'app.py',
      cwd: './HausRAGen',

      // 环境变量
      env: {
        PYTHONUNBUFFERED: '1',
        ML_SERVICE_PORT: 5001,
      },

      // 自动重启
      autorestart: true,
      watch: false,
      max_memory_restart: '2G',

      // 日志
      error_file: './logs/ml-error.log',
      out_file: './logs/ml-output.log',
      log_file: './logs/ml-combined.log',
      time: true,

      // 重启策略
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 4000,

      // 进程管理：ML 服务要加载模型，比普通服务启动慢，给它足够时间退出
      kill_timeout: 20000,
      wait_before_ready: false,

      // 日志格式
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },

    // ─── Node.js API Server ─────────────────────────────────────────────────
    {
      name: 'hausragen-backend',
      script: './server.js',

      instances: 1,
      exec_mode: 'fork',

      // 环境变量
      env: {
        NODE_ENV: 'production',
        PORT: 3003,
        ML_SERVICE_URL: 'http://localhost:5001',
      },

      // 自动重启
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',

      // 日志
      error_file: './logs/error.log',
      out_file: './logs/output.log',
      log_file: './logs/combined.log',
      time: true,

      // 重启策略
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 4000,

      // 忽略监听
      ignore_watch: [
        'node_modules',
        'logs',
        'uploads',
        '.git'
      ],

      // 进程管理
      kill_timeout: 5000,

      // 日志格式
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    }
  ]
};
