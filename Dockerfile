# ==============================================================================
# RecruitAI 招聘自动化工作台 — 魔搭创空间 (ModelScope Studio) Docker 多阶段构建
# 满足魔搭创空间规范：容器内固定监听 0.0.0.0:7860，且服务端零运行时依赖
# ==============================================================================

# 阶段 1：前端打包构建（使用国内 npmmirror 镜像加速安装）
FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm config set registry https://registry.npmmirror.com && \
    npm install --no-audit --no-fund

COPY . .
RUN npm run build

# 阶段 2：极简生产运行环境（仅保留编译产物与零依赖 Node 网关）
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=7860

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/server.mjs ./server.mjs
COPY --from=builder /app/api ./api
COPY --from=builder /app/dist ./dist

# 魔搭创空间强制要求暴露并监听 7860 端口
EXPOSE 7860

CMD ["node", "server.mjs"]
