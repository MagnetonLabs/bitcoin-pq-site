import { after } from "next/server";
import { receive } from "../../../lib/live.mjs";
export const maxDuration = 120;
export const dynamic = "force-dynamic";
// GitHub webhook for MagnetonLabs/bitcoin-pq: push, workflow_run, workflow_job.
export function POST(request) {
  return receive(request, { defer: after });
}
