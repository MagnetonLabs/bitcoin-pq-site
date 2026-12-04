import { createHash, timingSafeEqual, createHmac } from "node:crypto";
import { budget } from "./db.mjs";
export const escape = (t) =>
  String(t).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const site = () =>
  process.env.PUBLIC_SITE_URL || "https://bitcoin-pq-site.vercel.app";
export const equals = (a, b) =>
  Boolean(a && b) &&
  timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest(),
  );
export const allowed = (r) =>
  equals(
    r.headers.get("authorization"),
    process.env.CRON_SECRET ? "Bearer " + process.env.CRON_SECRET : "",
  );
export async function accept(r, kind, limit) {
  const origin = r.headers.get("origin");
  if (origin && origin !== new URL(r.url).origin) return false;
  const ip =
    r.headers.get("x-vercel-forwarded-for") ||
    r.headers.get("x-real-ip") ||
    "local";
  return budget(
    kind +
      ":" +
      createHmac("sha256", process.env.CRON_SECRET || "local")
        .update(ip)
        .digest("hex"),
    limit,
  );
}
export async function jsonBody(r, size = 12000) {
  let n = 0,
    parts = [];
  for await (const chunk of r.body) {
    n += chunk.length;
    if (n > size) throw Error("Body too large");
    parts.push(chunk);
  }
  return JSON.parse(Buffer.concat(parts).toString());
}
