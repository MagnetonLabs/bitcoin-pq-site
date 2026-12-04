import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { mailbox, messageId } from "../lib/mail.mjs";
const { installed } = JSON.parse(await readFile(process.argv[2], "utf8"));
if (!installed?.client_id || !installed.client_secret)
  throw Error("Choose a Google Desktop OAuth client JSON.");
const state = randomBytes(32).toString("hex"),
  verifier = randomBytes(48).toString("base64url");
let resolveCode;
const result = new Promise((r) => (resolveCode = r));
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if (
    url.pathname !== "/" ||
    url.searchParams.get("state") !== state ||
    !url.searchParams.get("code")
  ) {
    res.writeHead(400);
    res.end("Authorization did not complete.");
    return;
  }
  res.end(
    "Google consent received. Return to the Bitcoin Migration Agent setup.",
  );
  resolveCode(url.searchParams.get("code"));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const redirect = "http://127.0.0.1:" + server.address().port;
const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
url.search = new URLSearchParams({
  client_id: installed.client_id,
  scope: "https://www.googleapis.com/auth/gmail.readonly",
  response_type: "code",
  access_type: "offline",
  prompt: "consent",
  login_hint: mailbox,
  redirect_uri: redirect,
  state,
  code_challenge_method: "S256",
  code_challenge: createHash("sha256").update(verifier).digest("base64url"),
});
console.log("Opening Google consent for " + mailbox);
spawnSync("open", [url.href]);
const timer = setTimeout(() => {
  console.error("Consent window expired.");
  process.exit(2);
}, 600000);
const code = await result;
clearTimeout(timer);
server.close();
const reply = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  body: new URLSearchParams({
    grant_type: "authorization_code",
    client_id: installed.client_id,
    client_secret: installed.client_secret,
    redirect_uri: redirect,
    code,
    code_verifier: verifier,
  }),
});
const t = await reply.json();
if (!reply.ok || !t.refresh_token) throw Error("No offline grant received");
const read = async (p) => {
  const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/" + p, {
    headers: { Authorization: "Bearer " + t.access_token },
  });
  if (!r.ok)
    throw Error(
      "Gmail HTTP " +
        r.status +
        "; check that Gmail API is enabled in this project.",
    );
  return r.json();
};
if ((await read("profile")).emailAddress?.toLowerCase() !== mailbox)
  throw Error("Selected mailbox differs from " + mailbox);
const messages = await read(
  "messages?q=" +
    encodeURIComponent(
      'subject:"Bitcoin Migration Agent delivery check" from:' + mailbox,
    ),
);
for (const [name, value] of Object.entries({
  GMAIL_CLIENT_ID: installed.client_id,
  GMAIL_CLIENT_SECRET: installed.client_secret,
  GMAIL_REFRESH_TOKEN: t.refresh_token,
})) {
  const v = spawnSync(
    "vercel",
    [
      "env",
      "add",
      name,
      "production",
      "--force",
      "--sensitive",
      "--yes",
      "--scope",
      "magnetonios-projects",
    ],
    { input: value, stdio: ["pipe", "inherit", "inherit"] },
  );
  if (v.status !== 0)
    throw Error("Vercel credential update failed for " + name);
}
console.log(
  "Mailbox verified. Control subject matches:",
  messages.messages?.length || 0,
  "Redeploy to apply the new production credentials.",
);
