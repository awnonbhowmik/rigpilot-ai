"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  breakEven,
  energyProfile,
  estimateEnergy,
  ownershipAssumptions,
  ownershipCost,
  powerModes,
  type EnergyProfile,
  type OwnershipAssumptions,
} from "@/features/performance/model/energy";
import {
  ownerScenario,
  type PerformanceWorkspace,
} from "@/features/performance/model/private-model";
import { buildBudget } from "@/features/owner/model/accounting";
import { draftKey } from "@/features/optimizer/model/candidates";
import { useOptimizerSession } from "@/features/optimizer/session";
import {
  currency,
  displayMoney,
  dollars,
  parseForm,
  value,
} from "@/features/owner/shared";
import { useOwnerPerformance } from "./client";

type Side = { profile: EnergyProfile; cost: OwnershipAssumptions };
type Scenario = PerformanceWorkspace["scenarios"][number];
const blank: EnergyProfile = {
  scope: "system",
  includeAccessories: false,
  activeDays: 365,
  yearDays: 365,
  modes: [{ mode: "idle", activeHours: 0, inactiveHours: 0 }],
};
const baseCost: OwnershipAssumptions = {
  years: 3,
  upgradeCents: 0,
  maintenanceYearCents: 0,
  replacementCents: 0,
  resaleCents: 0,
};
const empty = { profile: blank, cost: baseCost };
const keeping = {
  profile: blank,
  cost: { ...baseCost, acquisitionCents: 0, shippingCents: 0, taxCents: 0 },
};
const number = (form: FormData, field: string) =>
  value(form, field) ? Number(value(form, field)) : undefined;
type Range = { low: number; high: number };
const range = (data: Range | undefined, display: (value: number) => string) =>
  !data
    ? "Unknown"
    : data.low === data.high
      ? display(data.low)
      : `${display(data.low)} to ${display(data.high)}`;
const numeric = (value: number) =>
  value.toLocaleString(undefined, { maximumFractionDigits: 2 });

function readSide(form: FormData, years: number): Side {
  const whole = value(form, "scope") === "workstation";
  const accessories = !whole && form.has("accessories");
  const modes = powerModes.options.flatMap((mode) => {
    const activeHours = number(form, mode + "-active") ?? 0;
    const inactiveHours = number(form, mode + "-inactive") ?? 0;
    if (!activeHours && !inactiveHours) return [];
    const kind = value(form, mode + "-kind");
    const low = number(form, mode + "-low"),
      high = number(form, mode + "-high") ?? low;
    const first = number(form, mode + "-eff-low"),
      last = number(form, mode + "-eff-high") ?? first;
    const monitors = accessories ? number(form, mode + "-monitors") : undefined,
      peripherals = accessories
        ? number(form, mode + "-peripherals")
        : undefined;
    return [
      {
        mode,
        activeHours,
        inactiveHours,
        power:
          low === undefined
            ? undefined
            : kind === "measured-ac"
              ? { kind, watts: low }
              : kind === "estimated-dc"
                ? {
                    kind,
                    watts: { low, high },
                    lowEfficiency:
                      first === undefined ? undefined : first / 100,
                    highEfficiency: last === undefined ? undefined : last / 100,
                  }
                : { kind, watts: { low, high } },
        monitors:
          monitors === undefined
            ? undefined
            : { low: monitors, high: monitors },
        peripherals:
          peripherals === undefined
            ? undefined
            : { low: peripherals, high: peripherals },
      },
    ];
  });
  const scope = value(form, "scope");
  const includeAccessories = accessories;
  const profile = parseForm(energyProfile, {
    modes: modes.length ? modes : blank.modes,
    activeDays: number(form, "days"),
    yearDays: number(form, "year"),
    scope,
    includeAccessories,
    rateCentsPerKwh: number(form, "rate"),
  });
  const cost = parseForm(ownershipAssumptions, {
    years,
    acquisitionCents: currency(form, "initial") ?? undefined,
    shippingCents: currency(form, "shipping") ?? undefined,
    taxCents: currency(form, "tax") ?? undefined,
    upgradeCents: currency(form, "upgrade", 0),
    actualPriorCents: currency(form, "prior") ?? undefined,
    maintenanceYearCents: currency(form, "maintenance", 0),
    replacementCents: currency(form, "replacement", 0),
    resaleCents: currency(form, "resale", 0),
  });
  return { profile, cost };
}

