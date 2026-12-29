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
import { plannedAccessories } from "@/lib/hardware/accessories";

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
  const { stock, spentCents, build } = usePrivateBuild();
  const quantity = draft.reduce((sum, item) => sum + item.quantity, 0);
  const accessories = plannedAccessories(settings.options);
  const accessoryUnits = accessories.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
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
  const accessoryPurchases = accessories.flatMap(({ part, quantity, owned }) =>
    quantity > owned ? [{ part, quantity: quantity - owned }] : [],
  );
  const accessoryToBuy = accessoryPurchases.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  const totalPurchases = purchaseQuantity + accessoryToBuy;
  const owned = quantity + accessoryUnits - totalPurchases;
  const budget = settings.requirements?.budgetCents ?? null;
  const strict = settings.requirements?.planning?.budgetCeilingExclusive;
  const price = costBuild(
    [...purchase, ...accessoryPurchases],
    pricing.offers,
    pricing.prefs,
    budget === null ? null : Math.max(0, budget - spentCents),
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
            {accessoryUnits > 0 && ` · ${accessoryUnits} accessory units`}
            {budget !== null ? ` · ${formatCents(budget)} budget` : ""}
            {quantity || accessoryUnits ? ` · ${price.unpriced} unpriced` : ""}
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
              {totalPurchases > price.unpriced
                ? formatCents(price.subtotal)
                : "Unknown"}
            </dd>
          </div>
          {(build || spentCents > 0) && (
            <div>
              <dt>Actual spending</dt>
              <dd>{formatCents(spentCents)}</dd>
            </div>
          )}
          <div>
            <dt>New purchases with tax</dt>
            <dd>
              {price.total === null ? "Unconfirmed" : formatCents(price.total)}
            </dd>
          </div>
          <div>
            <dt>Categories selected</dt>
            <dd>{new Set(draft.map(({ part }) => part.kind)).size} of 8</dd>
          </div>
          <div>
            <dt>Known shipping</dt>
            <dd>
              {price.shipping ||
              (!price.unresolvedShipping && !price.unpriced && totalPurchases)
                ? formatCents(price.shipping)
                : "Unknown"}
            </dd>
          </div>
          <div>
            <dt>Tax</dt>
            <dd>
              {price.tax === null || !totalPurchases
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
              {budget !== null &&
              strict &&
              price.total !== null &&
              price.total + spentCents >= budget
                ? "Strict ceiling reached"
                : price.remaining === null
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
            {quantity || accessoryUnits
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
