# Roadmap

| Phase | Milestone                                    | Deliverables                                                                                                                                                        |
| ----- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Repository and application foundation        | Credential-free demo shell, domain boundaries, local tests, GitHub CI and Netlify configuration.                                                                    |
| 2     | Hardware catalog and database                | Implemented a licensed sample, searchable catalog, local drafts, preliminary checks, migrations, and an opt-in PostgreSQL reader.                                   |
| 3     | Retailer search and price aggregation        | Implemented owner OAuth, persistent quota limits, SerpApi search, offer selection and manual pricing. Live production requires owner configuration.                 |
| 4     | Hardware compatibility                       | Implemented versioned rules for BIOS, quantities, topology, power, physical fit, OS/CUDA and displays. Added browser-local reports and catalog candidate filtering. |
| 5     | AI requirements interpretation               | Add optional local Ollama and free-tier Gemini adapters behind authentication and verified quotas.                                                                  |
| 6     | Build optimization                           | Produce economical, balanced, and maximum-performance candidates subject to hard constraints and locked parts.                                                      |
| 7     | Price history, alerts, and inventory         | Add private inventory, purchase history, watchlists, historical pricing, and opt-in alerts.                                                                         |
| 8     | Performance benchmarking and ownership costs | Import versioned benchmarks with provenance. Estimate energy and operating costs with disclosed inputs.                                                             |
| 9     | Security hardening and comprehensive testing | Review account recovery, authorization, logging, provider failures, accessibility, and deployed end-to-end behavior.                                                |

Authentication and usage controls are rollout gates for live calls and private data in earlier phases. Phase 9 covers broader review and verification.
