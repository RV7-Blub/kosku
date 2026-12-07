#!/bin/sh
# Entrypoint container aplikasi Belanti Putri.
# 1. (sebagai root) siapkan folder data unggahan, lalu turun hak ke pengguna "nextjs".
# 2. Jalankan migrasi database (aman diulang: hanya migrasi yang belum diterapkan yang dijalankan).
# 3. Jalankan server Next.js.
set -eu

if [ "$(id -u)" = "0" ]; then
  mkdir -p "${UPLOAD_DIR:-/app/data/uploads}"
  chown -R nextjs:nodejs /app/data
  exec su-exec nextjs:nodejs "$0" "$@"
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo "[belanti] DATABASE_URL belum diatur. Periksa file .env." >&2
  exit 1
fi

if [ "${SKIP_MIGRATIONS:-false}" != "true" ]; then
  echo "[belanti] Menerapkan migrasi database..."
  n=0
  until (cd /app/migrate && ./node_modules/.bin/prisma migrate deploy); do
    n=$((n + 1))
    if [ "$n" -ge 10 ]; then
      echo "[belanti] Migrasi gagal 10 kali. Container berhenti agar data tidak rusak." >&2
      exit 1
    fi
    echo "[belanti] Database belum siap, mencoba lagi dalam 5 detik ($n/10)..."
    sleep 5
  done
fi

echo "[belanti] Menjalankan aplikasi di port ${PORT:-3000}"
exec "$@"
