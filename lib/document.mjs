import { ciText } from "./brief.mjs";
import { readFile } from "node:fs/promises";
import { escape } from "./util.mjs";
import { pillars, source, sprint, posterSections } from "./content.mjs";
export async function documentHTML(s) {
  const img = await readFile(process.cwd() + "/public/roadmap.png");
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bitcoin post-quantum migration roadmap</title><style>body{max-width:76ch;margin:3em auto;padding:0 5%;font:17px/1.6 system-ui;color:#e6edf3;background:#101821}h1,h2{line-height:1.1}a{color:#ffba76}img{width:100%;height:auto}@media print{body{color:#111;background:white}a{color:#333}img{max-height:85vh;object-fit:contain}}</style><main><h1>Bitcoin post-quantum migration</h1><p>Independent Magneton Labs fork. Snapshot ' +
    escape(s.checked) +
    ".</p><h2>Daily repository status</h2><p>" +
    escape(s.brief?.headline || s.change) +
    ' · <a href="' +
    escape(s.url) +
    '">' +
    escape(s.sha) +
    "</a> · " +
    escape(s.brief?.intro || s.title) +
    " · PQ CI " +
    escape(ciText(s.ci)) +
    (s.walletCI ? " · Wallet CI " + escape(ciText(s.walletCI)) : "") +
    "</p><h2>Five pillars</h2><ol>" +
    pillars
      .map(
        (p, i) =>
          "<li><b>" +
          p.title +
          "</b> · " +
          escape(s.labels[i]) +
          ". " +
          p.description +
          ' <a href="' +
          source(s, i) +
          '">Evidence</a></li>',
      )
      .join("") +
    '</ol><h2>Original prototype plan</h2><img alt="Original Magneton Labs migration poster" src="data:image/png;base64,' +
    img.toString("base64") +
    '">' +
    posterSections
      .map(([a, b]) => "<h3>" + a + "</h3><p>" + b + "</p>")
      .join("") +
    "<h2>Two-week prototype sprint</h2><ol>" +
    sprint.map(([d, t]) => "<li>Days " + d + " · " + t + "</li>").join("") +
    "</ol></main></html>"
  );
}
