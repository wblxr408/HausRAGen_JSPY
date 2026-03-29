#!/bin/bash

echo "========================================="
echo "🛑 停止 HomeGenii 后端服务"
echo "========================================="

# 检查 PM2 是否安装
if ! command -v pm2 &> /dev/null; then
    echo "❌ 错误: 未检测到 PM2"
    exit 1
fi

# 停止服务
echo "停止服务..."
pm2 stop homegenii-backend

if [ $? -eq 0 ]; then
    echo "✅ 服务已停止"
    pm2 status
else
    echo "⚠️  服务可能未运行"
fi

echo "========================================="
