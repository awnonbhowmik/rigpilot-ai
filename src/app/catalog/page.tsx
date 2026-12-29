import type { Metadata } from "next";
import {
  CatalogPageView,
  type SearchParams,
} from "@/components/catalog/catalog-page";

export const metadata: Metadata = { title: "Hardware Catalog" };

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return <CatalogPageView searchParams={await searchParams} />;
}