function EnergyEditor({
  label,
  seed,
  years,
  updated,
}: {
  label: string;
  seed: Side;
  years: number;
  updated: (side: Side | undefined) => void;
}) {
  const [error, setError] = useState("");
  const [scope, setScope] = useState(seed.profile.scope);
  const [peripherals, setPeripherals] = useState(
    seed.profile.includeAccessories,
  );
  function refresh(event: FormEvent<HTMLFormElement>) {
    setError("");
    try {
      updated(readSide(new FormData(event.currentTarget), years));
    } catch (failure) {
      updated(undefined);
      setError(
        failure instanceof Error
          ? failure.message
          : "The assumptions are incomplete.",
      );
    }
  }

  return (
    <Card className="feature-card">
      <h2>{label}</h2>
      <form
        className="feature-form"
        onChange={refresh}
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="compatibility-inputs">
          <label>
            Electricity price (cents/kWh)
            <input
              inputMode="decimal"
              name="rate"
              defaultValue={seed.profile.rateCentsPerKwh}
            />
          </label>
          <label>
            Active days per year
            <input
              type="number"
              name="days"
              min={0}
              max={366}
              defaultValue={seed.profile.activeDays}
            />
          </label>
          <label>
            Calendar days
            <select name="year" defaultValue={seed.profile.yearDays}>
              <option>365</option>
              <option>366</option>
            </select>
          </label>
          <label>
            Power observation scope
            <select
              name="scope"
              value={scope}
              onChange={({ target }) =>
                setScope(
                  target.value === "workstation" ? "workstation" : "system",
                )
              }
            >
              <option value="system">Computer only</option>
              <option value="workstation">
                Whole workstation including accessories
              </option>
            </select>
          </label>
        </div>
        <label className="checkbox-label">
          <input
            type="checkbox"
            name="accessories"
            checked={scope === "system" && peripherals}
            disabled={scope === "workstation"}
            onChange={({ target }) => setPeripherals(target.checked)}
          />{" "}
          Include separately entered monitor and peripheral power
        </label>
        <p>
          Unallocated hours remain outside the estimate. Enter standby, sleep,
          or idle hours if you want to account for them.
        </p>
        {powerModes.options.map((mode) => {
          const original = seed.profile.modes.find(
            (item) => item.mode === mode,
          );
          return (
            <details key={mode}>
              <summary>{mode}</summary>
              <div className="compatibility-inputs">
                <label>
                  {mode} active-day hours
                  <input
                    name={mode + "-active"}
                    type="number"
                    min={0}
                    max={24}
                    step="any"
                    defaultValue={original?.activeHours}
                  />
                </label>
                <label>
                  {mode} inactive-day hours
                  <input
                    name={mode + "-inactive"}
                    type="number"
                    min={0}
                    max={24}
                    step="any"
                    defaultValue={original?.inactiveHours}
                  />
                </label>
                <label>
                  {mode} power evidence
                  <select
                    name={mode + "-kind"}
                    defaultValue={original?.power?.kind ?? "measured-ac"}
                  >
                    <option value="measured-ac">Measured AC wall watts</option>
                    <option value="estimated-ac">
                      Estimated AC wall range
                    </option>
                    <option value="estimated-dc">
                      Estimated DC range with PSU efficiency
                    </option>
                  </select>
                </label>
                <label>
                  {mode} watts or lower watts
                  <input
                    name={mode + "-low"}
                    type="number"
                    min={0}
                    step="any"
                    defaultValue={
                      original?.power?.kind === "measured-ac"
                        ? original.power.watts
                        : original?.power?.watts.low
                    }
                  />
                </label>
                <label>
                  {mode} upper watts (ranges)
                  <input
                    name={mode + "-high"}
                    type="number"
                    min={0}
                    step="any"
                    defaultValue={
                      original?.power?.kind === "measured-ac"
                        ? undefined
                        : original?.power?.watts.high
                    }
                  />
                </label>
                <label>
                  {mode} minimum PSU efficiency % (DC)
                  <input
                    name={mode + "-eff-low"}
                    type="number"
                    min={1}
                    max={100}
                    step="any"
                    defaultValue={
                      original?.power?.kind === "estimated-dc"
                        ? original.power.lowEfficiency * 100
                        : undefined
                    }
                  />
                </label>
                <label>
                  {mode} maximum PSU efficiency % (DC)
                  <input
                    name={mode + "-eff-high"}
                    type="number"
                    min={1}
                    max={100}
                    step="any"
                    defaultValue={
                      original?.power?.kind === "estimated-dc"
                        ? original.power.highEfficiency * 100
                        : undefined
                    }
                  />
                </label>
                {scope === "system" && peripherals && (
                  <>
                    <label>
                      {mode} monitor watts
                      <input
                        name={mode + "-monitors"}
                        type="number"
                        min={0}
                        step="any"
                        defaultValue={original?.monitors?.high}
                      />
                    </label>
                    <label>
                      {mode} peripheral watts
                      <input
                        name={mode + "-peripherals"}
                        type="number"
                        min={0}
                        step="any"
                        defaultValue={original?.peripherals?.high}
                      />
                    </label>
                  </>
                )}
              </div>
            </details>
          );
        })}
        <details>
          <summary>Acquisition and ownership costs in USD</summary>
          <div className="compatibility-inputs">
            {(
              [
                ["Acquisition", "initial", "acquisitionCents"],
                ["Shipping", "shipping", "shippingCents"],
                ["Sales tax", "tax", "taxCents"],
                ["Incremental upgrade", "upgrade", "upgradeCents"],
                ["Previously incurred", "prior", "actualPriorCents"],
                ["Annual maintenance", "maintenance", "maintenanceYearCents"],
                ["Expected replacement", "replacement", "replacementCents"],
                ["Resale estimate", "resale", "resaleCents"],
              ] as const
            ).map(([title, name, field]) => (
              <label key={name}>
                {title}
                <input
                  name={name}
                  defaultValue={dollars(seed.cost[field])}
                  inputMode="decimal"
                />
              </label>
            ))}
          </div>
          <p>
            Enter zero where applicable. Previously incurred costs are shown
            separately from future ownership costs.
          </p>
        </details>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
      </form>
    </Card>
  );
}

