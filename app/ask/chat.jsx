"use client";
import Share from "./share";
import { useState } from "react";
export default function Chat({ initial }) {
  const [q, Q] = useState(initial),
    [turns, T] = useState([]),
    [busy, B] = useState(false),
    [error, E] = useState("");
  async function ask(e) {
    e.preventDefault();
    if (!q.trim() || busy) return;
    const question = q.trim();
    B(true);
    Q("");
    E("");
    const old = turns;
    T([...old, { q: question, a: "", refs: [] }]);
    let a = "",
      refs = [];
    try {
      const messages = [
        ...old.slice(-3).flatMap((t) => [
          { role: "user", content: t.q },
          { role: "assistant", content: t.a.slice(0, 2200) },
        ]),
        { role: "user", content: question },
      ];
      const r = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages }),
      });
      if (!r.ok)
        throw Error(
          r.status === 429
            ? "Question limit reached. Try again later."
            : "Unable to reach the agent.",
        );
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += value;
        let pos;
        while ((pos = buf.indexOf("\n")) >= 0) {
          const v = JSON.parse(buf.slice(0, pos));
          buf = buf.slice(pos + 1);
          if (v.refs) refs = v.refs;
          if (v.token) a += v.token;
          if (v.error) E(v.error);
          T([...old, { q: question, a, refs }]);
        }
      }
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <>
      {!turns.length && (
        <div className="prompts">
          {[
            "Can I receive post-quantum bitcoin today?",
            "Where does the interpreter verify an SLH-DSA signature?",
            "How does a soft fork reach mainnet?",
          ].map((x) => (
            <button onClick={() => Q(x)} key={x}>
              {x}
            </button>
          ))}
        </div>
      )}
      {turns.map((t, i) => (
        <article key={i}>
          <h3>{t.q}</h3>
          <div className="answer">
            {t.a ||
              (busy && i === turns.length - 1
                ? "Checking public evidence…"
                : "Answer unavailable.")}
          </div>
          <details>
            <summary>Sources ({t.refs.length})</summary>
            <ol>
              {t.refs.map((r, j) => (
                <li key={j}>
                  <a href={r.url}>{r.title}</a>
                </li>
              ))}
            </ol>
          </details>
          <Share question={t.q} />
        </article>
      ))}
      <form onSubmit={ask}>
        <label>
          Question
          <textarea
            value={q}
            onChange={(e) => Q(e.target.value)}
            rows={3}
            maxLength={1500}
            required
          />
        </label>
        <button disabled={busy}>Ask the agent ↗</button>
        <small>Private to this conversation</small>
      </form>
      <p role="status">{error}</p>
    </>
  );
}
