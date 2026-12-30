# Developer setup

Use Node.js 24 LTS, version 24.15 or newer within the 24.x line, and npm 11. With nvm, run `nvm install` followed by `nvm use`.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The default catalog, rule-based AI Builder and browser-local optimizer work without credentials. Create a local environment file from [.env.example](../../.env.example) only if you need optional services. See the [production environment guide](../production/deployment.md) for role and credential setup. The development health endpoint is `GET /api/health`.

Run tests before committing and open a feature pull request against `main`. See the [testing guide](testing.md) for browser setup and the [data guide](data-and-licensing.md) for the approved inputs to administrative imports.
