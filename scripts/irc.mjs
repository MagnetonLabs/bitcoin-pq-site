// Long-running adapter for an operator-authorized, identified Libera Chat bot.
import irc from "irc-framework";
import { db } from "../lib/db.mjs";
import { createHash } from "node:crypto";
const channel = "#bitcoin-core-dev",
  nick = process.env.IRC_AGENT_NICK;
if (
  process.env.IRC_CHANNEL_AUTHORIZED !== "true" ||
  !nick ||
  !process.env.IRC_SASL_PASSWORD
)
  throw Error("A channel-authorized agent identity is required.");
const client = new irc.Client();
let timer,
  busy = false;
client.on("registered", () => client.join(channel));
client.on("join", (e) => {
  if (e.nick !== nick || e.channel !== channel) return;
  clearInterval(timer);
  timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const [row] =
        await db`update outbox set state='sending' where id=(select id from outbox where channel='irc' and state='queued' order by created limit 1 for update skip locked) and state='queued' returning *`;
      if (!row) return;
      const text = row.body.replace(/\s+/g, " ").trim();
      if (Buffer.byteLength(text) > 360) {
        await db`insert into cases(id,reason) values(${row.id},'IRC message exceeds safe single-line length') on conflict do nothing`;
        return;
      }
      client.say(channel, text);
      await db`update outbox set state='submitted' where id=${row.id}`;
    } catch {
      console.error("IRC dispatch requires reconciliation");
    } finally {
      busy = false;
    }
  }, 12000);
});
client.on("message", async (e) => {
  if (
    e.target !== channel ||
    e.nick === nick ||
    !e.message.toLowerCase().startsWith(nick.toLowerCase() + ":")
  )
    return;
  const id =
    "irc:" +
    createHash("sha256")
      .update(e.tags?.msgid || [e.nick, e.time, e.message].join("|"))
      .digest("hex");
  await db`insert into inbox(id,channel,thread,author,body) values(${id},'irc',${channel},${e.nick},${e.message.slice(0, 500)}) on conflict do nothing`;
});
client.on("socket close", () => clearInterval(timer));
client.connect({
  host: "irc.libera.chat",
  port: 6697,
  tls: true,
  nick,
  username: nick,
  gecos: "Magneton Labs Bitcoin Migration Agent (AI)",
  account: { account: nick, password: process.env.IRC_SASL_PASSWORD },
  auto_reconnect: true,
});
