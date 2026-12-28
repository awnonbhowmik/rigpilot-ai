"use client";

import { useState } from "react";
import { CircuitBoard, Wallet } from "lucide-react";
import { Card } from "@/components/ui/card";
import { demoDeals } from "@/config/demo";
import { estimateCost, formatCents } from "@/lib/validation/money";

export function ManualDemo() {
  const [selected, setSelected] = useState<string[]>([]);
  const parts = demoDeals.filter(({ offer }) => selected.includes(offer.id));
  const subtotal = parts.reduce(
    (total, { offer }) => total + offer.priceCents,
    0,
  );
  const shipping = parts.some(({ offer }) => offer.shippingCents === null)
    ? null
    : parts.reduce((total, { offer }) => total + (offer.shippingCents ?? 0), 0);
  const cost = estimateCost(subtotal, shipping, null);

  return (
    <div className="feature-grid">
      <Card className="feature-card">
        <h2>
          <CircuitBoard size={19} /> Sample components
        </h2>
        <ul className="selection-list">
          {demoDeals.map(({ offer, name }) => (
            <li key={offer.id}>
              <label>
                <input
                  type="checkbox"
                  checked={selected.includes(offer.id)}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSelected((previous) =>
                      checked
                        ? [...previous, offer.id]
                        : previous.filter((id) => id !== offer.id),
                    );
                  }}
                />
                <span>{name}</span>
                <strong>{formatCents(offer.priceCents)}</strong>
              </label>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="feature-card" aria-live="polite">
        <h2>
          <Wallet size={19} /> Sample cost estimate
        </h2>
        <dl className="detail-list">
          <div>
            <dt>Selected parts</dt>
            <dd>{selected.length}</dd>
          </div>
          <div>
            <dt>Parts subtotal</dt>
            <dd>{formatCents(cost.subtotalCents)}</dd>
          </div>
          <div>
            <dt>Shipping</dt>
            <dd>
              {cost.shippingCents === null
                ? "Unknown"
                : formatCents(cost.shippingCents)}
            </dd>
          </div>
          <div>
            <dt>Estimated tax</dt>
            <dd>Unknown</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>Pending shipping and tax</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
