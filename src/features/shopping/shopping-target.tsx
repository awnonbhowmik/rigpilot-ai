"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { watchData, type SavedWatch } from "@/features/owner/model/model";
import { formatCents } from "@/lib/validation/money";
import type { RetailerResult } from "@/schemas/retailer";
import type { Component, UserPreferences } from "@/types/domain";
import type { Tracking } from "../owner/client";
import { currency, dollars, parseForm, value } from "../owner/shared";

export function ShoppingTarget({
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
      : `${formatCents(Math.abs(amount))} ${amount > 0 ? "below" : "above"} checked price`;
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
