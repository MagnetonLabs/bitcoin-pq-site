import { history } from "../../lib/db.mjs";
import { Update, Fresh } from "../blocks";
import { liveStatus, milestonesFor } from "../../lib/live.mjs";
import LiveRefresh from "../live";
export const dynamic = "force-dynamic";
export const metadata = { title: "Daily updates" };
export default async function Page() {
  const rows = await history(366);
  const [live, milestones] = await Promise.all([
    liveStatus(),
    rows[0] ? milestonesFor(rows[0].day) : [],
  ]);
  return (
    <>
      <h1>Daily updates</h1>

      <div className="links">
        <Fresh s={rows[0]} live={live} />
        <a href="/feed.xml">Subscribe via RSS ↗</a>
      </div>
      {rows.map((s, i) => (
        <Update
          key={s.day}
          s={s}
          prev={rows[i + 1]}
          live={i === 0 ? live : undefined}
          full={i === 0}
          milestones={i === 0 ? milestones : []}
        />
      ))}
      <LiveRefresh version={live.version} />
    </>
  );
}
