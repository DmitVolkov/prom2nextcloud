# Этап 1: Сборка
FROM node:18-alpine AS builder

WORKDIR /app

# Копируем только package.json (этот слой будет кэшироваться)
COPY package*.json ./

# Устанавливаем зависимости (этот слой будет кэшироваться пока не изменится package.json)
RUN npm ci --only=production && \
    npm cache clean --force

# Копируем исходники
COPY . .

# Собираем проект
RUN npm run build

# Этап 2: Финальный образ
FROM node:18-alpine

RUN apk add --no-cache ca-certificates && \
    addgroup -g 1001 -S appgroup && \
    adduser -u 1001 -S appuser -G appgroup

WORKDIR /app

# Копируем только бандл
COPY --from=builder --chown=appuser:appgroup /app/dist/bundle.mjs ./bundle.mjs

USER appuser

EXPOSE 4040
ENV PORT=4040 HOST=0.0.0.0 NODE_ENV=production

CMD ["node", "bundle.mjs"]
