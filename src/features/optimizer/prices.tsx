"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { retailers } from "@/config/retailers";
import { parseDollarInput } from "@/lib/validation/money";
import {
  plannedPrices,
  restrictPurchasing,
  searchAllowance,
  worstCasePerLookup,
} from "@/features/optimizer/model/pricing-plan";
import type { DetailedOptimization } from "@/features/optimizer/model/result";
import { retailerResultSchema, type RetailerResult } from "@/schemas/retailer";
import {
  ownerRequest,
  type OwnerSettings,
  type SearchResponse,
} from "@/features/shopping/client";
import type { Component, UserPreferences } from "@/types/domain";
import type { OptimizerOffer } from "@/features/optimizer/model/context";

type Props = {
  owner: boolean;
  settings?: OwnerSettings;
  result?: DetailedOptimization;
  candidates: Component[];
  preferences: UserPreferences;
  addQuotes: (quotes: OptimizerOffer[]) => void;
  refreshStatus: () => Promise<OwnerSettings | undefined>;
  reoptimize: () => void;
};

export function OptimizerPrices({
  owner,
  settings,
  result,
  candidates,
  preferences,
  addQuotes,
  refreshStatus,
  reoptimize,
}: Props) {
  const [selection, setSelection] = useState<string[]>([]);
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [viewedAt, setViewedAt] = useState(Date.now);
  const plan = result ? plannedPrices(result) : [];
  const available = searchAllowance(settings, viewedAt);
  const chosen = selection.filter((id) =>
    plan.some(({ part }) => part.id === id),
  );
  const planned = new Map(
    [...plan.map(({ part }) => part), ...candidates].map((part) => [
      part.id,
      part,
    ]),
  );
  const matchingRetailers = retailers.filter(
    ({ id }) =>
      preferences.allowedRetailers.includes(id) &&
      !preferences.excludedRetailers.includes(id),
  );

  function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const part = planned.get(value("component"));
    const priceCents = parseDollarInput(value("price"));
    const shippingCents = value("shipping")
      ? parseDollarInput(value("shipping"))
      : null;
    const taxCents = value("tax") ? parseDollarInput(value("tax")) : undefined;
    const retailer = matchingRetailers.find(
      ({ id }) => id === value("retailer"),
    );
    const amount = value("quantity") ? Number(value("quantity")) : undefined;
    setError("");
    setMessage("");
    if (
      !part ||
      !retailer ||
      priceCents === null ||
      priceCents <= 0 ||
      (value("shipping") && shippingCents === null) ||
      taxCents === null ||
      (amount !== undefined &&
        (!Number.isInteger(amount) || amount < 1 || amount > 16))
    ) {
      setError(
        "Choose a part and eligible retailer, then enter valid per-unit prices and quantity.",
      );
      return;
    }
    const time = new Date();
    const checked = form.has("checked");
    const homeDelivery = checked ? true : null;
    const id = `optimizer-manual-${part.id}-${retailer.id}`.slice(0, 120);
    const offer = retailerResultSchema.safeParse({
      id,
      componentId: part.id,
      title: `Manual quote at ${retailer.name}`,
      retailerId: retailer.id,
      priceCents,
      currency: "USD",
      condition: value("condition"),
      availability: amount ? "in-stock" : "unknown",
      marketplace: form.has("marketplace"),
      homeDelivery,
      shippingCents: checked ? shippingCents : null,
      taxCents,
      deliveryZip: value("zip") || undefined,
      shippingStatus:
        checked && shippingCents === 0
          ? "confirmed-free"
          : checked && shippingCents !== null
            ? "paid"
            : "unknown",
      match: {
        status: "exact",
        evidence: ["User confirmed the exact product for this quote."],
      },
      source: {
        provider: "optimizer-manual",
        reference: id,
        mode: "user",
        retrievedAt: time.toISOString(),
        expiresAt: new Date(time.getTime() + 86_400_000).toISOString(),
      },
    });
    if (!offer.success || !form.has("match")) {
      setError(
        "Confirm the exact product and check the delivery ZIP and offer details.",
      );
      return;
    }
    addQuotes([
      { offer: offer.data, availableQuantity: amount, confirmedMatch: true },
    ]);
    setMessage(
      "Manual quote added for this tab. Re-optimize to use the updated pricing.",
    );
  }

  async function lookUp() {
    if (!owner || !authorized || !chosen.length || busy) return;
    const approved = chosen.slice();
    setAuthorized(false);
    setBusy(true);
    setError("");
    setMessage("");
    const obtained: OptimizerOffer[] = [];
    try {
      const config = await refreshStatus();
      const now = new Date().getTime();
      const limit = searchAllowance(config, now);
      const policy =
        config && restrictPurchasing(preferences, config.preferences);
      if (!policy || approved.length > limit)
        throw new Error(
          "The owner shopping policy or remaining quota no longer permits this plan.",
        );
      for (const componentId of approved) {
        const response = await ownerRequest<SearchResponse>("search", {
          componentId,
          preferences: policy,
          includeShippingReview: true,
        });
        for (const row of [...response.offers, ...response.review]) {
          const parsed = retailerResultSchema.safeParse(row.offer);
          if (parsed.success && parsed.data.match.status === "exact")
            obtained.push({ offer: parsed.data, confirmedMatch: false });
        }
      }
      setMessage(
        `${obtained.length} exact offers or review items received. Re-optimize to evaluate the updated quote pool.`,
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Price discovery could not complete.",
      );
    } finally {
      if (obtained.length) addQuotes(obtained.slice(0, 120));
      await refreshStatus();
      setViewedAt(Date.now());
      setBusy(false);
      setSelection([]);
    }
  }

  return (
    <Card className="feature-card optimizer-diagnostics">
      <h2>Pricing and selective discovery</h2>
      <p className="muted">
        Prices are evaluated after hardware selection. Unknown shipping stays
        unresolved. Quotes added here last for this tab.
      </p>
      <details>
        <summary>Enter a checked price</summary>
        <form className="feature-form" onSubmit={enter}>
          <div className="compatibility-inputs">
            <label>
              Component
              <select name="component" required defaultValue="">
                <option value="" disabled>
                  Select a component
                </option>
                {[...planned.values()].map((part) => (
                  <option key={part.id} value={part.id}>
                    {part.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Retailer
              <select name="retailer" required>
                {matchingRetailers.map(({ id, name }) => (
                  <option value={id} key={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Condition
              <select name="condition">
                {preferences.conditions.map((name) => (
                  <option value={name} key={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Unit price in USD
              <input name="price" inputMode="decimal" required />
            </label>
            <label>
              Checked shipping per unit
              <input name="shipping" inputMode="decimal" />
            </label>
            <label>
              Checked tax per unit
              <input name="tax" inputMode="decimal" />
            </label>
            <label>
              Delivery ZIP
              <input
                name="zip"
                defaultValue={preferences.deliveryZip}
                inputMode="numeric"
                maxLength={5}
              />
            </label>
            <label>
              Confirmed stock quantity
              <input type="number" name="quantity" min={1} max={16} />
            </label>
          </div>
          <label className="checkbox-label">
            <input type="checkbox" name="match" required /> I checked the exact
            item and variant
          </label>
          <label className="checkbox-label">
            <input type="checkbox" name="checked" /> I checked home delivery and
            shipping charges for this ZIP
          </label>
          <label className="checkbox-label">
            <input type="checkbox" name="marketplace" /> Marketplace seller
          </label>
          <div>
            <Button
              type="submit"
              variant="outline"
              disabled={!planned.size || !matchingRetailers.length}
            >
              Save checked price
            </Button>
          </div>
        </form>
      </details>
      {owner && (
        <section>
          <h3>Owner search plan</h3>
          <p>
            {settings?.hourly.remaining ?? 0} hourly ·{" "}
            {settings?.monthly.remaining ?? 0} monthly requests remaining. A
            lookup can use up to two provider requests.
          </p>
          {plan.length ? (
            <ul className="optimizer-lines">
              {plan.map(({ part, reason }) => (
                <li key={part.id}>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={chosen.includes(part.id)}
                      disabled={
                        busy ||
                        available <= 0 ||
                        (!chosen.includes(part.id) &&
                          chosen.length >= available)
                      }
                      onChange={({ target }) => {
                        setAuthorized(false);
                        setSelection((prior) =>
                          target.checked
                            ? [...prior, part.id]
                            : prior.filter((id) => id !== part.id),
                        );
                      }}
                    />
                    {part.name} · {reason}
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">
              Generate configurations to identify parts that need quotes.
            </p>
          )}
          <p>
            {chosen.length} selected · up to{" "}
            {chosen.length * worstCasePerLookup} authorized requests.
          </p>
          <label className="checkbox-label">
            <input
              type="checkbox"
              disabled={busy || !chosen.length || !available}
              checked={authorized}
              onChange={({ target }) => setAuthorized(target.checked)}
            />{" "}
            Authorize these retailer lookups
          </label>
          <Button
            type="button"
            variant="outline"
            onClick={() => void lookUp()}
            disabled={
              busy || !authorized || !chosen.length || chosen.length > available
            }
          >
            {busy ? "Checking retailers…" : "Run approved lookups"}
          </Button>
        </section>
      )}
      {message && <p role="status">{message}</p>}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {result && !result.candidates.every((item) => item.illustrative) && (
        <div>
          <Button variant="outline" type="button" onClick={reoptimize}>
            Re-optimize with available prices
          </Button>
        </div>
      )}
    </Card>
  );
}

export function normalizeSavedOffers(
  value: RetailerResult[],
): OptimizerOffer[] {
  return value.flatMap((item) => {
    const checked = retailerResultSchema.safeParse(item);
    return checked.success
      ? [{ offer: checked.data, confirmedMatch: true }]
      : [];
  });
}
