"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  useCompatibilitySettings,
  saveCompatibilitySettings,
} from "@/components/builder/compatibility-store";
import { usePrivateBuild } from "@/components/tracking/session";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { plannedAccessories } from "@/lib/hardware/accessories";
import type { CompatibilityReport } from "@/lib/compatibility/result";
import { buildCosts, overBudget } from "@/lib/optimization/costing";
import type { Draft } from "@/lib/catalog/draft";
import { optimizationContextSchema } from "@/lib/optimization/context";
import { orderTotals, type PurchasePlan } from "@/lib/retailers/purchase-plans";
import { formatCents, parseDollarInput } from "@/lib/validation/money";
import { purchaseOffer } from "@/schemas/purchasing";
import type { useOwnerPricing } from "./manual-pricing";
import { retailerName } from "./offer-table";

const money = (value: number | null) =>
  value === null ? "Unknown" : formatCents(value);
const get = (form: FormData, field: string) =>
  String(form.get(field) ?? "").trim();
function amount(form: FormData, field: string) {
  const value = get(form, field);
  if (!value) return null;
  const cents = parseDollarInput(value);
  if (cents === null)
    throw new Error("Use USD amounts with up to two decimal places.");
  return cents;
}

export function PurchasePlanner({
  draft,
  pricing,
  checks,
}: {
  draft: Draft;
  pricing: ReturnType<typeof useOwnerPricing>;
  checks: CompatibilityReport["checks"];
}) {
  const settings = useCompatibilitySettings();
  const { stock, purchased, spentCents } = usePrivateBuild();
  const [kind, setKind] = useState<"bundle" | "cart">("bundle");
  const [error, setError] = useState("");
  const [formVersion, setFormVersion] = useState(0);
  const evidence = settings.options.purchasePlans ?? [];
  const parts = [
    ...draft.map(({ part, quantity }) => ({
      part,
      quantity: Math.max(
        0,
        quantity -
          (stock.find((unit) => unit.part.id === part.id)?.quantity ?? 0),
      ),
    })),
    ...plannedAccessories(settings.options).map(
      ({ part, quantity, owned }) => ({ part, quantity: quantity - owned }),
    ),
  ];
  const remaining = parts.filter(({ quantity }) => quantity > 0);
  const requirements = settings.requirements ?? {
    budgetCents: 1,
    operatingSystem: "either",
    workload: "general",
    notes: "Manual purchase comparison",
    lockedComponentIds: [],
    preferences: pricing.prefs,
  };
  const input = evidence.length
    ? optimizationContextSchema.safeParse({
        ...settings,
        requirements,
        draft,
        owned: stock,
        components: [],
        offers: pricing.offers.map((offer) => ({ offer })),
        evaluatedAt: new Date().toISOString(),
      })
    : undefined;
  const reviewed = input?.success
    ? buildCosts(input.data).purchasePlans(draft)
    : undefined;
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const label = get(form, "label");
      const zip = get(form, "zip") || undefined;
      const expiresAt = new Date(
        `${get(form, "expires")}T23:59:59.999`,
      ).toISOString();
      const couponValue = amount(form, "discount");
      const parsed = purchaseOffer.safeParse({
        id: crypto.randomUUID(),
        label,
        kind,
        retailerId: get(form, "retailer"),
        seller: get(form, "seller"),
        marketplace: form.has("marketplace"),
        items: remaining.flatMap(({ part }) => {
          const quantity = Number(get(form, part.id));
          return quantity ? [{ componentId: part.id, quantity }] : [];
        }),
        source: "owner-checked",
        sourceUrl: get(form, "source") || undefined,
        checkedAt: new Date().toISOString(),
        expiresAt,
        zip,
        condition: get(form, "condition"),
        availability: get(form, "availability"),
        homeDelivery: form.has("homeDelivery"),
        shippingCents: amount(form, "shipping"),
        taxCents: amount(form, "tax"),
        minimumOrderCents: amount(form, "minimum") ?? undefined,
        freeThresholdCents: amount(form, "threshold") ?? undefined,
        membership: get(form, "membership") || undefined,
        promotionGroup: get(form, "promotion") || undefined,
        ...(kind === "bundle"
          ? { bundlePriceCents: amount(form, "price") }
          : {
              coupon:
                couponValue === null
                  ? undefined
                  : {
                      label: get(form, "coupon"),
                      discountCents: couponValue,
                      confirmed: form.has("couponConfirmed"),
                      minimumCents: amount(form, "couponMinimum") ?? undefined,
                    },
            }),
      });
      if (!parsed.success)
        throw new Error(
          parsed.error.issues[0]?.message ?? "Review the offer fields.",
        );
      const saved = saveCompatibilitySettings({
        options: {
          ...settings.options,
          purchasePlans: [...evidence, parsed.data],
        },
      });
      if (saved.error) throw new Error(saved.error);
      setFormVersion(formVersion + 1);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Check the package and its delivery evidence.",
      );
    }
  }
  return (
    <Card id="buying-plan" className="feature-card purchase-plans">
      <div className="draft-card-title">
        <h2>Purchase plan</h2>
        <div className="draft-controls">
          <Button asChild size="sm" variant="outline">
            <Link href="/deals">Open Deal Finder</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/watchlist">Review price watches</Link>
          </Button>
        </div>
      </div>
      {parts.length > 0 && (
        <ul className="record-list">
          {parts.map(({ part, quantity }) => {
            const offer = pricing.offers.find(
              ({ componentId }) => componentId === part.id,
            );
            const needsFitReview = checks.some(
              ({ affected, blocksCompletion }) =>
                blocksCompletion && affected.includes(part.id),
            );
            const finding =
              quantity === 0
                ? purchased.includes(part.id)
                  ? "Purchase recorded"
                  : "Already owned"
                : needsFitReview
                  ? "Compatibility needs review"
                  : offer
                    ? "Review the selected offer before checkout"
                    : "Awaiting a checked price";
            return (
              <li key={part.id}>
                <strong>{part.name}</strong> · {finding}
                {quantity > 0 && <span> · {quantity} to acquire</span>}
              </li>
            );
          })}
        </ul>
      )}
      {reviewed && (
        <PurchaseComparison
          plans={reviewed.choices}
          rejected={reviewed.rejected}
          budget={settings.requirements?.budgetCents}
          spent={spentCents}
          strict={settings.requirements?.planning?.budgetCeilingExclusive}
        />
      )}
      {evidence.length > 0 && (
        <ul className="record-list">
          {evidence.map((offer) => (
            <li key={offer.id}>
              <strong>{offer.label}</strong> · {retailerName(offer.retailerId)}{" "}
              · expires {offer.expiresAt.slice(0, 10)}{" "}
              <Button
                size="sm"
                variant="ghost"
                type="button"
                aria-label={`Remove ${offer.label}`}
                onClick={() =>
                  setError(
                    saveCompatibilitySettings({
                      options: {
                        ...settings.options,
                        purchasePlans: evidence.filter(
                          ({ id }) => id !== offer.id,
                        ),
                      },
                    }).error ?? "",
                  )
                }
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      {remaining.length > 0 && evidence.length < 8 && (
        <details>
          <summary>Record a checked bundle or combined order</summary>
          <form key={formVersion} className="feature-form" onSubmit={save}>
            <label>
              Offer type{" "}
              <select
                value={kind}
                onChange={({ target }) =>
                  setKind(target.value === "cart" ? "cart" : "bundle")
                }
              >
                <option value="bundle">Bundle or multipack</option>
                <option value="cart">Combined order from one seller</option>
              </select>
            </label>
            <div className="field-grid">
              <label>
                Offer name <input name="label" required maxLength={120} />
              </label>
              <label>
                Retailer{" "}
                <select name="retailer">
                  {pricing.prefs.allowedRetailers
                    .filter(
                      (id) => !pricing.prefs.excludedRetailers.includes(id),
                    )
                    .map((id) => (
                      <option key={id} value={id}>
                        {retailerName(id)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Exact seller <input name="seller" required maxLength={120} />
              </label>
              <label>
                Condition{" "}
                <select name="condition">
                  <option value="new">New</option>
                  <option value="used">Used</option>
                  <option value="refurbished">Refurbished</option>
                </select>
              </label>
              <label>
                Availability{" "}
                <select name="availability">
                  <option value="unknown">Unknown</option>
                  <option value="in-stock">In stock</option>
                  <option value="out-of-stock">Out of stock</option>
                </select>
              </label>
              <label>
                Checked ZIP{" "}
                <input
                  name="zip"
                  inputMode="numeric"
                  pattern="[0-9]{5}"
                  defaultValue={requirements.preferences.deliveryZip}
                />
              </label>
              <label>
                Expires on <input name="expires" type="date" required />
              </label>
              <label>
                Offer reference URL{" "}
                <input name="source" type="url" maxLength={2000} />
              </label>
              {kind === "bundle" && (
                <label>
                  Bundle price (USD){" "}
                  <input name="price" required inputMode="decimal" />
                </label>
              )}
              <label>
                Order shipping (USD){" "}
                <input name="shipping" inputMode="decimal" />
              </label>
              <label>
                Order tax (USD) <input name="tax" inputMode="decimal" />
              </label>
              <label>
                Minimum order (USD) <input name="minimum" inputMode="decimal" />
              </label>
              <label>
                Free shipping threshold (USD){" "}
                <input name="threshold" inputMode="decimal" />
              </label>
              <label>
                Required membership <input name="membership" maxLength={120} />
              </label>
              <label>
                Exclusive promotion group{" "}
                <input name="promotion" maxLength={120} />
              </label>
              {kind === "cart" && (
                <>
                  <label>
                    Coupon description <input name="coupon" maxLength={120} />
                  </label>
                  <label>
                    Coupon discount (USD){" "}
                    <input name="discount" inputMode="decimal" />
                  </label>
                  <label>
                    Coupon minimum (USD){" "}
                    <input name="couponMinimum" inputMode="decimal" />
                  </label>
                </>
              )}
            </div>
            <label>
              <input name="homeDelivery" type="checkbox" /> Checked home
              delivery
            </label>
            <label>
              <input name="marketplace" type="checkbox" /> Third-party
              marketplace seller
            </label>
            {kind === "cart" && (
              <label>
                <input name="couponConfirmed" type="checkbox" /> Checked coupon
                eligibility for this order
              </label>
            )}
            <fieldset>
              <legend>Exact products and quantities in this offer</legend>
              <div className="bundle-items">
                {remaining.map(({ part, quantity }) => (
                  <label key={part.id} style={{ display: "contents" }}>
                    <span>{part.name}</span>
                    <input
                      type="number"
                      name={part.id}
                      min="0"
                      max={quantity}
                      defaultValue={0}
                      aria-label={`Included quantity for ${part.name}`}
                    />
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="muted">
              Enter zero only for confirmed zero charges. A blank amount stays
              unknown. A cart uses existing exact offers from the same seller.
            </p>
            <Button type="submit" size="sm">
              Save checked offer
            </Button>
          </form>
        </details>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
    </Card>
  );
}

function PurchaseComparison({
  plans,
  rejected,
  budget,
  spent,
  strict,
}: {
  plans: PurchasePlan[];
  rejected: string[];
  budget?: number;
  spent: number;
  strict?: boolean;
}) {
  const totals = plans.map((plan) => ({ plan, ...orderTotals(plan) }));
  const itemFirst = [...totals].sort(
    (a, b) => (a.items ?? Infinity) - (b.items ?? Infinity),
  )[0];
  const deliveredFirst = totals
    .filter(({ delivered }) => delivered !== null)
    .sort((a, b) => (a.delivered ?? Infinity) - (b.delivered ?? Infinity))[0];
  const fewest = [...totals].sort(
    (a, b) =>
      a.plan.orderCount - b.plan.orderCount ||
      (a.delivered ?? Infinity) - (b.delivered ?? Infinity),
  )[0];
  const rows = [
    ["Individual purchases", totals[0]],
    ["Lowest known items", itemFirst],
    ["Lowest known delivered before tax", deliveredFirst],
    ["Fewest orders", fewest],
  ] as const;
  return (
    <>
      <div
        className="offer-scroll"
        tabIndex={0}
        role="region"
        aria-label="Purchase alternatives"
      >
        <table className="offer-table">
          <thead>
            <tr>
              <th scope="col">Plan</th>
              <th scope="col">Orders</th>
              <th scope="col">Items</th>
              <th scope="col">Shipping</th>
              <th scope="col">Delivered before tax</th>
              <th scope="col">Tax</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, item]) => (
              <tr key={label}>
                <th scope="row">
                  {label}
                  {item?.plan.orders.map(
                    ({ id, label: offer, seller, note }) => (
                      <small key={id}>
                        {offer} · {seller} · {note}
                      </small>
                    ),
                  )}
                </th>
                {item ? (
                  <>
                    <td>{item.plan.orderCount}</td>
                    <td>{money(item.items)}</td>
                    <td>{money(item.shipping)}</td>
                    <td>{money(item.delivered)}</td>
                    <td>{money(item.tax)}</td>
                    <td>
                      {money(item.total)}
                      {budget !== undefined &&
                        item.total !== null &&
                        overBudget(item.total + spent, budget, !!strict) && (
                          <small>Exceeds budget including spending</small>
                        )}
                    </td>
                  </>
                ) : (
                  <td colSpan={6}>No complete delivered subtotal</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!!rejected.length && (
        <details>
          <summary>Offers awaiting review</summary>
          <ul>
            {rejected.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
