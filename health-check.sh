#!/bin/bash

# 健康检查脚本
# 用于定期检查服务状态，如果失败则自动重启

LOG_FILE="./logs/health-check.log"
HEALTH_URL="http://localhost:3003/health"
MAX_RETRIES=3

# 创建日志目录
mkdir -p ./logs

# 记录日志函数
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

# 健康检查函数
check_health() {
    local retry=0
    
    while [ $retry -lt $MAX_RETRIES ]; do
        response=$(curl -s -o /dev/null -w "%{http_code}" --connect-timeout 5 --max-time 10 "$HEALTH_URL")
        
        if [ "$response" = "200" ]; then
            return 0
        fi
        
        retry=$((retry + 1))
        if [ $retry -lt $MAX_RETRIES ]; then
            log "⚠️  健康检查失败 (尝试 $retry/$MAX_RETRIES)，1秒后重试..."
            sleep 1
        fi
    done
    
    return 1
}

# 主逻辑
log "🔍 开始健康检查..."

if check_health; then
    log "✅ 服务运行正常"
    
    # 获取详细信息
    uptime=$(curl -s "$HEALTH_URL" | grep -o '"uptime":[0-9]*' | grep -o '[0-9]*')
    if [ -n "$uptime" ]; then
        hours=$((uptime / 3600))
        log "📊 运行时间: ${hours} 小时"
    fi
    
    exit 0
else
    log "❌ 服务健康检查失败，尝试重启..."
    
    # 检查 PM2 进程状态
    pm2_status=$(pm2 jlist 2>/dev/null | grep -c "homegenii-backend")
    
    if [ "$pm2_status" -gt 0 ]; then
        log "🔄 使用 PM2 重启服务..."
        pm2 restart homegenii-backend
        
        # 等待服务启动
        sleep 5
        
        # 再次检查
        if check_health; then
            log "✅ 服务重启成功"
            exit 0
        else
            log "❌ 服务重启后仍然失败，请手动检查"
            exit 1
        fi
    else
        log "❌ PM2 进程不存在，尝试启动服务..."
        ./start.sh
        
        # 等待服务启动
        sleep 5
        
        if check_health; then
            log "✅ 服务启动成功"
            exit 0
        else
            log "❌ 服务启动失败，请手动检查"
            exit 1
        fi
    fi
fi
