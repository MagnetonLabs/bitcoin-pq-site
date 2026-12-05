// Pure logic for GitHub webhook deliveries: signature check, event filtering,
// ordering-safe status updates and the decision whether a change is worth a
// written milestone. No I/O here, so every rule is unit tested.
import { createHmac, timingSafeEqual } from "node:crypto";

export const repoName = "MagnetonLabs/bitcoin-pq";
export const repoUrl = "https://github.com/" + repoName;
export const workflowName = "PQ CI";
export const workflowFile = "pq-ci.yml";
export const branches = {
  "feature/pq-32.x": "consensus",
  "feature/p2mr-wallet": "wallet",
};
export const roleNames = {
  consensus: "Consensus branch",
  wallet: "Wallet development branch",
};
const explained = new Set(["success", "failure", "timed_out"]);
const stateNames = {
  failure: "failed",
  timed_out: "timed out",
  cancelled: "cancelled",
  in_progress: "running",
};

export function verifySignature(secret, body, header) {
  if (!secret || typeof header !== "string" || !header.startsWith("sha256="))
    return false;
  const given = Buffer.from(header.slice(7), "hex");
  const expected = createHmac("sha256", secret).update(body).digest();
  // timingSafeEqual needs equal lengths; the length of a hex digest is public.
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const rank = (status) =>
  status === "completed" ? 3 : status === "in_progress" ? 2 : 1;
const title = (message) =>
  String(message || "")
    .split("\n")[0]
    .slice(0, 200);
const runUrl = (id) => repoUrl + "/actions/runs/" + id;
const isSha = (s) => typeof s === "string" && /^[0-9a-f]{40}$/.test(s);

export const toJob = (j) => ({
  id: j.id,
  name: String(j.name).slice(0, 120),
  status: j.status,
  state: j.conclusion || j.status,
  url: j.html_url,
});

export function normalize(name, p) {
  if (p?.repository?.full_name !== repoName) return null;
  if (name === "push") {
    if (typeof p.ref !== "string" || !p.ref.startsWith("refs/heads/"))
      return null;
    const branch = p.ref.slice(11);
    if (!branches[branch] || p.deleted || !isSha(p.after)) return null;
    return {
      kind: "push",
      branch,
      role: branches[branch],
      before: p.before,
      after: p.after,
      title: title(p.head_commit?.message),
      url: p.head_commit?.url || repoUrl + "/commit/" + p.after,
      commits: (p.commits || []).slice(0, 50).map((c) => c.id),
    };
  }
  if (name === "workflow_run") {
    const r = p.workflow_run;
    if (!r || !branches[r.head_branch] || !isSha(r.head_sha)) return null;
    const file = String(r.path || "").split("@")[0];
    if (r.name !== workflowName && !file.endsWith("/" + workflowFile))
      return null;
    return {
      kind: "run",
      branch: r.head_branch,
      role: branches[r.head_branch],
      headSha: r.head_sha,
      runId: r.id,
      attempt: r.run_attempt || 1,
      status: r.status,
      conclusion: r.conclusion || null,
      url: runUrl(r.id),
    };
  }
  if (name === "workflow_job") {
    const j = p.workflow_job;
    if (!j || !branches[j.head_branch] || !isSha(j.head_sha)) return null;
    if (j.workflow_name !== workflowName) return null;
    return {
      kind: "job",
      branch: j.head_branch,
      role: branches[j.head_branch],
      headSha: j.head_sha,
      runId: j.run_id,
      attempt: j.run_attempt || 1,
      job: toJob(j),
    };
  }
  return null;
}

function mergeJobs(a, b) {
  const key = (j) => j.id ?? j.name;
  const out = a.map((j) => {
    const other = b.find((x) => key(x) === key(j));
    return other && rank(other.status) > rank(j.status) ? other : j;
  });
  for (const j of b) if (!a.some((x) => key(x) === key(j))) out.push(j);
  return out;
}

// Combine two observations of CI for one head. A newer run or attempt wins;
// within one attempt every job and the run itself only move forward.
export function mergeCi(a, b) {
  if (!a) return b;
  if (!b) return a;
  const order = (x) => [x.runId ?? -1, x.attempt ?? 1];
  const [ar, aa] = order(a),
    [br, ba] = order(b);
  if (br !== ar) return br > ar ? b : a;
  if (ba !== aa) return ba > aa ? b : a;
  const run =
    rank(b.status) > rank(a.status) ||
    (rank(b.status) === rank(a.status) && !a.conclusion && b.conclusion)
      ? b
      : a;
  return {
    ...a,
    status: run.status,
    conclusion: run.conclusion || null,
    state: run.conclusion || run.status,
    url: a.url || b.url,
    jobs: mergeJobs(a.jobs || [], b.jobs || []),
  };
}

function incoming(ev) {
  if (ev.kind === "run")
    return {
      runId: ev.runId,
      attempt: ev.attempt,
      status: ev.status,
      conclusion: ev.conclusion,
      state: ev.conclusion || ev.status,
      url: ev.url,
      jobs: [],
    };
  const status = ev.job.status === "completed" ? "in_progress" : ev.job.status;
  return {
    runId: ev.runId,
    attempt: ev.attempt,
    status,
    conclusion: null,
    state: status,
    url: runUrl(ev.runId),
    jobs: [ev.job],
  };
}

// Apply one delivery to the stored state of its branch. Returns the next state,
// whether it changed, and which authoritative GitHub read should follow.
export function applyEvent(state, ev, now = new Date().toISOString()) {
  state = state || {};
  if (ev.kind === "push") {
    if (state.head === ev.after)
      return { state, changed: false, followUp: null };
    if (!state.head || state.head === ev.before)
      return {
        state: {
          head: ev.after,
          title: ev.title,
          url: ev.url,
          ci: null,
          observed: now,
        },
        changed: true,
        followUp: "branch",
      };
    // Not the next push in sequence: an old replay or a missed delivery.
    // Only the GitHub API can say which head is current.
    return { state, changed: false, followUp: "branch" };
  }
  if (!state.head) return { state, changed: false, followUp: "branch" };
  if (ev.headSha !== state.head)
    return { state, changed: false, followUp: null };
  const ci = mergeCi(state.ci, incoming(ev));
  if (JSON.stringify(ci) === JSON.stringify(state.ci))
    return { state, changed: false, followUp: null };
  const finished =
    ev.kind === "run" &&
    ev.status === "completed" &&
    ci.runId === ev.runId &&
    ci.attempt === ev.attempt;
  return {
    state: { ...state, ci },
    changed: true,
    followUp: finished ? "jobs" : null,
  };
}

// Merge a fresh read from the GitHub API (daily sync or event follow-up) into
// stored state without undoing a head that a later delivery already reported.
export function fromRefresh(stored, fresh) {
  if (!stored?.head) return fresh;
  if (stored.head === fresh.head)
    return {
      ...stored,
      title: fresh.title || stored.title,
      url: fresh.url || stored.url,
      ci: mergeCi(stored.ci, fresh.ci),
      observed:
        stored.observed > fresh.observed ? stored.observed : fresh.observed,
    };
  return stored.observed > fresh.observed ? stored : fresh;
}

export function jobSummary(ci) {
  const jobs = (ci?.jobs || []).filter((j) => j.state !== "skipped");
  const passed = jobs.filter((j) => j.state === "success").length;
  const rest = new Map();
  for (const j of jobs)
    if (j.state !== "success") rest.set(j.state, (rest.get(j.state) || 0) + 1);
  return (
    passed +
    " of " +
    jobs.length +
    " checks passed" +
    [...rest]
      .map(
        ([s, n]) => ", " + n + " " + (stateNames[s] || s.replaceAll("_", " ")),
      )
      .join("")
  );
}

// Decide whether a delivery, after any follow-up read, marks a milestone worth
// a written explanation. The key deduplicates: one milestone per outcome.
export function milestoneFor({ ev, state, walletHead }) {
  if (ev.kind === "run") {
    const ci = state?.ci;
    if (
      !ci ||
      ev.headSha !== state.head ||
      ci.runId !== ev.runId ||
      ci.status !== "completed" ||
      !explained.has(ci.conclusion)
    )
      return null;
    const label = roleNames[ev.role];
    return {
      key: ["ci", ev.branch, state.head, ci.conclusion].join(":"),
      entry: {
        title: label + ": " + jobSummary(ci),
        role: ev.role,
        branch: ev.branch,
        links: [
          { title: "GitHub workflow run", url: ci.url },
          {
            title: "Revision " + state.head.slice(0, 10),
            url: repoUrl + "/commit/" + state.head,
          },
        ],
      },
      facts: {
        kind: "Test run finished",
        branch: ev.branch,
        branchRole: label,
        revision: state.head,
        commitTitle: state.title || null,
        result: jobSummary(ci),
        conclusion: ci.conclusion,
        failedJobs: ci.jobs
          .filter((j) => j.state === "failure" || j.state === "timed_out")
          .map((j) => j.name),
        jobs: ci.jobs
          .slice(0, 40)
          .map((j) => ({ name: j.name, state: j.state })),
      },
    };
  }
  if (
    ev.kind === "push" &&
    ev.role === "consensus" &&
    walletHead &&
    (ev.after === walletHead || ev.commits.includes(walletHead))
  )
    return {
      key: "merge:" + walletHead,
      entry: {
        title: "Wallet development branch merged into the consensus branch",
        role: "consensus",
        branch: ev.branch,
        links: [
          { title: "Merge revision " + ev.after.slice(0, 10), url: ev.url },
          ...(isSha(ev.before) &&
          !/^0+$/.test(ev.before) &&
          ev.before !== ev.after
            ? [
                {
                  title: "Compare commits",
                  url: repoUrl + "/compare/" + ev.before + "..." + ev.after,
                },
              ]
            : []),
          {
            title: "Wallet revision " + walletHead.slice(0, 10),
            url: repoUrl + "/commit/" + walletHead,
          },
        ],
      },
      facts: {
        kind: "Wallet branch merged",
        branch: ev.branch,
        branchRole: roleNames.consensus,
        revision: ev.after,
        commitTitle: ev.title,
        walletRevision: walletHead,
      },
    };
  return null;
}
