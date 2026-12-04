import Link from "next/link";
import { current, Facts, Pillars, Fresh, Update } from "./blocks";
export const dynamic = "force-dynamic";
export default async function Home() {
  const s = await current();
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
        <Facts s={s} />
      </div>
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
