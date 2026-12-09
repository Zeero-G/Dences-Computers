import { Pool } from "pg";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
if (!process.env.DATABASE_URL)
  throw new Error("Set DATABASE_URL before migrating");
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
const client = await pool.connect();
try {
  await client.query("SELECT pg_advisory_lock(726352901)");
  await client.query(
    'CREATE TABLE IF NOT EXISTS "DencesMigration" (name TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())',
  );
  const base = new URL("../prisma/migrations/", import.meta.url);
  for (const name of (await readdir(base)).sort()) {
    if (!/^\d+_/.test(name)) continue;
    const sql = await readFile(new URL(`${name}/migration.sql`, base), "utf8");
    if (!sql.trim()) throw new Error(`Migration ${name} is empty`);
    const checksum = createHash("sha256").update(sql).digest("hex");
    const prior = await client.query(
      'SELECT checksum FROM "DencesMigration" WHERE name=$1',
      [name],
    );
    if (prior.rowCount) {
      if (prior.rows[0].checksum !== checksum)
        throw new Error(`Applied migration ${name} was modified`);
      continue;
    }
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query(
        'INSERT INTO "DencesMigration"(name,checksum) VALUES($1,$2)',
        [name, checksum],
      );
      await client.query("COMMIT");
      console.log(`Applied ${name}`);
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    }
  }
} finally {
  await client.query("SELECT pg_advisory_unlock(726352901)");
  client.release();
  await pool.end();
}
