import "server-only";
import { createHash, randomInt } from "node:crypto";
import { getWallpaper } from "@/lib/server/data";
import { sql } from "@/lib/server/db";
import type { SiteWallpaper } from "@/lib/site";
import { CODE_ALPHABET, type Unlock } from "@/lib/unlock";

/** Unlock codes of private wallpapers (tables of migration 0006). */

export function newCode() {
  const part = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  return `AURA-${part()}-${part()}`;
}

export type Redeemed =
  | { wallpaper: SiteWallpaper }
  | { reason: "invalid_code" | "revoked" | "device_limit" };

/**
 * The wallpaper of a code, for this phone. A phone counts once: asking again (a refresh, or after
 * a reinstall with the same device id) is always allowed.
 */
export async function redeem(code: string, deviceId: string): Promise<Redeemed> {
  const device = createHash("sha256").update(`${code}:${deviceId}`).digest("hex");
  const found = await sql.begin(async (tx) => {
    // Locked, so two phones at the same moment can't both take the last place.
    const [row] = await tx<{ wallpaperId: string; maxDevices: number; active: boolean }[]>`
      select wallpaper_id, max_devices, active from unlock_codes where code = ${code} for update`;
    if (!row) return { reason: "invalid_code" as const };
    if (!row.active) return { reason: "revoked" as const };
    const devices = await tx<{ deviceHash: string }[]>`select device_hash from unlock_devices where code = ${code}`;
    if (!devices.some((d) => d.deviceHash === device)) {
      if (devices.length >= row.maxDevices) return { reason: "device_limit" as const };
      await tx`insert into unlock_devices ${tx({ code, deviceHash: device })}`;
    }
    return { id: row.wallpaperId };
  });
  if ("reason" in found) return { reason: found.reason! };
  const wallpaper = await getWallpaper(found.id);
  return wallpaper ? { wallpaper } : { reason: "invalid_code" };
}

/** Wrong codes one network may send in an hour. */
const FAILURES_PER_HOUR = 30;

export async function tooManyFailures(ipHash: string) {
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from unlock_failures
    where ip_hash = ${ipHash} and created_at > now() - interval '1 hour'`;
  return n >= FAILURES_PER_HOUR;
}

export async function recordFailure(ipHash: string) {
  await sql`delete from unlock_failures where created_at < now() - interval '1 day'`;
  await sql`insert into unlock_failures (ip_hash) values (${ipHash})`;
}

// ---------- Admin (callers check requireAdmin() first) ----------

export async function listUnlocks() {
  return sql<Unlock[]>`
    select c.code, c.wallpaper_id, c.max_devices, c.active, c.created_at, c.request_id,
      r.name as customer_name, r.whatsapp as customer_whatsapp,
      (select count(*)::int from unlock_devices d where d.code = c.code) as devices
    from unlock_codes c left join custom_requests r on r.id = c.request_id
    order by c.created_at desc`;
}

export async function updateUnlock(wallpaperId: string, patch: { active?: boolean; maxDevices?: number }) {
  if (!Object.keys(patch).length) return;
  await sql`update unlock_codes set ${sql(patch)} where wallpaper_id = ${wallpaperId}`;
}

/** Forgets the phones, so the customer can use the code on new ones. */
export async function resetDevices(wallpaperId: string) {
  await sql`
    delete from unlock_devices where code in (select code from unlock_codes where wallpaper_id = ${wallpaperId})`;
}
