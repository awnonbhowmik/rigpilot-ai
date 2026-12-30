import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CircleAlert,
  GitCompareArrows,
  Grid2X2,
  List,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/layout/empty-state";
import { getOwner } from "@/lib/auth/auth.server";
import { catalogFor } from "@/features/catalog/model/catalog.server";
import { curatedCounts, curatedFacets } from "@/features/catalog/model/curated";
import { catalogCohorts } from "@/features/catalog/model/cohorts";
import {
  componentKinds,
  categoryLabels,
  specFilters,
} from "@/features/catalog/model/categories";
import { categoryNames, facetsFor } from "@/features/catalog/model/discovery";
import { catalogURL } from "@/features/catalog/model/links";
import { bundledBenchmarks } from "@/features/performance/model/bundled";
import { parseCatalogSearch, type CatalogSearch } from "@/schemas/catalog";
import type { Component } from "@/types/domain";
import { CatalogFilters, CatalogSearchBox } from "./catalog-filters";
import { CompatibilityResults } from "./compatibility-results";
import { CatalogAttribution } from "./source-info";
import { EmptyCatalogBuildSummary } from "./build-summary";
import { partIcons } from "./part-visual-icons";

export type SearchParams = Record<string, string | string[] | undefined>;
const parseParams = (raw: SearchParams) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else if (value !== undefined) params.append(key, value);
  }
  return params;
};

function Chips({ query }: { query: CatalogSearch }) {
  const items: { key: string; label: string; next: Partial<CatalogSearch> }[] =
    [];
  if (query.name)
    items.push({ key: "name", label: query.name, next: { name: "" } });
  if (query.manufacturer)
    items.push({
      key: "manufacturer",
      label: query.manufacturer,
      next: { manufacturer: "" },
    });
  if (query.spec && query.kind)
    items.push({
      key: "spec",
      label: `${specFilters[query.kind].label} ${query.spec}`,
      next: { spec: "" },
    });
  for (const [key, value] of Object.entries(query.filters)) {
    const facet = facetsFor(query.kind).find((item) => item.key === key);
    const label = facet?.label ?? key;
    for (const term of value.values ?? []) {
      const { [key]: unused, ...others } = query.filters;
      const values = unused.values?.filter((item) => item !== term);
      items.push({
        key: key + term,
        label: `${label} · ${term === "true" ? "Yes" : term === "false" ? "No" : term}`,
        next: {
          filters: values?.length
            ? { ...others, [key]: { ...value, values } }
            : others,
        },
      });
    }
    if (value.min !== undefined || value.max !== undefined) {
      const others = Object.fromEntries(
        Object.entries(query.filters).filter(([field]) => field !== key),
      );
      items.push({
        key,
        label: `${label} · ${value.min ?? "Any"}–${value.max ?? "Any"}`,
        next: { filters: others },
      });
    }
  }
  if (!items.length) return null;
  return (
    <nav aria-label="Active hardware filters" className="hardware-filter-chips">
      {items.map(({ key, label, next }) => (
        <Link
          key={key}
          aria-label={`Remove ${label}`}
          href={catalogURL({ ...query, ...next, page: 1 })}
        >
          {label}
          <X size={14} />
        </Link>
      ))}
      <Link
        href={catalogURL({
          kind: query.kind,
          source: query.source,
          pick: query.pick,
          replace: query.replace,
          layout: query.layout,
        })}
      >
        Reset filters
      </Link>
    </nav>
  );
}

