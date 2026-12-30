"use client";

import { PartVisual } from "@/features/catalog/part-visual";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useManualDraft } from "@/features/builder/draft-store";
import { useCompatibilitySettings } from "@/features/compatibility/compatibility-store";
import { CompatibilityFindings } from "@/features/compatibility/manual-compatibility";
import { useOptimizerSession } from "@/features/optimizer/session";
import { editDraft, type Draft } from "@/features/catalog/model/draft";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import { buildBudget } from "@/features/owner/model/accounting";
import { componentOf } from "@/features/owner/model/model";
import {
  benchmarkBasis,
  benchmarkLabel,
  gainPerDollar,
  improvement,
  measuredEfficiency,
  ratePerDollar,
} from "@/features/performance/model/comparison";
import { displayMoney, useParts } from "@/features/owner/shared";
import { parseDollarInput } from "@/lib/validation/money";
import type { Benchmark } from "@/types/domain";
import { useOwnerPerformance, usePublicBenchmarks } from "./client";

function capacity(draft: Draft, kind: "memory" | "storage") {
  const values = draft.flatMap(({ part, quantity }) =>
    part.kind === kind
      ? [
          typeof (part.kind === "memory"
            ? part.capacityGiB
            : part.capacityGB) === "number"
            ? (part.kind === "memory" ? part.capacityGiB! : part.capacityGB!) *
              quantity
            : undefined,
        ]
      : [],
  );
  return values.length && values.every((value) => value !== undefined)
    ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0)
    : undefined;
}
const itemValue = (value: number | undefined, unit: string) =>
  value === undefined ? "Unknown" : `${value.toLocaleString()} ${unit}`;
const matches = (row: Benchmark, id?: string) => row.componentId === id;

