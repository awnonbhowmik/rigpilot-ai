# 0011. Separate release verification from production activation

**Status** Accepted for Phase 9.

Publish only the public app version, build time and commit on the database-free health route. Keep on-demand database, owner and quota diagnostics behind the existing session. Bake preview isolation at build time and also respect the runtime deploy context.

Use the same version-controlled grants for disposable owner tests and deployment. Keep import and migration access administrative. Load bounded canonical candidates only after an explicit owner action. Require actual hosted role, account and quota verification before activating providers. Record private workspace backups as versioned, append-only archives with atomic, validated restoration.

Run public browser checks in the existing pull request CI. Run the PostgreSQL owner scenario explicitly with synthetic OAuth, no production credentials, and no provider quotas. Prepare a release candidate until the true hosted activation checks pass.

[Deployment, activation and recovery](../production/deployment.md)
