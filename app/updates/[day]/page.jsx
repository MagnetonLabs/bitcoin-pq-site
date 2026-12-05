import { db } from "../../../lib/db.mjs";
import { Update, Facts, Ask, Comments, previous } from "../../blocks";
import { milestonesFor } from "../../../lib/live.mjs";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function Page({ params }) {
  const { day } = await params;
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) notFound();
  const [r] = await db`select payload from snapshots where day::text=${day}`;
  if (!r) notFound();
  const s = r.payload;
  const [milestones, prev] = await Promise.all([
    milestonesFor(day),
    previous(day),
  ]);
  return (
    <>
      <h1>Daily engineering report</h1>
      <Update s={s} prev={prev} full milestones={milestones} />
      <Facts s={s} />
      {[
        ["Open pull requests", s.prs],
        ["Recently merged", s.merged],
        ["Published releases", s.releases],
      ]
        .filter(([, items]) => items.length)
        .map(([k, items]) => (
          <section key={k}>
            <h2>{k}</h2>
            {items.length ? (
              items.map((p) => (
                <p key={p.url}>
                  <a href={p.url}>{p.title} ↗</a>
                </p>
              ))
            ) : (
              <p>None recorded in this snapshot.</p>
            )}
          </section>
        ))}
      <Ask text={"Explain the snapshot for " + day} />
      <Comments topic={day} />
    </>
  );
}
