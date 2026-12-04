import { history } from "../../lib/db.mjs";
import { escape, site } from "../../lib/util.mjs";
export const dynamic = "force-dynamic";
export async function GET() {
  const rows = await history(60);
  return new Response(
    '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Bitcoin PQ updates</title><description>Daily migration evidence</description><link>' +
      site() +
      "/updates</link>" +
      rows
        .map(
          (s) =>
            "<item><title>" +
            escape(s.day + " · " + (s.brief?.headline || s.change)) +
            "</title><description>" +
            escape(s.brief?.intro || s.title) +
            "</description><link>" +
            site() +
            "/updates/" +
            s.day +
            "</link><guid>" +
            site() +
            "/updates/" +
            s.day +
            "</guid></item>",
        )
        .join("") +
      "</channel></rss>",
    { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } },
  );
}
