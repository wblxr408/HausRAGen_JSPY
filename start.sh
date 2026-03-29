#!/bin/bash

echo "========================================="
echo "🚀 启动 HomeGenii 后端服务"
echo "========================================="

# 检查 Node.js 是否安装
if ! command -v node &> /dev/null; then
    echo "❌ 错误: 未检测到 Node.js，请先安装 Node.js"
    exit 1
fi

echo "✅ Node.js 版本: $(node -v)"

# 检查 PM2 是否安装
if ! command -v pm2 &> /dev/null; then
    echo "⚠️  未检测到 PM2，正在安装..."
    npm install -g pm2
    if [ $? -ne 0 ]; then
        echo "❌ PM2 安装失败"
        exit 1
    fi
    echo "✅ PM2 安装成功"
else
    echo "✅ PM2 版本: $(pm2 -v)"
fi

# 创建必要的目录
echo "📁 创建必要的目录..."
mkdir -p logs
mkdir -p uploads/floor-plans

# 检查 .env 文件
if [ ! -f .env ]; then
    echo "⚠️  警告: 未找到 .env 文件"
    echo "请创建 .env 文件并配置以下内容:"
    echo "POLO_API_KEY=your_api_key_here"
    echo "POLO_API_URL=https://work.poloapi.com/v1/messages"
    echo "POLO_MODEL=claude-sonnet-4-20250514"
    echo "PORT=3003"
    exit 1
fi

echo "✅ 环境配置文件已找到"

# 检查依赖
if [ ! -d "node_modules" ]; then
    echo "📦 安装依赖包..."
    npm install
    if [ $? -ne 0 ]; then
        echo "❌ 依赖安装失败"
        exit 1
    fi
fi

echo "✅ 依赖包已就绪"

# 停止旧进程
echo "🛑 停止旧进程..."
pm2 delete homegenii-backend 2>/dev/null || true

# 启动服务
echo "🚀 启动服务..."
pm2 start ecosystem.config.js

if [ $? -eq 0 ]; then
    echo ""
    echo "========================================="
    echo "✅ 服务启动成功!"
    echo "========================================="
    echo ""
    pm2 status
    echo ""
    echo "📋 常用命令:"
    echo "  pm2 status              - 查看服务状态"
    echo "  pm2 logs                - 查看日志"
    echo "  pm2 logs --lines 100    - 查看最近100行日志"
    echo "  pm2 restart all         - 重启服务"
    echo "  pm2 stop all            - 停止服务"
    echo "  pm2 delete all          - 删除服务"
    echo "  pm2 monit               - 实时监控"
    echo ""
    echo "🌐 服务地址: http://localhost:3003"
    echo "💚 健康检查: http://localhost:3003/health"
    echo ""
    
    # 设置开机自启动
    echo "⚙️  配置开机自启动..."
    pm2 startup
    pm2 save
    
    echo "========================================="
else
    echo "❌ 服务启动失败"
    exit 1
fi
