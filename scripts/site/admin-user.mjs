/**
 * Creates the admin login, or sets a new password for it. Only a bcrypt hash is stored
 * (admin_users.password_hash); the password itself is never saved anywhere.
 *
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='...' npm run admin:user
 *
 * The password comes from the environment, not the command line, so it isn't left in
 * the shell history as an argument.
 */
import bcrypt from "bcryptjs";
import postgres from "postgres";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (!email || !password) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD.");
if (password.length < 8) throw new Error("Use a password of at least 8 characters.");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (see .env).");

const hash = await bcrypt.hash(password, 12);
const sql = postgres(process.env.DATABASE_URL, { ssl: "require", prepare: false });
try {
  await sql`
    insert into admin_users (email, password_hash) values (${email}, ${hash})
    on conflict (email) do update set password_hash = excluded.password_hash`;
  console.log(`Admin login saved for ${email}.`);
} finally {
  await sql.end();
}
