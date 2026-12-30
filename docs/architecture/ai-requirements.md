# Requirements interpretation

The AI Builder turns a bounded request into an editable brief. Rule-based interpretation runs in the browser without credentials, sign-in, or provider calls. The workspace labels the source of every result. Optional inference supplies advisory candidates through the existing `AiProvider` interface.

## Request, review, and confirmation

The request can include a USD ceiling and range, spending target, explicit flexibility, tax and shipping treatment, primary and secondary workloads, RAM, storage, VRAM, processor cores and platform, CUDA, OS and version, case dimensions, displays, a Wacom One 14, networking, USB, expansion, cooling, efficiency, and purchase constraints. The editor also accepts exact owned component IDs, allowed conditions and retailers, ZIP, memberships, and purchase timing. Ordinary form controls handle these values. Required, preferred and optional values retain distinct importance.

The parser works with common English expressions. It stores USD as integer cents, storage as decimal GB, RAM and VRAM as GiB, and dimensions as mm. Consumer RAM shorthand such as “64 GB RAM” is interpreted as 64 GiB and marked derived. “Under $800” records 80,000 cents and an exclusive ceiling. A range records both bounds. The parser asks about unrecognized currencies, exact peripheral models and inconsistent display targets. It preserves negation and uses separate records for regular monitors and the Wacom One 14. The parser does not assign VRAM, a graphics card, or a CUDA toolkit based on a workload alone.

Reconciliation compares the structured form, previously confirmed settings, rule-based interpretation, and optional model response. Stored values stay selected when the text disagrees unless the user resolves the conflict. Explicit form values also appear as choices when they disagree with the text or an existing brief. A model suggestion cannot take precedence over a known value. Suggestions for additional fields require explicit inclusion and start as preferred or optional. The app rejects unknown fields and unsupported value types. Model quotations must occur in the input or, for cloud, the minimized projection. Unresolved assumptions and conflicts remain visible. The user reviews the brief before applying it.

A confirmed brief extends `BuildRequirements` with secondary workloads and planning metadata. Metadata captures original phrases, provenance, priorities, confirmed values, and normalized objective weights. Form edits have their own provenance. Settings already present supply the unspecified buying preferences. The brief cannot expand the owner retailer allowlist or remove an exclusion active in the retailer settings. Changing a future purchase preference in this brief does not update private retailer settings. Cloud inference receives no buying preferences. A preferred OS or shopping characteristic stays recorded as a preference unless the user makes it required.

Applying the brief updates the existing browser-local `CompatibilitySettings`. It retains unrelated options, component snapshots, quantities, existing locks, and user evidence. It detects settings changes during review. The adapter uses the existing Phase 4 engine for RAM, storage, CUDA, VRAM, OS, case, display and peripheral findings. Structured monitor counts supersede the applicable legacy count. Separate existing monitor groups require review before being consolidated. A Wacom One 14 is one additional active display. Pending price, tax, and shipping facts are separate from compatibility.

Versioned workload profiles suggest priorities for office, development, Linux, displays, gaming, CUDA, analytics, virtualization, NAS and family PCs. The user can combine workload priorities, apply weights, and edit them. Nonzero weights are normalized to 100 using the largest-remainder method and stable ties. CPU and GPU performance, energy, noise, upgrade potential and ownership cost still need validated evidence. No performance scores are inferred.

## Provider contract

See `src/lib/ai/provider.ts`, `requirements.ts`, `prompt.ts`, `interpreter.ts` and `registry.ts`. The system prompt and response schema have separate version identifiers. The text remains user data in its own message. Inference has no tools. The response contract contains allowed field/value pairs, importance, quoted supporting text, uncertainty codes, and suggested assumptions. The app generates the review summary and clarifying questions from validated fields. Schema constraints are sent where supported and independently validated on receipt. The adapters cap response bytes and generated tokens, set request timeouts, and sanitize errors. The UI can show the rule-based result if an optional provider fails. It identifies that fallback.

### Local Ollama

The server bridge requires the existing owner login and runs only during local Next.js development. The endpoint is an administrator-configured literal IPv4 loopback HTTP origin and a validated local port. The browser cannot specify an endpoint. The bridge refuses redirects, requires a locally installed model with a positive on-disk size, and excludes cloud model names and metadata. It posts a stateless request to `/api/chat` using Ollama's JSON Schema `format`, a 4,096-token context, up to 768 generated tokens, temperature zero, and a configurable timeout of 1–30 seconds. Hosted environments cannot use this bridge. [Ollama structured output](https://docs.ollama.com/capabilities/structured-outputs) · [Ollama local-only mode](https://docs.ollama.com/faq#how-do-i-disable-ollama-cloud-features)

A reasonable starting model is **`qwen3:4b`** in the Ollama library. The Apache-2.0 model's Q4_K_M package is approximately 2.5 GB. About 6 GB of VRAM leaves room for a modest context and runtime overhead, subject to the GPU, other processes, and offload behavior. Ollama can use system memory and CPU offload when needed. No model is downloaded by RigPilot. [Ollama qwen3:4b model card](https://ollama.com/library/qwen3:4b)

