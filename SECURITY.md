# Security policy

## Report a vulnerability

Use **Report a vulnerability** under the repository’s **Security and quality** tab when private reporting is available. If the button is unavailable, ask the repository owner for a private reporting channel. Keep the report and its technical details private. [GitHub’s private reporting guide](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately)

Include the affected version or commit, what was affected, and enough sanitized detail for the maintainer to investigate. Remove credentials, session tokens, raw provider responses, and personal information from logs or screenshots.

## Owner access and private data

- Private operations require the configured GitHub owner identity and an unexpired PostgreSQL-backed session. Better Auth manages OAuth state, cookies, and revocation. Protected mutations validate same-origin JSON requests.
- Saved builds, inventory, purchases, watchlists, and performance records are owner-scoped. The app serves private responses with `Cache-Control: private, no-store`. Sign-out revokes the database token and refreshes other browser tabs.
- Private workspace exports cover owner-entered records and catalog facts. Provider quotes, account credentials, and session data stay outside the archive. Use synthetic records in fixtures and preview builds.

[Private tracking](docs/architecture/private-tracking.md) · [Performance workspace](docs/architecture/performance-ownership.md)

## Retailer and AI providers

- Live retailer search uses the fixed SerpApi endpoint. It requires owner authorization, deployment and owner switches, and a shared quota reservation in PostgreSQL. Database failures deny searches. Catalog autocomplete and accessory browsing use catalog data.
- Requirements interpretation runs locally by default. Ollama is limited to a configured loopback endpoint in development. The Gemini adapter is policy-disabled for the personal workspace. Cloud paths require owner authorization and quota controls and keep raw prompts and responses out of server persistence.

[Retailer search](docs/architecture/retailer-search.md) · [AI requirements interpretation](docs/architecture/ai-requirements.md)

## Browser data and offline access

- The service worker caches only allowlisted public assets from the same origin. Owner pages, authentication, private API responses, and retailer responses stay outside that cache.
- Drafts, compatibility inputs, and custom evidence follow the browser-local planner’s storage rules. User evidence is treated as text or reference links, with independently reviewed evidence identified separately. Use synthetic records when sharing a draft or screenshot.
- The optimizer runs in a same-origin worker. Transient quotes stay in tab memory, and applying a build saves its reviewed hardware selections through Manual Builder.

[Offline planner](docs/architecture/offline-planning.md) · [Compatibility evidence](docs/architecture/hardware-compatibility.md) · [Build optimization](docs/architecture/build-optimization.md)

## Deployment and recovery

Deploy previews and branch builds use the credential-free configuration. Production uses separate public read-only and private runtime database roles. Keep administrative database access outside Netlify and scope approved provider secrets to production Functions.

App documents use a per-request script nonce and baseline security headers. Signed-in documents also use private cache directives and noindex. Operational logs use bounded categories and reference IDs.

[Deployment and recovery](docs/production/deployment.md) · [Release readiness](docs/production/readiness.md)
