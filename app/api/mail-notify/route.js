import { allowed } from "../../../lib/util.mjs";
import { worker } from "../../../lib/worker.mjs";
export const maxDuration = 120;
// Private wake-up endpoint. Messages are always fetched again from the verified mailbox.
export async function POST(r) {
  if (!allowed(r)) return new Response(null, { status: 401 });
  return Response.json(await worker());
}
