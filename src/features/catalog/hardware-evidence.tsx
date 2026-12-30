import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { partEvidence } from "@/lib/hardware/status";
import { curatedParts } from "@/features/catalog/model/curated";
import type { Component } from "@/types/domain";

export function HardwareEvidence({ part }: { part: Component }) {
  const evidence = partEvidence(part);
  return (
    <Card className="feature-card">
      <h2>Hardware evidence</h2>
      <p className="part-actions">
        <Badge tone={evidence.rows.length ? "green" : "neutral"}>
          {evidence.status}
        </Badge>
        {!!evidence.conflicts.length && (
          <Badge tone="amber">Conflicting specifications</Badge>
        )}
      </p>
      {evidence.conflicts.length > 0 && (
        <ul>
          {evidence.conflicts.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
      {evidence.factLabels.length > 0 && (
        <p>{evidence.factLabels.join(" · ")}</p>
      )}
      {evidence.missing.length > 0 && (
        <details>
          <summary>Fields missing from the catalog record</summary>
          <p>{evidence.missing.join(" · ")}</p>
          <p>
            Use the build fit check to see which fields apply to your draft.
          </p>
        </details>
      )}
      {evidence.rows.length > 0 && (
        <details>
          <summary>Reviewed sources and scope</summary>
          <ul className="product-related">
            {evidence.rows.map((row) => (
              <li key={row.id}>
                {row.url && <a href={row.url}>{row.manufacturer} reference</a>}
                {row.relatedId?.startsWith("opendb-") && (
                  <>
                    {" "}
                    ·{" "}
                    <Link href={`/catalog/${row.relatedId}`}>
                      {curatedParts.find(({ id }) => id === row.relatedId)
                        ?.name ?? "Related variant"}
                    </Link>
                  </>
                )}
                <small>
                  {row.productRevision &&
                    `Board revision ${row.productRevision} · `}
                  {row.firmwareOrDriver && `${row.firmwareOrDriver} · `}
                  {row.facts.cpuSupport?.minBios &&
                    `Minimum BIOS ${row.facts.cpuSupport.minBios} · `}
                  {row.facts.cpuSupport?.allFirmware &&
                    "All listed firmware · "}
                  {row.facts.activeDisplays !== undefined &&
                    `${row.facts.activeDisplays} simultaneous displays · `}
                  {row.facts.memoryLimits
                    ?.map(
                      ({ maxModules, mtps }) =>
                        `${maxModules} DIMMs at up to ${mtps} MT/s`,
                    )
                    .join(" · ")}
                  {row.facts.powerCableNotes && `${row.facts.powerCableNotes} `}
                  {row.reviewedAt && ` Reviewed ${row.reviewedAt.slice(0, 10)}`}
                </small>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
