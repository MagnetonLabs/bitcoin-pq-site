import { Webhook } from "svix";
import { db } from "../../../lib/db.mjs";
export async function POST(r) {
  if (!process.env.RESEND_WEBHOOK_SECRET)
    return new Response(null, { status: 503 });
  let event;
  try {
    event = new Webhook(process.env.RESEND_WEBHOOK_SECRET).verify(
      await r.text(),
      Object.fromEntries(r.headers),
    );
  } catch {
    return new Response(null, { status: 401 });
  }
  const id = event.data?.email_id;
  if (typeof id !== "string") return new Response(null, { status: 400 });
  if (event.type === "email.delivered")
    await db`update outbox set state='delivered' where provider_id=${id} and channel='email' and state='submitted'`;
  if (
    ["email.bounced", "email.complained", "email.failed"].includes(event.type)
  ) {
    await db.begin(async (sql) => {
      const [item] =
        await sql`update outbox set state='failed' where provider_id=${id} and channel='email' returning destination`;
      if (item) {
        await sql`insert into cases(id,reason) values(${"resend:" + id},${event.type}) on conflict do nothing`;
        if (event.type === "email.complained")
          await sql`insert into stops values(${item.destination}) on conflict do nothing`;
      }
    });
  }
  return Response.json({ ok: true });
}
