"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import {
  componentKinds,
  categoryLabels,
  specFilters,
} from "@/lib/catalog/categories";
import type { CatalogSearch } from "@/schemas/catalog";
import { Button } from "@/components/ui/button";

export function CatalogFilters({
  query,
  manufacturers,
}: {
  query: CatalogSearch;
  manufacturers: string[];
}) {
  const [kind, setKind] = useState(query.kind);
  const filter = kind ? specFilters[kind] : undefined;
  return (
    <form className="catalog-filters" action="/catalog" method="get">
      {query.source !== "hardware" && (
        <input type="hidden" name="source" value={query.source} />
      )}
      <label className="feature-input">
        Search parts
        <input
          type="search"
          name="name"
          maxLength={80}
          defaultValue={query.name}
          placeholder="Name, manufacturer, or model"
        />
      </label>
      <label className="feature-input">
        Category
        <select
          name="kind"
          value={kind ?? ""}
          onChange={(event) =>
            setKind(
              componentKinds.find((option) => option === event.target.value),
            )
          }
        >
          <option value="">All categories</option>
          {componentKinds.map((value) => (
            <option key={value} value={value}>
              {categoryLabels[value]}
            </option>
          ))}
        </select>
      </label>
      <label className="feature-input">
        Manufacturer
        <select name="manufacturer" defaultValue={query.manufacturer}>
          <option value="">All manufacturers</option>
          {query.manufacturer &&
            !manufacturers.includes(query.manufacturer) && (
              <option>{query.manufacturer}</option>
            )}
          {manufacturers.map((manufacturer) => (
            <option key={manufacturer}>{manufacturer}</option>
          ))}
        </select>
      </label>
      {filter && (
        <label className="feature-input" key={kind}>
          {filter.label}
          <input
            name="spec"
            inputMode={filter.type === "minimum" ? "decimal" : "text"}
            maxLength={60}
            defaultValue={kind === query.kind ? query.spec : ""}
            placeholder="Any"
          />
        </label>
      )}
      <label className="feature-input">
        Sort
        <select name="sort" defaultValue={query.sort}>
          <option value="name">Name A–Z</option>
          <option value="name-desc">Name Z–A</option>
          <option value="manufacturer">Manufacturer</option>
          <option value="recent">Recently retrieved</option>
        </select>
      </label>
      <Button type="submit">
        <Search size={16} /> Apply filters
      </Button>
    </form>
  );
}
