import { db, budget } from "../../../lib/db.mjs";
import { accept, site } from "../../../lib/util.mjs";
import { newToken, digest } from "../../../lib/operator.mjs";
import { mailbox, sendMail } from "../../../lib/mail.mjs";
import { NextResponse } from "next/server";
export async function POST(r) {
  if (!(await accept(r, "operator", 10)))
    return new Response(null, { status: 429 });
  const f = await r.formData();
  if (f.get("request") === "1") {
    if (!(await budget("operator-mail", 3, 3600)))
      return new Response("A sign-in link was recently requested.", {
        status: 429,
      });
    const token = newToken();
    await db`insert into operator_grants values(${digest(token)},'login',now()+interval '15 minutes')`;
    await sendMail(
      {
        id: "login:" + digest(token),
        destination: mailbox,
        body:
          "Open your private operator console. This link expires in 15 minutes.\n\n" +
          site() +
          "/manage?ticket=" +
          token,
      },
      { subjectLine: "Bitcoin PQ operator sign-in" },
    );
    return NextResponse.redirect(site() + "/manage?sent=1", 303);
  }
  const ticket = f.get("ticket");
  if (typeof ticket !== "string" || ticket.length !== 43)
    return new Response(null, { status: 400 });
  const session = newToken();
  const ok = await db.begin(async (sql) => {
    const used =
      await sql`delete from operator_grants where digest=${digest(ticket)} and kind='login' and expires>now() returning digest`;
    if (!used.length) return false;
    await sql`insert into operator_grants values(${digest(session)},'session',now()+interval '8 hours')`;
    return true;
  });
  const res = NextResponse.redirect(
    site() + (ok ? "/manage" : "/manage?expired=1"),
    303,
  );
  if (ok)
    res.cookies.set("pq_operator", session, {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/manage",
      maxAge: 28800,
    });
  return res;
}
