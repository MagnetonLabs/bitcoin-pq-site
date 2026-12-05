import { getVercelOidcToken } from "@vercel/oidc";
export async function completion(messages, options = {}) {
  const token = process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken());
  const r = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: options.model || process.env.AGENT_MODEL || "openai/gpt-4.1-mini",
      messages,
      max_tokens: options.max || 800,
      temperature: 0.2,
      stream: Boolean(options.stream),
      ...(options.json ? { response_format: { type: "json_object" } } : {}),
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) throw Error("Model provider HTTP " + r.status);
  if (options.stream) return r.body;
  const v = await r.json();
  return v.choices[0].message.content;
}
export async function* tokens(stream) {
  let buffer = "";
  const decoder = new TextDecoder();
  for await (const chunk of stream) {
    buffer += decoder.decode(chunk, { stream: true });
    let cut;
    while ((cut = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, cut).trim();
      buffer = buffer.slice(cut + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      const value = JSON.parse(data).choices?.[0]?.delta?.content;
      if (value) yield value;
    }
  }
}
