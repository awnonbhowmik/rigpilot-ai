import type { Component } from "@/types/domain";
import {
  displaySpec,
  specifications,
} from "@/features/catalog/model/specifications";

export function SpecList({
  part,
  knownOnly = false,
}: {
  part: Component;
  knownOnly?: boolean;
}) {
  const values = specifications(part).map(({ field, label, value }) => ({
    field,
    label,
    display: displaySpec(value),
  }));
  const fields = knownOnly
    ? values.filter(({ display }) => display !== undefined)
    : values;
  if (!fields.length)
    return <p className="muted">No recorded specifications.</p>;
  return (
    <dl className="detail-list catalog-spec-list">
      {fields.map(({ field, label, display }) => (
        <div key={field}>
          <dt>{label}</dt>
          <dd>{display ?? <span className="muted">Unknown</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
