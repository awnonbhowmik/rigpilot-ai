import os from "node:os";
import { demonstrationInput } from "@/features/optimizer/demo";
import { parseRequirements } from "@/lib/ai/deterministic";
import { confirmBrief, reconciledReview } from "@/lib/ai/reconciliation";
import { workstationExample } from "@/lib/ai/requirements";
import { createPostgresCatalog } from "@/features/catalog/model/sql-reader";
import { optimizationEngine } from "@/features/optimizer/model/engine";
import { defaultRetailerPreferences } from "@/config/retailers";
import { catalogSearchSchema } from "@/schemas/catalog";
import { componentSchema } from "@/schemas/domain";
import { z } from "zod";
import fullSample from "../../public/catalog-data/optimizer.json";
import baseSample from "../../public/catalog-data/sample.json";
import { openAdminDatabase } from "../database/catalog";

function latency(times: number[]) {
  const sorted = times.slice().sort((a, b) => a - b);
  return {
    medianMs: Number(sorted[Math.ceil(sorted.length / 2) - 1].toFixed(2)),
    p95Ms: Number(sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(2)),
  };
}

async function main() {
  const demo = demonstrationInput();
  const parts = z.array(componentSchema);
  const current = { options: {}, userEvidence: [] };
  const brief = confirmBrief({
    rows: Object.values(
      reconciledReview(parseRequirements(workstationExample), current, [])
        .fields,
    ).map(({ row }) => row),
    previous: current,
    draft: [],
    preferences: defaultRetailerPreferences,
    notes: workstationExample,
    weights: {},
  });
  if (!brief.settings?.requirements)
    throw new Error("The benchmark brief failed validation.");
  console.log(
    JSON.stringify({
      environment: {
        cpu: os.cpus()[0]?.model,
        platform: os.platform(),
        memoryBytes: os.totalmem(),
        node: process.version,
      },
    }),
  );
  const base = parts.parse(baseSample);
  const full = parts.parse(fullSample);
  for (const pool of [
    base,
    [
      ...new Map(
        [...base, ...full.slice(0, 67)].map((part) => [part.id, part]),
      ).values(),
    ],
    full,
  ]) {
    const request = {
      ...current,
      ...brief.settings,
      requirements: brief.settings.requirements,
      draft: [],
      evaluatedAt: demo.evaluatedAt,
      components: pool,
    };
    optimizationEngine.optimize(request);
    const results = Array.from({ length: 12 }, () =>
      optimizationEngine.optimize(request),
    );
    const { diagnostics, candidates } = results[results.length - 1];
    console.log(
      JSON.stringify({
        poolSize: pool.length,
        ...diagnostics,
        ...latency(results.map(({ diagnostics }) => diagnostics.elapsedMs)),
        residentMiB: Number((process.memoryUsage.rss() / 1_048_576).toFixed(1)),
        recommendations: candidates.map(
          ({ profile, eligibility, budget, draft }) => ({
            profile,
            eligibility,
            budget: budget.status,
            parts: draft.map(({ part, quantity }) => [part.name, quantity]),
          }),
        ),
      }),
    );
  }
  const fixture = optimizationEngine.optimize(demo);
  console.log(
    JSON.stringify({
      fictional: fixture.candidates.map(({ profile, budget, draft }) => ({
        profile,
        budgetCents: budget.budgetAmountCents,
        parts: draft.map(({ part, quantity }) => [part.name, quantity]),
      })),
    }),
  );
  if (!process.argv[2]) return;
  const directory = process.argv[2];
  const connection = await openAdminDatabase(true, directory);
  try {
    const catalog = createPostgresCatalog(connection.db);
    for (const [name, query] of [
      [
        "name",
        () => catalog.browse(catalogSearchSchema.parse({ name: "Ryzen 5" })),
      ],
      [
        "category",
        () => catalog.browse(catalogSearchSchema.parse({ kind: "gpu" })),
      ],
      [
        "exact",
        () => catalog.get("opendb-34711b7b-a952-4b0d-a251-3774b3406e3d"),
      ],
    ] as const) {
      const result = await query();
      if (!result) throw new Error(`Full catalog unavailable for ${name}.`);
      const times = [];
      for (let trial = 0; trial < 30; trial++) {
        const start = performance.now();
        await query();
        times.push(performance.now() - start);
      }
      console.log(
        JSON.stringify({ database: name, count: 30, ...latency(times) }),
      );
    }
  } finally {
    await connection.close();
  }
}
main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
