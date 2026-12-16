import "server-only";
import crypto from "node:crypto";

const privateKey = () => {
  const k = process.env.IMAGEKIT_PRIVATE_KEY;
  if (!k) throw new Error("IMAGEKIT_PRIVATE_KEY is not set.");
  return k;
};

/**
 * One-time signature for a direct browser upload to ImageKit, so big files skip our server
 * (Vercel functions take at most ~4.5 MB per request). Valid for 10 minutes, one upload each.
 */
export function uploadAuth() {
  const token = crypto.randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 10 * 60;
  const signature = crypto.createHmac("sha1", privateKey()).update(token + expire).digest("hex");
  return { token, expire, signature, publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY ?? "" };
}

/** Deletes uploaded files. Missing ones are ignored; failures are logged, not thrown. */
export async function deleteFiles(fileIds: (string | null | undefined)[]) {
  const auth = `Basic ${Buffer.from(`${privateKey()}:`).toString("base64")}`;
  await Promise.all(
    fileIds.filter(Boolean).map(async (id) => {
      const res = await fetch(`https://api.imagekit.io/v1/files/${id}`, { method: "DELETE", headers: { Authorization: auth } });
      if (!res.ok && res.status !== 404) console.error(`ImageKit delete ${id}: ${res.status}`);
    }),
  );
}

/** Uploads go into /auradepth/packs/<id>/ (same as scripts/site/upload-packs.mjs). */
export const packFolder = (id: string) => `/auradepth/packs/${id}`;
