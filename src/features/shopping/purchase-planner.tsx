"use client";

import { useState, type FormEvent } from "react";
import {
  useCompatibilitySettings,
  saveCompatibilitySettings,
} from "@/features/compatibility/compatibility-store";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { overBudget } from "@/features/optimizer/model/costing";
import { orderTotals, type PurchasePlan } from "@/lib/retailers/purchase-plans";
import { formatCents, parseDollarInput } from "@/lib/validation/money";
import { purchaseOffer } from "@/schemas/purchasing";
import type { UserPreferences } from "@/types/domain";
import type { AcquisitionRow } from "@/features/shopping/model/acquisition";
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
  rows,
  prefs,
  onChecked,
}: {
  rows: AcquisitionRow[];
  prefs: UserPreferences;
  onChecked: () => void;
}) {
  const settings = useCompatibilitySettings();
  const [kind, setKind] = useState<"bundle" | "cart">("bundle");
  const [error, setError] = useState("");
  const [formVersion, setFormVersion] = useState(0);
  const evidence = settings.options.purchasePlans ?? [];
  const remaining = rows
    .filter(({ remaining }) => remaining > 0)
    .map(({ part, remaining }) => ({ part, quantity: remaining }));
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
      onChecked();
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
      <h2>Checked bundles and carts</h2>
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
                  {prefs.allowedRetailers
                    .filter((id) => !prefs.excludedRetailers.includes(id))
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
                  defaultValue={prefs.deliveryZip}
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

export function PurchaseComparison({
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
  const itemFirst = totals
    .filter(({ items }) => items !== null)
    .sort((a, b) => (a.items ?? Infinity) - (b.items ?? Infinity))[0];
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
    ...totals
      .filter(({ plan }) => plan.orders.some(({ kind }) => kind === "bundle"))
      .sort((a, b) => (a.delivered ?? Infinity) - (b.delivered ?? Infinity))
      .slice(0, 1)
      .map((item) => ["Checked bundle", item] as const),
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
                  <td colSpan={6}>Complete prices unavailable</td>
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
