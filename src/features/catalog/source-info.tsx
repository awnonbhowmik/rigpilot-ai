import manifest from "../../../data/catalog/manifest.json";
import type { Component } from "@/types/domain";
import { sourceLabel } from "@/features/catalog/model/specifications";
import { Badge } from "@/components/ui/badge";

export function SourceBadge({ part }: { part: Component }) {
  return (
    <Badge
      tone={
        part.source.mode === "external"
          ? part.source.verifiedAt
            ? "green"
            : "amber"
          : "neutral"
      }
    >
      {sourceLabel(part)}
    </Badge>
  );
}

export function CatalogAttribution() {
  return (
    <aside className="catalog-attribution" aria-label="Catalog attribution">
      <p>
        Data from <a href={manifest.repository}>BuildCores OpenDB</a> under{" "}
        <a href={manifest.licenseUrl}>CC BY-NC-SA 4.0</a>. RigPilot selected
        records and standardized their specifications.
      </p>
      <p>
        Revision{" "}
        <a href={`${manifest.repository}/tree/${manifest.revision}`}>
          <code>{manifest.revision.slice(0, 12)}</code>
        </a>{" "}
        · <a href="/catalog-data/UPSTREAM-NOTICE.md">Upstream notice</a> ·{" "}
        <a href="/catalog-data/discovery.json">Curated specifications</a>
      </p>
    </aside>
  );
}

export function SourceDate({ date }: { date: string }) {
  return (
    <time dateTime={date}>
      {new Intl.DateTimeFormat("en", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(new Date(date))}
    </time>
  );
}
