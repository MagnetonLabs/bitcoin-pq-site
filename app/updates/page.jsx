import { history } from "../../lib/db.mjs";
import { Update, Fresh } from "../blocks";
export const dynamic = "force-dynamic";
export const metadata = { title: "Daily updates" };
export default async function Page() {
  const rows = await history(366);
  return (
    <>
      <h1>Daily updates</h1>
      <p className="intro">A dated record of the public fork.</p>
      <div className="links">
        <Fresh s={rows[0]} />
        <a href="/feed.xml">Subscribe via RSS ↗</a>
      </div>
      {rows.map((s) => (
        <Update key={s.day} s={s} />
      ))}
    </>
  );
}
