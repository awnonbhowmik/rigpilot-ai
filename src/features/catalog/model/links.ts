import type { CatalogSearch } from "@/schemas/catalog";
import { categorySlugs } from "./discovery";

export function catalogURL(
  query: Partial<CatalogSearch> = {},
  routeKind = query.kind,
) {
  const params = new URLSearchParams();
  const { filters, ...values } = query;
  for (const [key, value] of Object.entries(values)) {
    if (
      value === undefined ||
      value === "" ||
      (key === "kind" && routeKind) ||
      (key === "page" && value === 1) ||
      (key === "source" && value !== "demo") ||
      (key === "layout" &&
        value === (query.pick && routeKind ? "list" : "grid")) ||
      (key === "sort" && value === "relevance")
    )
      continue;
    params.set(key, String(value));
  }
  for (const [key, value] of Object.entries(filters ?? {})) {
    for (const term of value.values ?? []) params.append(`f-${key}`, term);
    if (value.min !== undefined) params.set(`min-${key}`, String(value.min));
    if (value.max !== undefined) params.set(`max-${key}`, String(value.max));
  }
  const path = routeKind
    ? `/catalog/category/${categorySlugs[routeKind]}`
    : "/catalog";
  return path + (params.size ? "?" + params.toString() : "");
}

export const builderRow = (kind: NonNullable<CatalogSearch["kind"]>) =>
  `/builder/manual#build-${kind}`;
