import { notFound } from "next/navigation";
import {
  CatalogPageView,
  type SearchParams,
} from "@/features/catalog/catalog-page";
import {
  categoryNames,
  categorySlugs,
} from "@/features/catalog/model/discovery";
import { componentKinds } from "@/features/catalog/model/categories";

type Props = {
  params: Promise<{ kind: string }>;
  searchParams: Promise<SearchParams>;
};

function category(slug: string) {
  const kind = componentKinds.find((item) => categorySlugs[item] === slug);
  if (!kind) notFound();
  return kind;
}
export async function generateMetadata({ params }: Props) {
  return { title: categoryNames[category((await params).kind)] };
}
export default async function CategoryPage({ params, searchParams }: Props) {
  return (
    <CatalogPageView
      routeKind={category((await params).kind)}
      searchParams={await searchParams}
    />
  );
}
