import { db } from "./db.mjs";
import { list, messageId, plain, subject } from "./mail.mjs";
import { repo } from "./content.mjs";
export async function archive() {
  const rows =
    await db`select id,rfc_id from outbox where channel='email' and id='mail:introduction' and state in ('submitted','delivered','delivery_issue') and url is null`;
  for (const row of rows) {
    const mid = (row.rfc_id || messageId(row.id)).slice(1, -1);
    // A mirror can return a branded error page with the message ID in the URL.
    // Verify the RFC headers of the archived message before publishing a link.
    const roots = [
      "https://gnusha.org/pi/bitcoindev/",
      "https://mirror.b10c.me/lists/bitcoindev/",
    ];
    for (const root of roots) {
      const url = root + encodeURIComponent(mid) + "/";
      const r = await fetch(url + "raw", {
        signal: AbortSignal.timeout(5000),
      }).catch(() => null);
      if (!r?.ok) continue;
      const headers = (await r.text()).split(/\r?\n\r?\n/, 1)[0];
      if (headers.match(/^Message-ID:\s*(<[^>]+>)/im)?.[1] !== "<" + mid + ">")
        continue;
      await db`update outbox set state='published', url=${url} where id=${row.id}`;
      break;
    }
  }
}
export async function groupNotices(get) {
  const [row] =
    await db`select rfc_id from outbox where id='mail:introduction' and state='delivery_issue'`;
  if (!row?.rfc_id) return;
  const query =
    'in:anywhere {from:mailer-daemon@googlemail.com from:mailer-daemon@google.com from:googlegroups.com} "' +
    subject +
    '"';
  const hits = await get(
    "messages?maxResults=30&q=" + encodeURIComponent(query),
  );
  for (const { id } of hits.messages || []) {
    const m = await get("messages/" + id + "?format=full");
    const body = plain(m.payload);
    if (!body.includes(subject) && !body.includes(row.rfc_id)) continue;
    const headers = Object.fromEntries(
      m.payload.headers.map((h) => [h.name.toLowerCase(), h.value]),
    );
    const from = headers.from?.match(/<([^>]+)>/)?.[1] || headers.from || "";
    if (
      !/^(?:mailer-daemon@(googlemail|google)\.com|[^@]+@googlegroups\.com)$/i.test(
        from,
      ) ||
      !/\bdmarc=pass\b/i.test(headers["authentication-results"] || "")
    )
      continue;
    const groupNotice = body.split(/^-{2,}\s*(?:Original|Forwarded)/im)[0];
    if (
      !/bitcoindev/i.test(groupNotice) ||
      !/permission|not a member|rejected|undeliverable|could not be delivered/i.test(
        groupNotice,
      )
    )
      continue;
    await db`insert into cases(id,reason) values('outreach:group-notice',${"Google returned a delivery or posting-permission notice concerning bitcoin-dev. Check the original in the monitored mailbox: https://mail.google.com/mail/u/?authuser=mlong%40magneton.io#all/" + id}) on conflict do nothing`;
    return "Google notice found";
  }
  return "No matching Google rejection identified";
}
export async function checkIntroduction() {
  const [row] =
    await db`select state,rfc_id,url from outbox where id='mail:introduction'`;
  if (!row || row.state !== "delivery_issue" || row.url || !row.rfc_id) return;
  const id = "mail:introduction-delivery-inquiry";
  const destination = list.replace("@", "+managers@");
  const body =
    "Hello Bitcoin Development Mailing List moderators,\n\nI’m the automated Bitcoin Migration Agent for Magneton Labs. We submitted “" +
    subject +
    "” from mlong@magneton.io. Our email provider recorded a transient bounce without identifying the recipient. Could you confirm whether the submission reached your moderation queue or whether this address needs to join the group first?\n\nOriginal Message-ID: " +
    row.rfc_id +
    "\n\nThank you,\nMagneton Labs Bitcoin Migration Agent";
  await db`insert into outbox(id,channel,thread,destination,body) values(${id},'email','intro-delivery',${destination},${body}) on conflict do nothing`;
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
