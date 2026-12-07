#!/bin/sh
# Uji-pulih sebuah backup ke database SEMENTARA, lalu tampilkan ringkasan isinya.
# Database aplikasi tidak disentuh. Database sementara dihapus lagi setelah selesai.
#
#   docker exec belanti-putri-backup sh /scripts/verify-backup.sh              (backup terbaru)
#   docker exec belanti-putri-backup sh /scripts/verify-backup.sh /backups/daily/NAMA.dump
set -eu

FILE="${1:-$(ls -1t /backups/daily/*.dump /backups/manual/*.dump 2>/dev/null | head -n 1)}"
if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "File backup tidak ditemukan: ${FILE:-(belum ada backup)}"
  exit 1
fi

echo "== Memeriksa: $FILE"
SUM="${FILE%.dump}.sha256"
if [ -f "$SUM" ]; then
  (cd "$(dirname "$FILE")" && grep " $(basename "$FILE")\$" "$(basename "$SUM")" | sha256sum -c -) \
    || { echo "CHECKSUM TIDAK COCOK — file backup rusak!"; exit 1; }
fi

DB="belanti_verify_$(date +%s)"
cleanup() { dropdb --if-exists "$DB" > /dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM

createdb "$DB"
echo "== Memulihkan ke database sementara \"$DB\" ..."
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$DB" "$FILE"

echo "== Isi backup:"
psql --dbname="$DB" -v ON_ERROR_STOP=1 -P footer=off -c "
SELECT 'Kamar' AS data, count(*)::text AS jumlah FROM \"Room\"
UNION ALL SELECT 'Penghuni', count(*)::text FROM \"Tenant\"
UNION ALL SELECT 'Tagihan', count(*)::text FROM \"Invoice\"
UNION ALL SELECT 'Transaksi pembayaran', count(*)::text FROM \"Payment\"
UNION ALL SELECT 'Total uang diterima (Rp)', COALESCE(sum(amount), 0)::text FROM \"Payment\"
UNION ALL SELECT 'Pengeluaran (aktif)', count(*)::text FROM \"Expense\" WHERE \"deletedAt\" IS NULL
UNION ALL SELECT 'Riwayat aktivitas', count(*)::text FROM \"ActivityLog\"
UNION ALL SELECT 'Pengguna', count(*)::text FROM \"User\"
UNION ALL SELECT 'Pembayaran terakhir', COALESCE(max(\"paidAt\")::text, '-') FROM \"Payment\"
UNION ALL SELECT 'Migrasi tercatat', count(*)::text FROM _prisma_migrations WHERE finished_at IS NOT NULL;"

echo "== BACKUP VALID: bisa dipulihkan dengan lengkap."
