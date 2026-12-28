import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CircleAlert, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { getOwner } from "@/lib/auth/auth.server";
import { catalogFor } from "@/lib/catalog/catalog.server";
import { categoryLabels } from "@/lib/catalog/categories";
import { catalogIdSchema } from "@/schemas/catalog";
import { PageHeading } from "@/components/layout/page-heading";
import { EmptyState } from "@/components/layout/empty-state";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SpecList } from "@/components/catalog/spec-list";
import {
  CatalogAttribution,
  SourceBadge,
  SourceDate,
} from "@/components/catalog/source-info";
import { AddToBuild } from "@/components/builder/add-to-build";

export const metadata: Metadata = { title: "Hardware Specifications" };

export default async function PartDetails({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const id = catalogIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const view =
    (await searchParams).source === "demo" || id.data.startsWith("demo-")
      ? "demo"
      : "hardware";
  const provider = catalogFor(view);
  let part;
  try {
    part = await provider.get(id.data);
    if (!part && view === "hardware")
      part = await catalogFor("optimizer").get(id.data);
  } catch {
    return (
      <EmptyState
        icon={CircleAlert}
        title="Part details temporarily unavailable"
        description="Please try again or browse the demo catalog."
        action={
          <Button asChild>
            <Link href="/catalog?source=demo">Browse demo fixtures</Link>
          </Button>
        }
      />
    );
  }
  if (!part) notFound();
  const evidence =
    part.source.mode === "external" && ["cpu", "gpu"].includes(part.kind)
      ? await provider.getBenchmarks(part.id).catch(() => [])
      : [];
  const owner = part.source.mode === "external" && Boolean(await getOwner());

  return (
    <>
      <Link
        href={`/catalog?kind=${part.kind}${view === "demo" ? "&source=demo" : ""}`}
        className="section-link catalog-back"
      >
        <ArrowLeft size={15} /> Back to catalog
      </Link>
      <PageHeading
        title={part.name}
        description={categoryLabels[part.kind]}
        actions={
          <div className="draft-controls">
            {owner && (
              <Button asChild size="sm" variant="outline">
                <Link prefetch={false} href={`/deals?component=${part.id}`}>
                  Find retailer offers
                </Link>
              </Button>
            )}
            <AddToBuild part={part} />
            {owner &&
              (["inventory", "watchlist", "purchases"] as const).map(
                (page, index) => (
                  <Button key={page} asChild size="sm" variant="outline">
                    <Link prefetch={false} href={`/${page}?part=${part.id}`}>
                      {
                        ["Add to inventory", "Watch price", "Record purchase"][
                          index
                        ]
                      }
                    </Link>
                  </Button>
                ),
              )}
          </div>
        }
      />
      <div className="feature-grid">
        <Card className="feature-card">
          <h2>Technical specifications</h2>
          <SpecList part={part} />
        </Card>
        <Card className="feature-card feature-output">
          <h2>Product and source</h2>
          <SourceBadge part={part} />
          <dl className="detail-list">
            <div>
              <dt>Manufacturer</dt>
              <dd>{part.manufacturer ?? "Unknown"}</dd>
            </div>
            <div>
              <dt>Model</dt>
              <dd>{part.model ?? "Unknown"}</dd>
            </div>
            <div>
              <dt>Source model numbers</dt>
              <dd>{part.modelNumbers?.join(", ") ?? "Unknown"}</dd>
            </div>
            <div>
              <dt>Release year</dt>
              <dd>{part.releaseYear ?? "Unknown"}</dd>
            </div>
            <div>
              <dt>Dataset revision</dt>
              <dd>{part.source.revision?.slice(0, 12) ?? "Demo fixture"}</dd>
            </div>
            <div>
              <dt>Retrieved</dt>
              <dd>
                <SourceDate date={part.source.retrievedAt} />
              </dd>
            </div>
            <div>
              <dt>Source review</dt>
              <dd>
                {part.source.verifiedAt ? (
                  <SourceDate date={part.source.verifiedAt} />
                ) : (
                  "Unverified"
                )}
              </dd>
            </div>
          </dl>
          <div className="catalog-external">
            {part.productUrl && (
              <a className="section-link" href={part.productUrl}>
                Manufacturer information <ExternalLink size={14} />
              </a>
            )}
            {part.source.url && (
              <a className="section-link" href={part.source.url}>
                Pinned source record <ExternalLink size={14} />
              </a>
            )}
          </div>
        </Card>
      </div>
      {part.source.mode === "external" &&
        ["cpu", "gpu"].includes(part.kind) && (
          <Card className="feature-card">
            <h2>Benchmark evidence</h2>
            <p>
              {evidence && evidence.length
                ? `${evidence.length} published rendering cohorts for this processor identity.`
                : "No eligible benchmark aggregates are available for this model."}
            </p>
            <Button asChild variant="outline">
              <Link href="/benchmarks">Explore benchmarks</Link>
            </Button>
          </Card>
        )}
      {part.source.mode === "external" && <CatalogAttribution />}
    </>
  );
}
