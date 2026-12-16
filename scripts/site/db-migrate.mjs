/**
 * Runs supabase/migrations/*.sql in name order against DATABASE_URL.
 * The migrations are written to be safe to run again.
 *
 *   npm run db:migrate
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";

const dir = path.join(import.meta.dirname, "..", "..", "supabase", "migrations");
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set (see .env).");

const sql = postgres(url, { ssl: "require", prepare: false, onnotice: () => {} });
try {
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    await sql.unsafe(await readFile(path.join(dir, file), "utf8"));
    console.log(`applied ${file}`);
  }
} finally {
  await sql.end();
}
