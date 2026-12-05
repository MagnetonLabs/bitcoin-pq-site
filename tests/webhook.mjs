// End-to-end check of the GitHub webhook against a disposable local Postgres.
// GitHub and the model gateway are faked; no network traffic leaves the test.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const hasPostgres = spawnSync("initdb", ["--version"]).status === 0;
const secret = "test-webhook-secret";
const A = "a".repeat(40),
  B = "b".repeat(40),
  C = "c".repeat(40);
const repository = { full_name: "MagnetonLabs/bitcoin-pq" };
const day = new Date().toISOString().slice(0, 10);

let dir, db, receive, liveStatus, milestonesFor;
const github = { calls: 0, heads: {}, runs: {}, jobs: {} };
const model = { calls: 0, fail: false };
const pending = [];
const defer = (f) => pending.push(f());
let delivery = 0;

function request(event, payload, { sign = secret, id } = {}) {
  const body = JSON.stringify(payload);
  const headers = {
    "content-type": "application/json",
    "x-github-event": event,
    "x-github-delivery": id || "delivery-" + ++delivery,
  };
  if (sign)
    headers["x-hub-signature-256"] =
      "sha256=" + createHmac("sha256", sign).update(body).digest("hex");
  return new Request("https://site.test/api/github", {
    method: "POST",
    headers,
    body,
  });
}
async function send(...args) {
  const r = await receive(request(...args), { defer });
  await Promise.allSettled(pending.splice(0));
  return { status: r.status, body: r.status < 300 ? await r.json() : null };
}
const job = (over) => ({
  action: over.status,
  repository,
  workflow_job: {
    id: 1,
    run_id: 100,
    run_attempt: 1,
    head_sha: B,
    head_branch: "feature/p2mr-wallet",
    workflow_name: "PQ CI",
    status: "queued",
    conclusion: null,
    name: "job 1",
    html_url:
      "https://github.com/MagnetonLabs/bitcoin-pq/actions/runs/100/job/1",
    ...over,
  },
});
const run = (over) => ({
  action: over.status,
  repository,
  workflow_run: {
    id: 100,
    run_attempt: 1,
    name: "PQ CI",
    path: ".github/workflows/pq-ci.yml",
    head_sha: B,
    head_branch: "feature/p2mr-wallet",
    status: "completed",
    conclusion: "success",
    html_url: "https://github.com/MagnetonLabs/bitcoin-pq/actions/runs/100",
    ...over,
  },
});
const apiJobs = (n, failed = []) =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    name: "job " + (i + 1),
    status: "completed",
    conclusion: failed.includes(i + 1) ? "failure" : "success",
    html_url:
      "https://github.com/MagnetonLabs/bitcoin-pq/actions/runs/x/job/" +
      (i + 1),
  }));

test.before(async () => {
  if (!hasPostgres) return;
  dir = await mkdtemp(join(tmpdir(), "pq-webhook-pg-"));
  const port = 42000 + Math.floor(Math.random() * 17000);
  const sh = (name, args) => {
    const r = spawnSync(name, args, { encoding: "utf8" });
    if (r.status !== 0) throw Error(name + " failed: " + r.stderr);
  };
  sh("initdb", [
    "-D",
    dir + "/db",
    "--username=pqtest",
    "--auth-local=trust",
    "--no-locale",
  ]);
  sh("pg_ctl", [
    "-D",
    dir + "/db",
    "-l",
    dir + "/log",
    "-o",
    "-k '" + dir + "' -p " + port + " -c listen_addresses=''",
    "-w",
    "start",
  ]);
  Object.assign(process.env, {
    PQ_LOCAL_SOCKET: dir,
    PQ_LOCAL_PORT: String(port),
    NODE_ENV: "test",
    GITHUB_WEBHOOK_SECRET: secret,
    AI_GATEWAY_API_KEY: "test",
  });
  delete process.env.DATABASE_URL;
  delete process.env.GH_READ_TOKEN;
  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(String(url));
    if (u.hostname === "ai-gateway.vercel.sh") {
      model.calls++;
      model.last = JSON.parse(opts.body);
      if (model.fail) return new Response(null, { status: 503 });
      return Response.json({
        choices: [
          {
            message: {
              content:
                "Every wallet branch check passed on regtest, so the experimental migration code is now exercised by the full test suite.",
            },
          },
        ],
      });
    }
    assert.equal(u.hostname, "api.github.com");
    github.calls++;
    const path = decodeURIComponent(
      u.pathname.replace("/repos/MagnetonLabs/bitcoin-pq", ""),
    );
    let m;
    if ((m = path.match(/^\/commits\/(.+)$/))) {
      const sha = github.heads[m[1]];
      return Response.json({
        sha,
        html_url: "https://github.com/MagnetonLabs/bitcoin-pq/commit/" + sha,
        commit: { message: "Head of " + m[1] + "\n\nbody" },
      });
    }
    if (path === "/actions/workflows/pq-ci.yml/runs")
      return Response.json({
        workflow_runs: github.runs[u.searchParams.get("head_sha")] || [],
      });
    if ((m = path.match(/^\/actions\/runs\/(\d+)\/attempts\/(\d+)\/jobs$/)))
      return Response.json({ jobs: github.jobs[m[1] + "/" + m[2]] || [] });
    throw Error("Unexpected GitHub path " + path);
  };
  ({ db } = await import("../lib/db.mjs"));
  await db.unsafe(
    await readFile(new URL("../scripts/schema.sql", import.meta.url), "utf8"),
  );
  await db`insert into snapshots values(${day}, ${db.json({ day, checked: new Date(Date.now() - 3600000).toISOString(), sha: A, labels: ["", "", "", "", "Regtest only"], prs: [], merged: [], releases: [] })})`;
  ({ receive, liveStatus, milestonesFor } = await import("../lib/live.mjs"));
});

