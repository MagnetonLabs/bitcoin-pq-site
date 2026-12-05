import { liveStatus } from "../../../lib/live.mjs";
import { ciText } from "../../../lib/brief.mjs";
export const dynamic = "force-dynamic";
// Small, CDN-cached status for open dashboards to poll.
export async function GET() {
  const live = await liveStatus();
  const branch = (b) =>
    b && {
      head: b.head,
      updated: b.updated,
      ci: b.ci && { state: b.ci.state, summary: ciText(b.ci), url: b.ci.url },
    };
  return Response.json(
    {
      version: live.version,
      consensus: branch(live.consensus),
      wallet: branch(live.wallet),
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=15, stale-while-revalidate=15",
      },
    },
  );
}
