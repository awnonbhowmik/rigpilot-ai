# 0006 Use deterministic compatibility rules and versioned evidence

## Status

Accepted for Phase 4.

## Context

The preliminary checker accepted components without quantities and handled four pairwise specifications. Storage, expansion and display needs depend on shared resources. Compatibility also depends on evidence absent from the primary parts catalog.

## Decision

Reuse the browser-local draft, including quantities and locks, and extend it with validated requirements and evidence. Keep the evaluation engine pure. Evaluate stable versioned rules against a pinned local evidence bundle. Preserve independent catalog and evidence provenance. Assign finite resources with a bounded deterministic search. Report missing evidence, confirmed conflicts and provisional outcomes explicitly.

Use the same engine in the checker, builder and catalog. Project the original preliminary API from the shared rules for existing callers. Keep detailed findings available to future optimizers and requirements interpreters. Maintain optional catalog JSONB fields and administrator-only imports.

## Consequences

A build with unknown mandatory constraints remains incomplete. Coverage improves through additional reviewed evidence and targeted rule tests. Existing credential-free environments can evaluate and inspect hardware without hosted providers. Old snapshots retain their original provenance.
