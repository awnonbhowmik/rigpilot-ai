# Production operations

The public deployment supports credential-free planning. Owner sign-in, private records, and retailer search have separate verification steps. Production credentials, deployments, and release tags require owner authorization.

| Guide                                                            | Use it to                                                                  |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [Deployment and recovery](deployment.md)                         | Configure Netlify Free, Neon, database roles, backups, and GitHub OAuth.   |
| [Release readiness](readiness.md)                                | Review the public deployment evidence and the hosted gates for stable 1.0. |
| [Phase 15 verification](../development/phase-15-verification.md) | Review the local release candidate checks and acceptance results.          |

Keep deployment previews credential-free. Rehearse migrations and imports on a disposable database before using the production administrator commands. [Security policy](../../SECURITY.md) · [Testing guide](../development/testing.md)
