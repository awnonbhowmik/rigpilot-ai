# RigPilot AI project instructions

## Architecture and delivery

- Keep the application a Next.js App Router modular monolith. Use TypeScript strict mode, npm and the committed lockfile. Use Node 24 LTS and npm 11.
- Keep route wiring in `src/app`, feature presentation in `src/features`, and shared UI in `src/components`. Keep application rules separate from rendering in feature model modules, `src/lib` and `src/schemas`. Keep shared provider boundaries in `src/lib`.
- Keep changes scoped to the current roadmap phase. Verify protected deployments before uploading personal inventory, purchase records, or workload descriptions.
- Consult the version-matched Next.js guides bundled under `node_modules/next/dist/docs/` when working with framework APIs.

## Security and provider access

- Keep demo mode credential-free and label fictional hardware, offers, and compatibility outcomes. Keep live providers inaccessible until single-user authorization and persistent quota enforcement are verified.
- Keep secrets server-side and out of logs and Git. Preserve least-privilege CI and run format, lint, types, tests and the production build before committing changes. Run relevant browser tests for UI changes.
- Prefer the Netlify free plan and no-billing provider tiers. Never enable paid plans, paid overages, or automatic upgrades without explicit authorization.
- Authorize private operations against the immutable GitHub owner identity and a database session. Reserve shopping quota in shared PostgreSQL before every outbound search. Keep raw provider payloads and secrets out of storage and logs.
- Interpret requirements locally by default. Keep optional inference advisory and owner-authorized, with explicit privacy review, persistent quota reservation, and provider terms checks before cloud activation.
- Test runtime database grants and recovery with disposable databases. Treat production deployment, authenticated use, and live provider activation as separate verification milestones. Keep release tags and production changes subject to explicit owner authorization.

- Keep offline caching on a versioned, bounded allowlist of public assets. Keep authenticated documents, private APIs, owner records and retailer responses outside the cache.

## Catalog, evidence and licensing

- Verify data licenses and provider terms before importing, storing, caching or displaying data. Avoid credential requests on unauthorized surfaces.
- Keep catalog imports and migrations administrative. Distribute licensed catalog data separately with its pinned revision, attribution, notices and applicable license. Keep the public database role read-only.
- Keep hardware validation deterministic. Use exact hardware IDs and reviewed, versioned evidence. Keep estimates and user inputs explicit and bound topology searches.
- Import only licensed, pinned public benchmark data. Keep private measurements owner-scoped, compare test protocols and hardware variants explicitly, and distinguish measured wall draw from estimates and equipment ratings.
- Keep manufacturer facts, accessory products, and approved product image manifests separate from the OpenDB snapshot. Require exact IDs, reviewed provenance, and a rights record for each redistributed photo.

## Optimization and purchasing

- Use integer USD cents in application calculations. Record data provenance, retrieval time, condition and freshness. Unknown shipping, taxes, availability, and compatibility must remain explicit.
- Keep models advisory. Validate AI and external responses and compute compatibility, benchmarks, pricing and constraints using validated data and deterministic application logic.
- Keep optimizer search bounded and browser-local. Preserve locked snapshots and owned quantities, report search limits and missing evidence, and require explicit owner authorization for new shopping requests. Keep transient optimizer quotes out of persistent browser data.
- Keep saved build, inventory, purchase, observation and alert operations private. Serialize allocation and ledger changes in PostgreSQL transactions. Persist only user-entered price history and receipts until an independent retention review authorizes a new source. Keep monitoring manual.
- Derive shopping status from the existing ledger and Watch records. Exclude delivered intake already represented by the paid line, and keep checked offers separate from actual spending.
- Require exact quantities and checked seller-specific terms for bundles or combined orders. Keep unknown shipping and tax explicit, bound promotion search, and keep purchased components protected in active drafts and recorded transactions.
