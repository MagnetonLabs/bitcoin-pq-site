import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  verifySignature,
  normalize,
  applyEvent,
  mergeCi,
  fromRefresh,
  milestoneFor,
} from "../lib/events.mjs";

const repository = { full_name: "MagnetonLabs/bitcoin-pq" };
const sign = (secret, body) =>
  "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
const job = (over = {}) => ({
  action: over.status === "completed" ? "completed" : over.status || "queued",
  repository,
  workflow_job: {
    id: 11,
    run_id: 100,
    run_attempt: 1,
    head_sha: "b".repeat(40),
    head_branch: "feature/p2mr-wallet",
    workflow_name: "PQ CI",
    status: "queued",
    conclusion: null,
    name: "fuzz (1/3)",
    html_url:
      "https://github.com/MagnetonLabs/bitcoin-pq/actions/runs/100/job/11",
    ...over,
  },
});
const run = (over = {}) => ({
  action: over.status === "completed" ? "completed" : "in_progress",
  repository,
  workflow_run: {
    id: 100,
    run_attempt: 1,
    name: "PQ CI",
    path: ".github/workflows/pq-ci.yml",
    head_sha: "b".repeat(40),
    head_branch: "feature/p2mr-wallet",
    status: "in_progress",
    conclusion: null,
    html_url: "https://github.com/MagnetonLabs/bitcoin-pq/actions/runs/100",
    ...over,
  },
});
const push = (over = {}) => ({
  ref: "refs/heads/feature/pq-32.x",
  before: "a".repeat(40),
  after: "c".repeat(40),
  deleted: false,
  repository,
  commits: [{ id: "c".repeat(40), message: "Merge wallet\n\nbody" }],
  head_commit: {
    id: "c".repeat(40),
    message: "Merge wallet\n\nbody",
    url: "https://github.com/MagnetonLabs/bitcoin-pq/commit/" + "c".repeat(40),
  },
  ...over,
});
const walletHead = {
  head: "b".repeat(40),
  ci: null,
  observed: "2026-12-04T00:00:00Z",
};
const feed = (state, events) =>
  events.reduce(
    (s, [name, p]) => applyEvent(s, normalize(name, p)).state,
    state,
  );

test("only a correct HMAC-SHA256 signature is accepted", () => {
  const body = Buffer.from('{"zen":"ok"}');
  assert.equal(verifySignature("s3cret", body, sign("s3cret", body)), true);
  assert.equal(verifySignature("s3cret", body, sign("other", body)), false);
  assert.equal(verifySignature("s3cret", body, null), false);
  assert.equal(verifySignature("s3cret", body, "sha1=abc"), false);
  assert.equal(verifySignature("s3cret", body, "sha256=abc"), false);
  assert.equal(verifySignature("", body, sign("", body)), false);
  assert.equal(
    verifySignature(
      "s3cret",
      Buffer.from('{"zen":"no"}'),
      sign("s3cret", body),
    ),
    false,
  );
});

test("events from other repositories, branches and workflows are ignored", () => {
  assert.equal(
    normalize("push", { ...push(), repository: { full_name: "x/y" } }),
    null,
  );
  assert.equal(normalize("push", push({ ref: "refs/heads/master" })), null);
  assert.equal(
    normalize("push", push({ ref: "refs/tags/feature/pq-32.x" })),
    null,
  );
  assert.equal(normalize("push", push({ deleted: true })), null);
  assert.equal(
    normalize("workflow_job", job({ workflow_name: "Other" })),
    null,
  );
  assert.equal(
    normalize(
      "workflow_run",
      run({ name: "Other", path: ".github/workflows/x.yml" }),
    ),
    null,
  );
  assert.equal(normalize("issues", { repository }), null);
  assert.equal(normalize("workflow_job", { repository }), null);
  const e = normalize("workflow_job", job());
  assert.equal(e.kind, "job");
  assert.equal(e.role, "wallet");
  assert.equal(e.branch, "feature/p2mr-wallet");
  assert.equal(normalize("push", push()).role, "consensus");
});

test("a queued or running job changes the status display only", () => {
  const r = applyEvent(walletHead, normalize("workflow_job", job()));
  assert.equal(r.changed, true);
  assert.equal(r.followUp, null);
  assert.equal(r.state.ci.jobs[0].state, "queued");
  const running = applyEvent(
    r.state,
    normalize("workflow_job", job({ status: "in_progress" })),
  );
  assert.equal(running.followUp, null);
  assert.equal(running.state.ci.jobs[0].state, "in_progress");
  assert.equal(
    milestoneFor({
      ev: normalize("workflow_job", job()),
      state: running.state,
    }),
    null,
  );
});

