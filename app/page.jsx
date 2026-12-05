import Link from "next/link";
import { current, previous, Facts, Pillars, Fresh, Update } from "./blocks";
import { liveStatus, milestonesFor } from "../lib/live.mjs";
import LiveRefresh from "./live";
export const dynamic = "force-dynamic";
export default async function Home() {
  const s = await current();
  const [live, milestones, prev] = await Promise.all([
    liveStatus(),
    milestonesFor(s.day),
    previous(s.day),
  ]);
  return (
    <>
      <div className="hero">
        <div>
          <h1>Bitcoin’s post‑quantum migration</h1>
          <p className="intro">
            {s.walletEvidence
              ? "On regtest, the wallet branch can receive test coins, sign post-quantum spends and preview a migration."
              : "Track post-quantum spending rules, wallet support and test results in the Magneton Labs fork."}{" "}
            <a href="#latest">Latest report ↓</a>
          </p>
        </div>
        <Facts s={s} live={live} />
      </div>
      <Pillars s={s} />
      <section id="latest">
        <div className="sectionTitle">
          <h2>Latest repository update</h2>
          <Link href="/updates">All updates ↗</Link>
        </div>
        <Update s={s} prev={prev} live={live} milestones={milestones} />
        <small>
          <Fresh s={s} live={live} />
        </small>
        <LiveRefresh version={live.version} />
      </section>
    </>
  );
}
