import type { Component } from "@/types/domain";
import type { Metadata } from "next";
import Link from "next/link";
import { GitCompareArrows } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/layout/empty-state";
import { catalogFor } from "@/features/catalog/model/catalog.server";
import { catalogCohorts } from "@/features/catalog/model/cohorts";
import { catalogIdSchema } from "@/schemas/catalog";
import { getOwner } from "@/lib/auth/auth.server";
import { HardwareComparison } from "@/features/catalog/hardware-comparison";
import { CompareTray } from "@/features/catalog/compare-selection";
import type { SearchParams } from "@/features/catalog/catalog-page";

export const metadata: Metadata = { title: "Hardware Comparison" };
export default async function PartCompare({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const value = (await searchParams).parts;
  const ids =
    typeof value === "string" && value.length <= 483
      ? [...new Set(value.split(","))]
      : [];
  const provider = catalogFor("hardware");
  const selected =
    ids.length >= 2 &&
    ids.length <= 4 &&
    ids.every((id) => catalogIdSchema.safeParse(id).success)
      ? await Promise.all(ids.map((id) => provider.get(id).catch(() => null)))
      : [];
  const parts = selected.filter(
    (part): part is Component =>
      part !== null && part.source.mode === "external",
  );
  const valid =
    parts.length >= 2 &&
    parts.length === ids.length &&
    parts.every((part) => part.kind === parts[0].kind);
  const [owner, groups] = valid
    ? await Promise.all([getOwner().then(Boolean), catalogCohorts()])
    : ([false, []] as const);
  const cohorts = groups.flatMap((group) => {
    if (group.kind !== parts[0]?.kind) return [];
    const records = group.records.filter(({ componentId }) =>
      ids.includes(componentId),
    );
    return records.length >= 2
      ? [{ id: group.id, label: group.label, records }]
      : [];
  });
  return (
    <section className="hardware-catalog">
      <header className="hardware-header">
        <div>
          <h1>Hardware Comparison</h1>
          <p>Compare exact models in the same component category.</p>
        </div>
        <Button asChild variant="outline">
          <Link href="/catalog">Browse hardware</Link>
        </Button>
      </header>
      {valid ? (
        <HardwareComparison parts={parts} owner={owner} cohorts={cohorts} />
      ) : (
        <EmptyState
          icon={GitCompareArrows}
          title="Choose two to four parts from the same category"
          description="Use Compare on hardware cards to build a shortlist."
        />
      )}
      <CompareTray />
    </section>
  );
}
