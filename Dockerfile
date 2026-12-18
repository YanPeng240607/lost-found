# Render 部署镜像：前端打包后由后端同一个 Node 进程托管，SQLite 使用 Node 内置 node:sqlite。
FROM node:24-slim

ENV NODE_ENV=production
WORKDIR /app

# 前端：安装依赖（含构建所需的 devDependencies）并构建同源 API 版本
COPY frontend/package.json frontend/package-lock.json ./frontend/
RUN npm --prefix frontend ci --no-audit --no-fund
COPY shared ./shared
COPY frontend ./frontend
RUN npm --prefix frontend run build:api && rm -rf frontend/node_modules

# 后端：只安装生产依赖（sharp 自带预编译的 libvips，Debian slim 无需额外系统库）
COPY backend/package.json backend/package-lock.json ./backend/
RUN npm --prefix backend ci --omit=dev --no-audit --no-fund
COPY backend ./backend
COPY database ./database
COPY start-render.cjs ./

ENV HOST=0.0.0.0
ENV PORT=10000
EXPOSE 10000

CMD ["node", "start-render.cjs"]
