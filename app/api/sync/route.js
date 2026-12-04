import { allowed } from "../../../lib/util.mjs";
import { sync, syncAuth } from "../../../lib/sync.mjs";
import { index } from "../../../lib/evidence.mjs";
export const maxDuration = 120;
export const dynamic = "force-dynamic";
export async function GET(r) {
  if (!allowed(r)) return new Response(null, { status: 401 });
  return syncAuth.run(r.headers.get("x-github-read-token"), async () => {
    const s = await sync();
    await index(s.sha);
    return Response.json({ sha: s.sha });
  });
}
