"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useManualDraft } from "@/components/builder/draft-store";
import { useCompatibilitySettings } from "@/components/builder/compatibility-store";
import { useCompatibilityReport } from "@/components/builder/manual-compatibility";
import { PartVisual } from "@/components/catalog/part-visual";
import {
  PartPrice,
  useOwnerPricing,
} from "@/components/retailers/manual-pricing";
import {
  PurchaseComparison,
  PurchasePlanner,
} from "@/components/retailers/purchase-planner";
import { retailerName } from "@/components/retailers/offer-table";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { categoryLabels } from "@/lib/catalog/categories";
import { buildOrder } from "@/lib/catalog/draft";
import { accessoryLabels } from "@/lib/hardware/accessories";
import { buildAcquisition } from "@/lib/tracking/acquisition";
import { availableUnits } from "@/lib/tracking/accounting";
import { pointsFor, variantKey } from "@/lib/tracking/history";
import { componentOf, watchData, type SavedWatch } from "@/lib/tracking/model";
import {
  buyingAdvice,
  purchaseGroups,
  shoppingCosts,
} from "@/lib/tracking/shopping";
import { orderTotals } from "@/lib/retailers/purchase-plans";
import { safeWebUrl } from "@/lib/retailers/urls";
import { formatCents } from "@/lib/validation/money";
import type { RetailerResult } from "@/schemas/retailer";
import type { Component, UserPreferences } from "@/types/domain";
import { useTracking, type Tracking } from "./client";
import { usePrivateBuild } from "./session";
import { ShoppingAlternatives } from "./shopping-alternatives";
import { currency, dollars, Feedback, parseForm, value } from "./shared";

const money = (cents: number | null | undefined) =>
  cents == null ? "Unknown" : formatCents(cents);

