"use client";

import Link from "next/link";
import { useOwnerPerformance } from "@/features/performance/client";
import {
  estimateEnergy,
  ownershipCost,
} from "@/features/performance/model/energy";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import {
  buildBudget,
  purchaseBalance,
} from "@/features/owner/model/accounting";
import { evaluatePoint, pointsFor } from "@/features/owner/model/history";
import {
  alertKind,
  alertPreferences,
  hardwareName,
} from "@/features/owner/model/model";
import { trackingRequest, useTracking } from "./client";
import { displayMoney, Feedback, parseForm } from "./shared";

type Readiness = {
  authentication: boolean;
  database: boolean;
  migrated: boolean;
  catalog: string;
  catalogCount: number | null;
  canonicalImported: number;
  candidates: number;
  evidenceVersion: string;
  retailerConfigured: boolean;
  retailerEnabled: boolean;
  hourly: number | null;
  monthly: number | null;
  retention: string;
};

export function ReadinessPanel() {
  const [result, setResult] = useState<Readiness>();
  const [error, setError] = useState("");
  useEffect(() => {
    const request = new AbortController();
    trackingRequest<Readiness>("view=ready", undefined, request.signal)
      .then(setResult)
      .catch((failure: unknown) => {
        if (!request.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Readiness is unavailable.",
          );
      });
    return () => request.abort();
  }, []);
  return (
    <Card className="feature-card">
      <h2>System readiness</h2>
      {error ? (
        <p role="alert">{error}</p>
      ) : result ? (
        <dl className="detail-list">
          <div>
            <dt>Owner authentication</dt>
            <dd>
              {result.authentication ? "Configured and authorized" : "Pending"}
            </dd>
          </div>
          <div>
            <dt>Private database</dt>
            <dd>
              {result.database ? "Reachable" : "Unavailable"} ·{" "}
              {result.migrated
                ? "Tracking migration present"
                : "Tracking migration required"}
            </dd>
          </div>
          <div>
            <dt>Catalog backend</dt>
            <dd>
              {result.catalog} · {result.catalogCount ?? "Unknown"} visible
              records · {result.canonicalImported} imported canonical records
            </dd>
          </div>
          <div>
            <dt>Optimizer pool</dt>
            <dd>{result.candidates} candidates</dd>
          </div>
          <div>
            <dt>Compatibility evidence version</dt>
            <dd>{result.evidenceVersion}</dd>
          </div>
          <div>
            <dt>Retailer provider</dt>
            <dd>
              {result.retailerConfigured && result.retailerEnabled
                ? "Enabled"
                : "Off or unconfigured"}{" "}
              · {result.retention} adapter retention
            </dd>
          </div>
          <div>
            <dt>Remaining local allowance</dt>
            <dd>
              {result.hourly ?? "Unknown"} hourly ·{" "}
              {result.monthly ?? "Unknown"} monthly
            </dd>
          </div>
        </dl>
      ) : (
        <p role="status">Checking readiness…</p>
      )}
    </Card>
  );
}

