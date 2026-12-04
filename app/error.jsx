"use client";
export default function ErrorPage({ reset }) {
  return (
    <section>
      <h1>Evidence unavailable</h1>
      <p>
        The site could not load the stored snapshot. Check the public fork or
        retry.
      </p>
      <div className="actions">
        <button onClick={reset}>Try again</button>
        <a href="https://github.com/MagnetonLabs/bitcoin-pq">
          Open source repository ↗
        </a>
      </div>
    </section>
  );
}