test("duplicate deliveries do not change state twice", () => {
  const ev = normalize("workflow_job", job({ status: "in_progress" }));
  const once = applyEvent(walletHead, ev);
  const twice = applyEvent(once.state, ev);
  assert.equal(twice.changed, false);
  assert.deepEqual(twice.state, once.state);
  const done = normalize(
    "workflow_run",
    run({ status: "completed", conclusion: "success" }),
  );
  const first = applyEvent(once.state, done);
  assert.equal(first.followUp, "jobs");
  const again = applyEvent(first.state, done);
  assert.equal(again.changed, false);
  assert.equal(again.followUp, null);
});

test("out-of-order deliveries converge to the same state", () => {
  const events = [
    ["workflow_job", job({ status: "queued" })],
    ["workflow_job", job({ status: "in_progress" })],
    ["workflow_job", job({ status: "completed", conclusion: "success" })],
    ["workflow_job", job({ id: 12, name: "lint", status: "queued" })],
    [
      "workflow_job",
      job({ id: 12, name: "lint", status: "completed", conclusion: "failure" }),
    ],
    ["workflow_run", run({ status: "in_progress" })],
    ["workflow_run", run({ status: "completed", conclusion: "failure" })],
  ];
  const ordered = feed(walletHead, events);
  const reversed = feed(walletHead, [...events].reverse());
  const sortByName = (s) => ({
    ...s,
    ci: { ...s.ci, jobs: [...s.ci.jobs].sort((a, b) => a.id - b.id) },
  });
  assert.deepEqual(sortByName(reversed), sortByName(ordered));
  assert.equal(ordered.ci.state, "failure");
  assert.deepEqual(ordered.ci.jobs.map((j) => j.state).sort(), [
    "failure",
    "success",
  ]);
});

test("events for obsolete heads, older runs and older attempts are ignored", () => {
  const current = feed(walletHead, [
    ["workflow_job", job({ run_id: 200, run_attempt: 2 })],
  ]);
  for (const stale of [
    job({
      head_sha: "0".repeat(40),
      status: "completed",
      conclusion: "failure",
    }),
    job({ run_id: 150, status: "completed", conclusion: "failure" }),
    job({
      run_id: 200,
      run_attempt: 1,
      status: "completed",
      conclusion: "failure",
    }),
  ]) {
    const r = applyEvent(current, normalize("workflow_job", stale));
    assert.equal(r.changed, false);
    assert.equal(r.followUp, null);
  }
  const old = applyEvent(
    current,
    normalize(
      "workflow_run",
      run({ id: 150, status: "completed", conclusion: "failure" }),
    ),
  );
  assert.equal(old.changed, false);
  assert.equal(old.followUp, null);
});

test("a new attempt replaces the jobs of the previous attempt", () => {
  const first = feed(walletHead, [
    ["workflow_job", job({ status: "completed", conclusion: "failure" })],
  ]);
  const retry = feed(first, [
    ["workflow_job", job({ run_attempt: 2, status: "queued" })],
  ]);
  assert.equal(retry.ci.attempt, 2);
  assert.deepEqual(
    retry.ci.jobs.map((j) => j.state),
    ["queued"],
  );
});

test("pushes advance the head only in sequence and always ask for a refresh", () => {
  const consensus = {
    head: "a".repeat(40),
    ci: { runId: 1, jobs: [] },
    observed: "2026-12-04T00:00:00Z",
  };
  const chained = applyEvent(consensus, normalize("push", push()));
  assert.equal(chained.state.head, "c".repeat(40));
  assert.equal(chained.state.ci, null);
  assert.equal(chained.state.title, "Merge wallet");
  assert.equal(chained.followUp, "branch");
  const replay = applyEvent(chained.state, normalize("push", push()));
  assert.equal(replay.changed, false);
  assert.equal(replay.followUp, null);
  const stale = applyEvent(
    chained.state,
    normalize("push", push({ before: "0".repeat(40), after: "a".repeat(40) })),
  );
  assert.equal(stale.changed, false);
  assert.equal(stale.state.head, "c".repeat(40));
  assert.equal(stale.followUp, "branch");
  const unknown = applyEvent({}, normalize("workflow_job", job()));
  assert.equal(unknown.changed, false);
  assert.equal(unknown.followUp, "branch");
});

