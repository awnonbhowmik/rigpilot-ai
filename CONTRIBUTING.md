# Contributing to RigPilot AI

Use the [roadmap](docs/roadmap.md) to scope your change and the [repository structure](docs/development/repository-structure.md) to find the relevant code.

## Set up the workspace

Use Node.js 24 LTS (24.15 or newer within the 24.x line) and npm 11. Create a branch from `main`, then install dependencies and start the app.

```sh
npm ci
npm run dev
```

The default local workspace uses bundled demo data. Use synthetic fixtures for owner data and document the source, retrieval time, and reuse terms for any external data you add. [Developer setup](docs/development/setup.md) · [Data and licensing](docs/development/data-and-licensing.md)

## Verify the change

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

For changes that affect web flows, run the public browser suite against the build. The [testing guide](docs/development/testing.md) covers Chromium, owner fixture tests, and the image and evidence audits.

```sh
npm run test:e2e -- --workers=2
```

## Open a pull request

Summarize what changed and why. Include the checks you ran and any schema, licensing, or deployment implications that reviewers need to know about. Attach a screenshot for visible changes when it helps the review.

Use GitHub Issues for bugs and feature requests. Send vulnerability reports through the private process described in the [security policy](SECURITY.md).
