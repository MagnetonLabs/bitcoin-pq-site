import { cookies } from "next/headers";
import { randomBytes, createHash } from "node:crypto";
import { db } from "./db.mjs";
export const newToken = () => randomBytes(32).toString("base64url");
export const digest = (s) => createHash("sha256").update(s).digest("hex");
export async function operator() {
  const value = (await cookies()).get("pq_operator")?.value;
  if (!value) return false;
  return (
    (
      await db`select 1 from operator_grants where digest=${digest(value)} and kind='session' and expires>now()`
    ).length > 0
  );
}
