export const repo = "https://github.com/MagnetonLabs/bitcoin-pq";
export const branch = "feature/pq-32.x";
export const discussion =
  "https://delvingbitcoin.org/t/handling-pq-signatures-on-the-stack/3128";
export const pillars = [
  {
    id: "unspent",
    title: "Protect unspent coins",
    description:
      "Commit to a script tree without publishing an elliptic-curve key. Inspect the P2MR rules and their depth-zero exception.",
    icon: "TreeDeciduous",
    section: "## Part 1",
  },
  {
    id: "spends",
    title: "Protect transaction signatures",
    description:
      "Verify hash-based SLH-DSA signatures when coins move, including scripts that require both classical and post-quantum signatures.",
    icon: "Fingerprint",
    section: "## Part 2",
  },
  {
    id: "cost",
    title: "Keep validation affordable",
    description:
      "Measure the block space, memory and verification time a node needs for a 7,856-byte signature.",
    icon: "Gauge",
    section: "### Cost",
  },
  {
    id: "wallet",
    title: "Migrate wallets and holdings",
    description:
      "Track receiving, signing, recovery and interoperability separately as wallet support develops.",
    icon: "Wallet",
    section: "### Not provided",
  },
  {
    id: "activation",
    title: "Coordinate network activation",
    description:
      "Follow deployment settings, protocol review and the evidence for enforcement on each network.",
    icon: "RadioTower",
    section: "## Deployment",
  },
];
export const sprint = [
  ["1–2", "Fork the repository and set up CI"],
  ["3–4", "Integrate a post-quantum signature library"],
  ["5–6", "Implement transaction validation"],
  ["7–8", "Add experimental wallet support"],
  ["9–10", "Run private network tests"],
  ["11–12", "Check compatibility, fuzz and benchmark"],
  ["13–14", "Publish the release and technical report"],
];
export const posterSections = [
  [
    "The situation",
    "The original proposal describes long-term quantum and mathematical risk, sees no evidence of an imminent cryptographic break, and says the Anthropic finding it references does not directly compromise Bitcoin.",
  ],
  [
    "The problem",
    "The authors argue that industry responses are fragmented and that draft proposals alone move too slowly.",
  ],
  [
    "The solution",
    "Build and test an independent Bitcoin Core fork with post-quantum digital signatures. Preserve blockchain history, the UTXO history, SHA-256 and the 21 million supply limit. Extend spending rules and build wallet migration.",
  ],
  [
    "Experimental test network",
    "Validate, fuzz and benchmark the implementation before public review by miners, exchanges and node operators.",
  ],
  [
    "The bottom line",
    "The original poster argues that publishing a working implementation can address concerns more effectively than another proposal.",
  ],
];
export const statusLabels = [
  "P2MR implemented",
  "SLH-DSA implemented",
  "Single-platform measurements",
  "Wallet work in progress",
  "Regtest only",
];
export function source(s, i) {
  if (i === 3 && s.walletEvidence) return s.walletEvidence;
  return repo + "/blob/" + s.sha + "/doc/pq/spec.md#L" + (s.lines[i] || 1);
}
const isSha = (x) => typeof x === "string" && /^[0-9a-f]{40}$/.test(x);
// Compare links for the branches that moved between the previous report and
// this one (or the newest heads reported by GitHub events). A branch that did
// not move gets no link, so both sides of a comparison always differ.
export function compareLinks(s, prev, live) {
  return [
    ["consensus", prev?.sha, live?.consensus?.head || s?.sha],
    ["wallet", prev?.wallet, live?.wallet?.head || s?.wallet],
  ]
    .filter(
      ([, before, after]) => isSha(before) && isSha(after) && before !== after,
    )
    .map(([name, before, after]) => ({
      title: "Compare " + name + " commits",
      url: repo + "/compare/" + before + "..." + after,
    }));
}
export const topicOk = (t) =>
  t === "general" ||
  pillars.some((p) => p.id === t) ||
  /^\d{4}-\d\d-\d\d$/.test(t);
