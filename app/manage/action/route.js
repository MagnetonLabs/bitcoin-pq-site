import { db } from "../../../lib/db.mjs";
import { operator, digest } from "../../../lib/operator.mjs";
import { site } from "../../../lib/util.mjs";
import { cookies } from "next/headers";
export async function POST(r) {
  if (r.headers.get("origin") !== site() || !(await operator()))
    return new Response(null, { status: 403 });
  const f = await r.formData();
  if (f.has("logout")) {
    const jar = await cookies();
    await db`delete from operator_grants where digest=${digest(jar.get("pq_operator").value)}`;
    jar.set("pq_operator", "", { path: "/manage", maxAge: 0 });
  } else if (f.has("case")) {
    await db`update cases set resolved=true where id=${f.get("case")}`;
  } else if (
    /^\d+$/.test(String(f.get("id"))) &&
    ["public", "rejected"].includes(f.get("state"))
  ) {
    await db`update comments set state=${f.get("state")} where id=${f.get("id")}`;
  } else {
    return new Response(null, { status: 400 });
  }
  return Response.redirect(site() + "/manage", 303);
}
