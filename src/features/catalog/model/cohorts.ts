import { bundledBenchmarks } from "@/features/performance/model/bundled";
import {
  benchmarkBasis,
  benchmarkLabel,
} from "@/features/performance/model/comparison";
import type { Benchmark } from "@/types/domain";

export async function catalogCohorts() {
  const groups = new Map<string, Benchmark[]>();
  for (const row of await bundledBenchmarks()) {
    const basis = benchmarkBasis(row);
    if (!basis) continue;
    const group = groups.get(basis) ?? [];
    group.push(row);
    groups.set(basis, group);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "en"))
    .flatMap(([, records], index) => {
      if (
        new Set(records.map(({ evidence }) => evidence?.identity.key)).size < 2
      )
        return [];
      return [
        {
          id: `blender-${index + 1}`,
          records,
          label: benchmarkLabel(records[0]),
          kind: records[0].evidence?.identity.kind,
          direction: records[0].evidence?.protocol.direction ?? "max",
        },
      ];
    });
}

export async function catalogCohort(kind?: string, id?: string) {
  if (!kind || !id) return;
  return (await catalogCohorts()).find(
    (cohort) => cohort.kind === kind && cohort.id === id,
  );
}
