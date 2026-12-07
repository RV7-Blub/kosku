// Menjalankan PostgreSQL 16 lokal untuk pengembangan (tanpa Docker).
// Data disimpan di luar folder proyek (default: %LOCALAPPDATA%/belanti-putri-devdb)
// supaya tidak ikut tersinkron OneDrive. Hanya untuk development.
import EmbeddedPostgres from "embedded-postgres";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const baseDir =
  process.env.DEV_DB_DIR ||
  path.join(process.env.LOCALAPPDATA || os.homedir(), "belanti-putri-devdb");
const port = Number(process.env.DEV_DB_PORT || 54329);
const databases = ["belanti_putri", "belanti_putri_test"];

const pg = new EmbeddedPostgres({
  databaseDir: baseDir,
  user: "belanti",
  password: "belanti_dev",
  port,
  persistent: true,
  autoRehydrateSymlinks: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: () => {},
});

const fresh = !fs.existsSync(path.join(baseDir, "PG_VERSION"));
if (fresh) await pg.initialise();
await pg.start();

const client = pg.getPgClient();
await client.connect();
for (const db of databases) {
  const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [db]);
  if (!rowCount) await client.query(`CREATE DATABASE "${db}"`);
}
await client.end();

console.log(`PostgreSQL dev berjalan di port ${port} (data: ${baseDir})`);
console.log(`DATABASE_URL=postgresql://belanti:belanti_dev@localhost:${port}/belanti_putri`);

const shutdown = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
setInterval(() => {}, 1 << 30);