export function UpgradeWorkspace({ owner }: { owner: boolean }) {
  const state = useOwnerPerformance(owner);
  const publicData = usePublicBenchmarks();
  const { result } = useOptimizerSession();
  const { parts } = useParts();
  const manual = useManualDraft();
  const confirmed = useCompatibilitySettings();
  const [baselineId, setBaseline] = useState("");
  const [candidateId, setCandidate] = useState("");
  const [replacementId, setReplacement] = useState("");
  const [upgradeBudget, setBudget] = useState("");
  const [quotedCost, setCost] = useState("");
  const [axis, setAxis] = useState("");
  const [workload, setWorkload] = useState("");
  const baseline = state.data?.systems.find(({ id }) => id === baselineId);
  const comparison = state.tracking?.builds.find(
    ({ id }) => id === candidateId,
  );
  const generated = result?.candidates.find(({ key }) => key === candidateId);
  const baseBuild = state.tracking?.builds.find(
    ({ id }) => id === baseline?.data.buildId,
  );
  const baselineParts =
    state.tracking?.inventory
      .filter(({ id }) => baseline?.data.inventoryIds.includes(id))
      .flatMap(({ data }) => {
        const part = componentOf(data.hardware);
        return part ? [{ part, quantity: data.quantity, locked: false }] : [];
      }) ?? [];
  const baselineDraft = baseBuild?.data.draft ?? baselineParts;
  const baseDraft =
    comparison?.data.draft ??
    generated?.draft ??
    (candidateId === "baseline" ? baselineDraft : manual);
  const settings =
    comparison?.data.settings ?? baseBuild?.data.settings ?? confirmed;
  const replacement = parts.find(({ id }) => id === replacementId);
  const modified = replacement
    ? editDraft(baseDraft, { type: "add", part: replacement })
    : undefined;
  const draft = modified?.draft ?? baseDraft;
  const motherboardChanged =
    !!replacement && replacement.kind === "motherboard" && draft !== baseDraft;
  const checked = draft.length
    ? compatibilityEngine.evaluate({
        draft,
        ...settings,
        options: motherboardChanged
          ? { ...settings.options, bios: undefined, boardRevision: undefined }
          : settings.options,
      })
    : undefined;
  const leftGpu = baseline?.data.gpu;
  const rightGpu = draft.find(({ part }) => part.kind === "gpu")?.part;
  const reused = draft.filter(({ part }) =>
    baselineDraft.some(({ part: old }) => old.id === part.id),
  );
  const newParts = draft.filter(
    ({ part }) => !reused.some((item) => item.part.id === part.id),
  );
  const proposed =
    comparison && state.tracking && !replacement
      ? buildBudget(comparison, state.tracking)
      : undefined;
  const quote = quotedCost.trim() ? parseDollarInput(quotedCost) : null;
  const actuallyEligible =
    generated?.eligibility === "verified" &&
    generated?.budget.status === "verified" &&
    !generated.illustrative &&
    !replacement;
  const amount = quote ?? (actuallyEligible ? generated.cost.totalCents : null);
  const limit = parseDollarInput(upgradeBudget);
  const baselineMeasured =
    state.data?.measurements
      .filter(({ systemId }) => systemId === baseline?.id)
      .map(({ data }) => data) ?? [];
  const proposedSystems =
    state.data?.systems.filter(
      ({ data }) =>
        !replacement && data.buildId === comparison?.id && data.buildId,
    ) ?? [];
  const privateCandidates =
    state.data?.measurements
      .filter(({ systemId }) =>
        proposedSystems.some(({ id }) => id === systemId),
      )
      .map(({ data }) => data) ?? [];
  const cpuId = draft.find(({ part }) => part.kind === "cpu")?.part.id;
  const rightRecords = [
    ...privateCandidates,
    ...(publicData.records?.filter((item) =>
      [cpuId, rightGpu?.id].some((id) => matches(item, id)),
    ) ?? []),
  ];
  const leftRecords = [
    ...baselineMeasured,
    ...(publicData.records?.filter((item) =>
      [baseline?.data.cpu?.catalogId, baseline?.data.gpu?.catalogId].some(
        (id) => matches(item, id),
      ),
    ) ?? []),
  ];
  const work = workload || settings.requirements?.workload || "";
  const pairs = leftRecords.flatMap((left) =>
    rightRecords.flatMap((right) => {
      const delta =
        (!work || work === right.workload) && improvement(left, right);
      const key = benchmarkBasis(right);
      return delta && key ? [{ left, right, delta, key }] : [];
    }),
  );
  const choices = [
    ...new Map(
      pairs.map(({ key, right }) => [key, benchmarkLabel(right)]),
    ).entries(),
  ];
  const visible = pairs.filter(({ key }) => !axis || axis === key).slice(0, 20);
  const display = checked?.checks.find(
    ({ rule }) => rule === "display-topology",
  );
  const cuda = checked?.checks.find(({ rule }) => rule === "cuda-device");
  const verified =
    checked?.hardConstraints === "pass" &&
    visible.some(({ delta }) => delta.percentage > 0) &&
    !generated?.illustrative &&
    !modified?.error &&
    amount !== null &&
    (limit === null || amount <= limit);

  return (
    <div className="tracking-stack">
      {state.error && (
        <p role="alert" className="form-error">
          {state.error}
        </p>
      )}
      <Card className="feature-card">
        <h2>Choose the hardware to compare</h2>
        <div className="compatibility-inputs">
          {owner && (
            <label>
              Existing computer
              <select
                value={baselineId}
                onChange={({ target }) => {
                  setAxis("");
                  setBaseline(target.value);
                }}
              >
                <option value="">Choose an existing system</option>
                {state.data?.systems.map(({ id, data }) => (
                  <option key={id} value={id}>
                    {data.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Proposed configuration
            <select
              value={candidateId}
              onChange={({ target }) => {
                setAxis("");
                setCandidate(target.value);
              }}
            >
              <option value="">Current Manual Builder draft</option>
              {baselineDraft.length > 0 && (
                <option value="baseline">
                  Existing components for upgrade
                </option>
              )}
              {state.tracking?.builds.map(({ id, data }) => (
                <option key={id} value={id}>
                  {data.name}
                </option>
              ))}
              {result?.candidates.map(({ key, label, illustrative }) => (
                <option key={key} value={key}>
                  {illustrative ? "Fictional · " : ""}
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Replace one component
            <select
              value={replacementId}
              onChange={({ target }) => {
                setAxis("");
                setReplacement(target.value);
              }}
            >
              <option value="">Review the current configuration</option>
              {parts.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Upgrade budget USD
            <input
              value={upgradeBudget}
              onChange={({ target }) => setBudget(target.value)}
              inputMode="decimal"
            />
          </label>
          <label>
            Checked incremental delivered cost USD
            <input
              value={quotedCost}
              onChange={({ target }) => setCost(target.value)}
              inputMode="decimal"
            />
          </label>
          <label>
            Comparison workload
            <select
              value={workload}
              onChange={({ target }) => {
                setAxis("");
                setWorkload(target.value);
              }}
            >
              <option value="">Confirmed build workload</option>
              {[
                ...new Set(
                  [...leftRecords, ...rightRecords].map(
                    (item) => item.workload,
                  ),
                ),
              ]
                .sort()
                .map((name) => (
                  <option key={name}>{name}</option>
                ))}
            </select>
          </label>
        </div>
        {modified?.error && (
          <p role="alert" className="form-error">
            {modified.error}
          </p>
        )}
        <div className="draft-controls">
          {owner && (
            <Button asChild variant="outline">
              <Link href="/systems">My Systems</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href="/optimizer">Generate configurations</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/ownership">Compare energy and ownership costs</Link>
          </Button>
        </div>
      </Card>
      <Card className="feature-card">
        <h2>Upgrade implications</h2>
        <p>
          {verified
            ? "A priced, compatible configuration has comparable performance evidence for the selected tests."
            : "The available evidence is insufficient for a verified upgrade recommendation."}
        </p>
        <dl className="detail-list">
          {baseline && (
            <div>
              <dt>Existing system</dt>
              <dd>
                <h3>{baseline.data.name}</h3>
                {baseline.data.cpu?.model ?? "CPU unknown"} ·{" "}
                {leftGpu?.model ?? "GPU unknown"}
                {leftGpu?.platform === "mobile" &&
                  ` · ${itemValue(leftGpu.powerLimitWatts, "W")} GPU power limit`}
              </dd>
            </div>
          )}
          <div>
            <dt>RAM</dt>
            <dd>
              {itemValue(
                baseline?.data.ramGiB ?? capacity(baselineDraft, "memory"),
                "GiB",
              )}{" "}
              → {itemValue(capacity(draft, "memory"), "GiB")}
            </dd>
          </div>
          <div>
            <dt>Storage</dt>
            <dd>
              {itemValue(
                baseline?.data.storageGB ?? capacity(baselineDraft, "storage"),
                "GB",
              )}{" "}
              → {itemValue(capacity(draft, "storage"), "GB")}
            </dd>
          </div>
          <div>
            <dt>GPU memory</dt>
            <dd>
              {itemValue(leftGpu?.vramGiB, "GiB")} →{" "}
              {itemValue(
                rightGpu?.kind === "gpu" ? rightGpu.memoryGiB : undefined,
                "GiB",
              )}
            </dd>
          </div>
          <div>
            <dt>CUDA evidence</dt>
            <dd>{cuda?.summary ?? "Unresolved"}</dd>
          </div>
          <div>
            <dt>Display connectivity</dt>
            <dd>{display?.summary ?? "Unresolved"}</dd>
          </div>
          <div>
            <dt>Incremental delivered cost</dt>
            <dd>
              {displayMoney(amount)}
              {quote !== null
                ? " · owner-entered"
                : actuallyEligible
                  ? " · verified offer"
                  : ""}
              {limit !== null &&
                amount !== null &&
                amount > limit &&
                " · above upgrade budget"}
            </dd>
          </div>
          <div>
            <dt>Recorded build spend</dt>
            <dd>
              {displayMoney(proposed?.spentCents)}
              {proposed?.unpriced !== undefined &&
                ` · ${proposed.unpriced} unpriced units`}
            </dd>
          </div>
          <div>
            <dt>Reused parts</dt>
            <dd>
              {reused.length ? (
                <ul className="hardware-mini-list">
                  {reused.map(({ part }) => (
                    <li className="hardware-inline" key={part.id}>
                      <PartVisual kind={part.kind} part={part} compact />
                      <span>{part.name}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                "None confirmed"
              )}
            </dd>
          </div>
          <div>
            <dt>New or replacement parts</dt>
            <dd>
              {newParts.length ? (
                <ul className="hardware-mini-list">
                  {newParts.map(({ part }) => (
                    <li className="hardware-inline" key={part.id}>
                      <PartVisual kind={part.kind} part={part} compact />
                      <span>{part.name}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                "None selected"
              )}
            </dd>
          </div>
        </dl>
        {replacement && baseline?.data.device === "laptop" && (
          <p>
            Verify the laptop's service documentation before treating a desktop
            part as an installable upgrade.
          </p>
        )}
        {checked && (
          <details>
            <summary>Compatibility findings</summary>
            <CompatibilityFindings draft={draft} result={checked} expanded />
          </details>
        )}
      </Card>
      <Card className="feature-card">
        <h2>Comparable performance</h2>
        {work && (
          <p>
            Workload · {work}. Comparable scene throughput or time remains
            specific to that test.
          </p>
        )}
        {choices.length > 0 && (
          <label>
            Benchmark dimension
            <select
              value={axis}
              onChange={({ target }) => setAxis(target.value)}
            >
              <option value="">All matching dimensions</option>
              {choices.map(([id, title]) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
          </label>
        )}
        {visible.length ? (
          <ul className="optimizer-lines">
            {visible.map(({ left, right, delta }, index) => {
              const value =
                amount !== null ? ratePerDollar(right, amount) : undefined;
              const gain = gainPerDollar(left, right, amount);
              const power = measuredEfficiency(right);
              const wholeSystem = right.evidence?.identity.kind === "system";
              const proposedMeasurement =
                wholeSystem &&
                state.data?.measurements.find(
                  ({ data }) => data.evidence?.id === right.evidence?.id,
                );
              const baselineValue = wholeSystem
                ? ratePerDollar(left, baseline?.data.priorCents)
                : undefined;
              const proposedValue = proposedMeasurement
                ? ratePerDollar(
                    right,
                    proposedSystems.find(
                      ({ id }) => id === proposedMeasurement.systemId,
                    )?.data.priorCents,
                  )
                : undefined;
              const valueUnit =
                delta.kind === "time-reduction"
                  ? "tests per second"
                  : right.unit;
              return (
                <li key={`${left.evidence?.id}-${right.evidence?.id}-${index}`}>
                  <strong>{benchmarkLabel(right)}</strong>
                  <br />
                  {left.score.toFixed(2)} → {right.score.toFixed(2)}{" "}
                  {right.unit} · {delta.percentage.toFixed(1)}%{" "}
                  {delta.kind === "time-reduction"
                    ? "time reduction"
                    : delta.kind === "metric-reduction"
                      ? "metric reduction"
                      : "throughput change"}{" "}
                  · {delta.factor.toFixed(2)}×
                  {value !== undefined &&
                    ` · ${value.toFixed(4)} ${valueUnit} per delivered upgrade dollar`}
                  {baselineValue !== undefined &&
                    ` · Baseline ${baselineValue.toFixed(4)} ${valueUnit} per recorded acquisition dollar`}
                  {proposedValue !== undefined &&
                    ` · Proposed ${proposedValue.toFixed(4)} ${valueUnit} per recorded acquisition dollar`}
                  {gain !== undefined &&
                    ` · ${gain.toFixed(3)} percentage points per upgrade dollar`}
                  {power !== undefined &&
                    ` · ${power.toFixed(2)} benchmark units per measured AC watt`}
                </li>
              );
            })}
          </ul>
        ) : (
          <p>
            No comparable measurements for these systems and workload. Record
            the same test version, settings, OS, and relevant driver on both
            systems. A mobile GPU may also need its configured power limit.
          </p>
        )}
        <Button asChild variant="outline">
          <Link href="/benchmarks">Explore benchmark evidence</Link>
        </Button>
      </Card>
    </div>
  );
}
