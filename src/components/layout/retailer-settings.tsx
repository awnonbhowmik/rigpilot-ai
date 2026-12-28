"use client";

import { useState, type FormEvent } from "react";
import { Settings2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { retailers } from "@/config/retailers";
import {
  saveRetailerPreferences,
  useRetailerPreferences,
} from "@/lib/retailers/preferences-store";
import { parseDollarInput } from "@/lib/validation/money";
import { offerCondition, userPreferencesSchema } from "@/schemas/domain";
import type { UserPreferences } from "@/types/domain";

const choices = [...retailers, { id: "micro-center", name: "Micro Center" }];

export function readPreferences(data: FormData) {
  const shipping = String(data.get("shipping") ?? "").trim();
  const zip = String(data.get("zip") ?? "").trim();
  const allowedRetailers = data.getAll("retailers");
  return userPreferencesSchema.safeParse({
    allowedRetailers,
    excludedRetailers: choices
      .filter(({ id }) => !allowedRetailers.includes(id))
      .map(({ id }) => id),
    conditions: data.getAll("conditions"),
    requireFreeHomeDelivery: data.has("free"),
    allowMarketplace: data.has("marketplace"),
    deliveryZip: zip || undefined,
    maxShippingCents: shipping ? parseDollarInput(shipping) : undefined,
    memberships: String(data.get("memberships") ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  });
}

export function RetailerPreferenceFields({
  preferences,
}: {
  preferences: UserPreferences;
}) {
  return (
    <>
      <fieldset>
        <legend>Allowed retailers</legend>
        <div className="checkbox-grid">
          {choices.map(({ id, name }) => (
            <label key={id} className="checkbox-label">
              <input
                type="checkbox"
                name="retailers"
                value={id}
                defaultChecked={
                  preferences.allowedRetailers.includes(id) &&
                  !preferences.excludedRetailers.includes(id)
                }
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Part condition</legend>
        <div className="checkbox-grid">
          {offerCondition.options.map((condition) => (
            <label key={condition} className="checkbox-label capitalize">
              <input
                type="checkbox"
                name="conditions"
                value={condition}
                defaultChecked={preferences.conditions.includes(condition)}
              />
              {condition}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="form-columns">
        <label>
          Delivery ZIP code
          <input
            name="zip"
            inputMode="numeric"
            maxLength={5}
            defaultValue={preferences.deliveryZip}
            placeholder="Optional"
          />
        </label>
        <label>
          Maximum shipping (USD)
          <input
            name="shipping"
            inputMode="decimal"
            maxLength={13}
            defaultValue={
              preferences.maxShippingCents === undefined
                ? ""
                : (preferences.maxShippingCents / 100).toFixed(2)
            }
            placeholder="Optional"
          />
        </label>
      </div>
      <label>
        Shipping memberships
        <input
          name="memberships"
          maxLength={400}
          defaultValue={preferences.memberships.join(", ")}
          placeholder="Separate memberships with commas"
        />
      </label>
      <label className="checkbox-label">
        <input
          type="checkbox"
          name="free"
          defaultChecked={preferences.requireFreeHomeDelivery}
        />
        Require free home delivery
      </label>
      <label className="checkbox-label">
        <input
          type="checkbox"
          name="marketplace"
          defaultChecked={preferences.allowMarketplace}
        />
        Allow marketplace and unverified sellers
      </label>
    </>
  );
}

export function RetailerSettings() {
  const preferences = useRetailerPreferences();
  const [status, setStatus] = useState<{ message: string; error?: boolean }>();
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = readPreferences(new FormData(event.currentTarget));
    if (!result.success)
      return setStatus({
        message:
          "Choose a retailer and condition, and check the ZIP and shipping fields.",
        error: true,
      });
    const persisted = saveRetailerPreferences(result.data);
    setStatus({
      message: persisted
        ? "Retailer preferences saved in this browser."
        : "Retailer preferences updated for this session.",
    });
  }
  return (
    <Card className="feature-card">
      <h2>
        <Settings2 size={19} /> Retailer preferences
      </h2>
      <form
        className="feature-form"
        onSubmit={save}
        key={JSON.stringify(preferences)}
      >
        <RetailerPreferenceFields preferences={preferences} />
        {status && (
          <p
            className={status.error ? "form-error" : "muted"}
            role={status.error ? "alert" : "status"}
          >
            {status.message}
          </p>
        )}
        <div>
          <Button type="submit">Save preferences</Button>
        </div>
      </form>
    </Card>
  );
}
