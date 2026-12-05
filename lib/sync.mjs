import recordedTests from "../public/reports/index.json" with { type: "json" };
import { AsyncLocalStorage } from "node:async_hooks";
export const syncAuth = new AsyncLocalStorage();
import { writeBrief } from "./brief.mjs";
import { db } from "./db.mjs";
import {
  branch,
  compareLinks,
  pillars,
  repo,
  statusLabels,
} from "./content.mjs";
import { fromRefresh, toJob } from "./events.mjs";
const base = "https://api.github.com/repos/MagnetonLabs/bitcoin-pq";
export async function github(path) {
  const token = syncAuth.getStore() || process.env.GH_READ_TOKEN;
  const res = await fetch(base + path, {
    headers: {
      Accept: "application/vnd.github+json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw Error("GitHub HTTP " + res.status);
  return res.json();
}
export async function ciFor(sha, runs) {
  const run = runs.workflow_runs
    .filter((r) => r.head_sha === sha)
    .sort((a, b) => b.id - a.id)[0];
  if (!run) return null;
  const jobs = await github(
    "/actions/runs/" +
      run.id +
      "/attempts/" +
      run.run_attempt +
      "/jobs?per_page=100",
  );
  return {
    runId: run.id,
    attempt: run.run_attempt,
    status: run.status,
    conclusion: run.conclusion || null,
    state: run.conclusion || run.status,
    url: run.html_url,
    jobs: jobs.jobs.map(toJob),
  };
}
async function changes(from, to, day) {
  if (from === to) return [];
  if (from)
    return (
      await github("/compare/" + from + "..." + to + "?per_page=100")
    ).commits.reverse();
  return github(
    "/commits?sha=" + to + "&since=" + day + "T00:00:00Z&per_page=100",
  );
}
export async function snapshot() {
  const observed = new Date().toISOString();
  const commit = await github("/commits/" + encodeURIComponent(branch)),
    sha = commit.sha;
  const [file, runs, prs, releases, heads, merged] = await Promise.all([
    github("/contents/doc/pq/spec.md?ref=" + sha),
    github("/actions/workflows/pq-ci.yml/runs?head_sha=" + sha + "&per_page=5"),
    github("/pulls?state=open&base=" + encodeURIComponent(branch)),
    github("/releases?per_page=5"),
    github("/branches?per_page=100"),
    github(
      "/pulls?state=closed&sort=updated&direction=desc&per_page=50&base=" +
        encodeURIComponent(branch),
    ),
  ]);
  const spec = Buffer.from(file.content, "base64").toString(),
    lines = spec.split("\n");
  const supported = [
    /Pay-to-Merkle-Root outputs.*Implemented/i,
    /signature opcode.*Implemented/i,
    /other architectures have not been measured/i,
    /wallet does not create/i,
    /main, testnet3, testnet4, signet.*Never active/i,
  ];
  const labels = supported.map((re, i) =>
    re.test(spec) ? statusLabels[i] : "Evidence needs review",
  );
  const now = new Date().toISOString(),
    day = now.slice(0, 10);
  const [prev] =
    await db`select payload from snapshots where day < ${day} order by day desc limit 1`;
  const pr = (p) => ({
    number: p.number,
    title: p.title,
    url: p.html_url,
    head: p.head?.ref,
    mergedAt: p.merged_at,
  });
  const s = {
    day,
    checked: now,
    sha,
    title: commit.commit.message.split("\n")[0],
    url: commit.html_url,
    branch,
    labels,
    lines: pillars.map((p) =>
      Math.max(1, lines.findIndex((l) => l.startsWith(p.section)) + 1),
    ),
    spec,
    ci: null,
    prs: prs.map(pr),
    merged: merged.filter((p) => p.merged_at).map(pr),
    releases: releases
      .filter((r) => !r.draft)
      .map((r) => ({ title: r.tag_name, url: r.html_url })),
    wallet:
      heads.find((h) => h.name === "feature/p2mr-wallet")?.commit.sha || null,
    compare: null,
    change: !prev
      ? "First observation"
      : prev.payload.sha === sha
        ? "Same branch head"
        : "New branch head",
  };
  const prior = prev?.payload;
  // Only a branch that moved gets a compare link (see compareLinks).
  s.compare = compareLinks(s, prior)[0]?.url || null;
  const [sameDay] = await db`select payload from snapshots where day = ${day}`;
  const walletRuns =
    s.wallet &&
    github(
      "/actions/workflows/pq-ci.yml/runs?head_sha=" + s.wallet + "&per_page=5",
    );
  const [forkCI, walletCI, walletSpec, trackedChanges, walletChanges] =
    await Promise.all([
      ciFor(sha, runs),
      walletRuns && Promise.resolve(walletRuns).then((r) => ciFor(s.wallet, r)),
      s.wallet && github("/contents/doc/pq/spec.md?ref=" + s.wallet),
      changes(prior?.sha, sha, day),
      s.wallet ? changes(prior?.wallet || sha, s.wallet, day) : [],
    ]);
  s.ci = forkCI;
  s.walletCI = walletCI;
  const walletText =
    walletSpec && Buffer.from(walletSpec.content, "base64").toString();
  const walletSection = walletText
    ?.split("\n")
    .findIndex((l) => l.startsWith("### Moving coins to P2MR addresses"));
  if (
    walletSection >= 0 &&
    walletText.includes("migratetop2mr") &&
    walletText.includes('createwalletdescriptor "p2mr"')
  ) {
    s.walletEvidence =
      repo + "/blob/" + s.wallet + "/doc/pq/spec.md#L" + (walletSection + 1);
    s.labels[3] = "Migration RPC on wallet branch";
  }
  const local = recordedTests[s.wallet];
  if (local) s.localTests = local;
  const activity = [
    [trackedChanges, "Consensus branch"],
    [walletChanges, "Wallet development branch"],
  ].flatMap(([commits, branchName]) =>
    commits.slice(0, 80).map((c) => ({
      title: c.commit.message.split("\n")[0],
      url: c.html_url,
      detail: branchName + ". " + c.commit.message.slice(0, 500),
    })),
  );
  if (s.walletEvidence)
    activity.unshift({
      title: "Wallet migration specification",
      url: s.walletEvidence,
      detail:
        "Separate wallet development branch. " +
        walletText
          .split("\n")
          .slice(walletSection, walletSection + 24)
          .join("\n"),
    });
  s.brief = await writeBrief(s, prior, activity, sameDay?.payload.brief);
  await db.begin(async (sql) => {
    await sql`insert into snapshots values(${day},${sql.json(s)}) on conflict(day) do update set payload=excluded.payload where snapshots.payload->>'checked'<excluded.payload->>'checked'`;
    await sql`insert into health values('github',now(),true,null) on conflict(id) do update set checked=now(),ok=true,detail=null`;
    // The daily read also repairs live status after missed webhook deliveries.
    for (const [name, fresh] of [
      [branch, { head: sha, title: s.title, url: s.url, ci: forkCI, observed }],
      [
        "feature/p2mr-wallet",
        s.wallet && {
          head: s.wallet,
          url: repo + "/commit/" + s.wallet,
          ci: walletCI,
          observed,
        },
      ],
    ]) {
      if (!fresh) continue;
      await sql`insert into live(branch,state) values(${name},'{}') on conflict do nothing`;
      const [row] =
        await sql`select state from live where branch=${name} for update`;
      const next = fromRefresh(row.state, fresh);
      if (JSON.stringify(next) !== JSON.stringify(row.state))
        await sql`update live set state=${sql.json(next)}, updated=now() where branch=${name}`;
    }
  });
  return s;
}
export async function sync() {
  try {
    return await snapshot();
  } catch (e) {
    await db`insert into health values('github',now(),false,${e.message.slice(0, 150)}) on conflict(id) do update set checked=now(),ok=false,detail=excluded.detail`;
    throw e;
  }
}
