import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CircleAlert, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { getOwner } from "@/lib/auth/auth.server";
import { catalogFor } from "@/features/catalog/model/catalog.server";
import { categoryLabels } from "@/features/catalog/model/categories";
import { catalogIdSchema } from "@/schemas/catalog";
import { EmptyState } from "@/components/layout/empty-state";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SpecList } from "@/features/catalog/spec-list";
import { HardwareEvidence } from "@/features/catalog/hardware-evidence";
import { resolveHardwareVisual } from "@/lib/hardware/visuals";
import { PhotoCredit } from "@/features/catalog/photo-credit";
import {
  CatalogAttribution,
  SourceBadge,
  SourceDate,
} from "@/features/catalog/source-info";
import { PartVisual } from "@/features/catalog/part-visual";
import { ComparePart, CompareTray } from "@/features/catalog/compare-selection";
import { ProductPurchase } from "@/features/catalog/product-purchase";
import { ProductVariantSelect } from "@/features/catalog/variant-select";
import { catalogURL } from "@/features/catalog/model/links";
import { curatedVariants } from "@/features/catalog/model/variant-index";
import { variantFamily } from "@/features/catalog/model/variants";
import {
  fold,
  hardwarePlatform,
  keySpecs,
  productFamily,
} from "@/features/catalog/model/discovery";
import { benchmarkLabel } from "@/features/performance/model/comparison";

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
  const search = await searchParams;
  const replace = catalogIdSchema.safeParse(search.replace).data;
  const pick = search.pick === "add" ? "add" : replace ? "replace" : undefined;
  const view =
    search.source === "demo" || id.data.startsWith("demo-")
      ? "demo"
      : "hardware";
  const provider = catalogFor(view);
  const part = await provider.get(id.data).catch(() => undefined);
  if (part === undefined)
    return (
      <EmptyState
        icon={CircleAlert}
        title="Part details temporarily unavailable"
        description="Try again or return to the catalog."
        action={
          <Button asChild>
            <Link href="/catalog">Browse hardware</Link>
          </Button>
        }
      />
    );
  if (!part) notFound();
  const categoryPath = catalogURL({ kind: part.kind });
  const previous =
    typeof search.from === "string" &&
    search.from.length < 3200 &&
    search.from.startsWith(categoryPath + "?") &&
    !/[\\#\r\n]/.test(search.from)
      ? search.from
      : undefined;
  const family = productFamily(part);
  const platform = hardwarePlatform(part);
  const real = part.source.mode === "external";
  const { photo, generated } = resolveHardwareVisual(part.kind, part);
  const exactVariants = real ? curatedVariants(part.id) : undefined;
  const variantGroup = exactVariants && variantFamily(part);
  const variantParams = new URLSearchParams();
  if (pick) variantParams.set("pick", pick);
  if (pick === "replace" && replace) variantParams.set("replace", replace);
  if (previous) variantParams.set("from", previous);
  const [evidence, owner, related] = await Promise.all([
    real && ["cpu", "gpu"].includes(part.kind)
      ? provider.getBenchmarks(part.id).catch(() => [])
      : [],
    real ? getOwner().then(Boolean) : false,
    real && family && !variantGroup
      ? provider.search({ name: family, kind: part.kind }).catch(() => [])
      : [],
  ]);
  const variants = related
    .filter(
      (item) =>
        item.id !== part.id &&
        fold(productFamily(item) ?? "") === fold(family ?? "") &&
        hardwarePlatform(item) === platform,
    )
    .slice(0, 4);
  return (
    <div className="hardware-catalog product-detail">
      <Link
        href={
          previous ??
          catalogURL({
            kind: part.kind,
            source: view,
            replace,
            pick,
          })
        }
        className="section-link catalog-back"
      >
        <ArrowLeft size={16} /> Back to catalog
      </Link>
      <div className="product-detail-hero">
        <PartVisual kind={part.kind} part={part} />
        <header>
          <p className="hardware-product-brand">
            {part.manufacturer ?? categoryLabels[part.kind]}{" "}
            {platform && `· ${platform}`}
          </p>
          <h1>{part.name}</h1>
          {exactVariants && variantGroup && (
            <ProductVariantSelect
              family={variantGroup.title}
              options={exactVariants}
              current={part.id}
              suffix={variantParams.size ? `?${variantParams}` : ""}
            />
          )}
          <p className="hardware-product-specs">
            {keySpecs(part).join(" · ") || "Specifications incomplete"}
          </p>
          <div className="part-actions">
            {!real && <SourceBadge part={part} />}{" "}
            {real && <ComparePart part={part} />}
          </div>
          {generated ? (
            <p className="muted">
              Illustration based on the published design.{" "}
              <a href={generated.source}>Manufacturer specifications</a>
            </p>
          ) : photo ? (
            <p className="muted">
              {photo.scope === "reference" && (
                <>Example shown for this hardware type. </>
              )}
              <PhotoCredit photo={photo.asset} />
            </p>
          ) : (
            <p className="muted">Representative hardware illustration</p>
          )}
        </header>
      </div>
      <div className="feature-grid product-detail-grid">
        <div className="product-detail-panels">
          <Card className="feature-card">
            <h2>Technical specifications</h2>
            <SpecList part={part} />
          </Card>
          <HardwareEvidence part={part} />
          {variants.length > 0 && (
            <Card className="feature-card">
              <h2>Related models</h2>
              <p className="muted">
                The same family can have different dimensions, power
                requirements, or capacities.
              </p>
              <ul className="product-related">
                {variants.map((item) => (
                  <li key={item.id}>
                    <Link href={`/catalog/${item.id}`}>{item.name}</Link>
                    <small>{keySpecs(item).join(" · ")}</small>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {real && ["cpu", "gpu"].includes(part.kind) && (
            <Card className="feature-card">
              <h2>Benchmark evidence</h2>
              {evidence.length ? (
                <ul className="product-related">
                  {evidence.map((item) => (
                    <li key={item.source.reference}>
                      {benchmarkLabel(item)}
                      <small>
                        {item.score.toLocaleString(undefined, {
                          maximumFractionDigits: 2,
                        })}{" "}
                        {item.unit} ·{" "}
                        {item.evidence?.distribution.count ?? "Unknown"}{" "}
                        observations
                      </small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  No eligible benchmark aggregates are available for this model.
                </p>
              )}
              <Button asChild variant="outline">
                <Link href="/benchmarks">Explore benchmarks</Link>
              </Button>
            </Card>
          )}
          <Card className="feature-card">
            <h2>Product and source</h2>
            <details>
              <summary>Product identifiers and provenance</summary>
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
                  <dd>
                    {part.source.revision?.slice(0, 12) ?? "Demo fixture"}
                  </dd>
                </div>
                <div>
                  <dt>Retrieved</dt>
                  <dd>
                    <SourceDate date={part.source.retrievedAt} />
                  </dd>
                </div>
              </dl>
            </details>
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
        <ProductPurchase
          part={part}
          owner={owner}
          replace={replace}
          fromPicker={!!pick}
        />
      </div>
      <CompareTray />
      {real && <CatalogAttribution />}
    </div>
  );
}
