#!/bin/bash

echo "========================================="
echo "🔄 重启 HausRAGen 后端服务"
echo "========================================="

# 检查 PM2 是否安装
if ! command -v pm2 &> /dev/null; then
    echo "❌ 错误: 未检测到 PM2"
    exit 1
fi

# 重启服务
echo "重启服务..."
pm2 restart homegenii-backend

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ 服务已重启"
    pm2 status
    echo ""
    echo "📋 查看日志: pm2 logs"
    echo "========================================="
else
    echo "❌ 重启失败，尝试重新启动..."
    ./start.sh
fi