test("merging keeps the most advanced state of each job", () => {
  const a = {
    runId: 5,
    attempt: 1,
    status: "in_progress",
    jobs: [{ id: 1, status: "completed", state: "success" }],
  };
  const b = {
    runId: 5,
    attempt: 1,
    status: "completed",
    conclusion: "success",
    state: "success",
    jobs: [
      { id: 1, status: "in_progress", state: "in_progress" },
      { id: 2, status: "completed", state: "success" },
    ],
  };
  const m = mergeCi(a, b);
  assert.equal(m.status, "completed");
  assert.deepEqual(
    m.jobs.map((j) => j.state),
    ["success", "success"],
  );
  assert.deepEqual(mergeCi(m, m), m);
  assert.equal(mergeCi(a, { ...b, runId: 4 }), a);
  assert.equal(mergeCi(null, b), b);
});

test("an authoritative refresh does not undo a newer event", () => {
  const stored = {
    head: "c".repeat(40),
    ci: null,
    observed: "2026-12-04T10:00:05Z",
  };
  const staleRead = {
    head: "a".repeat(40),
    ci: null,
    observed: "2026-12-04T10:00:00Z",
  };
  assert.equal(fromRefresh(stored, staleRead), stored);
  const newer = { ...staleRead, observed: "2026-12-04T10:00:09Z" };
  assert.equal(fromRefresh(stored, newer).head, "a".repeat(40));
  const same = fromRefresh(
    { ...stored, ci: { runId: 1, attempt: 1, status: "completed", jobs: [] } },
    {
      ...stored,
      observed: "2026-12-04T09:00:00Z",
      ci: { runId: 1, attempt: 1, status: "queued", jobs: [] },
    },
  );
  assert.equal(same.ci.status, "completed");
  assert.equal(fromRefresh({}, staleRead), staleRead);
});

test("a finished run on the current head is worth explaining once per outcome", () => {
  const jobs = [1, 2, 3, 4, 5, 6].map((id) => ({
    id,
    name: "job " + id,
    status: "completed",
    state: "success",
    url: "u" + id,
  }));
  const state = {
    ...walletHead,
    title: "Add fuzz target",
    ci: {
      runId: 100,
      attempt: 1,
      status: "completed",
      conclusion: "success",
      state: "success",
      url: "https://github.com/MagnetonLabs/bitcoin-pq/actions/runs/100",
      jobs,
    },
  };
  const ev = normalize(
    "workflow_run",
    run({ status: "completed", conclusion: "success" }),
  );
  const m = milestoneFor({ ev, state });
  assert.equal(m.key, "ci:feature/p2mr-wallet:" + "b".repeat(40) + ":success");
  assert.equal(
    m.entry.title,
    "Wallet development branch: 6 of 6 checks passed",
  );
  assert.equal(m.entry.role, "wallet");
  assert.equal(m.entry.links[0].url, state.ci.url);
  const failed = {
    ...state,
    ci: {
      ...state.ci,
      conclusion: "failure",
      state: "failure",
      jobs: [
        ...jobs.slice(1),
        { id: 1, name: "lint", status: "completed", state: "failure" },
      ],
    },
  };
  const f = milestoneFor({
    ev: { ...ev, conclusion: "failure" },
    state: failed,
  });
  assert.equal(
    f.entry.title,
    "Wallet development branch: 5 of 6 checks passed, 1 failed",
  );
  assert.deepEqual(f.facts.failedJobs, ["lint"]);
  for (const conclusion of ["cancelled", "skipped", "neutral"])
    assert.equal(
      milestoneFor({
        ev: { ...ev, conclusion },
        state: { ...state, ci: { ...state.ci, conclusion } },
      }),
      null,
    );
  assert.equal(milestoneFor({ ev: { ...ev, runId: 99 }, state }), null);
  assert.equal(
    milestoneFor({ ev: { ...ev, headSha: "0".repeat(40) }, state }),
    null,
  );
  assert.equal(
    milestoneFor({
      ev,
      state: { ...state, ci: { ...state.ci, status: "in_progress" } },
    }),
    null,
  );
});

test("a consensus push that contains the wallet head is a merge milestone", () => {
  const ev = normalize(
    "push",
    push({
      commits: [
        { id: "b".repeat(40), message: "wallet" },
        { id: "c".repeat(40), message: "Merge" },
      ],
    }),
  );
  const m = milestoneFor({
    ev,
    state: { head: "c".repeat(40) },
    walletHead: "b".repeat(40),
  });
  assert.equal(m.key, "merge:" + "b".repeat(40));
  assert.equal(m.entry.role, "consensus");
  assert.equal(
    milestoneFor({
      ev: normalize("push", push()),
      state: {},
      walletHead: "b".repeat(40),
    }),
    null,
  );
  assert.equal(milestoneFor({ ev, state: {}, walletHead: null }), null);
});
