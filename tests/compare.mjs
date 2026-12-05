import test from "node:test";
import assert from "node:assert/strict";
import { compareLinks } from "../lib/content.mjs";
import { normalize, milestoneFor } from "../lib/events.mjs";

const repo = "https://github.com/MagnetonLabs/bitcoin-pq";
const consensus = "c3c5735c1ede4cfbf5548114d7b61836c10e6f8c";
const w1 = "1".repeat(40),
  w2 = "2".repeat(40),
  c2 = "d".repeat(40);

test("a wallet-only update compares the wallet branch, never an unchanged one", () => {
  // 2026-12-05: feature/pq-32.x stayed at c3c5735c1e, the wallet branch moved.
  const prev = { sha: consensus, wallet: w1 };
  const s = { sha: consensus, wallet: w2 };
  assert.deepEqual(compareLinks(s, prev), [
    {
      title: "Compare wallet commits",
      url: repo + "/compare/" + w1 + "..." + w2,
    },
  ]);
});

test("no compare link when no branch moved or nothing came before", () => {
  const s = { sha: consensus, wallet: w1 };
  assert.deepEqual(compareLinks(s, s), []);
  assert.deepEqual(compareLinks(s, null), []);
  assert.deepEqual(
    compareLinks(
      { sha: consensus, wallet: null },
      { sha: consensus, wallet: w1 },
    ),
    [],
  );
  for (const { url } of compareLinks({ sha: c2, wallet: w2 }, s)) {
    const [left, right] = url.split("/compare/")[1].split("...");
    assert.notEqual(left, right);
  }
});

test("both branches get a link when both moved", () => {
  const links = compareLinks(
    { sha: c2, wallet: w2 },
    { sha: consensus, wallet: w1 },
  );
  assert.deepEqual(
    links.map((l) => l.title),
    ["Compare consensus commits", "Compare wallet commits"],
  );
  assert.equal(links[0].url, repo + "/compare/" + consensus + "..." + c2);
});

test("live heads from GitHub events extend the comparison", () => {
  const prev = { sha: consensus, wallet: w1 };
  const s = { sha: consensus, wallet: w1 };
  assert.deepEqual(compareLinks(s, prev), []);
  const live = { consensus: { head: c2 }, wallet: { head: w1 } };
  assert.deepEqual(compareLinks(s, prev, live), [
    {
      title: "Compare consensus commits",
      url: repo + "/compare/" + consensus + "..." + c2,
    },
  ]);
});

test("a merge milestone compares the push's before and after commits", () => {
  const push = (before) => ({
    ref: "refs/heads/feature/pq-32.x",
    before,
    after: c2,
    repository: { full_name: "MagnetonLabs/bitcoin-pq" },
    commits: [{ id: w2 }, { id: c2 }],
    head_commit: { id: c2, message: "Merge wallet" },
  });
  const m = milestoneFor({
    ev: normalize("push", push(consensus)),
    state: {},
    walletHead: w2,
  });
  assert.ok(
    m.entry.links.some(
      (l) => l.url === repo + "/compare/" + consensus + "..." + c2,
    ),
  );
  const created = milestoneFor({
    ev: normalize("push", push("0".repeat(40))),
    state: {},
    walletHead: w2,
  });
  assert.ok(created.entry.links.every((l) => !l.url.includes("/compare/")));
});
