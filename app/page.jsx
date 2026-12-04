import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { current, Facts, Pillars, Fresh, Update } from "./blocks";
import Tree from "./tree";
export const dynamic = "force-dynamic";
export default async function Home() {
  const s = await current();
  return (
    <>
      <div className="hero">
        <div>
          <p className="eyebrow">
            <i /> {s.labels[4]} · Experimental fork
          </p>
          <h1>Bitcoin’s post‑quantum migration</h1>
          <p className="intro">
            Follow the code, tests and open questions behind a quantum-resistant
            Bitcoin.
          </p>
          <div className="actions">
            <Link className="primary" href="/roadmap">
              Explore the roadmap <ArrowUpRight size={17} />
            </Link>
            <a href="#latest">
              Latest update <ArrowDown size={15} />
            </a>
          </div>
        </div>
        <Tree />
      </div>
      <Facts s={s} />
      <Pillars s={s} />
      <section id="latest">
        <div className="sectionTitle">
          <h2>Latest repository update</h2>
          <Link href="/updates">All updates ↗</Link>
        </div>
        <Update s={s} />
        <small>
          <Fresh s={s} />
        </small>
      </section>
    </>
  );
}