export async function CatalogPageView({
  searchParams,
  routeKind,
}: {
  searchParams: SearchParams;
  routeKind?: Component["kind"];
}) {
  const params = parseParams(searchParams);
  if (routeKind) params.set("kind", routeKind);
  if (!params.has("sort")) params.set("sort", "relevance");
  const result = parseCatalogSearch(params);
  const title = routeKind ? categoryNames[routeKind] : "Hardware Catalog";
  if (!result.success)
    return (
      <>
        <h1>{title}</h1>
        <EmptyState
          icon={CircleAlert}
          title="Check your search filters"
          description="Choose valid values for this category."
          action={
            <Button asChild>
              <Link href={catalogURL({ kind: routeKind })}>Reset filters</Link>
            </Button>
          }
        />
      </>
    );
  const query = result.data;
  const provider = catalogFor(query.source);
  const demo = provider.id === "demo";
  const [response, owner, groups, benchmarkIds] = await Promise.all([
    provider.browse({ ...query, grouped: !demo }).catch(() => null),
    demo ? false : getOwner().then(Boolean),
    demo
      ? []
      : catalogCohorts().then((values) =>
          values
            .filter(({ kind }) => kind === query.kind)
            .map(({ id, label }) => ({ id, label })),
        ),
    !demo && (query.kind === "cpu" || query.kind === "gpu")
      ? bundledBenchmarks().then((rows) => [
          ...new Set(rows.map(({ componentId }) => componentId)),
        ])
      : [],
  ]);
  const start = (query.page - 1) * query.pageSize + 1;
  return (
    <div className="hardware-catalog">
      <header className="hardware-header">
        <div className="hardware-header-copy">
          {routeKind && (
            <Link
              className="section-link"
              href={
                query.pick
                  ? "/builder/manual"
                  : catalogURL({ source: query.source })
              }
            >
              <ArrowLeft size={15} />{" "}
              {query.pick ? "Back to your build" : "All hardware"}
            </Link>
          )}
          <h1>{title}</h1>
          <p>
            {demo
              ? "Fictional hardware for exploring the builder."
              : query.pick && query.kind
                ? `Choose ${categoryLabels[query.kind].toLowerCase()} hardware for your current draft.`
                : "Find hardware, check fit, and build your shortlist."}
          </p>
        </div>
        <div className="part-actions">
          {!demo && (
            <Button asChild variant="outline">
              <Link href="/catalog/accessories">Accessories</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href="/catalog/compare">
              <GitCompareArrows size={17} /> Hardware Comparison
            </Link>
          </Button>
          {!query.pick && (
            <Button asChild>
              <Link href="/builder/manual">Manual Builder</Link>
            </Button>
          )}
        </div>
      </header>
      <CatalogSearchBox query={query} key={catalogURL(query)} />
      {!query.pick && (
        <nav className="hardware-category-nav" aria-label="Hardware categories">
          {componentKinds.map((kind) => {
            const Icon = partIcons[kind];
            return (
              <Link
                key={kind}
                href={catalogURL({ kind, source: query.source })}
                aria-current={query.kind === kind ? "page" : undefined}
              >
                <Icon size={21} aria-hidden="true" />
                <span>{categoryNames[kind]}</span>
                {!demo && (provider.id === "curated" || response?.fallback) && (
                  <small>{curatedCounts[kind]}</small>
                )}
              </Link>
            );
          })}
        </nav>
      )}
      <Chips query={query} />
      <div className="hardware-layout">
        <CatalogFilters
          query={query}
          key={catalogURL(query)}
          manufacturers={response?.manufacturers ?? []}
          options={curatedFacets(query.kind)}
          cohorts={groups}
        />
        <section className="hardware-results" aria-label="Catalog results">
          <div className="hardware-results-heading">
            <div>
              <h2>{query.kind ? categoryNames[query.kind] : "All hardware"}</h2>
              {response && (
                <span role="status">
                  {response.total !== undefined
                    ? `${response.total.toLocaleString()} products`
                    : `${response.items.length} listings on this page`}
                  {response.fallback ? " · Curated catalog fallback" : ""}
                </span>
              )}
              {response?.listingTotal !== undefined &&
                response.listingTotal !== response.total && (
                  <span className="hardware-listing-count">
                    {" "}
                    · {response.listingTotal.toLocaleString()} listings
                  </span>
                )}
            </div>
            <div className="hardware-view" aria-label="Result layout">
              <Link
                aria-label="Grid view"
                aria-current={query.layout === "grid" ? "true" : undefined}
                href={catalogURL({ ...query, layout: "grid" })}
              >
                <Grid2X2 size={18} />
              </Link>
              <Link
                aria-label="List view"
                aria-current={query.layout === "list" ? "true" : undefined}
                href={catalogURL({ ...query, layout: "list" })}
              >
                <List size={18} />
              </Link>
            </div>
          </div>
          {!response?.items.length && (
            <EmptyCatalogBuildSummary owner={owner} />
          )}
          {!response ? (
            <EmptyState
              icon={CircleAlert}
              title="Catalog temporarily unavailable"
              description="Try your search again."
            />
          ) : response.items.length ? (
            <>
              <CompatibilityResults
                items={response.items}
                variants={response.variants}
                demo={demo}
                owner={owner}
                query={query}
                benchmarkIds={benchmarkIds}
              />
              <nav className="hardware-pagination" aria-label="Catalog pages">
                {query.page > 1 && (
                  <Button asChild variant="outline">
                    <Link href={catalogURL({ ...query, page: query.page - 1 })}>
                      <ArrowLeft size={16} /> Previous
                    </Link>
                  </Button>
                )}
                <span>
                  Page {query.page} · {start}–
                  {start + response.items.length - 1}
                </span>
                {response.hasNext && (
                  <Button asChild variant="outline">
                    <Link href={catalogURL({ ...query, page: query.page + 1 })}>
                      Next <ArrowRight size={16} />
                    </Link>
                  </Button>
                )}
              </nav>
            </>
          ) : (
            <EmptyState
              icon={CircleAlert}
              title="No matching products"
              description="Try a different model or clear one of the filters."
              action={
                <Button asChild variant="outline">
                  <Link
                    href={catalogURL({
                      kind: query.kind,
                      source: query.source,
                      pick: query.pick,
                      replace: query.replace,
                      layout: query.layout,
                    })}
                  >
                    Reset filters
                  </Link>
                </Button>
              }
            />
          )}
        </section>
      </div>
      <div className="hardware-footer">
        {!demo && (
          <Link className="section-link" href="/catalog/cohorts">
            Hardware Planning Cohorts
          </Link>
        )}
        {!demo && <CatalogAttribution />}
        {!demo && (
          <Link className="section-link" href="/catalog/photo-credits">
            Image credits
          </Link>
        )}
        <Link
          className="section-link"
          href={catalogURL({ source: demo ? "hardware" : "demo" })}
        >
          {demo ? "Browse real hardware" : "Browse demo fixtures"}
        </Link>
      </div>
    </div>
  );
}
