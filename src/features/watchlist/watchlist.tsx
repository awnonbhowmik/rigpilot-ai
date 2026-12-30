"use client";

import { PartVisual } from "@/features/catalog/part-visual";
import { useState, type FormEvent } from "react";
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { defaultRetailerPreferences, retailers } from "@/config/retailers";
import {
  alreadyPurchased,
  compareLiveHistory,
  evaluateLiveOffer,
  evaluatePoint,
  pointsFor,
  priceSeriesKey,
  seriesStats,
} from "@/features/owner/model/history";
import {
  observationData,
  watchData,
  type SavedWatch,
} from "@/features/owner/model/model";
import {
  restrictPurchasing,
  searchAllowance,
} from "@/features/optimizer/model/pricing-plan";
import {
  ownerRequest,
  type OwnerSettings,
  type SearchResponse,
} from "@/features/shopping/client";
import type { Component } from "@/types/domain";
import { useTracking, type Tracking } from "../owner/client";
import {
  choices,
  currency,
  displayMoney,
  dollars,
  Feedback,
  optional,
  parseForm,
  PartSelect,
  useParts,
  value,
} from "../owner/shared";
import { usePrivateBuild } from "../owner/session";
import { availableUnits, buildBudget } from "@/features/owner/model/accounting";
import { componentOf } from "@/features/owner/model/model";

