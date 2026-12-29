"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useManualDraft } from "@/components/builder/draft-store";
import { useCompatibilitySettings } from "@/components/builder/compatibility-store";
import { useCompatibilityReport } from "@/components/builder/manual-compatibility";
import { usePrivateBuild } from "@/components/tracking/session";
import { useOwnerPricing } from "@/components/retailers/manual-pricing";
import { costBuild, offerStillMatches } from "@/lib/retailers/build-cost";
import { formatCents } from "@/lib/validation/money";

export function EmptyCatalogBuildSummary({ owner }: { owner: boolean }) {
  const pricing = useOwnerPricing(owner);
  return <BuildSummary pricing={pricing} />;
}

export function BuildSummary({
  pricing,
  inBuilder = false,
}: {
  pricing: ReturnType<typeof useOwnerPricing>;
  inBuilder?: boolean;
}) {
  const draft = useManualDraft();
  const settings = useCompatibilitySettings();
  const report = useCompatibilityReport(draft);
  const { stock } = usePrivateBuild();
  const quantity = draft.reduce((sum, item) => sum + item.quantity, 0);
  const purchase = draft.flatMap((item) => {
    const remaining =
      item.quantity -
      (stock.find(({ part }) => part.id === item.part.id)?.quantity ?? 0);
    return remaining > 0 ? [{ ...item, quantity: remaining }] : [];
  });
  const purchaseQuantity = purchase.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  const owned = quantity - purchaseQuantity;
  const budget = settings.requirements?.budgetCents ?? null;
  const price = costBuild(
    purchase,
    pricing.offers,
    pricing.prefs,
    budget,
    null,
  );
  const ownedValue = draft.reduce((sum, item) => {
    const available =
      stock.find(({ part }) => part.id === item.part.id)?.quantity ?? 0;
    const offer = pricing.offers.find(
      (value) =>
        value.componentId === item.part.id &&
        offerStillMatches(value, pricing.prefs) &&
        value.availability === "in-stock" &&
        !value.source.expiresAt,
    );
    return sum + (offer?.priceCents ?? 0) * Math.min(available, item.quantity);
  }, 0);
  const unresolved = report.checks.filter(
    ({ blocksCompletion }) => blocksCompletion,
  ).length;
  return (
    <aside
      className={`catalog-build-summary ${inBuilder ? "builder-context" : ""}`}
      aria-label="Current build summary"
    >
      <details open={inBuilder}>
        <summary>
          <strong>Your build</strong>
          <span>
            {quantity} {quantity === 1 ? "part" : "parts"}
            {budget !== null ? ` · ${formatCents(budget)} budget` : ""}
            {quantity ? ` · ${price.unpriced} unpriced` : ""}
          </span>
        </summary>
        <dl>
          <div>
            <dt>Build budget</dt>
            <dd>{budget === null ? "Unset" : formatCents(budget)}</dd>
          </div>
          <div>
            <dt>Known item subtotal</dt>
            <dd>
              {purchaseQuantity > price.unpriced
                ? formatCents(price.subtotal)
                : "Unknown"}
            </dd>
          </div>
          <div>
            <dt>Known shipping</dt>
            <dd>
              {price.shipping ||
              (!price.unresolvedShipping && !price.unpriced && purchase.length)
                ? formatCents(price.shipping)
                : "Unknown"}
            </dd>
          </div>
          <div>
            <dt>Tax</dt>
            <dd>
              {price.tax === null || !purchase.length
                ? "Unconfirmed"
                : formatCents(price.tax)}
            </dd>
          </div>
          <div>
            <dt>Unpriced units</dt>
            <dd>{price.unpriced}</dd>
          </div>
          <div>
            <dt>Remaining budget</dt>
            <dd>
              {price.remaining === null
                ? "Unknown"
                : formatCents(price.remaining)}
            </dd>
          </div>
          {!!owned && (
            <div>
              <dt>Owned units</dt>
              <dd>{owned}</dd>
            </div>
          )}
          {!!ownedValue && (
            <div>
              <dt>Known item costs avoided</dt>
              <dd>{formatCents(ownedValue)}</dd>
            </div>
          )}
        </dl>
        <div className="build-summary-foot">
          <span>
            {quantity
              ? `${report.overall.replaceAll("-", " ")} · ${unresolved} mandatory checks open`
              : "Choose parts to check fit"}
          </span>
          {!inBuilder && (
            <Button asChild size="sm">
              <Link href="/builder/manual">Open builder</Link>
            </Button>
          )}
        </div>
      </details>
    </aside>
  );
}
