import { accept, jsonBody } from "../../../lib/util.mjs";
import { db } from "../../../lib/db.mjs";
import { topicOk } from "../../../lib/content.mjs";
export async function POST(r) {
  if (!(await accept(r, "comment", 5)))
    return new Response(null, { status: 429 });
  let data;
  try {
    data = await jsonBody(r);
  } catch {
    return new Response(null, { status: 400 });
  }
  const { topic, body } = data;
  if (
    typeof topic !== "string" ||
    !topicOk(topic) ||
    typeof body !== "string" ||
    body.trim().length < 5 ||
    body.length > 2000
  )
    return new Response(null, { status: 400 });
  await db`insert into comments(topic,body) values(${topic},${body.trim()})`;
  return Response.json({ state: "pending" }, { status: 202 });
}
