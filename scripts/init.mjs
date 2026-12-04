import { readFile } from "node:fs/promises";
import { db } from "../lib/db.mjs";
import { sync } from "../lib/sync.mjs";
try {
  await db.unsafe(
    await readFile(new URL("./schema.sql", import.meta.url), "utf8"),
  );
  console.log("Snapshot", (await sync()).sha);
} finally {
  await db.end();
}
