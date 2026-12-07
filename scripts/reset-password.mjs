#!/usr/bin/env node
/**
 * Reset kata sandi pengguna dari terminal server (untuk lupa kata sandi).
 *
 *   Di Docker : docker exec -it belanti-putri-app node /app/migrate/reset-password.mjs <username>
 *   Lokal     : npm run reset-password -- <username>
 *   Daftar    : ... reset-password.mjs --list
 *
 * Kata sandi baru diketik tersembunyi (tidak tampil di layar, tidak tersimpan di riwayat shell).
 * Semua sesi login pengguna itu dihapus dan kejadian ini dicatat di Riwayat Aktivitas.
 * Akun yang nonaktif ikut diaktifkan kembali.
 */
import readline from "node:readline";
import pg from "pg";
import bcrypt from "bcryptjs";

try {
  await import("dotenv/config"); // opsional: membaca .env saat dijalankan lokal
} catch {
  /* dotenv tidak wajib */
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL belum diatur.");
  process.exit(1);
}

function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    const write = rl._writeToOutput?.bind(rl);
    rl._writeToOutput = (s) => {
      if (!muted) write?.(s);
      else if (s.includes("\n")) write?.("\n");
    };
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
    muted = true;
  });
}

const client = new pg.Client({ connectionString: url });
await client.connect();

try {
  const arg = process.argv[2];
  if (!arg || arg === "--help" || arg === "-h") {
    console.log("Pemakaian: reset-password.mjs <username>   |   reset-password.mjs --list");
    process.exit(arg ? 0 : 1);
  }

  if (arg === "--list") {
    const { rows } = await client.query(
      `SELECT username, name, role, "isActive" FROM "User" ORDER BY id`,
    );
    if (rows.length === 0) console.log("Belum ada pengguna. Buka halaman /setup untuk membuat akun pemilik.");
    for (const r of rows) console.log(`- ${r.username}  (${r.name}, ${r.role}${r.isActive ? "" : ", NONAKTIF"})`);
    process.exit(0);
  }

  const username = arg.trim().toLowerCase();
  const { rows } = await client.query(`SELECT id, name FROM "User" WHERE username = $1`, [username]);
  if (rows.length === 0) {
    console.error(`Pengguna "${username}" tidak ditemukan. Jalankan dengan --list untuk melihat daftar.`);
    process.exit(1);
  }
  const user = rows[0];

  if (!process.stdin.isTTY) {
    console.error("Jalankan skrip ini secara interaktif (docker exec -it ...), agar kata sandi bisa diketik tersembunyi.");
    process.exit(1);
  }

  const pw1 = await askHidden(`Kata sandi baru untuk ${user.name} (${username}): `);
  if (pw1.length < 10 || !/[a-zA-Z]/.test(pw1) || !/\d/.test(pw1)) {
    console.error("Kata sandi minimal 10 karakter dan harus berisi huruf serta angka.");
    process.exit(1);
  }
  const pw2 = await askHidden("Ulangi kata sandi baru: ");
  if (pw1 !== pw2) {
    console.error("Kedua kata sandi tidak sama. Tidak ada yang diubah.");
    process.exit(1);
  }

  const hash = await bcrypt.hash(pw1, 12);
  await client.query("BEGIN");
  await client.query(`UPDATE "User" SET "passwordHash" = $1, "isActive" = true, "updatedAt" = now() WHERE id = $2`, [
    hash,
    user.id,
  ]);
  const del = await client.query(`DELETE FROM "Session" WHERE "userId" = $1`, [user.id]);
  await client.query(
    `INSERT INTO "ActivityLog" ("userId", "userName", action, "entityType", "entityId", description, details)
     VALUES (NULL, 'Sistem (terminal server)', 'PASSWORD_RESET', 'USER', $1, $2, $3)`,
    [String(user.id), `Kata sandi ${user.name} direset lewat terminal server`, JSON.stringify({ username, sesiDihapus: del.rowCount })],
  );
  await client.query("COMMIT");
  console.log(`Berhasil. Kata sandi ${username} sudah diganti dan ${del.rowCount} sesi login lama dihapus.`);
} catch (err) {
  await client.query("ROLLBACK").catch(() => {});
  console.error("Gagal:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await client.end();
}
