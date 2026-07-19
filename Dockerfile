# Kikitori — セルフホスト用 Dockerfile
# better-sqlite3 はネイティブモジュールのため、ビルドステージで
# python3 / make / g++ を用意してから npm install する。

FROM node:20-slim AS builder
WORKDIR /app

# better-sqlite3 のビルドに必要なツールチェイン
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- ランタイムステージ ----
FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

# better-sqlite3 のネイティブバイナリを含む node_modules をそのまま流用する
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.mjs ./next.config.mjs

# SQLite DBファイルの永続化先(必要に応じてボリュームをマウントする)
RUN mkdir -p /app/data
VOLUME ["/app/data"]

ENV DATA_DIR=/app/data
ENV PORT=3000
EXPOSE 3000

CMD ["npm", "start"]
