# Roadmap

| Phase | Milestone                                     | Deliverables                                                                                                                                                               |
| ----- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Repository and application foundation         | Credential-free demo shell, domain boundaries, local tests, GitHub CI and Netlify configuration.                                                                           |
| 2     | Hardware catalog and database                 | Implemented a licensed sample, searchable catalog, local drafts, preliminary checks, migrations, and an opt-in PostgreSQL reader.                                          |
| 3     | Retailer search and price aggregation         | Implemented owner OAuth, persistent quota limits, SerpApi search, offer selection and manual pricing. Live production requires owner configuration.                        |
| 4     | Hardware compatibility                        | Implemented versioned rules for BIOS, quantities, topology, power, physical fit, OS/CUDA and displays. Added browser-local reports and catalog candidate filtering.        |
| 5     | AI requirements interpretation                | Implemented browser-local parsing, editable briefs, local Ollama, and persistent AI quota controls. Gemini is policy-disabled for personal use.                            |
| 6     | Build optimization                            | Implemented bounded, evidence-aware build suggestions, selective quote discovery, comparison and Manual Builder handoff.                                                   |
| 7     | Price history, alerts, and inventory          | Implemented private build revisions, inventory allocation, purchase accounting, manual price history, watchlists, and opt-in in-app alerts.                                |
| 8     | Performance benchmarking and ownership costs  | Implemented versioned Blender evidence, existing systems, upgrade comparisons, and energy and ownership scenarios.                                                         |
| 9     | Security hardening and comprehensive testing  | Prepared a release candidate with audited grants, readiness, backup restore, and browser checks. Hosted activation remains pending.                                        |
| 10    | Hardware catalog and product discovery        | Unified hardware browsing, expanded the credential-free catalog, added component comparison, and improved Manual Builder and candidate retrieval.                          |
| 11    | Exact hardware evidence and hosted validation | Reviewed compatibility facts, hardware planning cohorts, accessory costing and inventory, reusable product imagery, wider Blender coverage, and host activation checklist. |
| 12    | Streamlined builder and purchasing            | Category-specific pickers, return to exact build rows, checked bundle and combined order comparisons, and additional evidence and photographs.                             |
| 13    | Hosted owner workflows and exact validation   | Verify authorized Free-tier purchasing and collect exact multi-display routing, joint clearances, and owner benchmark evidence.                                            |

Authentication and usage controls are rollout gates for live calls and private data in earlier phases. The [release readiness checklist](production/readiness.md) tracks implementation verification and the remaining owner activation steps.
