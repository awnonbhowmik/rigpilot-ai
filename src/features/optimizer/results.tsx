"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { DraftSaveButton } from "@/features/owner/builds";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CompatibilityFindings } from "@/features/compatibility/manual-compatibility";
import {
  categoryLabels,
  componentKinds,
} from "@/features/catalog/model/categories";
import { buildOrder } from "@/features/catalog/model/draft";
import { PartVisual } from "@/features/catalog/part-visual";
import { keySpecs } from "@/features/catalog/model/discovery";
import type { Component } from "@/types/domain";
import { getAccessory } from "@/lib/hardware/accessories";
import { objectives } from "@/schemas/planning";
import { formatCents } from "@/lib/validation/money";
import { retailerName } from "@/features/shopping/offer-table";
import type {
  DetailedOptimization,
  OptimizedBuild,
} from "@/features/optimizer/model/result";
import { toggleComparison, useOptimizerSession } from "./session";

export const money = (value: number | null | undefined) =>
  value === null || value === undefined ? "Unknown" : formatCents(value);
const moneyRange = (range?: { low: number; high: number }) =>
  range
    ? range.low === range.high
      ? money(range.low)
      : `${money(range.low)} to ${money(range.high)}`
    : "Unknown";
export const budgetNames: Record<OptimizedBuild["budget"]["status"], string> = {
  verified: "Budget verified",
  estimated: "Estimated budget",
  unresolved: "Budget unresolved",
  violation: "Outside budget range",
};

const formatQuantity = (
  build: OptimizedBuild,
  kind: keyof typeof categoryLabels,
) =>
  build.draft
    .filter(({ part }) => part.kind === kind)
    .map(
      ({ part, quantity, locked }) =>
        `${quantity} × ${part.name}${locked ? " · Locked" : ""}`,
    )
    .join(", ") ||
  (kind === "gpu" &&
  build.draft.some(
    ({ part }) => part.kind === "cpu" && part.integratedGraphics === true,
  )
    ? "Integrated graphics"
    : kind === "cooling"
      ? "Included cooler or additional cooling to verify"
      : "Unresolved");