1. Set up the local owner OAuth origin, private database role, and authorized owner per the [Phase 3 instructions](retailer-search.md#configure-github-oauth-first). Apply migrations in the administrator environment.
2. Start the daemon on the same machine as the development server with cloud features disabled. Manually pull the model if you choose to install it.
3. Add the local variables to your ignored `.env.local`. Start Next on loopback, sign in as owner, and check Settings for model availability.

```sh
OLLAMA_HOST=127.0.0.1:11434 OLLAMA_NO_CLOUD=1 ollama serve
# In another terminal, optionally install the model.
ollama pull qwen3:4b
npm run dev -- --hostname 127.0.0.1
```

```ini
OLLAMA_LOCAL_ONLY_CONFIRMED=true
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen3:4b
OLLAMA_TIMEOUT_MS=20000
```

### Gemini policy and data

**Gemini is disabled for RigPilot’s personal workspace.** Google's published terms restrict API use to professional or business purposes. They also restrict making API clients available to users in the EEA, Switzerland, and the UK to paid services. The registry and owner endpoint enforce the hold even when a key or enable flag is set. There is no deployment configuration or UI action that bypasses it. Leave the Gemini key blank in the personal application. The rule-based parser and loopback Ollama cover this release. [Google Gemini API terms](https://aistudio.google.com/docs/terms) · [Available regions](https://aistudio.google.com/docs/available-regions)

The mocked Gemini adapter uses the documented REST text generation interface and a configured model allowlist. **Gemini 3.1 Flash-Lite** is a documented low-latency extraction model with a published free text tier for eligible projects. Project eligibility, available models, terms and limits can change. It is a reference model for adapter tests, not an activation recommendation for this workspace. The adapter sends no grounding, tool calls, caching, or persistent conversations. [Flash-Lite model](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite) · [Pricing](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite) · [GenerateContent API](https://aistudio.google.com/api-reference/generate-content)

Unpaid Google services can use submitted content and responses to improve products, with potential human review. The cloud request projection reconstructs validated public hardware fields and generic workload terms. It excludes raw prompt text, names, delivery ZIPs, retailer restrictions, memberships, purchase history, part IDs, and credentials. The consent UI shows what would be submitted. Private owner settings, prompt data and model output are not logged or stored server-side by this feature. The confirmed brief and source phrases are browser-local. [Google unpaid data terms](https://aistudio.google.com/docs/terms#data-use-unpaid)

## Owner authorization, quotas, and database

All inference, status, and cloud settings endpoints require the existing Better Auth owner session. The server rejects cross-site requests and requires the exact configured origin for JSON POSTs. Requests and responses have byte caps. Neither provider follows redirects. Preview deploys are credential-free.

Migration `0003_ai_usage_controls.sql` adds independent `ai_control` and `ai_request` tables and creates a disabled Gemini control row. Apply it with the existing administrative migration command `npm run db:migrate`, or exercise it locally using `npm run db:local`. No deploy runs a migration automatically. Deterministic interpretation needs neither table.

```sql
GRANT SELECT, UPDATE (enabled, cooldown_until) ON ai_control TO rigpilot_private;
GRANT SELECT, INSERT, UPDATE (finished_at), DELETE ON ai_request TO rigpilot_private;
```

Retain the existing restricted role and schema grants. The request table stores a keyed deduplication digest, provider, times and reserved token estimate. It stores no prompts, responses, user IDs, or provider keys. One provider control row serializes admission and kill-switch updates. Each request reserves capacity before the outbound call. One active lease is allowed, identical requests are suppressed for one minute, and ambiguous failures still consume the reservation. The lease expires conservatively after 45 seconds. Old attempt records are pruned past 62 days during further admissions. Upstream 429 responses establish a cooldown. Missing storage or entitlement fails closed.

The application caps cloud usage at two requests per rolling minute, ten per Pacific day, and 100 per UTC calendar month. The effective request and token limits are at most the configured independent limits and, for minute/day windows, the verified project allowances. The token reservation uses a conservative request-size allowance and the output cap. It is a local estimate, alongside Google's own token enforcement. Gemini's daily request quota resets at midnight Pacific. Numeric limits and model/key placeholders in `.env.example` document the disabled adapter contract. The project is unlinked from paid billing. Local counters cannot guarantee zero charges if billing is enabled externally. [Google rate limits](https://aistudio.google.com/docs/rate-limits)

## Tests and Phase 6

Run formatting, lint, type checking, Vitest, the production build, and the Chromium suite. The browser acceptance test checks the $800 Ubuntu workstation and its five simultaneous displays. All model and quota tests use controlled local fixtures. Run the parser benchmark with `node --import tsx scripts/benchmarks/benchmark-requirements.ts`. It measures parser elapsed time across multiple representative requests and makes no accuracy claim.

Phase 6 should begin with a partitioned, reviewed catalog pool. Apply hard constraints and locks before objectives. Use bounded candidate generation and the Phase 4 partial/candidate interface to prune definite conflicts. Keep missing evidence and incomplete quote totals visible. Then score the remaining candidates only using comparable, sourced benchmarks and offers, and retain explanations for the trade-offs and rejected candidates. See the [catalog readiness assessment](../archive/phase-6/catalog-readiness.md).
