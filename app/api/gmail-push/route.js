import { createRemoteJWKSet, jwtVerify } from "jose";
import { worker } from "../../../lib/worker.mjs";
import { mailbox } from "../../../lib/mail.mjs";
import { site, jsonBody } from "../../../lib/util.mjs";
const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
export const maxDuration = 120;
export async function POST(r) {
  const expected = process.env.GMAIL_PUSH_SERVICE_ACCOUNT;
  if (!expected) return new Response(null, { status: 503 });
  try {
    const { payload } = await jwtVerify(
      (r.headers.get("authorization") || "").replace(/^Bearer /, ""),
      keys,
      {
        issuer: "https://accounts.google.com",
        audience:
          new URL(r.url).hostname === "bitcoin-pq-site.vercel.app"
            ? "https://bitcoin-pq-site.vercel.app/api/gmail-push"
            : site() + "/api/gmail-push",
      },
    );
    if (payload.email !== expected || payload.email_verified !== true)
      throw Error();
    const body = await jsonBody(r);
    if (
      JSON.parse(Buffer.from(body.message.data, "base64").toString())
        .emailAddress !== mailbox
    )
      throw Error();
  } catch {
    return new Response(null, { status: 401 });
  }
  await worker();
  return new Response(null, { status: 204 });
}
