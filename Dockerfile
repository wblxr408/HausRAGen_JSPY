FROM node:20-alpine

WORKDIR /app

# 安装依赖（利用缓存）
COPY package*.json ./
RUN npm ci --only=production

# 复制应用代码
COPY . .

# 创建上传目录
RUN mkdir -p uploads/floor-plans

# Railway/Render 使用 PORT 环境变量
ENV PORT=${PORT:-3003}
ENV NODE_ENV=production

EXPOSE $PORT

CMD ["node", "server.js"]
