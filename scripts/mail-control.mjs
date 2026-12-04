import { gmail, sendMail, mailbox, messageId } from "../lib/mail.mjs";
const id = "control:v1";
const mode = process.argv[2];
if (mode === "send") {
  const receipt = await sendMail(
    {
      id,
      destination: mailbox,
      body: "This is the controlled delivery check for the Magneton Labs Bitcoin Migration Agent. No action is required.",
    },
    { subjectLine: "Bitcoin Migration Agent delivery check" },
  );
  console.log("Resend accepted control", receipt);
} else if (mode === "verify") {
  const get = await gmail();
  if (!get) throw Error("Gmail read-only authorization required");
  const result = await get(
    "messages?q=" +
      encodeURIComponent("rfc822msgid:" + messageId(id).slice(1, -1)),
  );
  if (!result.messages?.length) throw Error("Control message not found");
  console.log("Confirmed control message in", mailbox);
} else throw Error("Use send or verify");
