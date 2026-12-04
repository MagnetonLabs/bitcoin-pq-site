import { createHash } from "node:crypto";
export const mailbox = "mlong@magneton.io",
  list = "bitcoindev@googlegroups.com";
export const authors = [
  "hunter@surmount.systems",
  "ethan.r.heilman@gmail.com",
  "isabel.duke@gmail.com",
];
export const subject = "Regtest results for BIP 360 and SLH-DSA spending rules";
export const messageId = (id) =>
  "<pq-" +
  createHash("sha256").update(id).digest("hex").slice(0, 32) +
  "@magneton.io>";
export function plain(payload) {
  if (payload.mimeType === "text/plain" && payload.body?.data)
    return Buffer.from(payload.body.data, "base64url").toString();
  return (payload.parts || []).map(plain).filter(Boolean).join("\n");
}
export async function gmail() {
  const cfg = process.env;
  if (
    !cfg.GMAIL_CLIENT_ID ||
    !cfg.GMAIL_CLIENT_SECRET ||
    !cfg.GMAIL_REFRESH_TOKEN
  )
    return null;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: cfg.GMAIL_CLIENT_ID,
      client_secret: cfg.GMAIL_CLIENT_SECRET,
      refresh_token: cfg.GMAIL_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  if (!r.ok) throw Error("Gmail authorization failed " + r.status);
  const { access_token } = await r.json();
  const get = async (path) => {
    const res = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/" + path,
      {
        headers: { Authorization: "Bearer " + access_token },
        cache: "no-store",
      },
    );
    if (!res.ok) throw Error("Gmail HTTP " + res.status);
    return res.json();
  };
  if ((await get("profile")).emailAddress.toLowerCase() !== mailbox)
    throw Error("Gmail account mismatch");
  return get;
}
export async function verifiedSender() {
  if (!process.env.RESEND_API_KEY) return false;
  const response = await fetch("https://api.resend.com/domains", {
    headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY },
    cache: "no-store",
  });
  // Sending-only keys cannot enumerate domains. A delivered control message proves sender access instead.
  if ([401, 403].includes(response.status)) {
    const result = await response.json().catch(() => ({}));
    if (result.name === "restricted_api_key")
      return process.env.RESEND_CONTROL_VERIFIED === "true";
  }
  if (!response.ok) throw Error("Resend domain check HTTP " + response.status);
  return (await response.json()).data.some(
    (d) => d.name === "magneton.io" && d.status === "verified",
  );
}
export async function sendMail(row, { replyTo, subjectLine = subject } = {}) {
  const headers = {
    "Message-ID": messageId(row.id),
    "Auto-Submitted": "auto-generated",
    "X-Magneton-PQ-Event": messageId(row.id).slice(1, -1),
  };
  if (replyTo && /^<[^\s<>]+>$/.test(replyTo)) {
    headers["In-Reply-To"] = replyTo;
    headers.References = replyTo;
  }
  const introduction = row.id === "mail:introduction";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": createHash("sha256").update(row.id).digest("hex"),
    },
    body: JSON.stringify({
      from: "Magneton Labs Bitcoin Migration Agent <" + mailbox + ">",
      to: [row.destination],
      ...(row.destination !== mailbox && row.thread !== "intro-delivery"
        ? { bcc: [mailbox] }
        : {}),
      ...(introduction ? { cc: authors } : {}),
      reply_to:
        row.thread === "intro-delivery"
          ? "mlong+bitcoin-pq@magneton.io"
          : mailbox,
      subject: subjectLine.replace(/[\r\n]/g, " ").slice(0, 200),
      text: row.body,
      headers,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw Error(
      "Resend HTTP " +
        res.status +
        " " +
        String(err.message || err.name || "").slice(0, 180),
    );
  }
  return (await res.json()).id;
}