test.after(async () => {
  if (!hasPostgres) return;
  await db.end();
  spawnSync("pg_ctl", ["-D", dir + "/db", "-w", "stop"]);
  await rm(dir, { recursive: true, force: true });
});

test(
  "webhook deliveries refresh live status and write each milestone once",
  { skip: !hasPostgres && "initdb not installed" },
  async (t) => {
    await t.test(
      "unsigned, wrongly signed and unconfigured requests are rejected",
      async () => {
        assert.equal(
          (await send("ping", { repository }, { sign: null })).status,
          401,
        );
        assert.equal(
          (await send("ping", { repository }, { sign: "wrong" })).status,
          401,
        );
        delete process.env.GITHUB_WEBHOOK_SECRET;
        assert.equal((await send("ping", { repository })).status, 503);
        process.env.GITHUB_WEBHOOK_SECRET = secret;
        assert.equal((await send("ping", { repository })).status, 200);
        const huge = request("push", {
          repository,
          pad: "x".repeat(3 * 1024 * 1024),
        });
        assert.equal((await receive(huge, { defer })).status, 413);
      },
    );

    await t.test("other repositories cause no work", async () => {
      const r = await send("workflow_job", {
        ...job({}),
        repository: { full_name: "someone/else" },
      });
      assert.equal(r.status, 202);
      assert.equal(r.body.ignored, true);
      assert.equal(github.calls, 0);
      assert.equal(
        (await db`select count(*)::int as n from github_deliveries`)[0].n,
        0,
      );
    });

    await t.test("a queued job updates status without the model", async () => {
      github.heads["feature/p2mr-wallet"] = B;
      github.runs[B] = [
        {
          id: 100,
          head_sha: B,
          run_attempt: 1,
          status: "queued",
          conclusion: null,
          html_url:
            "https://github.com/MagnetonLabs/bitcoin-pq/actions/runs/100",
        },
      ];
      github.jobs["100/1"] = [
        { ...apiJobs(1)[0], status: "queued", conclusion: null },
      ];
      const r = await send("workflow_job", job({ status: "queued" }), {
        id: "same",
      });
      assert.equal(r.status, 202);
      assert.equal(
        github.calls,
        3,
        "first delivery for an unknown head reads the branch once",
      );
      const live = await liveStatus();
      assert.equal(live.wallet.head, B);
      assert.equal(live.wallet.ci.jobs[0].state, "queued");
      assert.equal(model.calls, 0);
    });

    await t.test("the same delivery twice is processed once", async () => {
      const before = (await liveStatus()).version;
      const r = await send("workflow_job", job({ status: "queued" }), {
        id: "same",
      });
      assert.equal(r.body.duplicate, true);
      assert.equal(github.calls, 3);
      assert.equal((await liveStatus()).version, before);
    });

    await t.test("a running job changes the display only", async () => {
      await send("workflow_job", job({ status: "in_progress" }));
      const live = await liveStatus();
      assert.equal(live.wallet.ci.jobs[0].state, "in_progress");
      assert.equal(github.calls, 3);
      assert.equal(model.calls, 0);
    });

    await t.test(
      "a finished run reads all jobs and writes one milestone",
      async () => {
        github.jobs["100/1"] = apiJobs(6);
        await send("workflow_run", run({}));
        assert.equal(github.calls, 4);
        assert.equal(model.calls, 1);
        assert.equal(model.last.model, "anthropic/claude-sonnet-5.5");
        assert.match(model.last.messages[1].content, /Regtest only/);
        const [m] = await milestonesFor(day);
        assert.equal(
          m.title,
          "Wallet development branch: 6 of 6 checks passed",
        );
        assert.equal(m.network, "Regtest only");
        assert.equal(m.role, "wallet");
        assert.match(m.sentence, /regtest/);
        assert.equal(
          m.links[0].url,
          "https://github.com/MagnetonLabs/bitcoin-pq/actions/runs/100",
        );
        assert.equal((await liveStatus()).wallet.ci.state, "success");
      },
    );

    await t.test(
      "replays and same-outcome reruns do not call the model again",
      async () => {
        const version = (await liveStatus()).version;
        const replay = await send("workflow_run", run({}));
        assert.equal(replay.body.changed, false);
        assert.equal(github.calls, 4, "a replayed finished run reads nothing");
        assert.equal((await liveStatus()).version, version);
        github.jobs["100/2"] = apiJobs(6);
        await send("workflow_run", run({ run_attempt: 2 }));
        assert.equal(model.calls, 1);
        assert.equal((await milestonesFor(day)).length, 1);
      },
    );

    await t.test(
      "a model failure still updates status and keeps earlier findings",
      async () => {
        const [first] = await milestonesFor(day);
        github.heads["feature/p2mr-wallet"] = C;
        github.runs[C] = [
          {
            id: 101,
            head_sha: C,
            run_attempt: 1,
            status: "queued",
            conclusion: null,
            html_url:
              "https://github.com/MagnetonLabs/bitcoin-pq/actions/runs/101",
          },
        ];
        await send("push", {
          ref: "refs/heads/feature/p2mr-wallet",
          before: B,
          after: C,
          repository,
          commits: [{ id: C }],
          head_commit: { id: C, message: "Next wallet change" },
        });
        assert.equal((await liveStatus()).wallet.head, C);
        model.fail = true;
        github.jobs["101/1"] = apiJobs(6, [2]);
        await send(
          "workflow_run",
          run({
            id: 101,
            head_sha: C,
            conclusion: "failure",
            html_url:
              "https://github.com/MagnetonLabs/bitcoin-pq/actions/runs/101",
          }),
        );
        model.fail = false;
        assert.equal(model.calls, 2);
        const live = await liveStatus();
        assert.equal(live.wallet.ci.state, "failure");
        assert.equal(
          live.wallet.ci.jobs.filter((j) => j.state === "failure").length,
          1,
        );
        const all = await milestonesFor(day);
        assert.deepEqual(all, [first]);
      },
    );

    await t.test("late events for an obsolete head are ignored", async () => {
      const calls = github.calls;
      await send(
        "workflow_job",
        job({ status: "completed", conclusion: "failure" }),
      );
      await send("workflow_run", run({ conclusion: "failure" }));
      const live = await liveStatus();
      assert.equal(live.wallet.head, C);
      assert.equal(github.calls, calls);
      assert.equal(model.calls, 2);
    });

    await t.test("the daily writer budget caps model calls", async () => {
      github.heads["feature/pq-32.x"] = A;
      github.runs[A] = [];
      await send("push", {
        ref: "refs/heads/feature/pq-32.x",
        before: "0".repeat(40),
        after: A,
        repository,
        commits: [],
        head_commit: { id: A, message: "Consensus" },
      });
      await db`update usage_windows set n = 1000 where id = 'milestone-writer'`;
      github.jobs["300/1"] = apiJobs(3);
      await send(
        "workflow_run",
        run({ id: 300, head_sha: A, head_branch: "feature/pq-32.x" }),
      );
      assert.equal(model.calls, 2);
      assert.equal((await liveStatus()).consensus.ci.state, "success");
      assert.equal(
        (await db`select count(*)::int as n from milestones`)[0].n,
        1,
      );
    });
  },
);
