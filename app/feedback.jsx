"use client";
import { useState } from "react";
export default function Feedback({ topic }) {
  const [msg, set] = useState(""),
    [busy, B] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = e.currentTarget;
        B(true);
        try {
          const r = await fetch("/api/comments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ topic, body: f.body.value }),
          });
          if (!r.ok) throw Error();
          f.reset();
          set("Received for moderation.");
        } catch {
          set("Unable to submit. Try again later.");
        } finally {
          B(false);
        }
      }}
    >
      <label>
        Your comment
        <textarea
          name="body"
          required
          minLength={5}
          maxLength={2000}
          rows={3}
        />
      </label>
      <button disabled={busy}>Submit feedback</button>
      <small role="status">{msg}</small>
    </form>
  );
}
