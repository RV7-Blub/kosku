# syntax=docker/dockerfile:1
# Image produksi Belanti Putri (Next.js standalone + alat migrasi Prisma).
# Dibangun di server:  docker compose build

ARG NODE_IMAGE=node:24-alpine

# ---------- 1. Dependensi (termasuk dev, untuk build) ----------
FROM ${NODE_IMAGE} AS deps
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci --no-audit --no-fund

# ---------- 2. Build aplikasi ----------
FROM ${NODE_IMAGE} AS builder
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# DATABASE_URL palsu hanya agar build tidak protes; build tidak terhubung ke database.
ENV NEXT_TELEMETRY_DISABLED=1 \
    DATABASE_URL=postgresql://build:build@127.0.0.1:1/build
RUN npx prisma generate && npm run build

# ---------- 3. Alat kecil: prisma CLI (migrasi) + reset kata sandi ----------
FROM ${NODE_IMAGE} AS tools
RUN apk add --no-cache openssl
WORKDIR /migrate
COPY docker/tools/package.json ./package.json
RUN npm install --no-audit --no-fund --omit=dev && npm cache clean --force

# ---------- 4. Image akhir ----------
FROM ${NODE_IMAGE} AS runner
# postgresql16-client: pg_dump untuk tombol "Unduh cadangan" di Pengaturan.
# su-exec: turun hak dari root ke pengguna aplikasi setelah menyiapkan folder data.
RUN apk add --no-cache openssl tzdata su-exec postgresql16-client \
 && addgroup -S -g 1001 nodejs \
 && adduser -S -u 1001 -G nodejs -h /home/nextjs nextjs
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    TZ=Asia/Jakarta \
    UPLOAD_DIR=/app/data/uploads

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=tools --chown=nextjs:nodejs /migrate /app/migrate
COPY --chown=nextjs:nodejs prisma /app/migrate/prisma
COPY --chown=nextjs:nodejs prisma.config.ts scripts/reset-password.mjs /app/migrate/
COPY docker/entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh \
 && chmod +x /usr/local/bin/docker-entrypoint.sh \
 && mkdir -p /app/data/uploads && chown -R nextjs:nodejs /app/data

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server.js"]
