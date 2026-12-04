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
import { pillars, repo, source } from "../lib/content.mjs";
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
export function Ask({ text }) {
  return (
    <Link href={"/ask?q=" + encodeURIComponent(text)}>Ask about this ↗</Link>
  );
}
export async function Fresh({ s }) {
  const [h] = await db`select ok from health where id='github'`;
  return (
    <span>
      Last successful check · {utc(s.checked)}
      {(!h?.ok || Date.now() - Date.parse(s.checked) > 36 * 3600000) &&
        " · Showing last available snapshot"}
    </span>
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
export function Update({ s, full = false }) {
  const brief = s.brief || baseline(s);
  return (
    <article className="entry">
      <time dateTime={s.day}>{s.day}</time>
      <div>
        <h3>
          <Link href={"/updates/" + s.day}>{brief.headline}</Link>
        </h3>
        <p>{brief.intro}</p>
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
          {s.compare && <a href={s.compare}>Compare commits ↗</a>}
        </div>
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
export function Facts({ s }) {
  return (
    <div className="facts">
      {[
        ["Network", s.labels[4], source(s, 4)],
        ["Consensus CI", ciText(s.ci), s.ci?.url || repo + "/actions"],
        [
          "Wallet branch CI",
          s.walletCI ? ciText(s.walletCI) : "No run recorded",
          s.walletCI?.url || repo + "/actions",
        ],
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
