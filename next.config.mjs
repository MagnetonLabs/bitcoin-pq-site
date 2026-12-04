export default {
  poweredByHeader: false,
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
