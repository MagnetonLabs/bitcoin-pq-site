import test from "node:test";
import assert from "node:assert/strict";
import { ciText, validateStory, signals } from "../lib/brief.mjs";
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
