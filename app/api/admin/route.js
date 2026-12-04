import { allowed, jsonBody } from "../../../lib/util.mjs";
import { db } from "../../../lib/db.mjs";
export async function GET(r) {
  if (!allowed(r)) return new Response(null, { status: 401 });
  const cases =
      await db`select id,reason,created from cases where not resolved order by created desc limit 100`,
    pending =
      await db`select id,topic,body,state,reason from comments where state in ('review','pending') order by created desc limit 100`;
  return Response.json(
    { cases, pending },
    { headers: { "Cache-Control": "private,no-store" } },
  );
}
export async function POST(r) {
  if (!allowed(r)) return new Response(null, { status: 401 });
  const v = await jsonBody(r);
  if (v.case && typeof v.case === "string") {
    await db`update cases set resolved=true where id=${v.case}`;
    return Response.json({ ok: true });
  }
  if (!/^\d+$/.test(String(v.id)) || !["rejected", "public"].includes(v.state))
    return new Response(null, { status: 400 });
  const result =
    await db`update comments set state=${v.state} where id=${v.id} returning id`;
  return Response.json({ changed: result.length });
}
