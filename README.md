# RigPilot AI

RigPilot AI helps you plan a PC build around your workload and budget. Choose hardware, check compatibility, compare build options, and turn a draft into a shopping plan.

[Try the public demo](https://rigpilot-ai.netlify.app) · [Run it locally](#run-locally) · [Explore the architecture](docs/architecture/README.md)

![RigPilot AI Shopping Plan showing a processor selection, purchase quantities, and unresolved costs in dark mode](docs/archive/phase-13/visuals/phase-13-shopping-desktop.webp)

## What you can do

- **Choose and compare parts.** Search a licensed catalog of 634 components by model or part number, filter by specifications, and assemble a draft in Manual Builder.
- **Check compatibility.** Review CPU and BIOS support, memory, power, physical clearance, and display connections. Findings identify the evidence available for each check.
- **Plan around a workload.** Describe what the PC needs to do in AI Builder, review the interpreted requirements, and compare configurations with the browser-local Build Optimizer.
- **See what remains to buy.** Shopping Plan separates required, owned, and purchased quantities. It keeps unconfirmed shipping, tax, availability, and pricing visible.
- **Evaluate upgrades.** Explore benchmarks by workload and test protocol, and compare estimated energy and ownership costs.
- **Plan offline.** Install the app in a supported browser and keep editing your local draft with downloaded public data. [Offline planning](docs/architecture/offline-planning.md)

The public workspace works without an account and keeps build drafts in the browser. Product images are labeled by type and compatibility relies on reviewed hardware evidence. An optionally configured owner workspace adds saved builds, inventory, purchase records, price watches, and approved retailer searches. [Production and owner setup](docs/production/README.md)

## Release status

The public demo runs the 1.0 release candidate. The [readiness checklist](docs/production/readiness.md) records the observed production revision, verification results and hosted gates for stable 1.0.

## Run locally

Use Node.js 24 LTS (24.15 or later within the 24.x line) and npm 11.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The bundled catalog, browser-local planning, and rule-based requirements interpretation are available without credentials. [Developer setup](docs/development/setup.md)

## Project resources

RigPilot AI uses Next.js App Router, React, and strict TypeScript in a single application. PostgreSQL and Drizzle support the optional database catalog and owner workspace. The project targets zero recurring subscription costs.

| Guide                                                                          | What it covers                                              |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| [Architecture and repository structure](docs/architecture/README.md)           | Feature boundaries, application rules, and design decisions |
| [Contributing](CONTRIBUTING.md) and [testing](docs/development/testing.md)     | Development workflow and automated checks                   |
| [Data and licensing](docs/development/data-and-licensing.md)                   | Catalog provenance, benchmark data, and image credits       |
| [Security](SECURITY.md) and [production operations](docs/production/README.md) | Owner access, provider controls, and deployment             |
| [Roadmap](docs/roadmap.md) and [changelog](CHANGELOG.md)                       | Planned work and release history                            |
