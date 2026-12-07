// Menyiapkan database PostgreSQL khusus tes.
// - Bila TEST_DATABASE_URL diatur (mis. di .env), database itu DIKOSONGKAN lalu dimigrasi.
// - Bila tidak, PostgreSQL sementara dijalankan otomatis (embedded-postgres) lalu dihapus setelah tes.
import "dotenv/config";
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    testDbUrl: string;
  }
}

export default async function setup(project: TestProject) {
  let url = process.env.TEST_DATABASE_URL;
  let stop: (() => Promise<void>) | null = null;

  if (!url) {
    const { default: EmbeddedPostgres } = await import("embedded-postgres");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "belanti-test-"));
    const port = 55000 + Math.floor(Math.random() * 5000);
    const server = new EmbeddedPostgres({
      databaseDir: dir,
      user: "test",
      password: "test",
      port,
      persistent: false,
      autoRehydrateSymlinks: true,
      initdbFlags: ["--encoding=UTF8", "--locale=C"],
      onLog: () => {},
    });
    await server.initialise();
    await server.start();
    await server.createDatabase("belanti_test");
    url = `postgresql://test:test@localhost:${port}/belanti_test`;
    stop = () => server.stop();
  }

  if (!/test/i.test(url)) {
    throw new Error("Demi keamanan, TEST_DATABASE_URL harus mengandung kata 'test' (database ini akan dikosongkan).");
  }

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await client.end();

  execSync("npx prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: url },
  });

  project.provide("testDbUrl", url);

  return async () => {
    if (stop) await stop();
  };
}
