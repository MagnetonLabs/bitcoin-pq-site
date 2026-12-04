import { AsyncLocalStorage } from "node:async_hooks";
export const syncAuth = new AsyncLocalStorage();
import { db } from "./db.mjs";
import { branch, pillars, repo, statusLabels } from "./content.mjs";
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
export async function snapshot() {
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
    ci:
      runs.workflow_runs
        .filter((r) => r.head_sha === sha)
        .sort((a, b) => b.id - a.id)
        .map((r) => ({
          state: r.conclusion || r.status,
          url: r.html_url,
        }))[0] || null,
    prs: prs.map(pr),
    merged: merged.filter((p) => p.merged_at).map(pr),
    releases: releases
      .filter((r) => !r.draft)
      .map((r) => ({ title: r.tag_name, url: r.html_url })),
    wallet:
      heads.find((h) => h.name === "feature/p2mr-wallet")?.commit.sha || null,
    compare: prev ? repo + "/compare/" + prev.payload.sha + "..." + sha : null,
    change: !prev
      ? "First observation"
      : prev.payload.sha === sha
        ? "Same branch head"
        : "New branch head",
  };
  await db.begin(async (sql) => {
    await sql`insert into snapshots values(${day},${sql.json(s)}) on conflict(day) do update set payload=excluded.payload where snapshots.payload->>'checked'<excluded.payload->>'checked'`;
    await sql`insert into health values('github',now(),true,null) on conflict(id) do update set checked=now(),ok=true,detail=null`;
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
