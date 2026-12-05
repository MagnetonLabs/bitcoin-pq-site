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
  // The token limit also pays for the model's reasoning: 200 left no reply.
  assert.ok(sent.options.max >= 2000);
  assert.match(sent.messages[1].content, /Regtest only/);
  assert.match(sent.messages[0].content, /untrusted/);
  await assert.rejects(
    writeMilestone({}, async () => {
      throw Error("Model provider HTTP 500");
    }),
  );
  // A rejected sentence is sent back once with the reason.
  const turns = [];
  const retried = await writeMilestone({}, async (messages) => {
    turns.push(messages);
    return turns.length === 1
      ? "This brings mainnet activation closer for every holder."
      : "The consensus branch passed all six regtest checks.";
  });
  assert.equal(turns.length, 2);
  assert.match(turns[1].at(-1).content, /rejected/);
  assert.match(retried, /six regtest checks/);
  let calls = 0;
  await assert.rejects(
    writeMilestone({}, async () => {
      calls++;
      return "This brings mainnet activation closer for every holder.";
    }),
  );
  assert.equal(calls, 2);
});
test("the daily writer is told the limits its reply is checked against", async () => {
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
  let prompt;
  const long = "x".repeat(451);
  const reply = (body) =>
    JSON.stringify({
      headline: "New consensus head",
      intro: "The consensus branch moved to a new revision.",
      items: [{ title: "New revision", body, refs: [0] }],
    });
  const brief = await writeBrief(s, { ...s, sha: "a" }, [], null, async (m) => {
    prompt = m[0].content;
    return reply("Spending rules unchanged.");
  });
  assert.equal(brief.headline, "New consensus head");
  for (const limit of ["120", "440", "100", "450"])
    assert.match(prompt, new RegExp("\\b" + limit + " characters"));
  // One reply over a limit is sent back with the reason; the second is used.
  const turns = [];
  const second = await writeBrief(
    s,
    { ...s, sha: "a" },
    [],
    null,
    async (m) => {
      turns.push(m);
      return reply(turns.length === 1 ? long : "Spending rules unchanged.");
    },
  );
  assert.equal(turns.length, 2);
  assert.match(turns[1].at(-1).content, /Invalid daily evidence/);
  assert.ok(second.written);
  // Two replies over a limit: the fallback text, and the reason is logged.
  const logged = [];
  const error = console.error;
  console.error = (...a) => logged.push(a.join(" "));
  let calls = 0;
  try {
    const fallback = await writeBrief(
      s,
      { ...s, sha: "a" },
      [],
      null,
      async () => {
        calls++;
        return reply(long);
      },
    );
    assert.equal(fallback.written, undefined);
  } finally {
    console.error = error;
  }
  assert.equal(calls, 2);
  assert.match(logged.join("\n"), /Invalid daily evidence/);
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
