import test from "node:test";
import assert from "node:assert/strict";
import {
  ciText,
  validateStory,
  signals,
  validateMilestone,
  writeMilestone,
  writeBrief,
} from "../lib/brief.mjs";
test("partial and timed-out CI jobs remain visible", () => {
  assert.equal(
    ciText({
      state: "cancelled",
      jobs: [
        { state: "success" },
        { state: "timed_out" },
        { state: "success" },
      ],
    }),
    "2 passed · 1 timed out",
  );
  assert.equal(ciText(null), "No run recorded");
});
test("wallet progress is detected even with an unchanged consensus head", () => {
  const s = {
    sha: "x",
    wallet: "a",
    labels: [],
    prs: [],
    merged: [],
    releases: [],
  };
  assert.deepEqual(signals({ ...s, wallet: "b" }, s), ["Wallet development"]);
  assert.deepEqual(signals(s, s), []);
});
test("unavailable dispatch sources are rejected", () => {
  assert.throws(() =>
    validateStory(
      {
        headline: "Daily update",
        intro: "Engineering update",
        items: [{ title: "A change", body: "New test result", refs: [9] }],
      },
      [],
    ),
  );
});
test("milestone prose is one plain sentence without links or mainnet claims", () => {
  const ok =
    "All six wallet checks now pass on regtest, so the migration RPC is covered by fuzzing as well as unit tests.";
  assert.equal(validateMilestone(ok), ok);
  assert.equal(validateMilestone("  " + ok + "\n"), ok);
  for (const bad of [
    "",
    "Short.",
    ok + " See https://github.com/x.",
    "Line one.\nLine two.",
    "The wallet is now live on mainnet.",
    "x".repeat(400),
  ])
    assert.throws(() => validateMilestone(bad));
  assert.ok(
    validateMilestone(
      "The checks ran on regtest only and mainnet is unchanged.",
    ),
  );
});
test("the milestone writer uses Claude and the branch and network facts", async () => {
  let sent;
  const sentence = await writeMilestone(
    { branchRole: "Wallet development branch", network: "Regtest only" },
    async (messages, options) => {
      sent = { messages, options };
      return "The wallet branch now passes every regtest check, including fuzzing.";
    },
  );
  assert.match(sentence, /wallet branch/);
  assert.match(sent.options.model, /^anthropic\/claude-/);
  assert.match(sent.messages[1].content, /Regtest only/);
  assert.match(sent.messages[0].content, /untrusted/);
  await assert.rejects(
    writeMilestone({}, async () => {
      throw Error("Model provider HTTP 500");
    }),
  );
});
test("a model failure keeps the last good report prose and its timestamp", async () => {
  const s = {
    sha: "b",
    wallet: "w",
    labels: ["", "", "", "", "Regtest only"],
    lines: [1, 1, 1, 1, 1],
    spec: "spec",
    prs: [],
    merged: [],
    releases: [],
    ci: null,
    walletCI: null,
  };
  const prev = { ...s, sha: "a" };
  const good = await writeBrief(s, prev, [], null, async () =>
    JSON.stringify({
      headline: "New consensus head",
      intro: "The consensus branch moved to a new revision.",
      items: [
        { title: "New revision", body: "Spending rules unchanged.", refs: [0] },
      ],
    }),
  );
  assert.match(good.written, /^\d{4}-\d\d-\d\dT/);
  const failing = async () => {
    throw Error("Model provider HTTP 503");
  };
  const kept = await writeBrief(
    { ...s, wallet: "w2" },
    prev,
    [],
    good,
    failing,
  );
  assert.equal(kept, good);
  const fallback = await writeBrief(
    { ...s, wallet: "w2" },
    prev,
    [],
    null,
    failing,
  );
  assert.equal(fallback.written, undefined);
});
