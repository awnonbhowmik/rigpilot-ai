"use client";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import {
  benchmarkBasis,
  benchmarkLabel,
} from "@/features/performance/model/comparison";
import type { Benchmark } from "@/types/domain";
import { useOwnerPerformance, usePublicBenchmarks } from "./client";

const versionFilter = (record: Benchmark) => record.version;
const filters = [
  ["Suite", (row: Benchmark) => row.suite],
  ["Version", versionFilter],
  ["Workload", (row: Benchmark) => row.workload],
  [
    "Operating system",
    (row: Benchmark) => row.evidence?.protocol.osVersion ?? "",
  ],
  ["Processor type", (row: Benchmark) => row.evidence?.identity.kind ?? ""],
  ["Form factor", (row: Benchmark) => row.evidence?.identity.platform ?? ""],
] as const;
const format = (number: number) =>
  number.toLocaleString(undefined, { maximumFractionDigits: 2 });

export function BenchmarkExplorer({ owner }: { owner: boolean }) {
  const { records, error } = usePublicBenchmarks();
  const privateData = useOwnerPerformance(owner, false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [minimum, setMinimum] = useState(3);
  const [basis, setBasis] = useState("");
  const [showOwner, setShowOwner] = useState(false);
  const combined = [
    ...(records ?? []),
    ...(showOwner
      ? (privateData.data?.measurements.map(({ data }) => data) ?? [])
      : []),
  ];
  const eligible = combined.filter(
    (record) =>
      record.evidence &&
      record.evidence.distribution.count >= minimum &&
      [
        record.evidence.identity.model,
        record.evidence.identity.manufacturer,
        record.componentId,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      filters.every(
        ([label, key]) => !selected[label] || key(record) === selected[label],
      ),
  );
  const choices = new Map(
    eligible.flatMap((record) => {
      const key = benchmarkBasis(record);
      return key ? [[key, benchmarkLabel(record)] as const] : [];
    }),
  );
  const cohort =
    basis && choices.has(basis)
      ? eligible.filter((row) => benchmarkBasis(row) === basis)
      : [];
  const high = Math.max(1, ...cohort.map(({ score }) => score));
  return (
    <div className="tracking-stack">
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {!records && !error && <p role="status">Loading benchmark data…</p>}
      <Card className="feature-card">
        <h2>Filter benchmark records</h2>
        <div className="compatibility-inputs">
          <label>
            Search CPU or GPU
            <input
              value={query}
              onChange={({ target }) => setQuery(target.value)}
            />
          </label>
          {filters.map(([label, field]) => (
            <label key={label}>
              {label}
              <select
                value={selected[label] ?? ""}
                onChange={({ target }) =>
                  setSelected({ ...selected, [label]: target.value })
                }
              >
                <option value="">All</option>
                {[...new Set(combined.map(field).filter(Boolean))]
                  .sort()
                  .map((value) => (
                    <option key={value}>{value}</option>
                  ))}
              </select>
            </label>
          ))}
          <label>
            Minimum samples
            <input
              type="number"
              min={1}
              max={1000}
              value={minimum}
              onChange={({ target }) =>
                setMinimum(
                  Math.max(1, Math.min(1000, Number(target.value) || 1)),
                )
              }
            />
          </label>
        </div>
        {owner && (
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={showOwner}
              onChange={({ target }) => setShowOwner(target.checked)}
            />{" "}
            Include my private measurements
          </label>
        )}
        <p>
          {eligible.length} records. Community aggregates describe the selected
          Cycles rendering test and its submission cohort.
        </p>
      </Card>
      <Card className="feature-card">
        <h2>Compare one test configuration</h2>
        <label>
          Comparable benchmark
          <select
            value={choices.has(basis) ? basis : ""}
            onChange={({ target }) => setBasis(target.value)}
          >
            <option value="">Choose a common test</option>
            {[...choices].map(([key, title]) => (
              <option key={key} value={key}>
                {title}
              </option>
            ))}
          </select>
        </label>
        {cohort.length > 0 && (
          <ul
            className="optimizer-lines p8-chart"
            aria-label="Comparison chart with numeric values"
          >
            {cohort.map(({ componentId, score, unit, evidence }) => (
              <li key={evidence?.id ?? componentId}>
                <div>
                  {evidence?.identity.model} · {format(score)} {unit}
                </div>
                <meter
                  min={0}
                  max={high}
                  value={score}
                  aria-label={`${evidence?.identity.model} ${unit}`}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {eligible.length ? (
        <div
          className="optimizer-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Benchmark records"
        >
          <table className="optimizer-table">
            <caption>Benchmark evidence</caption>
            <thead>
              <tr>
                <th scope="col">Hardware</th>
                <th scope="col">Test</th>
                <th scope="col">Median</th>
                <th scope="col">Samples and variation</th>
                <th scope="col">Provenance</th>
              </tr>
            </thead>
            <tbody>
              {eligible.slice(0, 80).map((row) => (
                <tr key={row.evidence!.id}>
                  <th scope="row">
                    {row.evidence!.identity.model}
                    <br />
                    {row.evidence!.identity.platform} ·{" "}
                    {row.evidence!.identity.scope}
                  </th>
                  <td>
                    {benchmarkLabel(row)}
                    <br />
                    {row.evidence!.protocol.direction === "max"
                      ? "Higher is better"
                      : "Lower is better"}
                  </td>
                  <td>
                    {format(row.score)} {row.unit}
                  </td>
                  <td>
                    {row.evidence!.distribution.count} · IQR{" "}
                    {format(row.evidence!.distribution.q1)}–
                    {format(row.evidence!.distribution.q3)}
                  </td>
                  <td>
                    {row.evidence!.classification} ·{" "}
                    {row.evidence!.lastTestAt.slice(0, 10)}
                    <br />
                    {row.source.license ?? "Private"}
                    {row.source.url && (
                      <>
                        {" "}
                        · <a href={row.source.url}>Source archive</a>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {eligible.length > 80 && (
            <p>
              Showing 80 records. Narrow the filters to inspect other records.
            </p>
          )}
        </div>
      ) : (
        records && <p>No records match the selected filters.</p>
      )}
    </div>
  );
}
