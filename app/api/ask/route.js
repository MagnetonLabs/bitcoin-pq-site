import { accept, jsonBody } from "../../../lib/util.mjs";
import { budget } from "../../../lib/db.mjs";
import { evidence, instructions } from "../../../lib/evidence.mjs";
import { completion, tokens } from "../../../lib/model.mjs";
export const maxDuration = 60;
export async function POST(r) {
  if (!(await accept(r, "ask", 24)))
    return new Response("Hourly question limit reached.", { status: 429 });
  let input;
  try {
    input = await jsonBody(r);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (
    !Array.isArray(input.messages) ||
    !input.messages.length ||
    input.messages.length > 8 ||
    input.messages.some(
      (m) =>
        !["user", "assistant"].includes(m.role) ||
        typeof m.content !== "string" ||
        m.content.length > 2500,
    ) ||
    input.messages.at(-1).role !== "user"
  )
    return new Response(null, { status: 400 });
  if (!(await budget("ask-global", 400, 86400)))
    return new Response("Daily question limit reached.", { status: 429 });
  const refs = await evidence(
    input.messages
      .filter((m) => m.role === "user")
      .slice(-2)
      .map((m) => m.content)
      .join(" "),
  );
  const msgs = [
    { role: "system", content: instructions },
    { role: "user", content: "Reference material: " + JSON.stringify(refs) },
    ...input.messages,
  ];
  const enc = new TextEncoder();
  return new Response(
    new ReadableStream({
      async start(c) {
        const send = (obj) => c.enqueue(enc.encode(JSON.stringify(obj) + "\n"));
        try {
          send({ refs: refs.map(({ title, url }) => ({ title, url })) });
          for await (const token of tokens(
            await completion(msgs, { stream: true }),
          ))
            send({ token });
        } catch {
          send({
            error:
              "The model service is unavailable. The repository evidence above is still available.",
          });
        } finally {
          c.close();
        }
      },
    }),
    {
      headers: {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
