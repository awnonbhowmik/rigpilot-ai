# RigPilot AI

Plan a PC build around your workload and budget. Compare exact hardware, check compatibility, and turn a build into a shopping plan.

[Open the demo](https://rigpilot-ai.netlify.app) · [Run locally](#run-locally) · [Project guides](#project-guides)

![RigPilot AI dashboard in dark mode, showing sample builds, a budget breakdown, and compatibility status](docs/development/images/workspace-preview.webp)

## Run locally

Use Node.js 24 LTS (24.15 or newer within the 24.x line) and npm 11.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The bundled catalog, builders, optimizer, and public benchmark data work without credentials. [Developer setup](docs/development/setup.md)

## Explore the workspace

| Start here                                                                                                             | What you can do                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Hardware Catalog](https://rigpilot-ai.netlify.app/catalog)                                                            | Browse 634 component variants across eight categories. Filter by specifications and compare exact models.                                                                                           |
| [Manual Builder](https://rigpilot-ai.netlify.app/builder/manual)                                                       | Pick and lock parts, then check CPU and BIOS support, memory, power, physical fit, and display routing against reviewed evidence.                                                                   |
| [AI Builder](https://rigpilot-ai.netlify.app/builder) and [Build Optimizer](https://rigpilot-ai.netlify.app/optimizer) | Turn a workload description into an editable brief and compare build options in your browser.                                                                                                       |
| [Shopping Plan](https://rigpilot-ai.netlify.app/builder/shopping)                                                      | See what you need, what you own, and what you have bought. Track budget estimates with unknown shipping, tax, and availability shown separately.                                                    |
| [Benchmark Explorer](https://rigpilot-ai.netlify.app/benchmarks)                                                       | Compare results from matching test protocols. Use [Upgrade Advisor](https://rigpilot-ai.netlify.app/upgrade) and [Ownership Costs](https://rigpilot-ai.netlify.app/ownership) for further planning. |
| [Offline Planner](docs/architecture/offline-planning.md)                                                               | Download the public catalog and continue planning with a browser-local draft.                                                                                                                       |

The public demo uses browser-local drafts and sample offers. A configured owner workspace adds saved builds, inventory, purchase records, watchlists, and authorized retailer search. [Production setup](docs/production/README.md)

## Project guides

| Topic       | Guides                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Development | [Contributing](CONTRIBUTING.md) · [Testing](docs/development/testing.md) · [Repository structure](docs/development/repository-structure.md) |
| Design      | [Architecture](docs/architecture/README.md) · [Decision records](docs/decisions/)                                                           |
| Data        | [Catalog, benchmarks, and image licensing](docs/development/data-and-licensing.md)                                                          |
| Operations  | [Security policy](SECURITY.md) · [Deployment and recovery](docs/production/deployment.md)                                                   |
| Releases    | [Changelog](CHANGELOG.md) · [Roadmap](docs/roadmap.md) · [1.0 release readiness](docs/production/readiness.md)                              |

RigPilot AI is a Next.js App Router application using React and strict TypeScript. PostgreSQL and Drizzle support the optional database catalog and owner workspace.

## Release status

The repository is at `1.0.0-rc.1`. Stable 1.0 follows hosted verification of owner sign-in, private storage, and quota-controlled retailer search. [Release readiness](docs/production/readiness.md)
