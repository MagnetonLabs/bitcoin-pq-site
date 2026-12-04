import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const origin = process.argv[2] || "https://bitcoin-pq-site.vercel.app";
const b = await chromium.launch({ channel: "chrome" });
try {
  const page = await b.newPage();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ["/", "/roadmap", "/review", "/updates", "/ask"]) {
      const r = await page.goto(origin + route);
      assert.equal(r.status(), 200);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
        route + " at " + width,
      );
    }
  }
  const s = await (await fetch(origin + "/api/status")).json();
  assert.equal((await page.goto(origin + "/updates/" + s.day)).status(), 200);
  assert.equal((await fetch(origin + "/api/admin")).status, 401);
  const html = await (await fetch(origin + "/bitcoin-pq-roadmap.html")).text();
  assert.match(html, /data:image\/png;base64,/);
  await page.context().setOffline(true);
  await page.setContent(html);
  assert.equal(
    await page.locator("img").evaluate((img) => img.naturalWidth),
    1217,
  );
  console.log(
    "Verified public desktop, tablet, mobile, dated update, protected admin, offline roadmap image.",
  );
} finally {
  await b.close();
}
