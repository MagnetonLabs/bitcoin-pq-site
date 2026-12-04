"use client";
import { useState } from "react";
export default function Share({ question }) {
  const [state, S] = useState("");
  async function submit() {
    S("Submitting…");
    const r = await fetch("/api/comments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic: "general", body: question }),
    }).catch(() => null);
    S(r?.ok ? "Submitted for public review." : "Submission failed.");
  }
  return (
    <details>
      <summary>Submit question for public review</summary>
      <p>Only this question will enter the public feedback queue.</p>
      <button onClick={submit} disabled={!!state}>
        Submit question
      </button>
      <small role="status">{state}</small>
    </details>
  );
}
