import Link from "next/link";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource-variable/inter";
import "./style.css";
import { Bitcoin, MessageSquareText, ArrowUpRight } from "lucide-react";
const socialImage = {
  url: "/post-quantum-bitcoin.jpg",
  alt: "Building toward post-quantum Bitcoin. Magneton Labs. A copper Bitcoin emblem engraved with a Merkle tree.",
};
export const metadata = {
  metadataBase: new URL("https://bitcoin-pq.magneton.io"),
  title: {
    default: "Building toward post-quantum Bitcoin · Magneton Labs",
    template: "%s · Bitcoin PQ",
  },
  description:
    "Follow Magneton Labs’ experimental Bitcoin fork as it tests post-quantum spending rules and wallet migration on regtest.",
  openGraph: {
    type: "website",
    siteName: "Bitcoin PQ · Magneton Labs",
    url: "./",
    images: [{ ...socialImage, width: 1200, height: 630, type: "image/jpeg" }],
  },
  twitter: { card: "summary_large_image", images: [socialImage] },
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
