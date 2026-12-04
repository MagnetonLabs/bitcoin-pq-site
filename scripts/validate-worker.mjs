// Run against a disposable schema. All mail, forum, GitHub and model traffic is mocked.
import postgres from "postgres";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = await mkdtemp(join(tmpdir(), "pq-local-pg-"));
const port = 42000 + Math.floor(Math.random() * 17000);
const run = (name, args) => {
  const r = spawnSync(name, args, { encoding: "utf8" });
  if (r.status !== 0) throw Error(name + " failed: " + r.stderr);
};
run("initdb", [
  "-D",
  dir + "/db",
  "--username=pqtest",
  "--auth-local=trust",
  "--auth-host=scram-sha-256",
  "--no-locale",
]);
run("pg_ctl", [
  "-D",
  dir + "/db",
  "-l",
  dir + "/log",
  "-o",
  "-k '" + dir + "' -p " + port + " -c listen_addresses='' ",
  "-w",
  "start",
]);
process.env.PQ_LOCAL_SOCKET = dir;
process.env.PQ_LOCAL_PORT = String(port);
process.env.NODE_ENV = "test";
delete process.env.DATABASE_URL;
delete process.env.DATABASE_URL_UNPOOLED;
Object.assign(process.env, {
  GMAIL_CLIENT_ID: "test",
  GMAIL_CLIENT_SECRET: "test",
  GMAIL_REFRESH_TOKEN: "test",
  RESEND_API_KEY: "test",
  AI_GATEWAY_API_KEY: "test",
  AGENT_CONTROL_PASSED: "true",
});
const { db } = await import("../lib/db.mjs");
const { worker } = await import("../lib/worker.mjs");
const { messageId, mailbox } = await import("../lib/mail.mjs");
const reply = (v) => Response.json(v);
const sends = [];
let incoming = [],
  body = "",
  ambiguous = false;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith("https://oauth2.")) return reply({ access_token: "test" });
  if (u.endsWith("/profile")) return reply({ emailAddress: mailbox });
  if (u.includes("/messages?"))
    return reply({ messages: incoming.map((id) => ({ id })) });
  if (u.includes("/messages/")) {
    const id = u.split("/messages/")[1].split("?")[0];
    return reply({
      id,
      payload: {
        mimeType: "text/plain",
        body: { data: Buffer.from(body).toString("base64url") },
        headers: [
          { name: "From", value: "reviewer@example.org" },
          { name: "References", value: messageId("mail:introduction") },
          { name: "Message-ID", value: "<" + id + "@example.org>" },
        ],
      },
    });
  }
  if (u.endsWith("/domains"))
    return reply({ data: [{ name: "magneton.io", status: "verified" }] });
  if (u.endsWith("/emails")) {
    sends.push(JSON.parse(opts.body));
    if (ambiguous) throw Error("timeout");
    return reply({ id: "mail-" + sends.length });
  }
  if (u.includes("ai-gateway.vercel.sh")) {
    const data = JSON.parse(opts.body);
    return reply({
      choices: [
        {
          message: {
            content: data.response_format
              ? JSON.stringify({ action: "reply", milestone: "release" })
              : "The prototype enforces these rules on regtest [1].",
          },
        },
      ],
    });
  }
  if (u.includes("delvingbitcoin.org"))
    return reply({ post_stream: { stream: [1], posts: [] } });
  if (u.includes("gnusha.org")) return new Response("", { status: 404 });
  throw Error("Unexpected integration request");
};
try {
  const [identity] =
    await db`select current_user as name, inet_server_addr() as addr, current_setting('data_directory') as dir`;
  assert.equal(identity.name, "pqtest");
  assert.equal(identity.addr, null);
  assert.equal(identity.dir, dir + "/db");
  await db.unsafe(await readFile("scripts/schema.sql", "utf8"));
  const s = {
    sha: "a".repeat(40),
    day: "2026-01-01",
    url: "https://example.org/commit",
    labels: ["P2MR implemented", "SLH-DSA implemented", "", "", "Regtest only"],
    spec: "Regtest only.",
    merged: [],
    releases: [],
  };
  await db`insert into snapshots values(${s.day},${db.json(s)})`;
  await worker();
  assert.equal(sends.length, 1);
  assert.equal(sends[0].cc.length, 3);
  incoming = ["r1"];
  body = "What are the benchmark results? Please update me on release.";
  await worker();
  assert.equal(sends.length, 2);
  await worker();
  assert.equal(sends.length, 2);
  s.releases = [{ title: "v-test", url: "https://example.org" }];
  await db`update snapshots set payload=${db.json(s)}`;
  await worker();
  await worker();
  assert.equal(sends.length, 3);
  incoming.push("r2");
  body = "Please unsubscribe";
  await worker();
  assert.equal(sends.length, 3);
  await db`insert into outbox(id,channel,thread,destination,body) values('reconcile-test','email','test','second@example.org','test')`;
  ambiguous = true;
  await worker();
  await worker();
  assert.equal(
    sends.filter((m) => m.subject !== "Bitcoin Migration Agent escalation")
      .length,
    4,
  );
  assert.equal(
    (await db`select state from outbox where id='reconcile-test'`)[0].state,
    "sending",
  );
  assert.equal(
    (
      await db`select count(*)::int n from cases where id='receipt:reconcile-test'`
    )[0].n,
    1,
  );
  console.log(
    "Passed introduction, moderation delay, threaded reply, duplicate event, requested release, stop, ambiguous receipt. All sinks mocked.",
  );
} finally {
  await db.end();
  run("pg_ctl", ["-D", dir + "/db", "-w", "stop"]);
  await rm(dir, { recursive: true, force: true });
}
