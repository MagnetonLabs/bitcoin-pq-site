import { history } from "../../lib/db.mjs";
import { documentHTML } from "../../lib/document.mjs";
export const dynamic = "force-dynamic";
export async function GET() {
  const [s] = await history(1);
  return new Response(await documentHTML(s), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": 'attachment; filename="bitcoin-pq-roadmap.html"',
    },
  });
}
