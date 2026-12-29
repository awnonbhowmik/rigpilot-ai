"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useManualDraft } from "@/components/builder/draft-store";
import { useCompatibilitySettings } from "@/components/builder/compatibility-store";
import { compatibilityEngine } from "@/lib/compatibility/engine";
import {
  PartPrice,
  useOwnerPricing,
} from "@/components/retailers/manual-pricing";
import { useTracking } from "@/components/tracking/client";
import { formatCents } from "@/lib/validation/money";
import type { Component } from "@/types/domain";
import { AddToBuild } from "@/components/builder/add-to-build";
import { CatalogPrice, catalogPrice } from "./catalog-price";

function OwnerObservations({ id }: { id: string }) {
  const tracking = useTracking();
  const rows = tracking.value?.observations
    .filter(({ data }) => data.component.id === id)
    .slice(0, 5);
  return (
    <details>
      <summary>Owner price observations</summary>
      {rows?.length ? (
        <ul>
          {rows.map(({ id, data }) => (
            <li key={id}>
              {formatCents(data.itemCents)} ·{" "}
              {new Date(data.observedAt).toLocaleDateString()} · Shipping{" "}
              {data.shippingCents === null
                ? "unknown"
                : formatCents(data.shippingCents)}
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {tracking.error
            ? "Owner history unavailable."
            : "No saved observations for this variant."}
        </p>
      )}
    </details>
  );
}
export function ProductPurchase({
  part,
  owner,
  replace,
  fromPicker,
}: {
  part: Component;
  owner: boolean;
  replace?: string;
  fromPicker?: boolean;
}) {
  const draft = useManualDraft();
  const settings = useCompatibilitySettings();
  const pricing = useOwnerPricing(owner);
  const [at] = useState(Date.now);
  const single = !["memory", "storage"].includes(part.kind);
  const current = draft.find(
    ({ part: item }) =>
      item.kind === part.kind && (replace ? item.id === replace : single),
  );
  const replacement = replace ?? current?.part.id;
  const report = draft.length
    ? compatibilityEngine.evaluateCandidate(
        { draft, ...settings },
        part,
        replacement,
      )
    : undefined;
  return (
    <Card className="feature-card product-purchase">
      <h2>Build fit and pricing</h2>
      {report ? (
        <details>
          <summary>
            {report.status === "verified"
              ? "Verified applicable checks"
              : report.status === "incompatible"
                ? "Draft conflict"
                : "Additional evidence needed"}
          </summary>
          {report.reason && <p>{report.reason}</p>}
          <ul>
            {report.findings.slice(0, 8).map(({ rule, summary }) => (
              <li key={rule}>{summary}</li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="muted">Choose draft parts to check fit for this model.</p>
      )}
      <div className="part-actions">
        {replacement && replacement !== part.id ? (
          <AddToBuild
            part={part}
            replace={replacement}
            fromPicker={fromPicker}
          />
        ) : (
          <AddToBuild part={part} fromPicker={fromPicker} />
        )}
      </div>
      <CatalogPrice price={catalogPrice(part.id, pricing, at)} />
      {owner ? (
        <>
          <PartPrice part={part} pricing={pricing} />
          <OwnerObservations id={part.id} />
        </>
      ) : (
        <p className="muted">
          Sign in as the owner to check prices and review shipping.
        </p>
      )}
      {owner && (
        <div className="part-actions">
          <Button asChild size="sm" variant="outline">
            <Link href={`/watchlist?part=${part.id}`}>Watch price</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href={`/inventory?part=${part.id}`}>Add to inventory</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href={`/purchases?part=${part.id}`}>Record purchase</Link>
          </Button>
        </div>
      )}
    </Card>
  );
}
