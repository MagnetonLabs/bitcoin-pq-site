import test from "node:test";
import assert from "node:assert/strict";
import { messageId, plain, mailbox } from "../lib/mail.mjs";
import { topicOk } from "../lib/content.mjs";
import { tokens } from "../lib/model.mjs";
import { classifyGate } from "../lib/worker.mjs";
test("receipt IDs are stable by event and mailbox", () => {
  assert.equal(mailbox, "mlong@magneton.io");
  assert.equal(messageId("a"), messageId("a"));
  assert.notEqual(messageId("a"), messageId("b"));
  assert.match(messageId("a"), /^<pq-[a-f0-9]+@magneton.io>$/);
});
test("Gmail reads plain text and ignores arbitrary HTML", () => {
  assert.equal(
    plain({
      parts: [
        {
          mimeType: "text/plain",
          body: { data: Buffer.from("hello").toString("base64url") },
        },
        { mimeType: "text/html", body: { data: "html" } },
      ],
    }),
    "hello",
  );
});
test("scope feedback and activation evidence", () => {
  assert.equal(topicOk("general"), true);
  assert.equal(topicOk("private"), false);
  assert.equal(
    classifyGate({ labels: ["", "", "", "", "Regtest only"] }),
    false,
  );
});
test("stream handles split transport frames", async () => {
  async function* parts() {
    for (const text of [
      'data: {"choices":[{"delta":{"cont',
      'ent":"abc"}}]}\n',
      "data: [DONE]\n",
    ])
      yield Buffer.from(text);
  }
  const all = [];
  for await (const t of tokens(parts())) all.push(t);
  assert.deepEqual(all, ["abc"]);
});
