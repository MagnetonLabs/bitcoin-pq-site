import Link from "next/link";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource-variable/inter";
import "./style.css";
import { Bitcoin, MessageSquareText, ArrowUpRight } from "lucide-react";
export const metadata = {
  title: { default: "Bitcoin PQ | Magneton Labs", template: "%s · Bitcoin PQ" },
  description:
    "Daily engineering evidence for the independent Bitcoin post-quantum migration prototype.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <header>
          <div className="nav">
            <Link className="brand" href="/">
              <span className="coin">
                <Bitcoin />
              </span>
              Bitcoin PQ
            </Link>
            <nav>
              {[
                ["/", "Overview"],
                ["/roadmap", "Roadmap"],
                ["/updates", "Updates"],
                ["/review", "Review"],
              ].map(([href, label]) => (
                <Link key={href} href={href}>
                  {label}
                </Link>
              ))}
            </nav>
            <Link className="agentBtn" href="/ask">
              <MessageSquareText size={16} /> Ask Bitcoin Agent
            </Link>
          </div>
        </header>
        <main id="content">{children}</main>
        <footer>
          <strong>Magneton Labs</strong>
          <span>Independent Bitcoin Core fork</span>
          <a href="https://github.com/MagnetonLabs/bitcoin-pq">
            Source repository <ArrowUpRight size={14} />
          </a>
        </footer>
      </body>
    </html>
  );
}
