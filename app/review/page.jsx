import { current, Comments } from "../blocks";
import { repo, discussion } from "../../lib/content.mjs";
import { db } from "../../lib/db.mjs";
export const dynamic = "force-dynamic";
export default async function Page() {
  const s = await current();
  const links =
    await db`select distinct url from outbox where state='published' and url is not null`;
  return (
    <>
      <h1>Review the implementation</h1>
      <p className="intro">
        Reproduce a signed regtest spend, inspect the resource measurements, or
        raise a technical question.
      </p>
      <section>
        <h2>Reproduce a regtest spend</h2>
        <p>
          With the Bitcoin Core build dependencies installed, run the two
          fork-specific functional tests at the observed commit.
        </p>
        <pre>
          {"git clone " +
            repo +
            ".git\ncd bitcoin-pq\ngit checkout " +
            s.sha +
            "\ncmake -B build -DENABLE_IPC=OFF\ncmake --build build -j4\nbuild/test/functional/test_runner.py feature_p2mr.py feature_pq_sig.py"}
        </pre>
        <a
          href={repo + "/blob/" + s.sha + "/test/functional/feature_pq_sig.py"}
        >
          Read the signing test ↗
        </a>
      </section>
      <section>
        <h2>Open review questions</h2>
        <p>
          How do validation costs compare on x86 and ARM? What wallet backups
          are needed to restore every spending path? How should script limits
          account for large signatures?
        </p>
        <div className="links">
          <a href={discussion}>Large-stack discussion ↗</a>
          <a href="https://groups.google.com/g/bitcoindev">
            Development mailing list ↗
          </a>
        </div>
        {links.map((r) => (
          <p key={r.url}>
            <a href={r.url}>Published agent discussion ↗</a>
          </p>
        ))}
      </section>
      <Comments topic="general" />
      <a href={repo + "/blob/" + s.sha + "/SECURITY.md"}>
        Report a security issue privately ↗
      </a>
    </>
  );
}
