import { Webhook } from "svix";
import { db } from "../../../lib/db.mjs";
export async function POST(request) {
  if (!process.env.RESEND_WEBHOOK_SECRET)
    return new Response(null, { status: 503 });
  let event;
  const headers = Object.fromEntries(request.headers);
  try {
    event = new Webhook(process.env.RESEND_WEBHOOK_SECRET).verify(
      await request.text(),
      headers,
    );
  } catch {
    return new Response(null, { status: 401 });
  }
  const id = event.data?.email_id;
  if (typeof id !== "string") return new Response(null, { status: 400 });
  await db.begin(async (sql) => {
    const [row] =
      await sql`select id,state from outbox where provider_id=${id} and channel='email' for update`;
    if (!row) return; // The account webhook can include other projects. Keep only receipts for our own outbox.
    const inserted =
      await sql`insert into mail_receipts(event_id,outbox_id,event_type,occurred) values(${headers["svix-id"]},${row.id},${event.type},${event.created_at || new Date().toISOString()}) on conflict do nothing returning event_id`;
    if (!inserted.length) return;
    if (event.type === "email.delivered" && row.state === "submitted")
      await sql`update outbox set state='delivered' where id=${row.id}`;
    if (
      ["email.bounced", "email.complained", "email.failed"].includes(event.type)
    ) {
      if (row.state !== "published")
        await sql`update outbox set state='delivery_issue' where id=${row.id}`;
      await sql`insert into cases(id,reason) values(${(row.id.startsWith("alert:") ? "receipt:alert:" : "resend:") + id},${"Provider reported " + event.type + "; inspect the recipient-level receipt before retrying."}) on conflict do nothing`;
    }
  });
  return Response.json({ ok: true });
}
