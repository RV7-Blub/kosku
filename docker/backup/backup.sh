#!/bin/sh
# Membuat SATU backup lengkap: database (pg_dump format custom) + berkas unggahan.
# Backup diverifikasi dulu sebelum dianggap berhasil.
#
#   Otomatis : dipanggil backup-loop.sh setiap hari.
#   Manual   : docker exec belanti-putri-backup sh /scripts/backup.sh manual
#
# Argumen 1 = label. "harian" → /backups/daily (ikut aturan retensi).
# Label lain (manual, sebelum-pulih, ...) → /backups/manual (TIDAK dihapus otomatis).
set -eu

LABEL="${1:-harian}"
ROOT=/backups
STAMP=$(date +%Y-%m-%d_%H%M%S)
if [ "$LABEL" = "harian" ]; then DEST="$ROOT/daily"; else DEST="$ROOT/manual"; fi
BASE="belanti-putri_${LABEL}_${STAMP}"
TMP_DUMP="$DEST/.${BASE}.dump.tmp"
TMP_TAR="$DEST/.${BASE}.uploads.tmp"
mkdir -p "$DEST" "$ROOT/status"

log() { echo "[backup $(date '+%F %T')] $*"; }
fail() {
  log "GAGAL: $*"
  echo "$(date '+%F %T') $LABEL: $*" > "$ROOT/status/last_error"
  rm -f "$TMP_DUMP" "$TMP_DUMP.list" "$TMP_TAR"
  exit 1
}

# ---------- 1. Database ----------
log "Membuat backup database \"$PGDATABASE\" ..."
pg_dump --format=custom --compress=6 --no-owner --no-privileges --file="$TMP_DUMP" \
  || fail "pg_dump gagal (database tidak bisa dihubungi?)"

# Verifikasi: arsip bisa dibaca dan berisi data tabel-tabel penting.
pg_restore --list "$TMP_DUMP" > "$TMP_DUMP.list" || fail "arsip backup tidak bisa dibaca"
for t in Room Tenant Invoice Payment Expense ActivityLog _prisma_migrations; do
  grep -Eq "TABLE DATA public \"?$t\"? " "$TMP_DUMP.list" || fail "data tabel $t tidak ada di arsip"
done
rm -f "$TMP_DUMP.list"
mv "$TMP_DUMP" "$DEST/$BASE.dump"
FILES="$BASE.dump"

# ---------- 2. Berkas unggahan (foto struk, logo) ----------
if [ -d /uploads ] && [ -n "$(ls -A /uploads 2>/dev/null)" ]; then
  tar -czf "$TMP_TAR" -C /uploads . || fail "gagal mengarsipkan berkas unggahan"
  tar -tzf "$TMP_TAR" > /dev/null || fail "arsip berkas unggahan rusak"
  mv "$TMP_TAR" "$DEST/$BASE.uploads.tar.gz"
  FILES="$FILES $BASE.uploads.tar.gz"
fi

# ---------- 3. Checksum (untuk mendeteksi file rusak saat disalin) ----------
# shellcheck disable=SC2086
(cd "$DEST" && sha256sum $FILES > "$BASE.sha256")
SIZE=$(du -h "$DEST/$BASE.dump" | cut -f1)
log "Berhasil: $DEST/$BASE.dump ($SIZE)"

# ---------- 4. Salinan bulanan (tanggal 1) ----------
if [ "$LABEL" = "harian" ] && [ "$(date +%d)" = "01" ]; then
  mkdir -p "$ROOT/monthly"
  for f in $FILES "$BASE.sha256"; do cp "$DEST/$f" "$ROOT/monthly/$f"; done
  log "Disalin juga sebagai backup bulanan."
fi

# ---------- 5. Retensi (hanya backup harian & bulanan) ----------
if [ "$LABEL" = "harian" ]; then
  find "$ROOT/daily" -maxdepth 1 -type f -name 'belanti-putri_*' -mtime +"${RETENTION_DAYS:-30}" -print -delete \
    | sed 's/^/[backup] dihapus (lebih dari retensi): /'
  if [ -d "$ROOT/monthly" ]; then
    find "$ROOT/monthly" -maxdepth 1 -type f -name 'belanti-putri_*' -mtime +"$(( ${MONTHLY_RETENTION:-12} * 31 ))" -print -delete \
      | sed 's/^/[backup] dihapus (bulanan kedaluwarsa): /'
  fi
fi

# ---------- 6. Salinan ke disk lain (off-site) ----------
rm -f "$ROOT/status/offsite_error"
if [ "${OFFSITE_ENABLED:-false}" = "true" ]; then
  if [ -f /offsite/.belanti-offsite ]; then
    mkdir -p /offsite/backups
    ok=1
    for f in $FILES "$BASE.sha256"; do cp "$DEST/$f" "/offsite/backups/$f.tmp" && mv "/offsite/backups/$f.tmp" "/offsite/backups/$f" || ok=0; done
    if [ "$ok" = 1 ] && (cd /offsite/backups && sha256sum -c "$BASE.sha256" > /dev/null); then
      log "Salinan off-site OK: /offsite/backups/$BASE.dump"
      find /offsite/backups -maxdepth 1 -type f -name 'belanti-putri_harian_*' -mtime +"${RETENTION_DAYS:-30}" -delete
    else
      log "PERINGATAN: salinan off-site gagal/rusak."
      echo "$(date '+%F %T') salinan off-site gagal" > "$ROOT/status/offsite_error"
    fi
  else
    # Penanda tidak ada → disk cadangan kemungkinan tidak tercolok/terpasang.
    log "PERINGATAN: disk off-site tidak terpasang (file /offsite/.belanti-offsite tidak ditemukan)."
    echo "$(date '+%F %T') disk off-site tidak terpasang" > "$ROOT/status/offsite_error"
  fi
fi

echo "$(date '+%F %T') $DEST/$BASE.dump ($SIZE)" > "$ROOT/status/last_success"
rm -f "$ROOT/status/last_error"
