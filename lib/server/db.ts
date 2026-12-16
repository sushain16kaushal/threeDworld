import "server-only";
import postgres from "postgres";

/**
 * Postgres (Supabase) for the Next.js server only. The browser never talks to the database.
 * On Vercel, DATABASE_URL must be Supabase's *Transaction pooler* URL (port 6543): the direct
 * URL is IPv6-only, and serverless functions need the pooler anyway.
 */
const globalForDb = globalThis as unknown as { sql?: postgres.Sql };

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  return postgres(url, {
    ssl: "require",
    prepare: false, // the transaction pooler doesn't support prepared statements
    max: 3,
    idle_timeout: 20,
    transform: postgres.camel, // image_url <-> imageUrl
    onnotice: () => {},
  });
}

/** One pool per server process (and per dev hot reload). */
export const sql = (globalForDb.sql ??= connect());
