"use client";

import { AccessoryVisual } from "./part-visual";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  accessoryCatalog,
  type Accessory,
  type AccessorySelection,
  maxAccessoryQuantity,
  plannedAccessories,
} from "@/lib/hardware/accessories";
import {
  getCompatibilitySettings,
  saveCompatibilitySettings,
  useCompatibilitySettings,
} from "@/features/compatibility/compatibility-store";
import { PartPrice, useOwnerPricing } from "@/features/shopping/manual-pricing";

function replace(id: string, next?: AccessorySelection) {
  const { options } = getCompatibilitySettings();
  const selection = (options.accessories ?? []).filter(
    (item) => item.id !== id,
  );
  return saveCompatibilitySettings({
    options: {
      ...options,
      accessories: next ? [...selection, next] : selection,
    },
  });
}

export function AddAccessory({ part }: { part: Accessory }) {
  const [message, setMessage] = useState("");
  const settings = useCompatibilitySettings();
  const selected = settings.options.accessories?.some(
    ({ id }) => id === part.id,
  );
  return (
    <div className="part-actions">
      <Button
        type="button"
        size="sm"
        disabled={selected}
        onClick={() => {
          const result = replace(part.id, {
            id: part.id,
            quantity: 1,
            owned: 0,
          });
          setMessage(result.error ?? "Added to the current draft.");
        }}
      >
        {selected ? "In your draft" : "Add accessory"}
      </Button>
      {message && <span role="status">{message}</span>}
    </div>
  );
}

export function AccessoryDraft({
  owner,
  pricing,
}: {
  owner: boolean;
  pricing: ReturnType<typeof useOwnerPricing>;
}) {
  const settings = useCompatibilitySettings();
  const selected = plannedAccessories(settings.options);
  const [error, setError] = useState("");
  return (
    <>
      <div className="draft-card-title">
        <h2>Accessories</h2>
        <Button asChild size="sm" variant="outline">
          <Link href="/catalog/accessories">Choose accessories</Link>
        </Button>
      </div>
      {selected.length ? (
        <ul className="draft-entries">
          {selected.map(({ part, quantity, owned }) => (
            <li key={part.id}>
              <div className="hardware-inline">
                <AccessoryVisual part={part} compact />
                <strong>{part.name}</strong>
              </div>
              <p className="muted">
                {part.model} · {quantity - owned} to purchase
              </p>
              <div className="part-actions">
                <label>
                  Quantity for {part.name}
                  <select
                    value={quantity}
                    onChange={(event) => {
                      const count = Number(event.target.value);
                      setError(
                        replace(part.id, {
                          id: part.id,
                          quantity: count,
                          owned: Math.min(owned, count),
                        }).error ?? "",
                      );
                    }}
                  >
                    {Array.from({ length: maxAccessoryQuantity }, (_, i) => (
                      <option key={i} value={i + 1}>
                        {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Already owned
                  <select
                    aria-label={`Owned units for ${part.name}`}
                    value={owned}
                    onChange={(event) =>
                      setError(
                        replace(part.id, {
                          id: part.id,
                          quantity,
                          owned: Number(event.target.value),
                        }).error ?? "",
                      )
                    }
                  >
                    {Array.from({ length: quantity + 1 }, (_, i) => (
                      <option key={i} value={i}>
                        {i}
                      </option>
                    ))}
                  </select>
                </label>
                {settings.options.accessories?.some(
                  ({ id }) => id === part.id,
                ) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setError(replace(part.id).error ?? "")}
                  >
                    Remove {part.name} from accessory list
                  </Button>
                )}
              </div>
              {owner && <PartPrice part={part} pricing={pricing} accessory />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">
          Add fans, displays, or an adapter to check their requirements and
          include them in your budget.
        </p>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <p className="muted">
        {accessoryCatalog.length} reviewed models. Required devices from your
        brief stay in the plan until you update the brief.
      </p>
    </>
  );
}