export function OwnershipWorkspace({ owner }: { owner: boolean }) {
  const privateData = useOwnerPerformance(owner);
  const { result } = useOptimizerSession();
  const [baseline, setBaseline] = useState<Side | undefined>(keeping);
  const [candidate, setCandidate] = useState<Side | undefined>(empty);
  const [seed, setSeed] = useState<{ baseline: Side; candidate: Side }>({
    baseline: keeping,
    candidate: empty,
  });
  const [epoch, setEpoch] = useState(0);
  const [years, setYears] = useState(3);
  const [name, setName] = useState("");
  const [systemId, setSystemId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [energyId, setEnergyId] = useState("");
  const [error, setError] = useState("");
  const system = privateData.data?.systems.find(({ id }) => id === systemId);
  const storedEnergy = privateData.data?.energy.find(
    ({ id }) => id === energyId,
  );
  const saved = privateData.tracking?.builds.find(({ id }) => id === targetId);
  const generated = result?.candidates.find(
    ({ key, illustrative }) => key === targetId && !illustrative,
  );
  const plan =
    saved && privateData.tracking
      ? buildBudget(saved, privateData.tracking)
      : undefined;
  const leftEnergy = baseline && estimateEnergy(baseline.profile);
  const rightEnergy = candidate && estimateEnergy(candidate.profile);
  const leftCost =
    baseline &&
    leftEnergy &&
    ownershipCost({ ...baseline.cost, years }, leftEnergy);
  const rightCost =
    candidate &&
    rightEnergy &&
    ownershipCost({ ...candidate.cost, years }, rightEnergy);
  const sameScope =
    leftEnergy &&
    rightEnergy &&
    leftEnergy.includesAccessories === rightEnergy.includesAccessories;
  const sameSchedule =
    baseline &&
    candidate &&
    baseline.profile.activeDays === candidate.profile.activeDays &&
    baseline.profile.yearDays === candidate.profile.yearDays &&
    JSON.stringify(
      baseline.profile.modes
        .map(({ mode, activeHours, inactiveHours }) => [
          mode,
          activeHours,
          inactiveHours,
        ])
        .sort(),
    ) ===
      JSON.stringify(
        candidate.profile.modes
          .map(({ mode, activeHours, inactiveHours }) => [
            mode,
            activeHours,
            inactiveHours,
          ])
          .sort(),
      );
  const payback =
    leftCost &&
    rightCost &&
    sameScope &&
    sameSchedule &&
    breakEven(leftCost, rightCost);
  function load(next: { baseline: Side; candidate: Side }) {
    setSeed(next);
    setBaseline(next.baseline);
    setCandidate(next.candidate);
    setEpoch((current) => current + 1);
  }
  function open(scenario: Scenario) {
    setName(scenario.data.name);
    setYears(scenario.data.baseline.years);
    setSystemId(scenario.data.systemId ?? "");
    setTargetId(scenario.data.buildId ?? "");
    load({
      baseline: {
        profile: scenario.data.baselinePower,
        cost: scenario.data.baseline,
      },
      candidate: {
        profile: scenario.data.candidatePower,
        cost: scenario.data.candidate,
      },
    });
  }
  async function save() {
    if (!baseline || !candidate) return;
    setError("");
    try {
      const scenario = parseForm(ownerScenario, {
        name,
        baselineName: system?.data.name ?? "Existing system",
        candidateName:
          saved?.data.name ?? generated?.build.name ?? "Proposed system",
        systemId: system?.id,
        buildId: saved?.id,
        candidateKey: saved ? draftKey(saved.data.draft) : generated?.key,
        baselinePower: baseline.profile,
        candidatePower: candidate.profile,
        baseline: { ...baseline.cost, years },
        candidate: { ...candidate.cost, years },
      });
      await privateData.save(
        { op: "save-scenario", id: crypto.randomUUID(), data: scenario },
        "Ownership comparison saved.",
      );
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Review the scenario.",
      );
    }
  }
  const comparisonDifference =
    sameScope && sameSchedule && leftCost?.forward && rightCost?.forward
      ? {
          low: rightCost.forward.low - leftCost.forward.high,
          high: rightCost.forward.high - leftCost.forward.low,
        }
      : undefined;
  return (
    <div className="tracking-stack">
      {(error || privateData.error) && (
        <p role="alert" className="form-error">
          {error || privateData.error}
        </p>
      )}
      {privateData.message && <p role="status">{privateData.message}</p>}
      <Card className="feature-card">
        <h2>Compare ownership scenarios</h2>
        <div className="compatibility-inputs">
          {owner && (
            <label>
              Existing system
              <select
                value={systemId}
                onChange={({ target }) => setSystemId(target.value)}
              >
                <option value="">Enter assumptions manually</option>
                {privateData.data?.systems.map(({ id, data }) => (
                  <option key={id} value={id}>
                    {data.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Proposed system
            <select
              value={targetId}
              onChange={({ target }) => setTargetId(target.value)}
            >
              <option value="">Enter assumptions manually</option>
              {privateData.tracking?.builds.map(({ id, data }) => (
                <option key={id} value={id}>
                  {data.name}
                </option>
              ))}
              {result?.candidates
                .filter(({ illustrative }) => !illustrative)
                .map(({ key, label }) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Ownership period
            <select
              value={
                years === 1 || years === 3 || years === 5 ? years : "custom"
              }
              onChange={({ target }) =>
                setYears(target.value === "custom" ? 2 : Number(target.value))
              }
            >
              <option value={1}>1 year</option>
              <option value={3}>3 years</option>
              <option value={5}>5 years</option>
              <option value="custom">Custom</option>
            </select>
          </label>
          {years !== 1 && years !== 3 && years !== 5 && (
            <label>
              Custom years
              <input
                type="number"
                min={0.25}
                max={30}
                step="any"
                value={years}
                onChange={({ target }) =>
                  setYears(
                    Math.min(30, Math.max(0.25, Number(target.value) || 0.25)),
                  )
                }
              />
            </label>
          )}
        </div>
        {(plan || generated || system) && (
          <div className="draft-controls">
            <Button
              type="button"
              variant="outline"
              disabled={!baseline || !candidate}
              onClick={() => {
                if (!baseline || !candidate) return;
                const cost = {
                  ...candidate.cost,
                  actualPriorCents:
                    plan?.spentCents ?? candidate.cost.actualPriorCents,
                };
                if (
                  generated?.cost.totalCents !== null &&
                  generated?.cost.totalCents !== undefined
                ) {
                  cost.acquisitionCents = generated.cost.subtotalCents;
                  cost.shippingCents =
                    generated.cost.shippingCents ?? undefined;
                  cost.taxCents = generated.cost.estimatedTaxCents ?? undefined;
                }
                load({
                  baseline: {
                    ...baseline,
                    cost: {
                      ...baseline.cost,
                      actualPriorCents:
                        system?.data.priorCents ??
                        baseline.cost.actualPriorCents,
                    },
                  },
                  candidate: { ...candidate, cost },
                });
              }}
            >
              Copy available purchase facts
            </Button>
            <Button asChild variant="outline">
              <Link href="/upgrade">Review hardware and benchmarks</Link>
            </Button>
          </div>
        )}
        {plan && (
          <p>
            Saved build ledger · {displayMoney(plan.spentCents)} spent ·{" "}
            {displayMoney(plan.projectedCents)} projected · {plan.unpriced}{" "}
            unpriced units. Use checked future charges for the ownership
            estimate.
          </p>
        )}
        {!!privateData.data?.scenarios.length && (
          <ul>
            {privateData.data.scenarios.map((scenario) => (
              <li key={scenario.id}>
                <button
                  type="button"
                  className="section-link"
                  onClick={() => open(scenario)}
                >
                  {scenario.data.name}
                </button>
              </li>
            ))}
          </ul>
        )}
        {!!privateData.data?.energy.length && (
          <div className="draft-controls">
            <label>
              Saved energy profile
              <select
                value={energyId}
                onChange={({ target }) => setEnergyId(target.value)}
              >
                <option value="">Choose a profile</option>
                {privateData.data.energy.map(({ id, data }) => (
                  <option key={id} value={id}>
                    {data.name}
                  </option>
                ))}
              </select>
            </label>
            <Button
              type="button"
              variant="outline"
              disabled={!storedEnergy || !baseline || !candidate}
              onClick={() => {
                if (storedEnergy && baseline && candidate)
                  load({
                    baseline: {
                      ...baseline,
                      profile: storedEnergy.data.profile,
                    },
                    candidate,
                  });
              }}
            >
              Use for existing system
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!storedEnergy || !baseline || !candidate}
              onClick={() => {
                if (storedEnergy && baseline && candidate)
                  load({
                    baseline,
                    candidate: {
                      ...candidate,
                      profile: storedEnergy.data.profile,
                    },
                  });
              }}
            >
              Use for proposed system
            </Button>
          </div>
        )}
      </Card>
      <div className="feature-grid">
        <EnergyEditor
          key={`left-${epoch}`}
          label={system?.data.name ?? "Existing system"}
          seed={seed.baseline}
          years={years}
          updated={setBaseline}
        />
        <EnergyEditor
          key={`right-${epoch}`}
          label={saved?.data.name ?? generated?.build.name ?? "Proposed system"}
          seed={seed.candidate}
          years={years}
          updated={setCandidate}
        />
      </div>
      <Card className="feature-card">
        <h2>Energy and ownership projection</h2>
        <p>
          Monthly values use one twelfth of the selected annual schedule.
          Break-even requires a shared schedule and energy scope.
        </p>
        <div
          className="optimizer-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Energy and cost comparison"
        >
          <table className="optimizer-table">
            <caption>Recorded assumptions and forecast</caption>
            <thead>
              <tr>
                <th scope="col">Measure</th>
                <th scope="col">Existing</th>
                <th scope="col">Proposed</th>
              </tr>
            </thead>
            <tbody>
              {[
                [
                  "Average modeled power (W)",
                  range(leftEnergy?.averageModeledWatts, numeric),
                  range(rightEnergy?.averageModeledWatts, numeric),
                ],
                [
                  "Active-day electricity",
                  range(leftEnergy?.activeDayCostCents, displayMoney),
                  range(rightEnergy?.activeDayCostCents, displayMoney),
                ],
                [
                  "Monthly energy (kWh)",
                  range(leftEnergy?.monthlyKwh, numeric),
                  range(rightEnergy?.monthlyKwh, numeric),
                ],
                [
                  "Annual energy (kWh)",
                  range(leftEnergy?.annualKwh, numeric),
                  range(rightEnergy?.annualKwh, numeric),
                ],
                [
                  "Monthly electricity",
                  range(leftEnergy?.monthlyCostCents, displayMoney),
                  range(rightEnergy?.monthlyCostCents, displayMoney),
                ],
                [
                  "Annual electricity",
                  range(leftEnergy?.annualCostCents, displayMoney),
                  range(rightEnergy?.annualCostCents, displayMoney),
                ],
                [
                  "Electricity over the ownership period",
                  range(leftCost?.projectedElectricity, displayMoney),
                  range(rightCost?.projectedElectricity, displayMoney),
                ],
                [
                  "Acquisition and upgrade",
                  displayMoney(leftCost?.acquisition),
                  displayMoney(rightCost?.acquisition),
                ],
                [
                  "Forward ownership cost",
                  range(leftCost?.forward, displayMoney),
                  range(rightCost?.forward, displayMoney),
                ],
                [
                  "Historical plus projected cost",
                  range(leftCost?.historical, displayMoney),
                  range(rightCost?.historical, displayMoney),
                ],
              ].map(([label, left, right]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{left}</td>
                  <td>{right}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Unmodeled active-day hours · Existing{" "}
          {leftEnergy?.unmodeledActiveHours ?? "unknown"} · Proposed{" "}
          {rightEnergy?.unmodeledActiveHours ?? "unknown"}.
        </p>
        <p>
          Unmodeled inactive-day hours · Existing{" "}
          {baseline && baseline.profile.activeDays < baseline.profile.yearDays
            ? leftEnergy?.unmodeledInactiveHours
            : "No inactive days"}{" "}
          · Proposed{" "}
          {candidate &&
          candidate.profile.activeDays < candidate.profile.yearDays
            ? rightEnergy?.unmodeledInactiveHours
            : "No inactive days"}
          .
        </p>
        <p>
          Power evidence · Existing{" "}
          {leftEnergy
            ? leftEnergy.estimated
              ? "includes estimates"
              : "measured entries"
            : "unknown"}{" "}
          · Proposed{" "}
          {rightEnergy
            ? rightEnergy.estimated
              ? "includes estimates"
              : "measured entries"
            : "unknown"}
          .
        </p>
        <p>
          Forward cost difference · {range(comparisonDifference, displayMoney)}.
          Break-even ·{" "}
          {payback
            ? range(
                { low: payback.earliestYears, high: payback.latestYears },
                numeric,
              ) + " years"
            : "Unavailable with these assumptions"}
          .
        </p>
        {owner && (
          <div className="draft-controls">
            <label>
              Comparison name
              <input
                value={name}
                onChange={({ target }) => setName(target.value)}
              />
            </label>
            <Button
              type="button"
              onClick={() => void save()}
              disabled={
                !baseline || !candidate || !name.trim() || privateData.busy
              }
            >
              Save ownership comparison
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!baseline || !name.trim() || privateData.busy}
              onClick={() =>
                baseline &&
                void privateData.save(
                  {
                    op: "save-energy",
                    id: crypto.randomUUID(),
                    data: { name, profile: baseline.profile },
                  },
                  "Existing system energy profile saved.",
                )
              }
            >
              Save existing energy profile
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
