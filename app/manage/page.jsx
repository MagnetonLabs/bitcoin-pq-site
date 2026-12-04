import { operator } from "../../lib/operator.mjs";
import { db } from "../../lib/db.mjs";
import { mailbox } from "../../lib/mail.mjs";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Operator console",
  robots: { index: false, follow: false },
};
export default async function Page({ searchParams }) {
  const query = await searchParams;
  if (!(await operator()))
    return (
      <>
        <h1>Operator sign-in</h1>
        {query.ticket ? (
          <form action="/manage/session" method="post">
            <input type="hidden" name="ticket" value={query.ticket} />
            <button>Open private console</button>
          </form>
        ) : (
          <form action="/manage/session" method="post">
            <input type="hidden" name="request" value="1" />
            <p>Request a sign-in email for the project owner.</p>
            <button>Send sign-in link</button>
          </form>
        )}
        <p>
          {query.sent
            ? "Check the project mailbox."
            : query.expired
              ? "The link has expired. Request a new one."
              : ""}
        </p>
      </>
    );
  const cases =
      await db`select id,reason,created from cases where not resolved order by created desc limit 60`,
    mail =
      await db`select channel,destination,state,provider_id,created from outbox order by created desc limit 60`,
    feedback =
      await db`select id,topic,body,state,reason from comments where state in ('review','pending') order by id desc limit 40`;
  return (
    <>
      <h1>Operator console</h1>
      <p>Sending and monitoring as {mailbox}.</p>
      <section>
        <h2>Escalations</h2>
        {!cases.length && <p>No open cases.</p>}
        {cases.map((c) => (
          <article key={c.id}>
            <b>{c.id}</b>
            <p>{c.reason}</p>
            <form action="/manage/action" method="post">
              <input type="hidden" name="case" value={c.id} />
              <button>Resolve case</button>
            </form>
          </article>
        ))}
      </section>
      <section>
        <h2>Feedback requiring review</h2>
        {!feedback.length && <p>The queue is clear.</p>}
        {feedback.map((c) => (
          <form action="/manage/action" method="post" key={c.id}>
            <blockquote>{c.body}</blockquote>
            <p>{c.reason}</p>
            <input type="hidden" name="id" value={c.id} />
            <button name="state" value="public">
              Publish
            </button>{" "}
            <button name="state" value="rejected">
              Remove
            </button>
          </form>
        ))}
      </section>
      <section>
        <h2>Communication receipts</h2>
        {mail.map((m, i) => (
          <p key={i}>
            {new Date(m.created).toISOString()} · {m.channel} · {m.destination}{" "}
            · {m.state} {m.provider_id && <code>{m.provider_id}</code>}
          </p>
        ))}
      </section>
      <form action="/manage/action" method="post">
        <button name="logout" value="1">
          Sign out
        </button>
      </form>
    </>
  );
}