export function OptimizeResults({
  result,
  onApply,
  showSave = false,
}: {
  result: DetailedOptimization;
  onApply?: (item: OptimizedBuild, change?: Component) => void;
  showSave?: boolean;
}) {
  const { selected } = useOptimizerSession();
  const { diagnostics } = result;
  return (
    <>
      <Card className="feature-card optimizer-diagnostics">
        <h2>Search results</h2>
        <p role="status">
          {diagnostics.status === "found"
            ? `${diagnostics.verified} verified and ${diagnostics.provisional} provisional configurations evaluated.`
            : diagnostics.status === "infeasible-in-pool"
              ? "No feasible configuration exists in the evaluated pool."
              : "No feasible configuration was found within this search scope."}
        </p>
        {diagnostics.benchmarkCoverage && (
          <p className="muted">
            {diagnostics.benchmarkCoverage.workload} benchmark coverage ·{" "}
            {diagnostics.benchmarkCoverage.cpu} CPU parts ·{" "}
            {diagnostics.benchmarkCoverage.gpu} GPU parts ·{" "}
            {diagnostics.benchmarkCoverage.completedWithEvidence} evaluated
            builds with evidence
          </p>
        )}
        <p className="muted">Compatibility evidence {result.evidenceVersion}</p>
        <p className="muted">
          {diagnostics.considered} choices · {diagnostics.checked} compatibility
          evaluations · {diagnostics.pruned} rejected · {diagnostics.elapsedMs}{" "}
          ms
        </p>
        {!!diagnostics.limits.length && (
          <p className="muted">
            Limits reached: {diagnostics.limits.join(", ")}. Results reflect the
            evaluated pool and limits.
          </p>
        )}
        {result.candidates.length > 0 && result.candidates.length < 3 && (
          <p>
            The evaluated pool yielded only {result.candidates.length} distinct{" "}
            {result.candidates.length === 1
              ? "recommendation"
              : "recommendations"}
            .
          </p>
        )}
        {!!diagnostics.reasons.length && (
          <details>
            <summary>Rejection reasons</summary>
            <ul>
              {diagnostics.reasons.map(({ code, description, count }) => (
                <li key={code}>
                  {count} × {description}
                </li>
              ))}
            </ul>
          </details>
        )}
        {!!diagnostics.suggestions.length && (
          <ul>
            {diagnostics.suggestions.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        )}
        {selected.length > 0 && (
          <Button asChild variant="outline">
            <Link href="/compare">
              Compare {selected.length} selected{" "}
              {selected.length === 1 ? "build" : "builds"}
            </Link>
          </Button>
        )}
      </Card>
      <div className="optimizer-results">
        {result.candidates.map((build) => (
          <Card key={build.key} className="feature-card optimizer-card">
            <h3>{build.label}</h3>
            <div className="compatibility-overview">
              <Badge
                tone={build.eligibility === "verified" ? "green" : "amber"}
              >
                {build.eligibility === "verified"
                  ? "Verified eligible"
                  : "Provisional build"}
              </Badge>
              <Badge
                tone={build.budget.status === "verified" ? "green" : "neutral"}
              >
                {budgetNames[build.budget.status]}
              </Badge>
              {build.illustrative && (
                <Badge tone="accent">Fictional demonstration</Badge>
              )}
            </div>
            <p>{build.explanation}</p>
            <p className="muted">
              Compatibility {build.compatibility.overall.replaceAll("-", " ")}
            </p>
            <p>
              <strong>{money(build.budget.budgetAmountCents)}</strong> toward
              budget ·{" "}
              {
                build.compatibility.checks.filter(
                  ({ blocksCompletion }) => blocksCompletion,
                ).length
              }{" "}
              unresolved mandatory checks
            </p>
            <p className="muted">
              {build.purchases.reduce((total, line) => total + line.owned, 0)}{" "}
              reused units ·{" "}
              {build.purchases.reduce(
                (total, line) =>
                  total + (line.itemCents === null ? line.purchase : 0),
                0,
              )}{" "}
              unpriced units ·{" "}
              {build.purchases.reduce(
                (total, line) =>
                  total + (line.shippingCents === null ? line.purchase : 0),
                0,
              )}{" "}
              units with shipping unconfirmed
            </p>
            <dl className="detail-list">
              {componentKinds.map((kind) => (
                <div key={kind}>
                  <dt>{categoryLabels[kind]}</dt>
                  <dd>{formatQuantity(build, kind)}</dd>
                </div>
              ))}
            </dl>
            <details>
              <summary>Component table</summary>
              <div
                className="offer-scroll"
                role="region"
                tabIndex={0}
                aria-label="Generated component list"
              >
                <table className="offer-table">
                  <thead>
                    <tr>
                      <th scope="col">Component</th>
                      <th scope="col">Selected product</th>
                      <th scope="col">Quantity</th>
                      <th scope="col">Acquisition</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {buildOrder.flatMap((kind) =>
                      build.draft
                        .filter(({ part }) => part.kind === kind)
                        .map(({ part, quantity, locked }) => {
                          const line = build.purchases.find(
                            ({ componentId }) => componentId === part.id,
                          );
                          return (
                            <tr key={part.id}>
                              <th scope="row">{categoryLabels[kind]}</th>
                              <td>
                                <div className="picker-product">
                                  <PartVisual part={part} kind={kind} compact />
                                  <div>
                                    <strong>{part.name}</strong>
                                    <small>{keySpecs(part).join(" · ")}</small>
                                  </div>
                                </div>
                              </td>
                              <td>{quantity}</td>
                              <td>
                                {line?.owned ?? 0} owned ·{" "}
                                {line?.purchase ?? quantity} to buy
                                {line?.orderId
                                  ? " · In combined order"
                                  : line?.itemCents != null
                                    ? ` · ${money(line.itemCents)}`
                                    : " · Price unchecked"}
                              </td>
                              <td>
                                {locked
                                  ? "Locked"
                                  : onApply &&
                                    !build.illustrative && (
                                      <div className="part-actions">
                                        <Button
                                          size="sm"
                                          type="button"
                                          variant="outline"
                                          onClick={() => onApply(build, part)}
                                        >
                                          Review and change
                                        </Button>
                                        <Button
                                          size="sm"
                                          type="button"
                                          variant="ghost"
                                          onClick={() =>
                                            onApply({
                                              ...build,
                                              draft: build.draft.map((entry) =>
                                                entry.part.id === part.id
                                                  ? { ...entry, locked: true }
                                                  : entry,
                                              ),
                                            })
                                          }
                                        >
                                          Review and lock
                                        </Button>
                                      </div>
                                    )}
                              </td>
                            </tr>
                          );
                        }),
                    )}
                  </tbody>
                </table>
              </div>
            </details>
            {!!build.accessories.length && (
              <div>
                <h4>Accessories and connections</h4>
                <ul>
                  {build.accessories.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {build.eligibility === "provisional" && (
              <details>
                <summary>What to verify before buying</summary>
                <ul>
                  {build.compatibility.checks
                    .filter(({ blocksCompletion }) => blocksCompletion)
                    .slice(0, 6)
                    .map((check) => (
                      <li key={check.rule}>
                        <strong>{check.title}</strong>
                        <p>
                          {check.summary} {check.resolution}
                        </p>
                      </li>
                    ))}
                  {build.budget.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </details>
            )}
            <details>
              <summary>Pricing, shipping and owned parts</summary>
              <PricingDetails build={build} />
            </details>
            <details>
              <summary>Objectives and preference evidence</summary>
              <ObjectiveDetails build={build} />
            </details>
            {build.performance?.map((row) => (
              <p className="muted" key={row.metric}>
                {row.metric.toUpperCase()} evidence · {row.basis} ·{" "}
                {row.samples} samples · {row.scope}
                {row.deliveredValue !== undefined &&
                  ` · ${row.deliveredValue.toFixed(3)} per delivered dollar`}
                {row.source.startsWith("https://") && (
                  <>
                    {" "}
                    · <Link href={row.source}>Benchmark source</Link>
                  </>
                )}
              </p>
            ))}
            {showSave && !build.illustrative && (
              <DraftSaveButton draft={build.draft} />
            )}
            <details>
              <summary>Compatibility report</summary>
              <CompatibilityFindings
                draft={build.draft}
                result={build.compatibility}
                expanded
              />
            </details>
            <div className="draft-controls">
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-pressed={selected.includes(build.key)}
                onClick={() => toggleComparison(build.key)}
              >
                Select for comparison
              </Button>
              {onApply && !build.illustrative && (
                <Button type="button" size="sm" onClick={() => onApply(build)}>
                  Review and apply
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

function PricingDetails({ build }: { build: OptimizedBuild }) {
  return (
    <>
      <dl className="detail-list">
        <div>
          <dt>Priced item subtotal</dt>
          <dd>{money(build.budget.pricedSubtotalCents)}</dd>
        </div>
        <div>
          <dt>Known shipping subtotal</dt>
          <dd>{money(build.budget.knownShippingCents)}</dd>
        </div>
        <div>
          <dt>Parts and delivery</dt>
          <dd>{money(build.budget.knownDeliveredCents)}</dd>
        </div>
        <div>
          <dt>Recorded or estimated tax</dt>
          <dd>{money(build.cost.estimatedTaxCents)}</dd>
        </div>
        <div>
          <dt>Previously incurred owned-part costs</dt>
          <dd>{money(build.budget.ownedPriorCents)}</dd>
        </div>
        <div>
          <dt>Documented owned replacement value</dt>
          <dd>{money(build.budget.ownedReplacementCents)}</dd>
        </div>
      </dl>
      <p className="muted">
        Ceiling {build.budget.exclusive ? "strictly below" : "up to"}{" "}
        {money(build.budget.ceilingCents)}
        {build.budget.usingFlexibility
          ? ` · Authorized flexible ceiling ${money(build.budget.authorizedCeilingCents)}`
          : ""}
        .
      </p>
      <ul className="optimizer-lines">
        {build.purchases.map((line) => {
          const name =
            build.draft.find(({ part }) => part.id === line.componentId)?.part
              .name ??
            getAccessory(line.componentId)?.name ??
            line.componentId;
          return (
            <li key={line.componentId}>
              <strong>{name}</strong>
              <div>
                {line.owned} owned · {line.purchase} to purchase
                {line.offer &&
                  ` · ${retailerName(line.offer.retailerId)} · ${money(line.itemCents)}`}
                {line.orderId && " · Included in a combined order"}
                {line.purchase > 0 &&
                  !line.orderId &&
                  ` · Shipping ${money(line.shippingCents)}`}
              </div>
              {!!line.concerns.length && (
                <p className="muted">{line.concerns.join(" ")}</p>
              )}
            </li>
          );
        })}
      </ul>
      {build.orders?.map((order) => (
        <p key={order.id}>
          <strong>{order.label}</strong> · {retailerName(order.retailerId)} ·{" "}
          {order.seller} · {money(order.itemCents)} items ·{" "}
          {money(order.shippingCents)} shipping · {money(order.taxCents)} tax ·{" "}
          {order.note}
        </p>
      ))}
      {!!build.budget.reasons.length && (
        <ul>
          {build.budget.reasons.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      <p className="muted">
        Owned quantities have zero incremental purchase cost. Confirm prices,
        delivery and stock at checkout.
      </p>
    </>
  );
}

function ObjectiveDetails({ build }: { build: OptimizedBuild }) {
  return (
    <>
      <p className="muted">
        {build.normalizedScore === null
          ? "Comparable weighted score unavailable."
          : `Normalized weighted score ${build.normalizedScore}/100.`}
        {build.pareto === true ? " On the evaluated Pareto frontier." : ""}
      </p>
      <dl className="detail-list">
        {Object.entries(build.metrics).map(([key, metric]) => {
          const objective = key as keyof typeof objectives;
          return (
            <div key={key}>
              <dt>{objectives[objective]}</dt>
              <dd>
                {metric.unit === "USD cents"
                  ? money(metric.value)
                  : `${metric.value.toLocaleString()} ${metric.unit}`}
                {build.supportedWeights[objective]
                  ? ` · weight ${build.supportedWeights[objective]}%`
                  : ""}
                <br />
                <span className="muted">{metric.basis}</span>
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="muted">
        Unavailable or incomparable:{" "}
        {build.unavailableObjectives.map((key) => objectives[key]).join(", ") ||
          "None"}
        .
      </p>
      {!!build.preferences.length && (
        <ul>
          {build.preferences.map((item, i) => (
            <li key={`${item.label}-${i}`}>
              {item.label} · {item.priority} · {item.status}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function OptimizerComparison() {
  const { result, selected } = useOptimizerSession();
  const builds =
    result?.candidates.filter(({ key }) => selected.includes(key)) ?? [];
  if (!builds.length)
    return (
      <Card className="feature-card">
        <h2>Select builds to compare</h2>
        <p>
          Generate builds and select up to three configurations from the
          optimizer.
        </p>
        <Button asChild>
          <Link href="/optimizer">Open Build Optimizer</Link>
        </Button>
      </Card>
    );
  const baseline = builds[0];
  const rows: { label: string; show(build: OptimizedBuild): ReactNode }[] = [
    {
      label: "Incremental budget amount",
      show: ({ budget }) => money(budget.budgetAmountCents),
    },
    {
      label: "Parts and known delivery",
      show: ({ budget }) => money(budget.knownDeliveredCents),
    },
    {
      label: "Benchmark evidence",
      show: ({ performance }) =>
        performance
          ?.map(
            (item) =>
              `${item.metric.toUpperCase()} · ${item.basis} · ${item.samples} samples`,
          )
          .join(" / ") ?? "Unavailable",
    },
    {
      label: "CPU / GPU benchmark per delivered dollar",
      show: ({ performance }) =>
        performance
          ?.filter((item) => item.deliveredValue !== undefined)
          .map(
            (item) =>
              `${item.metric.toUpperCase()} ${item.deliveredValue?.toFixed(3)}`,
          )
          .join(" / ") || "Unknown",
    },
    {
      label: "Modeled annual electricity",
      show: ({ metrics }) =>
        metrics.energy?.unit === "kWh/year"
          ? `${metrics.energy.value.toFixed(1)} kWh/year · upper estimate`
          : "Unknown",
    },
    {
      label: "Monthly electricity estimate",
      show: ({ ownershipProjection }) =>
        moneyRange(ownershipProjection?.monthlyElectricity),
    },
    {
      label: "Projected ownership",
      show: ({ ownershipProjection }) =>
        ownershipProjection?.forwardCost
          ? `${moneyRange(ownershipProjection.forwardCost)} over ${ownershipProjection.years} years`
          : "Unknown",
    },
    {
      label: "Reused units",
      show: ({ reuseUnits }) => String(reuseUnits ?? 0),
    },
    {
      label: "Budget status",
      show: ({ budget }) => budgetNames[budget.status],
    },
    {
      label: "Compatibility",
      show: ({ compatibility }) => compatibility.overall.replaceAll("-", " "),
    },
    {
      label: "Unresolved checks",
      show: ({ compatibility }) =>
        String(
          compatibility.checks.filter(
            ({ blocksCompletion }) => blocksCompletion,
          ).length,
        ),
    },
    ...componentKinds.map((kind) => ({
      label: categoryLabels[kind],
      show: (item: OptimizedBuild) => {
        const parts = item.draft.filter(({ part }) => part.kind === kind);
        return parts.length ? (
          <ul className="hardware-mini-list">
            {parts.map(({ part, quantity }) => (
              <li key={part.id} className="hardware-inline">
                <PartVisual kind={kind} part={part} compact />
                <span>
                  {quantity} × {part.name}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          formatQuantity(item, kind)
        );
      },
    })),
    {
      label: "RAM",
      show: ({ facts }) =>
        facts.ramGiB === undefined ? "Unknown" : `${facts.ramGiB} GiB`,
    },
    {
      label: "Storage",
      show: ({ facts }) =>
        facts.storageGB === undefined ? "Unknown" : `${facts.storageGB} GB`,
    },
    {
      label: "GPU memory",
      show: ({ facts }) =>
        facts.vramGiB === undefined ? "Unknown" : `${facts.vramGiB} GiB`,
    },
    {
      label: "Documented active displays",
      show: ({ facts }) =>
        facts.documentedDisplays === undefined
          ? "Unresolved"
          : String(facts.documentedDisplays),
    },
    {
      label: "System power",
      show: ({ facts }) =>
        facts.estimatedWatts === undefined
          ? "Unknown"
          : `${facts.estimatedWatts} W · Recorded sum or planning estimate`,
    },
    {
      label: "Case volume",
      show: ({ facts }) =>
        facts.caseLitres === undefined
          ? "Unknown"
          : `${facts.caseLitres.toFixed(1)} L`,
    },
    {
      label: "Spare DIMM slots",
      show: ({ facts }) =>
        facts.spareDimms === undefined ? "Unknown" : String(facts.spareDimms),
    },
    {
      label: "CPU benchmark",
      show: ({ metrics }) =>
        metrics.cpu
          ? `${metrics.cpu.value} ${metrics.cpu.unit} · ${metrics.cpu.basis}`
          : "No comparable evidence",
    },
    {
      label: "GPU benchmark",
      show: ({ metrics }) =>
        metrics.gpu
          ? `${metrics.gpu.value} ${metrics.gpu.unit} · ${metrics.gpu.basis}`
          : "No comparable evidence",
    },
    {
      label: `Performance change vs. ${baseline.label}`,
      show: ({ metrics }) =>
        (["cpu", "gpu"] as const)
          .flatMap((kind) => {
            const first = baseline.metrics[kind];
            const current = metrics[kind];
            if (
              !first?.cohortKey ||
              first.cohortKey !== current?.cohortKey ||
              first.value <= 0 ||
              current.value <= 0
            )
              return [];
            const change =
              (current.value / first.value - 1) *
              (first.direction === "min" ? -100 : 100);
            return [
              `${kind.toUpperCase()} ${change.toFixed(1)}% ${first.direction === "min" ? "reduction" : "throughput change"}`,
            ];
          })
          .join(" / ") || "No comparable evidence",
    },
    {
      label: "Preferences met",
      show: ({ preferences }) =>
        preferences
          .filter(({ status }) => status === "met")
          .map(({ label }) => label)
          .join(", ") || "None documented",
    },
    {
      label: "Mandatory evidence gaps",
      show: ({ unresolved }) =>
        unresolved.slice(0, 4).join(" ") || "None reported",
    },
  ];
  return (
    <Card className="feature-card">
      <div className="draft-controls">
        <Button asChild variant="outline">
          <Link href="/optimizer">Back to optimizer</Link>
        </Button>
      </div>
      <div
        className="optimizer-table-wrap"
        tabIndex={0}
        role="region"
        aria-label="Scrollable build comparison"
      >
        <table className="optimizer-table">
          <caption>Selected configurations</caption>
          <thead>
            <tr>
              <th scope="col">Attribute</th>
              {builds.map((build) => (
                <th key={build.key} scope="col">
                  {build.label}
                  <br />
                  <Badge tone="neutral">
                    {build.illustrative ? "Fictional" : build.eligibility}
                  </Badge>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, show }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {builds.map((item) => (
                  <td key={item.key}>{show(item)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
