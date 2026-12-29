"use client";

import { useState } from "react";
import { useCompatibilitySettings } from "@/features/compatibility/compatibility-store";
import { Card } from "@/components/ui/card";
import type { Draft } from "@/features/catalog/model/draft";
import { optimizationContextSchema } from "@/features/optimizer/model/context";
import { buildCosts } from "@/features/optimizer/model/costing";
import { formatCents } from "@/lib/validation/money";
import { useOptimizerSession } from "./session";

export function AppliedOptimizationCosts({ draft }: { draft: Draft }) {
  const { applied } = useOptimizerSession();
  const { requirements, options } = useCompatibilitySettings();
  const [viewedAt, setViewedAt] = useState(() => new Date().toISOString());
  if (!applied || !requirements || !draft.length) return null;

  const input = optimizationContextSchema.safeParse({
    ...applied.input,
    requirements,
    options,
    draft,
    evaluatedAt:
      viewedAt < applied.input.evaluatedAt
        ? applied.input.evaluatedAt
        : viewedAt,
    offers: applied.input.offers?.filter(
      ({ offer }) => offer.source.mode === "user",
    ),
  });
  if (!input.success) return null;
  const { budget, cost, purchases } = buildCosts(input.data).budget(draft);
  return (
    <Card className="feature-card">
      <h2>Optimizer purchase estimate</h2>
      <p>
        Owned units are excluded from new purchases. Owner shopping selections
        have a separate price summary.
      </p>
      <dl className="detail-list">
        <div>
          <dt>Known item charges</dt>
          <dd>{formatCents(budget.pricedSubtotalCents)}</dd>
        </div>
        <div>
          <dt>Shipping</dt>
          <dd>
            {cost.shippingCents === null
              ? "Pending"
              : formatCents(cost.shippingCents)}
          </dd>
        </div>
        <div>
          <dt>Tax</dt>
          <dd>
            {cost.estimatedTaxCents === null
              ? "Pending"
              : formatCents(cost.estimatedTaxCents)}
          </dd>
        </div>
        <div>
          <dt>Estimated amount</dt>
          <dd>
            {budget.budgetAmountCents === null
              ? "Pending"
              : formatCents(budget.budgetAmountCents)}
          </dd>
        </div>
        <div>
          <dt>Owned units reused</dt>
          <dd>{purchases.reduce((total, line) => total + line.owned, 0)}</dd>
        </div>
      </dl>
      {!!budget.reasons.length && (
        <ul>
          {budget.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => setViewedAt(new Date().toISOString())}
      >
        Recheck quote freshness
      </button>
    </Card>
  );
}
