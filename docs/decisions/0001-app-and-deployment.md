# ADR 0001 · Next.js modular monolith

Status: Accepted for Phase 1.

Use App Router, React, TypeScript strict mode, Tailwind 4, shadcn-style source components, Lucide and Recharts. Keep the UI and server-side features in one npm package. Run on Node 24 LTS and use Netlify’s maintained Next.js integration for server and static routes. Use a single GitHub Actions validation job and npm caching.

Pin dependency versions compatible with the ecosystem. TypeScript 6 is within the supported parser range. ESLint 10 uses the standalone Next.js rules and compatible TypeScript and React Hooks plugins.

[Next.js installation](https://nextjs.org/docs/app/getting-started/installation) · [shadcn and Tailwind 4](https://ui.shadcn.com/docs/tailwind-v4) · [Next.js on Netlify](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/) · [GitHub Actions for Node.js](https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs)
