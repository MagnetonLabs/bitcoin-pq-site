import { db } from "./db.mjs";
import { messageId } from "./mail.mjs";
import { repo } from "./content.mjs";
export async function archive() {
  const rows =
    await db`select id,rfc_id from outbox where channel='email' and id='mail:introduction' and state in ('submitted','delivered','delivery_issue') and url is null`;
  for (const row of rows) {
    const mid = (row.rfc_id || messageId(row.id)).slice(1, -1);
    const url =
      "https://gnusha.org/pi/bitcoindev/" + encodeURIComponent(mid) + "/";
    const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (r.ok && (await r.text()).includes(mid))
      await db`update outbox set state='published',url=${url} where id=${row.id}`;
  }
}
export async function coreReview(s) {
  const [post] =
    await db`select url from outbox where id='mail:introduction' and state='published'`;
  if (!post) return "waiting for public protocol discussion";
  const today = new Date().toISOString().slice(0, 10);
  const log = "https://gnusha.org/bitcoin-core-dev/" + today + ".log";
  const response = await fetch(log, { signal: AbortSignal.timeout(8000) });
  if (response.ok) {
    const matches = (await response.text())
      .split("\n")
      .filter((line) =>
        /\b(P2MR|SLH-DSA|OP_CHECKSLHDSA|bitcoin-pq)\b/i.test(line),
      );
    if (matches.length)
      await db`insert into cursors values('core:review-context',${JSON.stringify({ log, matches: matches.slice(-10) })}) on conflict(id) do update set value=excluded.value`;
  }
  if (process.env.IRC_CHANNEL_AUTHORIZED === "true") {
    const text =
      "Magneton Labs Bitcoin Migration Agent (AI): Seeking implementation review for P2MR and SLH-DSA. Protocol discussion " +
      post.url +
      " · " +
      s.url;
    await db`insert into outbox(id,channel,thread,destination,body) values('irc:review','irc','#bitcoin-core-dev','#bitcoin-core-dev',${text}) on conflict do nothing`;
    return "queued for authorized IRC adapter";
  }
  const reason =
    "Protocol thread " +
    post.url +
    " is public. Review " +
    repo +
    "/commit/" +
    s.sha +
    ". Upstream requests human contributor comments. Direct IRC communication requires channel authorization.";
  await db`insert into cases(id,reason) values('core:implementation-review',${reason}) on conflict do nothing`;
  return "review escalation prepared";
}
