# 使用明确的镜像站地址，避免依赖 NAS 全局镜像加速配置。
FROM m.daocloud.io/docker.io/library/node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM m.daocloud.io/docker.io/library/node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=80
ENV HOST=0.0.0.0
ENV TRIPNOTE_DB_PATH=/app/data/tripnote.db
COPY package.json ./
COPY server ./server
COPY --from=build /app/dist ./dist
VOLUME ["/app/data"]
EXPOSE 80
CMD ["node", "--no-warnings", "server/index.mjs", "--serve-static"]
