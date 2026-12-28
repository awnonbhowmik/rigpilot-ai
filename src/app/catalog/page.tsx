import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CircuitBoard,
  CircleAlert,
  SearchX,
} from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeading } from "@/components/layout/page-heading";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CatalogFilters } from "@/components/catalog/catalog-filters";
import { CatalogAttribution } from "@/components/catalog/source-info";
import { CompatibilityResults } from "@/components/catalog/compatibility-results";
import { catalogFor } from "@/lib/catalog/catalog.server";
import { parseCatalogSearch, type CatalogSearch } from "@/schemas/catalog";

export const metadata: Metadata = { title: "Hardware Catalog" };

function pageLink(query: CatalogSearch, page: number) {
  const params = new URLSearchParams(
    Object.entries({ ...query, page }).flatMap(([key, value]) =>
      value ? [[key, String(value)]] : [],
    ),
  );
  return `/catalog?${params.toString()}`;
}

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const choice of Array.isArray(value)
      ? value
      : value === undefined
        ? []
        : [value])
      params.append(key, choice);
  }
  const result = parseCatalogSearch(params);
  const heading = (
    <PageHeading
      title="Hardware Catalog"
      description="Compare recorded specifications and choose components for your build."
      actions={
        <Button asChild variant="outline">
          <Link href="/builder/manual">
            <CircuitBoard size={16} /> Manual Builder
          </Link>
        </Button>
      }
    />
  );
  if (!result.success) {
    return (
      <>
        {heading}
        <EmptyState
          icon={CircleAlert}
          title="Check your search filters"
          description="Choose a valid category and specification value, then try again."
          action={
            <Button asChild>
              <Link href="/catalog">Reset filters</Link>
            </Button>
          }
        />
      </>
    );
  }

  const provider = catalogFor(result.data.source);
  const demo = provider.id === "demo";
  const response = await provider.browse(result.data).catch(() => null);
  const queries = pageLink(result.data, result.data.page);
  return (
    <>
      {heading}
      <nav className="catalog-tabs" aria-label="Catalog data source">
        <Link
          href="/catalog"
          aria-current={result.data.source === "hardware" ? "page" : undefined}
        >
          Real hardware
        </Link>
        <Link
          href="/catalog?source=optimizer"
          aria-current={result.data.source === "optimizer" ? "page" : undefined}
        >
          Optimizer pool
        </Link>
        <Link
          href="/catalog?source=demo"
          aria-current={demo ? "page" : undefined}
        >
          Demo fixtures
        </Link>
      </nav>
      <Card className="feature-card">
        <CatalogFilters
          key={queries}
          query={result.data}
          manufacturers={response?.manufacturers ?? []}
        />
      </Card>
      {!response ? (
        <EmptyState
          icon={CircleAlert}
          title="Catalog temporarily unavailable"
          description="Try this search again in a moment or browse the attributed, credential-free optimizer catalog."
          action={
            <Button asChild variant="outline">
              <Link href="/catalog?source=optimizer">
                Browse the curated catalog
              </Link>
            </Button>
          }
        />
      ) : response.items.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No parts found"
          description="Change the search filters or return to the first page."
          action={
            <Button asChild variant="outline">
              <Link href={demo ? "/catalog?source=demo" : "/catalog"}>
                Reset filters
              </Link>
            </Button>
          }
        />
      ) : (
        <CompatibilityResults items={response.items} demo={demo} />
      )}
      {response && (result.data.page > 1 || response.hasNext) && (
        <nav className="catalog-pagination" aria-label="Catalog pages">
          {result.data.page > 1 && (
            <Button asChild variant="outline">
              <Link href={pageLink(result.data, result.data.page - 1)}>
                <ArrowLeft size={15} /> Previous
              </Link>
            </Button>
          )}
          <span>Page {result.data.page}</span>
          {response.hasNext && (
            <Button asChild variant="outline">
              <Link href={pageLink(result.data, result.data.page + 1)}>
                Next <ArrowRight size={15} />
              </Link>
            </Button>
          )}
        </nav>
      )}
      {demo ? (
        <p className="catalog-attribution">
          Demo specifications are fictional.
        </p>
      ) : (
        <CatalogAttribution />
      )}
    </>
  );
}
