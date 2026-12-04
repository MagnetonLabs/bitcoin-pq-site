import { history, db } from "../lib/db.mjs";
import { index } from "../lib/evidence.mjs";
try {
  await index((await history(1))[0].sha);
} finally {
  await db.end();
}
