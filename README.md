# RigPilot AI

RigPilot AI is a personal PC planning workspace built to run at zero recurring subscription cost. Browse the reviewed hardware catalog, assemble a draft, check compatibility, and estimate purchases. The owner workspace adds saved builds, inventory, purchase history, benchmarks and watches.

## Run locally

Use Node.js 24 LTS and npm 11.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The public workspace works without credentials. It includes a 634-part licensed catalog, clearly labeled demo data, a rule-based AI Builder, and a browser-local optimizer. Optional PostgreSQL, GitHub OAuth and retailer access follow the production activation gates.

## Project guides

- [Developer setup](docs/development/setup.md), [repository structure](docs/development/repository-structure.md), and [testing](docs/development/testing.md)
- [Architecture](docs/architecture/README.md), [data and licensing](docs/development/data-and-licensing.md), and [roadmap](docs/roadmap.md)
- [Production operations](docs/production/README.md), [security policy](SECURITY.md), and [changelog](CHANGELOG.md)