export function ShoppingWorkspace({ owner }: { owner: boolean }) {
  const draft = useManualDraft();
  const settings = useCompatibilitySettings();
  const { build } = usePrivateBuild();
  const pricing = useOwnerPricing(owner);
  const tracking = useTracking(owner);
  const report = useCompatibilityReport(draft);
  const [viewedAt, setViewedAt] = useState(Date.now);
  const [selection, setSelection] = useState(0);
  const budget = settings.requirements?.budgetCents;
  const policy = settings.requirements?.planning;
  const flexibility = policy?.budgetFlexibilityCents ?? 0;
  const refresh = () => setViewedAt(Date.now());
  const prefs = settings.requirements?.preferences ?? pricing.prefs;
  const acquisition = buildAcquisition(
    draft,
    settings.options,
    build?.id,
    tracking.value,
  );
  const inventoryParts =
    tracking.value?.inventory.flatMap((item) => {
      const part = componentOf(item.data.hardware);
      const count = availableUnits(
        item,
        tracking.value?.allocations ?? [],
        build?.id,
      );
      return part && count > 0 ? [{ part, count }] : [];
    }) ?? [];
  const owned = new Map<string, number>();
  for (const { part, count } of inventoryParts)
    owned.set(part.id, (owned.get(part.id) ?? 0) + count);
  const { rows, spentCents } = acquisition;
  const covered = rows.reduce(
    (sum, row) => sum + Math.min(row.quantity, row.owned),
    0,
  );
  const purchased = rows.reduce((sum, row) => sum + row.purchased, 0);
  const outstanding = rows.reduce((sum, row) => sum + row.remaining, 0);
  const remainingBudget =
    budget === undefined || (build && !tracking.value)
      ? null
      : budget + flexibility - spentCents;
  const costs = shoppingCosts(
    draft,
    settings,
    acquisition,
    pricing.offers,
    prefs,
    viewedAt,
  );
  const selectedPlan = costs.choices[selection] ?? costs.choices[0];
  const totals = orderTotals(selectedPlan);
  const groups = purchaseGroups(selectedPlan);
  const unpriced = selectedPlan.lines.reduce(
    (sum, row) => sum + (row.itemCents === null ? row.purchase : 0),
    0,
  );
  const missingFit = report.checks.filter(
    ({ blocksCompletion, mandatory }) => blocksCompletion && mandatory,
  );
  const pricingWithClock = {
    ...pricing,
    async save(fields: Record<string, unknown>) {
      await pricing.save(fields);
      refresh();
    },
  };
  return (
    <div className="tracking-stack shopping-workspace">
      {owner && <Feedback state={tracking} local={pricing.error} />}
      <Card className="feature-card shopping-progress">
        <div className="draft-card-title">
          <h2>{build?.data.name ?? "Current draft"}</h2>
          <div className="draft-controls">
            <Button size="sm" asChild variant="outline">
              <Link href="/deals">Find deals</Link>
            </Button>
            {owner && (
              <Button size="sm" asChild variant="outline">
                <Link href="/builds">My Builds</Link>
              </Button>
            )}
            {settings.requirements && (
              <Button size="sm" asChild variant="outline">
                <Link href="/optimizer">
                  {build ? "Optimize outstanding parts" : "Open optimizer"}
                </Link>
              </Button>
            )}
          </div>
        </div>
        {build && !tracking.value && (
          <p role="status">Loading saved purchases and allocations…</p>
        )}
        {!build && (
          <p className="muted">
            {owner
              ? "Save this build to attach purchases and allocated inventory."
              : "Planning is available in this browser. Owner sign-in enables checked prices and purchase tracking."}
          </p>
        )}
        <dl className="detail-list">
          <div>
            <dt>Confirmed budget</dt>
            <dd>
              {money(budget)}
              {policy?.budgetCeilingExclusive ? " exclusive" : ""}
            </dd>
          </div>
          <div>
            <dt>Authorized flexibility</dt>
            <dd>{budget === undefined ? "Unset" : money(flexibility)}</dd>
          </div>
          <div>
            <dt>Actual spending</dt>
            <dd>
              {build && tracking.value ? money(spentCents) : "No ledger loaded"}
            </dd>
          </div>
          <div>
            <dt>Remaining allowance</dt>
            <dd>{money(remainingBudget)}</dd>
          </div>
          <div>
            <dt>Owned / purchased / outstanding</dt>
            <dd>
              {covered} / {purchased} / {outstanding} units
            </dd>
          </div>
          <div>
            <dt>Unpriced required units</dt>
            <dd>{unpriced}</dd>
          </div>
          <div>
            <dt>Known future charges</dt>
            <dd>
              {money(
                selectedPlan.lines.reduce(
                  (sum, row) =>
                    sum +
                    (row.itemCents ?? 0) +
                    (row.shippingCents ?? 0) +
                    (row.taxCents ?? 0),
                  0,
                ),
              )}
            </dd>
          </div>
          <div>
            <dt>Future shipping / tax</dt>
            <dd>
              {money(totals.shipping)} / {money(totals.tax)}
            </dd>
          </div>
          <div>
            <dt>Projected total for selected items</dt>
            <dd>
              {rows.length &&
              totals.total !== null &&
              (!build || tracking.value)
                ? money(totals.total + spentCents)
                : "Unresolved"}
            </dd>
          </div>
          <div>
            <dt>Mandatory checks unresolved</dt>
            <dd>
              <Link href="/builder/manual#build-findings">
                {missingFit.length}
              </Link>
            </dd>
          </div>
        </dl>
      </Card>

      <section className="shopping-items" aria-labelledby="shopping-items">
        <h2 id="shopping-items">Acquisition list</h2>
        {!rows.length && (
          <p className="muted">
            Choose hardware in Manual Builder to start a shopping plan.
          </p>
        )}
        {[...buildOrder, ...Object.keys(accessoryLabels)].map((kind) => {
          const list = rows.filter(({ part }) => part.kind === kind);
          const label =
            categoryLabels[kind as keyof typeof categoryLabels] ??
            accessoryLabels[kind as keyof typeof accessoryLabels];
          if (!list.length) {
            return buildOrder.some((category) => category === kind) ? (
              <div className="shopping-row shopping-empty" key={kind}>
                <strong>{label}</strong>
                <span>Not selected</span>
                <Link href={`/builder/manual#build-${kind}`}>
                  Choose component
                </Link>
              </div>
            ) : null;
          }
          return list.map((row) => {
            const { part } = row;
            const component = "source" in part ? part : undefined;
            const watch =
              component &&
              tracking.value?.watches.find(
                ({ data }) =>
                  variantKey(data.component) === variantKey(component),
              );
            const quote = pricing.offers.find(
              ({ componentId }) => componentId === part.id,
            );
            const link = safeWebUrl(quote?.url);
            const fit = missingFit.filter(({ affected }) =>
              affected.includes(part.id),
            );
            const status = buyingAdvice(
              row,
              quote,
              watch?.data,
              prefs,
              viewedAt,
              fit.length > 0 ||
                missingFit.some(({ affected }) => !affected.length),
              remainingBudget,
              Boolean(policy?.budgetCeilingExclusive),
            );
            const latest =
              component &&
              component.source.mode !== "demonstration" &&
              tracking.value
                ? pointsFor(
                    watch?.data ??
                      watchData.parse({ component, policy: prefs }),
                    tracking.value.observations,
                    tracking.value.purchases,
                  )[0]
                : undefined;
            return (
              <article
                className="shopping-row"
                key={part.id}
                aria-label={part.name}
              >
                <div className="shopping-part">
                  {component && (
                    <PartVisual
                      kind={component.kind}
                      part={component}
                      compact
                    />
                  )}
                  <div>
                    <small>
                      {label}
                      {row.locked || row.assigned ? " · Protected" : ""}
                    </small>
                    <h3>
                      <Link
                        href={
                          component
                            ? `/catalog/${part.id}`
                            : "/catalog/accessories"
                        }
                      >
                        {part.name}
                      </Link>
                    </h3>
                    <strong>{status.acquisition}</strong>
                  </div>
                </div>
                <dl className="detail-list shopping-facts">
                  <div>
                    <dt>Required / owned / purchased / remaining</dt>
                    <dd>
                      {row.quantity} / {row.owned} / {row.purchased} /{" "}
                      {row.remaining}
                    </dd>
                  </div>
                  {row.returned + row.cancelled > 0 && (
                    <div>
                      <dt>Returned / cancelled</dt>
                      <dd>
                        {row.returned} / {row.cancelled}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>Retailer / seller</dt>
                    <dd>
                      {quote ? retailerName(quote.retailerId) : "None selected"}
                      {quote && ` · ${quote.seller ?? "Seller unknown"}`}
                    </dd>
                  </div>
                  <div>
                    <dt>Checked unit price</dt>
                    <dd>
                      {money(quote?.priceCents)}
                      {quote && (
                        <small>
                          {" "}
                          · {quote.source.retrievedAt.slice(0, 10)}
                          {status.review?.status === "expired"
                            ? " · Refresh needed"
                            : ""}
                        </small>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Delivery / availability</dt>
                    <dd>
                      {status.review?.shipping == null
                        ? "Shipping unconfirmed"
                        : money(status.review.shipping)}{" "}
                      · {quote?.availability ?? "Unknown"}
                    </dd>
                  </div>
                  {watch && (
                    <div>
                      <dt>Target / maximum item / maximum delivered</dt>
                      <dd>
                        {money(watch.data.targetCents)} /{" "}
                        {money(watch.data.maxItemCents)} /{" "}
                        {money(watch.data.maxDeliveredCents)}
                        {watch.data.purchaseBy && (
                          <small> · By {watch.data.purchaseBy}</small>
                        )}
                      </dd>
                    </div>
                  )}
                  {latest && (
                    <div>
                      <dt>Latest saved observation</dt>
                      <dd>
                        {money(latest.itemCents)} ·{" "}
                        {latest.observedAt.slice(0, 10)}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>Compatibility</dt>
                    <dd>
                      {fit.length
                        ? `${fit.length} mandatory findings`
                        : "See build findings"}
                    </dd>
                  </div>
                </dl>
                <p className="muted">{status.advice}</p>
                <div className="draft-controls">
                  {link && (
                    <a href={link.href} target="_blank" rel="noreferrer">
                      Retailer product page
                    </a>
                  )}
                  {owner && (
                    <Link href={`/purchases?part=${part.id}`}>
                      {row.purchased ? "Manage purchases" : "Record purchase"}
                    </Link>
                  )}
                  {owner && build && row.purchased === 0 && (
                    <Link href={`/inventory?part=${part.id}`}>
                      Reuse inventory
                    </Link>
                  )}
                </div>
                {component &&
                  !row.purchased &&
                  !row.locked &&
                  !row.assigned && (
                    <ShoppingAlternatives
                      part={component}
                      context={{ ...settings, draft }}
                      offers={pricing.offers}
                      prefs={prefs}
                      owned={owned}
                      inventoryParts={inventoryParts.map(({ part }) => part)}
                      now={viewedAt}
                    />
                  )}
                {owner && row.remaining > 0 && (
                  <details>
                    <summary>Checked price and purchase target</summary>
                    <PartPrice
                      part={part}
                      pricing={pricingWithClock}
                      accessory={!component}
                    />
                    {component &&
                      component.source.mode !== "demonstration" &&
                      tracking.value && (
                        <ShoppingTarget
                          key={watch?.updatedAt ?? part.id}
                          component={component}
                          watch={watch || undefined}
                          tracking={tracking}
                          prefs={prefs}
                          buildId={build?.id}
                          quote={quote}
                          shipping={status.review?.shipping}
                        />
                      )}
                  </details>
                )}
              </article>
            );
          });
        })}
      </section>

      {rows.length > 0 && (
        <>
          <Card className="feature-card">
            <h2>Purchase strategies</h2>
            <p className="muted">
              All strategies reuse recorded stock. Price watches track owner
              targets without predicting future prices.
            </p>
            <PurchaseComparison
              plans={costs.choices}
              rejected={costs.rejected}
              budget={budget === undefined ? undefined : budget + flexibility}
              spent={spentCents}
              strict={policy?.budgetCeilingExclusive}
            />
          </Card>
          <Card className="feature-card">
            <h2>Retailer and seller groups</h2>
            <label>
              Show order grouping for{" "}
              <select
                value={selection < costs.choices.length ? selection : 0}
                onChange={(event) => setSelection(Number(event.target.value))}
              >
                {costs.choices.map((plan, index) => (
                  <option value={index} key={index}>
                    {index === 0
                      ? "Individual checkout"
                      : plan.orders.length
                        ? plan.orders.map(({ label }) => label).join(" + ")
                        : "Lowest available item quotes"}
                  </option>
                ))}
              </select>
            </label>
            <p className="muted">
              Grouped individual quotes retain independent shipping and checkout
              charges.
            </p>
            {!groups.length && !selectedPlan.orders.length && (
              <p>No selected offers with enough evidence to group.</p>
            )}
            <ul className="record-list">
              {groups.map((group) => (
                <li key={group.key}>
                  <strong>
                    {retailerName(group.retailerId)} ·{" "}
                    {group.seller ?? "Seller unknown"}
                  </strong>
                  <p>
                    {group.lines
                      .map(
                        (line) =>
                          `${line.purchase} × ${rows.find(({ part }) => part.id === line.componentId)?.part.name ?? line.componentId}`,
                      )
                      .join(" · ")}
                  </p>
                  <small>
                    Items {money(group.items)} · Shipping{" "}
                    {money(group.shipping)} · Tax {money(group.tax)} · Delivered
                    before tax {money(group.delivered)} · Total{" "}
                    {money(group.total)}
                  </small>
                </li>
              ))}
              {selectedPlan.orders.map((order) => {
                const terms = settings.options.purchasePlans?.find(
                  ({ id }) => id === order.id,
                );
                return (
                  <li key={order.id}>
                    <strong>
                      {order.label} · {retailerName(order.retailerId)} ·{" "}
                      {order.seller}
                    </strong>
                    <p>
                      {order.items
                        .map(
                          (item) =>
                            `${item.quantity} × ${rows.find(({ part }) => part.id === item.componentId)?.part.name ?? item.componentId}`,
                        )
                        .join(" · ")}
                    </p>
                    <small>
                      Items {money(order.itemCents)} · Shipping{" "}
                      {money(order.shippingCents)} · Tax {money(order.taxCents)}{" "}
                      · Delivered before tax{" "}
                      {money(
                        order.shippingCents === null
                          ? null
                          : order.itemCents + order.shippingCents,
                      )}
                    </small>
                    <p>
                      {order.note}
                      {order.discountCents > 0 &&
                        ` Discount ${money(order.discountCents)}.`}
                      {terms?.membership && ` Requires ${terms.membership}.`}
                      {terms?.minimumOrderCents &&
                        ` Minimum ${money(terms.minimumOrderCents)}.`}
                      {terms && ` Expires ${terms.expiresAt.slice(0, 10)}.`}
                    </p>
                  </li>
                );
              })}
            </ul>
          </Card>
          {owner && (
            <PurchasePlanner rows={rows} prefs={prefs} onChecked={refresh} />
          )}
        </>
      )}
    </div>
  );
}

function ShoppingTarget({
  component,
  watch,
  tracking,
  prefs,
  buildId,
  quote,
  shipping,
}: {
  component: Component;
  watch?: SavedWatch;
  tracking: Tracking;
  prefs: UserPreferences;
  buildId?: string;
  quote?: RetailerResult;
  shipping?: number | null;
}) {
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await tracking.perform(
        {
          op: "save-watch",
          id: watch?.id ?? crypto.randomUUID(),
          expected: watch?.updatedAt,
          data: parseForm(watchData, {
            ...watch?.data,
            component,
            buildIds: [
              ...new Set([
                ...(watch?.data.buildIds ?? []),
                ...(buildId ? [buildId] : []),
              ]),
            ],
            policy: watch?.data.policy ?? prefs,
            targetCents: currency(form, "target"),
            maxItemCents: currency(form, "maxItem"),
            maxDeliveredCents: currency(form, "maxDelivered"),
            purchaseBy: value(form, "purchaseBy") || undefined,
            waitAllowed: form.has("waitAllowed"),
            urgency: value(form, "urgency"),
          }),
        },
        "Purchase target saved.",
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Review the purchase target.",
      );
    }
  }
  const difference =
    quote && watch?.data.targetCents !== undefined
      ? quote.priceCents - watch.data.targetCents
      : undefined;
  const maxDifference =
    quote && watch?.data.maxItemCents !== undefined
      ? quote.priceCents - watch.data.maxItemCents
      : undefined;
  const suffix = (amount: number) =>
    amount === 0
      ? "matches checked price"
      : `${money(Math.abs(amount))} ${amount > 0 ? "below" : "above"} checked price`;
  return (
    <>
      <form
        className="feature-form"
        onSubmit={submit}
        aria-label={`Purchase target for ${component.name}`}
      >
        <div className="form-columns">
          <label>
            Target item price (USD)
            <input
              name="target"
              inputMode="decimal"
              defaultValue={dollars(watch?.data.targetCents)}
            />
          </label>
          <label>
            Maximum item price (USD)
            <input
              name="maxItem"
              inputMode="decimal"
              defaultValue={dollars(watch?.data.maxItemCents)}
            />
          </label>
          <label>
            Maximum delivered price before tax (USD)
            <input
              name="maxDelivered"
              inputMode="decimal"
              defaultValue={dollars(watch?.data.maxDeliveredCents)}
            />
          </label>
          <label>
            Preferred purchase by
            <input
              name="purchaseBy"
              type="date"
              defaultValue={watch?.data.purchaseBy}
            />
          </label>
          <label>
            Purchase priority
            <select
              name="urgency"
              defaultValue={watch?.data.urgency ?? "flexible"}
            >
              <option value="flexible">Flexible</option>
              <option value="soon">Soon</option>
              <option value="needed">Needed</option>
            </select>
          </label>
        </div>
        <label className="checkbox-label">
          <input
            name="waitAllowed"
            type="checkbox"
            defaultChecked={watch?.data.waitAllowed}
          />{" "}
          Waiting is acceptable
        </label>
        {difference !== undefined && (
          <p>
            Target {suffix(difference)}
            {maxDifference === undefined
              ? ""
              : ` · Maximum ${suffix(maxDifference)}`}
          </p>
        )}
        <Button size="sm" type="submit" disabled={tracking.busy}>
          Save purchase target
        </Button>
      </form>
      {quote?.source.mode === "user" && (
        <Button
          size="sm"
          variant="outline"
          type="button"
          disabled={tracking.busy}
          onClick={() => {
            const recordedShipping =
              shipping ??
              (quote.shippingCents && quote.shippingCents > 0
                ? quote.shippingCents
                : null);
            void tracking.perform(
              {
                op: "observe",
                id: crypto.randomUUID(),
                data: {
                  component,
                  retailerId: quote.retailerId,
                  seller: quote.seller,
                  condition: quote.condition,
                  currency: "USD",
                  itemCents: quote.priceCents,
                  shippingCents:
                    recordedShipping === 0 && !quote.deliveryZip
                      ? null
                      : recordedShipping,
                  taxCents: quote.taxCents,
                  checkedQuantity: quote.checkedQuantity,
                  observedAt: quote.source.retrievedAt,
                  shipping:
                    recordedShipping === 0 && quote.deliveryZip
                      ? "confirmed-free"
                      : recordedShipping
                        ? "paid"
                        : "unknown",
                  availability: quote.availability,
                  deliveryZip: quote.deliveryZip,
                  marketplace: quote.marketplace,
                  source: "owner",
                  verification:
                    quote.match.status === "exact" ||
                    (recordedShipping === 0 && quote.deliveryZip)
                      ? "owner-checked"
                      : "owner-recorded",
                  url: quote.url,
                },
              },
              "Owner price saved to history.",
            );
          }}
        >
          Save owner price to history
        </Button>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
    </>
  );
}
