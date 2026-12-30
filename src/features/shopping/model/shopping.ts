import type { CompatibilitySettings } from "@/features/compatibility/model/context";
import type { Draft } from "@/features/catalog/model/draft";
import {
  buildCosts,
  overBudget,
  reviewOffer,
} from "@/features/optimizer/model/costing";
import { optimizationContextSchema } from "@/features/optimizer/model/context";
import type { PurchaseLine } from "@/features/optimizer/model/result";
import { orderTotals, type PurchasePlan } from "@/lib/retailers/purchase-plans";
import type { RetailerResult } from "@/schemas/retailer";
import type { UserPreferences } from "@/types/domain";
import {
  acquiredAccessories,
  buildAcquisition,
  type AcquisitionRow,
} from "./acquisition";
import type { WatchData } from "../../owner/model/model";

export function shoppingCosts(
  draft: Draft,
  settings: CompatibilitySettings,
  acquisition: ReturnType<typeof buildAcquisition>,
  offers: RetailerResult[],
  preferences: UserPreferences,
  now: number,
) {
  const context = optimizationContextSchema.parse({
    ...settings,
    requirements: {
      budgetCents: 1,
      operatingSystem: "either",
      workload: "general",
      notes: "Shopping plan",
      lockedComponentIds: [],
      ...settings.requirements,
      preferences,
    },
    draft,
    owned: acquisition.rows.flatMap(({ part, quantity, remaining }) =>
      "source" in part && quantity > remaining
        ? [{ part, quantity: quantity - remaining }]
        : [],
    ),
    acquiredAccessories: acquiredAccessories(acquisition),
    components: [],
    offers: offers.map((offer) => ({
      offer,
      availableQuantity: offer.checkedQuantity,
    })),
    evaluatedAt: new Date(now).toISOString(),
  });
  return buildCosts(context).purchasePlans(draft);
}

export function purchaseGroups(plan: PurchasePlan) {
  const groups = new Map<
    string,
    { retailerId: string; seller?: string; lines: PurchaseLine[] }
  >();
  for (const line of plan.lines) {
    const offer = line.offer;
    if (!line.purchase || !offer || line.orderId) continue;
    // Missing seller and marketplace evidence never join an independently quoted item.
    const seller = offer.seller?.trim();
    const key = JSON.stringify([
      offer.retailerId,
      seller && offer.marketplace !== null ? seller.toLowerCase() : offer.id,
      offer.marketplace,
    ]);
    const group = groups.get(key) ?? {
      retailerId: offer.retailerId,
      seller,
      lines: [],
    };
    group.lines.push(line);
    groups.set(key, group);
  }
  return [...groups.entries()].map(([key, group]) => ({
    key,
    ...group,
    ...orderTotals({
      lines: group.lines,
      orders: [],
      orderCount: group.lines.length,
    }),
  }));
}

export function buyingAdvice(
  row: AcquisitionRow,
  quote: RetailerResult | undefined,
  watch: WatchData | undefined,
  preferences: UserPreferences,
  now: number,
  fitNeedsReview: boolean,
  remainingBudget: number | null,
  exclusive: boolean,
) {
  const review =
    quote &&
    reviewOffer(
      {
        offer: quote,
        availableQuantity: quote.checkedQuantity,
        confirmedMatch: false,
      },
      preferences,
      now,
      row.remaining,
    );
  const admitted =
    review?.status === "eligible" || review?.status === "user-entered";
  const delivered =
    quote && admitted && review.shipping !== null
      ? quote.priceCents + review.shipping
      : null;
  const exceedsBudget =
    quote &&
    admitted &&
    remainingBudget !== null &&
    overBudget(
      (delivered ?? quote.priceCents) * row.remaining,
      remainingBudget,
      exclusive,
    );
  const heldForTarget =
    quote &&
    watch &&
    ((watch.maxItemCents !== undefined &&
      quote.priceCents > watch.maxItemCents) ||
      (watch.maxDeliveredCents !== undefined &&
        (delivered === null || delivered > watch.maxDeliveredCents)));
  const status = row.paid[0]?.purchase.data.status;
  let acquisition: string;
  if (!row.remaining && row.installed) acquisition = "Installed";
  else if (!row.remaining && row.owned >= row.quantity)
    acquisition = "Already owned";
  else if (status) acquisition = status[0].toUpperCase() + status.slice(1);
  else if (row.returned) acquisition = "Returned";
  else if (row.cancelled) acquisition = "Cancelled";
  else if (
    quote &&
    (fitNeedsReview || !admitted || exceedsBudget || heldForTarget)
  )
    acquisition = "Requires verification";
  else if (
    watch &&
    !watch.paused &&
    (!quote ||
      (watch.targetCents !== undefined && quote.priceCents > watch.targetCents))
  )
    acquisition = "Watching price";
  else if (quote && admitted && !fitNeedsReview)
    acquisition = "Ready to purchase";
  else acquisition = "Selected but unpriced";

  const advice = !row.remaining
    ? "Required quantity covered"
    : fitNeedsReview
      ? "Resolve fit before committing to this part"
      : exceedsBudget
        ? "Known charges exceed the remaining allowance"
        : heldForTarget
          ? "A confirmed price within your maximum is needed"
          : review && !admitted
            ? review.concerns[0]
            : watch?.urgency === "needed"
              ? "Owner priority: needed"
              : watch?.waitAllowed &&
                  quote &&
                  watch.targetCents !== undefined &&
                  quote.priceCents > watch.targetCents
                ? "Owner is willing to wait for the target"
                : quote &&
                    admitted &&
                    watch?.targetCents !== undefined &&
                    quote.priceCents <= watch.targetCents
                  ? "Current checked price meets the item target"
                  : "Verify availability and checkout terms before ordering";
  return { acquisition, advice, delivered, review };
}
