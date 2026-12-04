import { history, db } from "../../../lib/db.mjs";
export const dynamic = "force-dynamic";
export async function GET() {
  const [s] = await history(1);
  const { spec, ...record } = s;
  const [health] = await db`select checked,ok from health where id='github'`;
  return Response.json({ ...record, health });
}
