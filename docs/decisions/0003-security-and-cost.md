# ADR 0003 · Demo isolation, private owner access, and quotas

Status: Phase 1 demo design. Phase 3 implements the owner and quota controls in [ADR 0005](0005-private-retailer-search.md).

Phase 1 ships fixtures and a narrow health endpoint. The environment schema accepts demo mode. Provider keys and database credentials have no effect on routing. The quota helper provides bounded in-process caching, UTC monthly limits, and concurrent request deduplication for development or controlled fixture use. Restarting or scaling a process resets its counters, so the helper is unsuitable as the sole live usage control.

Before a production provider call, verify the session and owner identity server-side, validate input, check policy, then reserve usage atomically in shared storage. Use provider-specific hourly and monthly ceilings, bounded request sizes, and provider timeouts. Key caches on provider, operation, normalized parameters, currency, ZIP, conditions, seller rules and memberships. Include authorization scope if private data can affect the result. Enable retention only for allowed data and durations.

For the single owner, use a maintained authentication library with an approved OAuth provider, one allowlisted immutable provider subject, and random expiring sessions in shared storage. Set host-only HttpOnly, Secure and SameSite cookies over HTTPS. Require origin checks and CSRF protection on state changes, and revoke sessions on logout or owner credential rotation. Gate every private page, data mutation and provider route on the server. Keep deploy previews in demo mode unless owner access is explicitly verified there.

Use the Netlify Free plan and free provider projects with zero automatic upgrade or paid overages. Set all request limits to zero until the relevant rollout gate passes. Minimize production deploys, avoid scheduled polling in Phase 1, and monitor the account’s deployment and usage credits. When the Netlify Free allowance runs out, projects can pause until the monthly reset. [Netlify pricing](https://www.netlify.com/pricing/) · [Netlify paused projects](https://docs.netlify.com/manage/billing/resume-paused-projects/)
