import Tree from "../tree";
import { current, Ask, Comments } from "../blocks";
import {
  pillars,
  posterSections,
  sprint,
  source,
  repo,
} from "../../lib/content.mjs";
export const dynamic = "force-dynamic";
export const metadata = { title: "Migration roadmap" };
export default async function Page() {
  const s = await current();
  return (
    <>
      <h1>Migration roadmap</h1>
      <p className="intro">
        Verified progress across five engineering milestones.
      </p>
      <div className="actions">
        <a className="primary" download href="/bitcoin-pq-roadmap.html">
          Download offline HTML ↓
        </a>
        <a href="#original">Original prototype plan ↓</a>
      </div>
      {pillars.map((p, i) => (
        <section id={p.id} className="milestone" key={p.id}>
          <small>
            Pillar {i + 1} of 5 · {s.labels[i]}
          </small>
          <h2>{p.title}</h2>
          <p>{p.description}</p>
          <div className="links">
            <a href={source(s, i)}>Inspect specification ↗</a>
            {p.id === "wallet" && s.wallet && (
              <a href={repo + "/tree/" + s.wallet}>
                Wallet development branch ↗
              </a>
            )}
            <Ask text={"What is the evidence for " + p.title + "?"} />
          </div>
          {p.id === "unspent" && (
            <details>
              <summary>How the Merkle tree commits to a spending path</summary>
              <Tree />
            </details>
          )}
          <details>
            <summary>Feedback on this pillar</summary>
            <Comments topic={p.id} />
          </details>
        </section>
      ))}
      <section id="original">
        <h2>Original prototype plan</h2>
        <p>
          The original two-week schedule records the proposed sprint. The
          milestones above show observed progress.
        </p>
        <a href="/roadmap.png">
          <img
            className="poster"
            src="/roadmap.png"
            alt="Original Magneton Labs Bitcoin post-quantum upgrade poster. Text and sprint schedule follow."
          />
        </a>
        {posterSections.map(([a, b]) => (
          <p key={a}>
            <b>{a}. </b>
            {b}
          </p>
        ))}
        <ol>
          {sprint.map(([d, t]) => (
            <li key={d}>
              Days {d} · {t}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
