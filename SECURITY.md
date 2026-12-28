# Security

Report vulnerabilities privately to the repository owner. If the repository offers **Security → Report a vulnerability**, use that channel. Include the affected version and steps to reproduce the behavior. Keep credentials and personal information out of reports.

The public deployment exposes demonstration pages, an attributed read-only catalog and a minimal health endpoint. It has no live AI or retailer request endpoint, server-side user data, or deployed sign-in. The optional database reader uses a separate read-only role. Imports and migrations run from an administrative shell. Keep provider secrets unset in the demo environment. Validating an environment variable does not activate a provider.

Before adding any personal data or enabling provider calls, require a server-verified single-owner session, enforce authorization on each protected page and handler, validate requests, establish shared quota enforcement, and configure audit-safe logging. The planned controls are documented in [ADR 0003](docs/decisions/0003-security-and-cost.md).

The application sets clickjacking, MIME-sniffing, referrer, feature-permission, and baseline content security headers. Add and test a stricter script policy before enabling owner sessions. Review deployment and provider dependencies as part of routine maintenance.
