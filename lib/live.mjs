// GitHub webhook receiver and live branch/CI status store. Deliveries update
// the dashboard at once; finished runs and merges may add one written
// milestone to the UTC-dated report. The daily sync remains the safety net.
import { db, budget } from "./db.mjs";
import { github, ciFor, sync } from "./sync.mjs";
import { writeMilestone } from "./brief.mjs";
import { statusLabels } from "./content.mjs";
import {
  applyEvent,
  branches,
  fromRefresh,
  mergeCi,
  milestoneFor,
  normalize,
  toJob,
  verifySignature,
  workflowFile,
} from "./events.mjs";

const maxBody = 2 * 1024 * 1024;
export const limits = { refreshesPerHour: 40, milestonesPerDay: 8 };
const walletBranch = Object.keys(branches).find(
  (b) => branches[b] === "wallet",
);

async function rawBody(request) {
  const declared = Number(request.headers.get("content-length"));
  if (declared > maxBody) throw Error("Body too large");
  const parts = [];
  let n = 0;
  for await (const chunk of request.body || []) {
    n += chunk.length;
    if (n > maxBody) throw Error("Body too large");
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}

async function update(branch, change) {
  return db.begin(async (sql) => {
    await sql`insert into live(branch,state) values(${branch},'{}') on conflict do nothing`;
    const [row] =
      await sql`select state from live where branch=${branch} for update`;
    const next = change(row.state);
    if (next && JSON.stringify(next) !== JSON.stringify(row.state))
      await sql`update live set state=${sql.json(next)}, updated=now() where branch=${branch}`;
    return next || row.state;
  });
}

export async function refreshBranch(branch) {
  const observed = new Date().toISOString();
  const commit = await github("/commits/" + encodeURIComponent(branch));
  const runs = await github(
    "/actions/workflows/" +
      workflowFile +
      "/runs?head_sha=" +
      commit.sha +
      "&per_page=5",
  );
  const fresh = {
    head: commit.sha,
    title: commit.commit.message.split("\n")[0].slice(0, 200),
    url: commit.html_url,
    ci: await ciFor(commit.sha, runs),
    observed,
  };
  return update(branch, (stored) => fromRefresh(stored, fresh));
}

async function refreshJobs(ev) {
  const { jobs } = await github(
    "/actions/runs/" +
      ev.runId +
      "/attempts/" +
      ev.attempt +
      "/jobs?per_page=100",
  );
  const fetched = {
    runId: ev.runId,
    attempt: ev.attempt,
    status: ev.status,
    conclusion: ev.conclusion,
    state: ev.conclusion || ev.status,
    url: ev.url,
    jobs: jobs.map(toJob),
  };
  return update(ev.branch, (stored) =>
    stored.head === ev.headSha
      ? { ...stored, ci: mergeCi(stored.ci, fetched) }
      : null,
  );
}

export async function publishMilestone(m) {
  const day = new Date().toISOString().slice(0, 10);
  const [claimed] =
    await db`insert into milestones(key,day) values(${m.key},${day}) on conflict do nothing returning key`;
  if (!claimed) return false;
  try {
    if (!(await budget("milestone-writer", limits.milestonesPerDay, 86400)))
      throw Error("Daily milestone budget reached");
    let [snap] =
      await db`select payload->'labels' as labels from snapshots where day=${day}`;
    if (!snap) {
      // Before the daily sync the UTC day has no report yet: create it first.
      await sync();
      [snap] =
        await db`select payload->'labels' as labels from snapshots where day=${day}`;
    }
    const network = snap?.labels?.[4] || statusLabels[4];
    const sentence = await writeMilestone({ ...m.facts, network });
    await db`update milestones set entry=${db.json({ ...m.entry, network, sentence, at: new Date().toISOString() })} where key=${m.key}`;
    return true;
  } catch (e) {
    // Release the claim; the live status is already stored. A later genuine
    // event may retry within the daily budget.
    await db`delete from milestones where key=${m.key} and entry is null`;
    throw e;
  }
}

async function followUp(ev, kind) {
  if (!(await budget("github-refresh", limits.refreshesPerHour))) return;
  const state =
    kind === "jobs" ? await refreshJobs(ev) : await refreshBranch(ev.branch);
  let walletHead = null;
  if (ev.kind === "push" && ev.role === "consensus") {
    const [w] = await db`select coalesce(
      (select state->>'head' from live where branch=${walletBranch}),
      (select payload->>'wallet' from snapshots order by day desc limit 1)) as head`;
    walletHead = w?.head || null;
  }
  const m = milestoneFor({ ev, state, walletHead });
  if (m) await publishMilestone(m);
}

export async function receive(request, { defer }) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) return new Response(null, { status: 503 });
  let body;
  try {
    body = await rawBody(request);
  } catch {
    return new Response(null, { status: 413 });
  }
  if (
    !verifySignature(secret, body, request.headers.get("x-hub-signature-256"))
  )
    return new Response(null, { status: 401 });
  const name = request.headers.get("x-github-event");
  const delivery = request.headers.get("x-github-delivery");
  if (!name || !delivery || delivery.length > 100)
    return new Response(null, { status: 400 });
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (name === "ping") return Response.json({ ok: true });
  const ev = normalize(name, payload);
  if (!ev) return Response.json({ ignored: true }, { status: 202 });
  const result = await db.begin(async (sql) => {
    await sql`delete from github_deliveries where received < now() - interval '14 days'`;
    const [fresh] =
      await sql`insert into github_deliveries(id,event) values(${delivery},${name}) on conflict do nothing returning id`;
    if (!fresh) return { duplicate: true };
    await sql`insert into live(branch,state) values(${ev.branch},'{}') on conflict do nothing`;
    const [row] =
      await sql`select state from live where branch=${ev.branch} for update`;
    const r = applyEvent(row.state, ev);
    if (r.changed)
      await sql`update live set state=${sql.json(r.state)}, updated=now() where branch=${ev.branch}`;
    return { changed: r.changed, followUp: r.followUp };
  });
  if (result.followUp)
    defer(() =>
      followUp(ev, result.followUp).catch((e) =>
        console.error("GitHub " + name + " follow-up failed: " + e.message),
      ),
    );
  return Response.json({ ok: true, ...result }, { status: 202 });
}

// Pages stay up on a database without the new tables (before schema.sql is
// applied): they then show the daily snapshot as before.
const missingTable = (e) => {
  if (e?.code === "42P01") return null;
  throw e;
};
export async function liveStatus() {
  return (await readLive().catch(missingTable)) || { version: null };
}
async function readLive() {
  const rows = await db`select branch,state,updated from live`;
  const [m] =
    await db`select max(entry->>'at') as at from milestones where entry is not null`;
  const [s] =
    await db`select max(payload->>'checked') as checked from snapshots`;
  const out = {};
  for (const r of rows)
    if (branches[r.branch] && r.state.head)
      out[branches[r.branch]] = {
        ...r.state,
        updated: r.updated.toISOString(),
      };
  const stamps = [
    ...rows.map((r) => r.updated.toISOString()),
    m?.at,
    s?.checked,
  ].filter(Boolean);
  out.version = stamps.sort().at(-1) || null;
  return out;
}

export async function milestonesFor(day) {
  const rows =
    await db`select entry from milestones where day=${day} and entry is not null order by entry->>'at'`.catch(
      missingTable,
    );
  return (rows || []).map((r) => r.entry);
}
