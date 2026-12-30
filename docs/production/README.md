# Production operations

Use the [deployment and recovery guide](deployment.md) for Netlify Free, Neon, database grants, backups, GitHub OAuth and owner-only configuration. See [Phase 15 verification](../development/phase-15-verification.md) for the local release candidate checks. Use the [readiness checklist](readiness.md) to distinguish credential-free deployment, authenticated owner verification and optional provider activation.

Keep deployment previews credential-free. Perform migrations and imports explicitly through a disposable test database and the reviewed administrator paths. Production credentials, deployments and release tags require owner authorization. See the [security policy](../../SECURITY.md) and the [testing guide](../development/testing.md).
