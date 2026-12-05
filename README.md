# Bitcoin PQ

Independent Magneton Labs migration status, roadmap and public evidence agent. Production runs at https://bitcoin-pq.magneton.io. The fork being tracked is https://github.com/MagnetonLabs/bitcoin-pq.

## Development

Use Node 24 and npm ci. Link the Vercel project and pull its environment into a private .env.local. For a new Postgres database run node --env-file=.env.local scripts/init.mjs and scripts/index.mjs with the same environment. Run npm run dev, npm test and npm run build. The cron secret protects the worker and administrative endpoints. Vercel OIDC authenticates the AI Gateway by default.

## Operation

Vercel schedules the daily GitHub snapshot at 06:00 UTC. Vercel wakes the authenticated production worker every 15 minutes. GitHub Actions supplies a six-hour fallback and a manual trigger. Scheduled times are best effort. GH_READ_TOKEN may be set to a project-specific read-only token for GitHub API quota. Reruns of the daily snapshot upsert the UTC day. Snapshot content and source links are tied to the observed branch SHA.

A repository webhook on MagnetonLabs/bitcoin-pq refreshes live branch and CI status without a redeploy. Payload URL `https://bitcoin-pq.magneton.io/api/github`, content type `application/json`, a random secret, SSL verification on, and the individual events Pushes, Workflow runs and Workflow jobs. Set the same secret as GITHUB_WEBHOOK_SECRET in the Vercel project (Production) and redeploy; without it the endpoint answers 503. Apply `scripts/schema.sql` to the database first: it adds the `live`, `github_deliveries` and `milestones` tables, and pages fall back to the daily snapshot until they exist.

Only signed deliveries for feature/pq-32.x (consensus) and feature/p2mr-wallet (wallet) and the PQ CI workflow count. Repeated delivery IDs, obsolete heads, older runs and older attempts are ignored. Queued and running jobs change only the status display. A finished run on the current head (passed, failed or timed out) and a consensus push containing the wallet head each add at most one milestone sentence to that UTC day's report, written by REPORT_MODEL through the AI Gateway (default anthropic/claude-sonnet-5.5). At most 40 GitHub refreshes per hour and 8 milestone sentences per UTC day are attempted. If the model fails, the status still updates and earlier report text keeps its timestamp. Open dashboards poll `/api/live` every 30 seconds and re-render when it changes. The daily sync also repairs live status after missed deliveries.

Set RESEND_API_KEY for a verified magneton.io sender. For read access configure GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN using Gmail readonly scope for mlong@magneton.io. MX stays on Google. Mail is sent through Resend with the monitored mailbox as Reply-To. The worker checks the Gmail profile and reads only threads matching the project subject with a matching reference to an agent message. Direct inquiries sent to mlong+bitcoin-pq@magneton.io also qualify when Gmail reports DMARC pass. It does not index inbox contents in the public chatbot.

Use scripts/mail-control.mjs send and verify with the production settings to check a real delivery to the project owner's mailbox. For sending-only tokens set RESEND_CONTROL_VERIFIED=true after the control is received. The worker automatically checks the original control message ID and DKIM result in Gmail. AGENT_CONTROL_PASSED is an operator override for an independently verified control conversation. Environment changes require a deployment. The authorized introduction copies the BIP 360 authors. Requested milestones and direct replies stay in the conversation. Daily snapshots do not email the list.

Configure DISCOURSE_API_KEY and DISCOURSE_USERNAME for an identified, authorized Delving Bitcoin account. Without these the worker reads the public topic. A published post has a remote post number and permalink. A submission in moderation has no invented publication link.

The private GET /api/admin accepts Authorization: Bearer CRON_SECRET and returns escalations and moderation cases. POST there with a comment id and state (public or rejected), or a case identifier to resolve. Do not put private output into public workflow logs. Public chat only exposes public sources, and has no communication tools. Escalated vulnerability reports stay private.

Run node --env-file=.env.local scripts/materialize.mjs to save the self-contained roadmap. The public download uses the same renderer and the latest successful snapshot.

## Mail onboarding and extensions

Use a dedicated Google Desktop app OAuth client. Enable Gmail API in its Cloud project. Run `node scripts/connect-gmail.mjs /path/to/client.json` to obtain read-only consent from the target mailbox. It uses a localhost PKCE callback, verifies the mailbox identity, and writes sensitive settings to Vercel. The public app never handles account tokens in chat.

Resend delivery events use the signed endpoint `/api/resend` with RESEND_WEBHOOK_SECRET. Gmail push is optional. Configure an authenticated Pub/Sub push to `/api/gmail-push` with its exact URL as audience and GMAIL_PUSH_SERVICE_ACCOUNT set to the expected service account. Polling remains the reconciliation path. A forum account and a channel-authorized IRC identity are separate integrations.

For explicitly permitted IRC use set IRC_CHANNEL_AUTHORIZED=true on the worker, and run `node scripts/irc.mjs` on a persistent host with DATABASE_URL, IRC_CHANNEL_AUTHORIZED, IRC_AGENT_NICK and IRC_SASL_PASSWORD. The adapter restricts messages to #bitcoin-core-dev.

Run `node scripts/validate-worker.mjs` for the conversation acceptance suite. It creates a fresh Unix-socket-only local Postgres cluster, checks its data directory and database user, and mocks every external transport. Run `node scripts/check-site.mjs` for public viewport and offline-document checks.

The owner console at /manage emails a single-use sign-in link only to the monitored mailbox. It shows communication receipts, moderation cases and escalations.
