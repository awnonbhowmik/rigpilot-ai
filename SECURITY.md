# Security

Report vulnerabilities privately to the repository owner. If the repository offers **Security → Report a vulnerability**, use that channel. Include the affected version and steps to reproduce the behavior. Keep credentials and personal information out of reports.

The public deployment serves demonstrations, the attributed hardware sample, and a minimal health endpoint. Live retailer endpoints require the configured GitHub owner and an unexpired database session. Every mutation validates same-origin JSON. Better Auth handles OAuth state, secure cookies, and revocation. The app requests no additional GitHub scopes and discards OAuth tokens.

The retailer service uses a fixed SerpApi host. It never requests retailer pages or owner-entered URLs. Database failures deny live searches. Shared quotas, a deployment switch, and an owner kill switch guard the provider. Keep the administrative database connection outside Netlify, and use distinct public reader and private runtime roles. [Owner and retailer operations](docs/architecture/retailer-search.md)

Documents use a per-request nonce script policy and baseline clickjacking, MIME-sniffing, referrer, and feature-permission headers. Deploy previews remain credential-free. Keep provider secrets in Netlify's production Functions environment only after verifying authorization, privileges, and the free quota controls.

Compatibility requirements and submitted evidence are kept in browser storage. The checker validates and bounds settings and solver inputs locally. It treats evidence links as references and makes no server-side requests to their destinations. User evidence is rendered as text and cannot grant independently reviewed status. Avoid storing credentials or personal documents in browser evidence records.

The AI Builder defaults to browser-local interpretation. Optional inference endpoints require a verified owner session and reject cross-origin mutations. Ollama is restricted to a configured loopback development endpoint and a locally installed model. The Gemini adapter is policy-disabled for the personal workspace. Cloud paths minimize data, reserve quota in PostgreSQL before contacting the provider, and keep prompts and responses out of server persistence. See [AI interpretation boundaries](docs/architecture/ai-requirements.md).

The Build Optimizer loads its same-origin worker and catalog asset on demand. Briefs, owned quantities, reports and transient quotes are processed in the tab. Applying a build saves a reviewed hardware draft through the existing Manual Builder store. Owner-approved retailer lookups pass through the existing protected endpoint, quotas and retention policy.

The private tracking API reuses owner sessions and same-origin JSON checks. Owner-scoped queries and composite foreign keys apply to private builds, allocations and purchase records. Private API responses use `Cache-Control: private, no-store`. Restored personal drafts and optimizer data remain in tab memory until explicitly saved. History archives contain purchase and catalog facts entered by the owner, and omit provider quotes, account credentials, and session data. Keep actual records out of deployment previews and test fixtures. [Private workspace deployment and permissions](docs/architecture/private-tracking.md)

The performance workspace requires the same database-backed owner authorization. System, measurement and energy records remain owner-scoped and use private, non-cacheable responses. The app only imports bounded JSON data after owner review. It does not execute benchmarks or upload benchmark data to outside services. The public Blender asset contains reviewed CC0 aggregates. [Performance data and rollout](docs/architecture/performance-ownership.md)
