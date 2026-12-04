import { allowed } from "../../../lib/util.mjs";
import { worker } from "../../../lib/worker.mjs";
export const maxDuration = 120;
export async function POST(r) {
  if (!allowed(r)) return new Response(null, { status: 401 });
  return Response.json(await worker());
}

export const GET = POST;