export function OwnerDashboard() {
  const state = useTracking();
  const performance = useOwnerPerformance(true, false);
  const [at] = useState(Date.now);
  const current = state.value;
  if (!current)
    return (
      <div className="tracking-stack">
        <Feedback state={state} />
        <ReadinessPanel />
      </div>
    );
  const latest = current.builds.filter(
    ({ data }) => data.status !== "archived",
  );
  const active = latest.filter(({ data }) => data.status !== "completed");
  const budgets = active.map((build) => buildBudget(build, current));
  const spend = current.purchases.reduce(
    (sum, item) => sum + purchaseBalance(item, current.adjustments).actualCents,
    0,
  );
  const planned = budgets.reduce(
    (sum, budget) => sum + (budget.originalCeiling ?? 0),
    0,
  );
  const reached = current.watches.filter(
    ({ data }) =>
      !data.paused &&
      evaluatePoint(
        data,
        pointsFor(data, current.observations, []).find(
          (point) =>
            evaluatePoint(data, point, at) !== "Outside watch preferences",
        ),
        at,
      ) === "Meets target",
  ).length;
  const missing = active
    .slice(0, 5)
    .reduce(
      (total, { data }) =>
        total +
        compatibilityEngine
          .evaluate({ ...data.settings, draft: data.draft })
          .checks.filter(({ blocksCompletion }) => blocksCompletion).length,
      0,
    );
  return (
    <div className="tracking-stack">
      <Feedback state={state} />
      <Card className="feature-card">
        <h2>Project totals</h2>
        {!current.builds.length &&
          !current.inventory.length &&
          !current.watches.length && (
            <p>
              Your personal workspace is empty. Create a build or record a part
              to get started.
            </p>
          )}
        <dl className="detail-list">
          <div>
            <dt>Active builds</dt>
            <dd>{active.length}</dd>
          </div>
          <div>
            <dt>Active confirmed budgets</dt>
            <dd>{displayMoney(planned)}</dd>
          </div>
          <div>
            <dt>Actual spending across all purchases</dt>
            <dd>{displayMoney(spend)}</dd>
          </div>
          <div>
            <dt>Remaining active budgets</dt>
            <dd>
              {displayMoney(
                budgets.reduce(
                  (sum, budget) => sum + (budget.remainingCents ?? 0),
                  0,
                ),
              )}
            </dd>
          </div>
          <div>
            <dt>Inventory units</dt>
            <dd>
              {current.inventory.reduce(
                (sum, { data }) => sum + data.quantity,
                0,
              )}
            </dd>
          </div>
          <div>
            <dt>Active watches and targets reached</dt>
            <dd>
              {current.watches.filter(({ data }) => !data.paused).length} active
              · {reached} reached
            </dd>
          </div>
          <div>
            <dt>Pending purchases</dt>
            <dd>
              {
                current.purchases.filter(({ paymentStatus }) =>
                  ["planned", "ordered", "shipped"].includes(paymentStatus),
                ).length
              }
            </dd>
          </div>
          <div>
            <dt>Delivered units retained</dt>
            <dd>
              {current.purchases
                .filter(({ paymentStatus }) =>
                  ["delivered", "installed"].includes(paymentStatus),
                )
                .reduce(
                  (sum, row) =>
                    sum +
                    purchaseBalance(row, current.adjustments).remainingUnits,
                  0,
                )}
            </dd>
          </div>
          <div>
            <dt>Compatibility blockers in up to five recent active builds</dt>
            <dd>{missing}</dd>
          </div>
          <div>
            <dt>Unread alerts</dt>
            <dd>
              {
                current.events.filter(({ data }) => data.status === "unread")
                  .length
              }
            </dd>
          </div>
        </dl>
        <div className="draft-controls">
          <Button asChild>
            <Link href="/builds">My Builds</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/notifications">Notifications</Link>
          </Button>
        </div>
      </Card>
      <div className="feature-grid">
        <Card className="feature-card">
          <h2>Recently saved builds</h2>
          {latest.length ? (
            <ul>
              {latest.slice(0, 5).map(({ id, data, revision }) => (
                <li key={id}>
                  {data.name} · {data.status} · Revision {revision}
                </li>
              ))}
            </ul>
          ) : (
            <p>No saved builds.</p>
          )}
        </Card>
        <Card className="feature-card">
          <h2>Recent price observations</h2>
          {current.observations.length ? (
            <ul>
              {current.observations.slice(0, 5).map(({ id, data }) => (
                <li key={id}>
                  {data.component.name} · {displayMoney(data.itemCents)} ·{" "}
                  {data.observedAt.slice(0, 10)}
                </li>
              ))}
            </ul>
          ) : (
            <p>No owner-entered price observations.</p>
          )}
        </Card>
        <Card className="feature-card">
          <h2>Recent purchases</h2>
          {current.purchases.length ? (
            <ul>
              {current.purchases
                .slice(0, 5)
                .map(({ id, data, paymentStatus }) => (
                  <li key={id}>
                    {hardwareName(data.hardware)} · {paymentStatus}
                  </li>
                ))}
            </ul>
          ) : (
            <p>No purchases recorded.</p>
          )}
        </Card>
      </div>
      <Card className="feature-card">
        <h2>Existing systems and upgrade plans</h2>
        {performance.data ? (
          <>
            <p>
              {performance.data.systems.length} systems ·{" "}
              {performance.data.measurements.length} recorded benchmarks ·{" "}
              {performance.data.scenarios.length} saved ownership comparisons.
            </p>
            {!!performance.data.scenarios.length && (
              <ul>
                {performance.data.scenarios.slice(0, 3).map(({ id, data }) => {
                  const energy = estimateEnergy(data.candidatePower);
                  const totals = ownershipCost(data.candidate, energy);
                  return (
                    <li key={id}>
                      {data.name} · Annual electricity{" "}
                      {displayMoney(energy.annualCostCents?.high)} upper
                      estimate · Projected total{" "}
                      {displayMoney(totals.forward?.high)} upper estimate
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        ) : (
          <p>{performance.error || "Loading your performance records…"}</p>
        )}
        <div className="draft-controls">
          <Button asChild variant="outline">
            <Link href="/systems">My Systems</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/upgrade">Upgrade Advisor</Link>
          </Button>
        </div>
      </Card>
      <ReadinessPanel />
    </div>
  );
}

const label = {
  target: "Target price reached",
  available: "Eligible stock observed",
  "free-delivery": "Free delivery confirmed",
  refresh: "Price observation needs a refresh",
  budget: "Known build charges exceed budget",
  outstanding: "Purchase outstanding for seven days",
};
export function NotificationsWorkspace() {
  const state = useTracking();
  const [confirm, setConfirm] = useState(false);
  const current = state.value;
  return (
    <div className="tracking-stack">
      <Feedback state={state} />
      {current && (
        <>
          <Card className="feature-card">
            <h2>Alert preferences</h2>
            <p>
              Checks run when you select Check alerts. Notifications reflect
              recorded workspace evidence.
            </p>
            <form
              className="feature-form"
              onSubmit={(event) => {
                event.preventDefault();
                const alerts = parseForm(
                  alertPreferences,
                  new FormData(event.currentTarget).getAll("alert"),
                );
                void state.perform(
                  { op: "alert-preferences", alerts },
                  "Alert preferences saved.",
                );
              }}
            >
              {alertKind.options.map((kind) => (
                <label className="checkbox-label" key={kind}>
                  <input
                    name="alert"
                    type="checkbox"
                    value={kind}
                    defaultChecked={current.alerts.includes(kind)}
                  />{" "}
                  {label[kind]}
                </label>
              ))}
              <div className="draft-controls">
                <Button type="submit" disabled={state.busy}>
                  Save alert preferences
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={state.busy || !current.alerts.length}
                  onClick={() =>
                    void state.perform(
                      { op: "evaluate-alerts" },
                      "Recorded evidence checked for alerts.",
                    )
                  }
                >
                  Check alerts
                </Button>
              </div>
            </form>
          </Card>
          <Card className="feature-card">
            <h2>Notifications</h2>
            {!current.events.length && <p>No alerts to review.</p>}
            <ul className="optimizer-lines">
              {current.events.map(({ id, data, updatedAt }) => (
                <li key={id}>
                  <p>
                    {data.message} · {updatedAt.slice(0, 10)} · {data.status}
                  </p>
                  <div className="draft-controls">
                    {data.status === "unread" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={state.busy}
                        onClick={() =>
                          void state.perform(
                            { op: "alert-status", id, status: "acknowledged" },
                            "Alert acknowledged.",
                          )
                        }
                      >
                        Acknowledge
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={state.busy}
                      onClick={() =>
                        void state.perform(
                          { op: "alert-status", id, status: "dismissed" },
                          "Alert dismissed.",
                        )
                      }
                    >
                      Dismiss
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            {!!current.events.length &&
              (confirm ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={state.busy}
                  onClick={async () => {
                    if (
                      await state.perform(
                        { op: "clear-alerts", confirm: true },
                        "Notifications cleared.",
                      )
                    )
                      setConfirm(false);
                  }}
                >
                  Confirm clear alerts
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirm(true)}
                >
                  Clear alerts
                </Button>
              ))}
          </Card>
        </>
      )}
    </div>
  );
}
