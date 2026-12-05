import Link from "next/link";
import {
  TreeDeciduous,
  Fingerprint,
  Gauge,
  Wallet,
  RadioTower,
  ArrowUpRight,
  MessagesSquare,
} from "lucide-react";
import { compareLinks, pillars, repo, source } from "../lib/content.mjs";
import { db, history } from "../lib/db.mjs";
import { baseline, ciText } from "../lib/brief.mjs";
import Feedback from "./feedback";
export const utc = (t) =>
  new Date(t).toISOString().slice(0, 16).replace("T", " ") + " UTC";
export async function current() {
  const [s] = await history(1);
  if (!s) throw Error("First sync pending");
  return s;
}
export async function previous(day) {
  const [r] =
    await db`select payload from snapshots where day < ${day} order by day desc limit 1`;
  return r?.payload || null;
}
export function Ask({ text }) {
  return (
    <Link href={"/ask?q=" + encodeURIComponent(text)}>Ask about this ↗</Link>
  );
}
export async function Fresh({ s, live }) {
  const [h] = await db`select ok from health where id='github'`;
  return (
    <span>
      Last successful check · {utc(s.checked)}
      {live?.version > s.checked &&
        " · Live GitHub status · " + utc(live.version)}
      {(!h?.ok || Date.now() - Date.parse(s.checked) > 36 * 3600000) &&
        " · Showing last available snapshot"}
    </span>
  );
}
const roleNames = {
  consensus: "Consensus branch",
  wallet: "Wallet development branch",
};
function Milestones({ items }) {
  if (!items?.length) return null;
  return (
    <div className="events">
      {items.map((m) => (
        <div className="finding" key={m.title + m.at}>
          <small>
            {utc(m.at)} · {roleNames[m.role] || m.branch} · {m.network}
          </small>
          <h4>{m.title}</h4>
          <p>{m.sentence}</p>
          <div className="links">
            {m.links.map((link) => (
              <a key={link.url} href={link.url}>
                {link.title} ↗
              </a>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
export function Pillars({ s }) {
  const icons = [TreeDeciduous, Fingerprint, Gauge, Wallet, RadioTower];
  return (
    <section id="pillars">
      <div className="sectionTitle">
        <h2>Five pillars of migration</h2>
        <Link href="/roadmap">Full roadmap ↗</Link>
      </div>
      <div className="cards">
        {pillars.map((p, i) => {
          const Icon = icons[i];
          return (
            <article className="card" key={p.id}>
              <div className="cardtop">
                <Icon size={23} />
              </div>
              <h3>
                <Link href={"/roadmap#" + p.id}>{p.title}</Link>
              </h3>
              <p>{p.description}</p>
              <a className="status" href={source(s, i)}>
                {s.labels[i]} <ArrowUpRight size={13} />
              </a>
            </article>
          );
        })}
      </div>
    </section>
  );
}
export function Update({ s, prev, live, full = false, milestones = [] }) {
  const brief = s.brief || baseline(s);
  return (
    <article className="entry">
      <time dateTime={s.day}>{s.day}</time>
      <div>
        <h3>
          <Link href={"/updates/" + s.day}>{brief.headline}</Link>
        </h3>
        <p>{brief.intro}</p>
        <Milestones items={milestones} />
        {full &&
          brief.items.map((item) => (
            <div className="finding" key={item.title}>
              <h4>{item.title}</h4>
              <p>{item.body}</p>
              <div className="links">
                {item.links.map((link) => (
                  <a key={link.url} href={link.url}>
                    {link.title} ↗
                  </a>
                ))}
              </div>
            </div>
          ))}
        {full &&
          [
            ["Consensus", s.ci],
            ["Wallet", s.walletCI],
          ].map(
            ([name, ci]) =>
              ci && (
                <details key={name}>
                  <summary>
                    {name} CI · {ciText(ci)}
                  </summary>
                  <ul>
                    {ci.jobs?.map((job) => (
                      <li key={job.url}>
                        <a href={job.url}>{job.name}</a> · {job.state}
                      </li>
                    ))}
                  </ul>
                  <a href={ci.url}>GitHub workflow ↗</a>
                </details>
              ),
          )}
        <div className="links">
          {!full && (
            <Link href={"/updates/" + s.day}>
              Read the engineering report ↗
            </Link>
          )}
          {full && (
            <a href={s.url}>Consensus revision {s.sha.slice(0, 10)} ↗</a>
          )}
          {s.wallet && full && (
            <a href={repo + "/commit/" + s.wallet}>
              Wallet revision {s.wallet.slice(0, 10)} ↗
            </a>
          )}
          {s.localTests && (
            <a href={s.localTests.url}>
              {s.localTests.count} local regtest checks passed ↗
            </a>
          )}
          {compareLinks(s, prev, live).map((link) => (
            <a key={link.url} href={link.url}>
              {link.title} ↗
            </a>
          ))}
        </div>
        {full && brief.written && (
          <small>Report text written · {utc(brief.written)}</small>
        )}
      </div>
    </article>
  );
}
export async function Comments({ topic }) {
  const rows =
    await db`select body,created,answer from comments where topic=${topic} and state='public' order by created desc limit 40`;
  return (
    <section className="comments">
      <h3>
        <MessagesSquare size={21} /> Public feedback
      </h3>
      {rows.map((r, i) => (
        <blockquote key={i}>
          {r.body}
          {r.answer && (
            <details>
              <summary>Agent response</summary>
              <p>{r.answer}</p>
            </details>
          )}
          <small>{utc(r.created)}</small>
        </blockquote>
      ))}
      <Feedback topic={topic} />
    </section>
  );
}
// With live status, CI facts follow the newest branch heads reported by
// GitHub events; dated reports pass no live status and stay as recorded.
function ciFact(name, ci, head) {
  return [
    name + (head ? " · " + head.slice(0, 7) : ""),
    ci ? ciText(ci) : head ? "Waiting for a run" : "No run recorded",
    ci?.url || repo + "/actions",
  ];
}
export function Facts({ s, live }) {
  const consensus = live?.consensus,
    wallet = live?.wallet;
  return (
    <div className="facts">
      {[
        ["Network", s.labels[4], source(s, 4)],
        consensus
          ? ciFact("Consensus CI", consensus.ci, consensus.head)
          : ciFact("Consensus CI", s.ci),
        wallet
          ? ciFact("Wallet branch CI", wallet.ci, wallet.head)
          : ciFact("Wallet branch CI", s.walletCI),
        [
          "Release",
          s.releases[0]?.title || "Experimental · unreleased",
          repo + "/releases",
        ],
      ].map(([a, b, l]) => (
        <a href={l} key={a}>
          <small>{a}</small>
          <strong>{b}</strong>
        </a>
      ))}
    </div>
  );
}
