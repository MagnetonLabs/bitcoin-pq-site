export default {
  poweredByHeader: false,
  async redirects() {
    return [
      {
        source: "/:path((?!api/).*)",
        has: [{ type: "host", value: "bitcoin-pq-site\\.vercel\\.app" }],
        destination: "https://bitcoin-pq.magneton.io/:path",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/manage/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
  outputFileTracingIncludes: {
    "/bitcoin-pq-roadmap.html": ["./public/roadmap.png"],
  },
};
