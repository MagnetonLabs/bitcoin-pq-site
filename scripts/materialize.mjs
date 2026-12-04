import { writeFile } from "node:fs/promises";
import { history, db } from "../lib/db.mjs";
import { documentHTML } from "../lib/document.mjs";
try {
  const [s] = await history(1);
  await writeFile(
    process.argv[2] || "bitcoin-pq-roadmap.html",
    await documentHTML(s),
  );
} finally {
  await db.end();
}