export function WatchlistWorkspace({ initial }: { initial?: Component }) {
  const state = useTracking();
  const { build } = usePrivateBuild();
  const [open, setOpen] = useState(Boolean(initial));
  const [editing, setEditing] = useState<SavedWatch>();
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const current = state.value;
  const seed = editing?.data;
  const policy = seed?.policy ?? defaultRetailerPreferences;
  const { parts, error: catalogError } = useParts(
    initial,
    current?.watches.map(({ data }) => data.component) ?? [],
  );
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    try {
      const data = parseForm(watchData, {
        ...seed,
        component:
          parts.find(({ id }) => id === value(form, "part")) ?? seed?.component,
        buildIds: form.getAll("build").map(String),
        targetCents: currency(form, "target") ?? undefined,
        maxDeliveredCents: currency(form, "max") ?? undefined,
        urgency: value(form, "urgency"),
        notes: value(form, "notes"),
        paused: seed?.paused ?? false,
        policy: {
          ...policy,
          allowedRetailers: form.getAll("retailer"),
          excludedRetailers: [
            ...new Set([...form.getAll("excluded"), "micro-center"]),
          ],
          conditions: form.getAll("condition"),
          requireFreeHomeDelivery: form.has("free"),
          deliveryZip: optional(form, "zip"),
          allowMarketplace: form.has("marketplace"),
        },
      });
      if (
        await state.perform(
          {
            op: "save-watch",
            id: editing?.id ?? crypto.randomUUID(),
            expected: editing?.updatedAt,
            data,
          },
          "Watchlist saved.",
        )
      ) {
        setEditing(undefined);
        setOpen(false);
      }
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not save the watch.",
      );
    }
  }
  return (
    <div className="tracking-stack">
      <Feedback state={state} local={error || catalogError} />
      {current && (
        <>
          <div>
            <Button
              type="button"
              onClick={() => {
                setEditing(undefined);
                setOpen(true);
              }}
            >
              Add watched component
            </Button>
          </div>
          {open && (
            <Card className="feature-card">
              <h2>{seed ? "Edit watch" : "Watch a component"}</h2>
              <form
                key={editing?.id ?? "new"}
                className="feature-form"
                onSubmit={(event) => void save(event)}
              >
                <PartSelect
                  parts={parts}
                  initial={seed?.component ?? initial}
                />
                <div className="compatibility-inputs">
                  <label>
                    Target item price USD
                    <input
                      name="target"
                      inputMode="decimal"
                      defaultValue={dollars(seed?.targetCents)}
                    />
                  </label>
                  <label>
                    Maximum delivered cost USD
                    <input
                      name="max"
                      inputMode="decimal"
                      defaultValue={dollars(seed?.maxDeliveredCents)}
                    />
                  </label>
                  <label>
                    Purchase urgency
                    <select
                      name="urgency"
                      defaultValue={seed?.urgency ?? "flexible"}
                    >
                      {choices(["flexible", "soon", "needed"])}
                    </select>
                  </label>
                  <label>
                    Delivery ZIP
                    <input
                      name="zip"
                      inputMode="numeric"
                      pattern="[0-9]{5}"
                      defaultValue={policy.deliveryZip}
                    />
                  </label>
                </div>
                <fieldset>
                  <legend>Approved retailers</legend>
                  {retailers.map(({ id, name }) => (
                    <label className="checkbox-label" key={id}>
                      <input
                        type="checkbox"
                        name="retailer"
                        value={id}
                        defaultChecked={policy.allowedRetailers.includes(id)}
                      />{" "}
                      {name}
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>Excluded retailers</legend>
                  <p>Micro Center is excluded.</p>
                  {retailers.map(({ id, name }) => (
                    <label className="checkbox-label" key={id}>
                      <input
                        type="checkbox"
                        name="excluded"
                        value={id}
                        defaultChecked={policy.excludedRetailers.includes(id)}
                      />{" "}
                      {name}
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>Allowed condition</legend>
                  {(["new", "used", "refurbished", "unknown"] as const).map(
                    (item) => (
                      <label className="checkbox-label" key={item}>
                        <input
                          type="checkbox"
                          name="condition"
                          value={item}
                          defaultChecked={policy.conditions.includes(item)}
                        />{" "}
                        {item}
                      </label>
                    ),
                  )}
                </fieldset>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    name="free"
                    defaultChecked={policy.requireFreeHomeDelivery}
                  />{" "}
                  Require verified free home delivery
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    name="marketplace"
                    defaultChecked={policy.allowMarketplace}
                  />{" "}
                  Allow marketplace sellers
                </label>
                <fieldset>
                  <legend>Associated builds</legend>
                  {current.builds.map(({ id, data }) => (
                    <label key={id} className="checkbox-label">
                      <input
                        type="checkbox"
                        name="build"
                        value={id}
                        defaultChecked={
                          seed?.buildIds.includes(id) ?? id === build?.id
                        }
                      />{" "}
                      {data.name}
                    </label>
                  ))}
                </fieldset>
                <label>
                  Notes
                  <textarea
                    name="notes"
                    maxLength={1600}
                    defaultValue={seed?.notes}
                  />
                </label>
                <div className="draft-controls">
                  <Button type="submit" disabled={state.busy}>
                    Save watch
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </Card>
          )}
          <label>
            Find watched hardware
            <input
              value={query}
              onChange={({ target }) => setQuery(target.value)}
            />
          </label>
          {!current.watches.length && (
            <Card className="feature-card">
              <h2>No watched components</h2>
              <p>Choose a part and set a target purchase price.</p>
            </Card>
          )}
          {current.watches
            .filter(({ data }) =>
              data.component.name.toLowerCase().includes(query.toLowerCase()),
            )
            .map((watch) => (
              <WatchCard
                state={state}
                watch={watch}
                key={watch.id}
                edit={() => {
                  setEditing(watch);
                  setOpen(true);
                }}
              />
            ))}
        </>
      )}
    </div>
  );
}

function WatchCard({
  state,
  watch,
  edit,
}: {
  state: Tracking;
  watch: SavedWatch;
  edit: () => void;
}) {
  const { data, id } = watch;
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [period, setPeriod] = useState(90);
  const [series, setSeries] = useState("");
  const [at, setAt] = useState(Date.now);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<SearchResponse>();
  const current = state.value;
  if (!current) return null;
  const points = pointsFor(data, current.observations, current.purchases);
  const manual = points.find(({ source }) => source === "owner");
  const bought = alreadyPurchased(data, current.purchases, current.adjustments);
  const eligible = points.find(
    (point) =>
      point.source === "owner" &&
      evaluatePoint(data, point, at) !== "Outside watch preferences",
  );
  const outcome = bought
    ? "Already purchased"
    : evaluatePoint(data, eligible, at);
  const options = [
    ...new Map(points.map((point) => [priceSeriesKey(point), point])).entries(),
  ];
  const key = options.some(([key]) => key === series)
    ? series
    : (options[0]?.[0] ?? "");
  const stats = seriesStats(points, at, period, key);
  const recentPurchase = points.find(({ source }) => source === "purchase");
  const related = current.builds.filter(({ id }) => data.buildIds.includes(id));
  const owned = current.inventory
    .filter(
      ({ data: item }) => componentOf(item.hardware)?.id === data.component.id,
    )
    .reduce(
      (sum, item) =>
        sum +
        Math.max(
          availableUnits(item, current.allocations),
          ...related.map(({ id }) =>
            availableUnits(item, current.allocations, id),
          ),
        ),
      0,
    );
  const first = stats.series.at(-1)?.observedAt.slice(0, 10);
  const last = stats.series[0]?.observedAt.slice(0, 10);

  async function observe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const fields = new FormData(event.currentTarget);
    try {
      const dataToSave = parseForm(observationData, {
        component: data.component,
        retailerId: value(fields, "retailer"),
        seller: optional(fields, "seller"),
        observedAt: optional(fields, "date")
          ? new Date(value(fields, "date")).toISOString()
          : new Date().toISOString(),
        condition: value(fields, "condition"),
        currency: "USD",
        itemCents: currency(fields, "price"),
        shipping: value(fields, "shippingStatus"),
        shippingCents: currency(fields, "shipping", null),
        deliveryZip: optional(fields, "zip"),
        availability: value(fields, "stock"),
        marketplace: fields.has("marketplace"),
        source: "owner",
        verification: fields.has("verified")
          ? "owner-checked"
          : "owner-recorded",
        url: optional(fields, "url"),
      });
      if (
        await state.perform(
          { op: "observe", id: crypto.randomUUID(), data: dataToSave },
          "Checked observation saved.",
        )
      )
        setAt(new Date().getTime());
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not save the observation.",
      );
    }
  }
  async function refresh() {
    if (!approved || busy || data.paused) return;
    setBusy(true);
    setApproved(false);
    setError("");
    try {
      const settings = await ownerRequest<OwnerSettings>("settings");
      const when = new Date().getTime();
      if (searchAllowance(settings, when) < 1)
        throw new Error(
          "Owner pricing is off, in cooldown, or has fewer than two remaining requests.",
        );
      const preferences = restrictPurchasing(
        {
          ...data.policy,
          excludedRetailers: [
            ...new Set([...data.policy.excludedRetailers, "micro-center"]),
          ],
        },
        settings.preferences,
      );
      if (!preferences)
        throw new Error(
          "The watch and owner retailer or ZIP settings do not overlap.",
        );
      setLive(
        await ownerRequest<SearchResponse>("search", {
          componentId: data.component.id,
          includeShippingReview: true,
          preferences,
        }),
      );
      setAt(when);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Price refresh unavailable.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="feature-card">
      <div className="hardware-inline">
        <PartVisual kind={data.component.kind} part={data.component} compact />
        <h2>{data.component.name}</h2>
      </div>
      <p>
        {outcome} · {data.urgency}
        {data.paused && " · Paused"}
      </p>
      <dl className="detail-list">
        <div>
          <dt>Target item price</dt>
          <dd>{displayMoney(data.targetCents)}</dd>
        </div>
        <div>
          <dt>Delivered-cost limit</dt>
          <dd>{displayMoney(data.maxDeliveredCents)}</dd>
        </div>
        <div>
          <dt>Latest owner price</dt>
          <dd>
            {displayMoney(manual?.itemCents)}{" "}
            {manual &&
              `· ${manual.observedAt.slice(0, 10)} · ${manual.shipping} · ${manual.availability}`}
          </dd>
        </div>
        <div>
          <dt>Latest recorded purchase price per unit</dt>
          <dd>{displayMoney(recentPurchase?.itemCents)}</dd>
        </div>
        <div>
          <dt>Available owned units</dt>
          <dd>{owned}</dd>
        </div>
        <div>
          <dt>Difference from target</dt>
          <dd>
            {eligible && data.targetCents !== undefined
              ? displayMoney(eligible.itemCents - data.targetCents)
              : "Unknown"}
          </dd>
        </div>
        <div>
          <dt>Builds</dt>
          <dd>
            {current.builds
              .filter(({ id }) => data.buildIds.includes(id))
              .map(({ data }) => data.name)
              .join(", ") || "General wishlist"}
          </dd>
        </div>
      </dl>
      {!!related.length && (
        <ul className="optimizer-lines">
          {related.map((build) => {
            const budget = buildBudget(build, current);
            const exceeds =
              eligible?.shippingCents != null &&
              budget.remainingCents !== null &&
              (eligible.itemCents + eligible.shippingCents >
                budget.remainingCents ||
                (budget.exclusive &&
                  eligible.itemCents + eligible.shippingCents ===
                    budget.remainingCents));
            return (
              <li key={build.id}>
                {build.data.name} · {budget.completePercent}% ready ·{" "}
                {displayMoney(budget.remainingCents)} remaining
                {exceeds &&
                  " · The observed delivered amount exceeds the remaining budget"}
              </li>
            );
          })}
        </ul>
      )}
      {manual?.url && (
        <a
          href={manual.url}
          target="_blank"
          rel="noreferrer"
          className="section-link"
        >
          Open observed listing
        </a>
      )}
      {data.notes && <p>{data.notes}</p>}
      <div className="draft-controls">
        <Button type="button" variant="outline" onClick={edit}>
          Edit watch
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={state.busy}
          onClick={() =>
            void state.perform(
              {
                op: "save-watch",
                id,
                expected: watch.updatedAt,
                data: { ...data, paused: !data.paused },
              },
              data.paused ? "Watch resumed." : "Watch paused.",
            )
          }
        >
          {data.paused ? "Resume watch" : "Pause watch"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setConfirm(!confirm)}
        >
          Remove watch
        </Button>
      </div>
      {confirm && (
        <div>
          <p>Remove this watch? Price observations remain in your history.</p>
          <Button
            type="button"
            disabled={state.busy}
            onClick={() =>
              void state.perform(
                {
                  op: "delete-watch",
                  id,
                  expected: watch.updatedAt,
                  confirm: true,
                },
                "Watch removed.",
              )
            }
          >
            Confirm removal
          </Button>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <details>
        <summary>Enter a price observation</summary>
        <form
          className="feature-form"
          onSubmit={(event) => void observe(event)}
        >
          <div className="compatibility-inputs">
            <label>
              Retailer
              <select name="retailer">
                {retailers.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Seller
              <input name="seller" maxLength={160} />
            </label>
            <label>
              Observed at
              <input type="datetime-local" name="date" />
            </label>
            <label>
              Condition
              <select name="condition">
                {choices(["new", "used", "refurbished", "unknown"])}
              </select>
            </label>
            <label>
              Observed unit price USD
              <input name="price" inputMode="decimal" required />
            </label>
            <label>
              Shipping status
              <select name="shippingStatus">
                {choices(["unknown", "paid", "confirmed-free", "pickup-only"])}
              </select>
            </label>
            <label>
              Shipping charge USD
              <input name="shipping" inputMode="decimal" />
            </label>
            <label>
              Delivery ZIP
              <input
                name="zip"
                inputMode="numeric"
                defaultValue={data.policy.deliveryZip}
              />
            </label>
            <label>
              Availability
              <select name="stock">
                {choices(["unknown", "in-stock", "out-of-stock"])}
              </select>
            </label>
            <label>
              Product URL
              <input name="url" type="url" />
            </label>
          </div>
          <label className="checkbox-label">
            <input type="checkbox" name="verified" /> I checked the exact model,
            seller, and delivery details
          </label>
          <label className="checkbox-label">
            <input type="checkbox" name="marketplace" /> Marketplace seller
          </label>
          <div>
            <Button type="submit" variant="outline" disabled={state.busy}>
              Save observation
            </Button>
          </div>
        </form>
      </details>
      <details>
        <summary>Price history</summary>
        {!options.length ? (
          <p>No recorded observations for this variant.</p>
        ) : (
          <>
            <div className="compatibility-inputs">
              <label>
                Time range
                <select
                  value={period}
                  onChange={({ target }) => setPeriod(Number(target.value))}
                >
                  <option value={30}>30 days</option>
                  <option value={90}>90 days</option>
                  <option value={0}>Full recorded history</option>
                </select>
              </label>
              <label>
                Retailer, seller and condition
                <select
                  value={key}
                  onChange={({ target }) => setSeries(target.value)}
                >
                  {options.map(([key, point]) => (
                    <option key={key} value={key}>
                      {point.retailerId} · {point.seller ?? "Seller unrecorded"}{" "}
                      · {point.condition}
                      {point.marketplace === true ? " · Marketplace" : ""}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p>
              {stats.count} observations
              {first && last && ` · ${first} to ${last}`}. Item prices exclude
              shipping.
            </p>
            <p>
              Lowest recorded {displayMoney(stats.lowest)} · Highest{" "}
              {displayMoney(stats.highest)} · Median{" "}
              {displayMoney(stats.median)} · Latest {displayMoney(stats.latest)}
            </p>
            {stats.count >= 3 &&
              eligible &&
              priceSeriesKey(eligible) === key && (
                <p>
                  {eligible.itemCents === stats.lowest
                    ? "Matches the lowest recorded price in this view."
                    : stats.median !== undefined &&
                        eligible.itemCents < stats.median
                      ? "Below the recorded median for this view."
                      : "At or above the recorded median."}
                </p>
              )}
            {stats.count > 0 && stats.count < 3 && (
              <p>Limited history for this retailer, seller, and condition.</p>
            )}
            {stats.count >= 2 && (
              <div
                className="tracking-chart"
                aria-label="Observed item prices over time"
              >
                <ResponsiveContainer width="100%" height={245}>
                  <ScatterChart
                    margin={{ top: 12, right: 24, bottom: 12, left: 20 }}
                  >
                    <CartesianGrid stroke="var(--border)" />
                    <XAxis
                      type="number"
                      dataKey="timestamp"
                      domain={["dataMin", "dataMax"]}
                      tickFormatter={(time) =>
                        new Date(time).toISOString().slice(5, 10)
                      }
                    />
                    <YAxis
                      type="number"
                      dataKey="amount"
                      tickFormatter={(cents) => displayMoney(Number(cents))}
                      width={78}
                    />
                    <Tooltip
                      formatter={(current, name) =>
                        name === "amount"
                          ? displayMoney(Number(current))
                          : new Date(Number(current)).toISOString().slice(0, 10)
                      }
                    />
                    {data.targetCents !== undefined && (
                      <ReferenceLine y={data.targetCents} stroke="#48F78A" />
                    )}
                    <Scatter
                      name="Owner observations"
                      data={stats.series
                        .filter(({ source }) => source === "owner")
                        .map(({ itemCents, observedAt }) => ({
                          amount: itemCents,
                          timestamp: Date.parse(observedAt),
                        }))}
                      fill="#149DDD"
                    />
                    <Scatter
                      name="Actual purchases"
                      data={stats.series
                        .filter(({ source }) => source === "purchase")
                        .map(({ itemCents, observedAt }) => ({
                          amount: itemCents,
                          timestamp: Date.parse(observedAt),
                        }))}
                      fill="#48F78A"
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            )}
            <ul className="optimizer-lines">
              {stats.series.slice(0, 30).map((point) => (
                <li key={point.id}>
                  {point.observedAt.slice(0, 10)} ·{" "}
                  {displayMoney(point.itemCents)} ·{" "}
                  {point.source === "purchase"
                    ? "Actual purchase"
                    : "Owner observation"}
                </li>
              ))}
            </ul>
            {stats.series.length > 30 && (
              <p>
                Showing the latest 30 points in text. All points are included in
                the chart.
              </p>
            )}
          </>
        )}
      </details>
      <details>
        <summary>Check current retailer offers</summary>
        <p>
          A deliberate refresh can use up to two provider requests. This price
          history uses your observations and receipts.
        </p>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={approved}
            onChange={({ target }) => setApproved(target.checked)}
            disabled={busy || data.paused}
          />{" "}
          Authorize this component lookup
        </label>
        <Button
          type="button"
          variant="outline"
          disabled={!approved || busy || data.paused}
          onClick={() => void refresh()}
        >
          {busy ? "Checking retailers…" : "Refresh prices"}
        </Button>
        {live && (
          <ul className="optimizer-lines">
            {[...live.offers, ...live.review].slice(0, 12).map(({ offer }) => (
              <li key={offer.id}>
                {offer.title} · {displayMoney(offer.priceCents)} ·{" "}
                {evaluateLiveOffer(data, offer, at)}
                {compareLiveHistory(data, offer, points, at) &&
                  ` · ${compareLiveHistory(data, offer, points, at)}`}
                {offer.url && (
                  <>
                    {" "}
                    ·{" "}
                    <a href={offer.url} target="_blank" rel="noreferrer">
                      Retailer listing
                    </a>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        {live && !live.offers.length && !live.review.length && (
          <p>No offers matched the lookup rules.</p>
        )}
      </details>
    </Card>
  );
}
