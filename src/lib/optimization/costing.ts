import type { Draft } from "@/lib/catalog/draft";
import { plannedAccessories } from "@/lib/hardware/accessories";
import { matchesSellerAndRetailer } from "@/lib/retailers/provider";
import { knownShipping, meetsShippingPolicy } from "@/lib/retailers/shipping";
import { purchasePlansFor, type Order } from "@/lib/retailers/purchase-plans";
import type { RetailerResult } from "@/schemas/retailer";
import type { UserPreferences } from "@/types/domain";
import type { OptimizationContext, OptimizerOffer } from "./context";
import type { OfferClass, OptimizedBuild, PurchaseLine } from "./result";

const defaultAge = 24 * 60 * 60 * 1_000;
export type ReviewOffer = {
  status: OfferClass;
  concerns: string[];
  shipping: number | null;
};
const ineligible = (reason: string): ReviewOffer => ({
  status: "ineligible",
  concerns: [reason],
  shipping: null,
});

export function reviewOffer(
  quote: OptimizerOffer,
  prefs: UserPreferences,
  now: number,
  quantity: number,
): ReviewOffer {
  const { offer } = quote;
  const received = Date.parse(offer.source.retrievedAt);
  const expiry = offer.source.expiresAt
    ? Date.parse(offer.source.expiresAt)
    : received + defaultAge;
  if (received > now || expiry <= now)
    return {
      status: "expired",
      concerns: ["Price evidence is stale or dated in the future."],
      shipping: null,
    };
  if (!matchesSellerAndRetailer(offer, prefs))
    return ineligible(
      "Retailer, condition or seller conflicts with your preferences.",
    );
  if (
    offer.match.status !== "exact" &&
    !(offer.match.status === "probable" && quote.confirmedMatch)
  )
    return ineligible("Product match is unconfirmed.");
  if (
    offer.availability === "out-of-stock" ||
    (quote.availableQuantity !== undefined &&
      quote.availableQuantity < quantity)
  )
    return ineligible(
      "The offer is out of stock or has insufficient quantity.",
    );
  if (offer.membership && !prefs.memberships.includes(offer.membership))
    return ineligible("A required membership is absent.");
  if (
    offer.shippingStatus === "pickup-only" ||
    offer.shippingStatus === "unavailable" ||
    offer.homeDelivery === false
  )
    return ineligible("The offer does not support home delivery.");
  const shipping =
    offer.minimumOrderCents !== undefined ? null : knownShipping(offer, prefs);
  if (
    shipping !== null &&
    ((prefs.requireFreeHomeDelivery && shipping > 0) ||
      (prefs.maxShippingCents !== undefined &&
        shipping > prefs.maxShippingCents))
  )
    return ineligible(
      "The documented shipping charge exceeds the requirement.",
    );
  const shippingUncertain =
    shipping === null || !meetsShippingPolicy(offer, prefs);
  const availability =
    offer.availability !== "in-stock" ||
    (quantity > 1 && quote.availableQuantity === undefined);
  const concerns = [
    ...(shippingUncertain
      ? ["Home delivery charges or the requested ZIP still need confirmation."]
      : []),
    ...(availability
      ? ["Confirm availability for the required quantity."]
      : []),
    ...(offer.source.mode === "user"
      ? ["The price was entered by the user."]
      : []),
    ...(offer.source.mode === "demonstration"
      ? ["Fictional demonstration price."]
      : []),
  ];
  return {
    status: shippingUncertain
      ? "shipping-review"
      : availability
        ? "availability-review"
        : offer.source.mode === "user"
          ? "user-entered"
          : "eligible",
    concerns,
    shipping: shippingUncertain ? null : shipping,
  };
}

export const compareText = (a: string, b: string) =>
  a < b ? -1 : a > b ? 1 : 0;
export function budgetBounds(context: OptimizationContext) {
  const ceiling = context.requirements.budgetCents;
  const planning = context.requirements.planning;
  const exclusive = planning?.budgetCeilingExclusive === true;
  return {
    ceiling,
    exclusive,
    authorized: ceiling + (planning?.budgetFlexibilityCents ?? 0),
    floor: planning?.budgetFloorCents,
  };
}
export function overBudget(
  value: number,
  authorized: number,
  exclusive: boolean,
) {
  return exclusive ? value >= authorized : value > authorized;
}

function sumKnown(
  lines: PurchaseLine[],
  field:
    | "itemCents"
    | "shippingCents"
    | "taxCents"
    | "priorCents"
    | "replacementCents",
) {
  return lines.every((line) => line[field] !== null)
    ? lines.reduce((sum, line) => sum + (line[field] ?? 0), 0)
    : null;
}

export function buildCosts(context: OptimizationContext) {
  const ownership = new Map(context.owned.map((item) => [item.part.id, item]));
  const accessories = plannedAccessories(context.options);
  const byPart = new Map<string, OptimizerOffer[]>();
  for (const quote of context.offers) {
    const list = byPart.get(quote.offer.componentId) ?? [];
    list.push(quote);
    byPart.set(quote.offer.componentId, list);
  }
  const now = Date.parse(context.evaluatedAt);
  const prefs = context.requirements.preferences;
  const bounds = budgetBounds(context);
  const planning = context.requirements.planning;
  const evidence = context.options.purchasePlans ?? [];
  const promotionParts = new Set(
    evidence.flatMap(({ items }) =>
      items.map(({ componentId }) => componentId),
    ),
  );
  const rejected = new Map<string, Set<OfferClass>>();
  const viable = (componentId: string, quantity: number) =>
    (byPart.get(componentId) ?? []).flatMap((raw) => {
      const quote = {
        ...raw,
        availableQuantity: raw.availableQuantity ?? raw.offer.checkedQuantity,
      };
      const review = reviewOffer(quote, prefs, now, quantity);
      if (review.status === "ineligible" || review.status === "expired") {
        const list = rejected.get(componentId) ?? new Set<OfferClass>();
        list.add(review.status);
        rejected.set(componentId, list);
        return [];
      }
      return [{ quote, review }];
    });
  function partFloor(componentId: string, quantity: number) {
    if (promotionParts.has(componentId)) return 0;
    const purchase = Math.max(
      0,
      quantity - (ownership.get(componentId)?.quantity ?? 0),
    );
    if (!purchase) return 0;
    // Include every usable review offer in the floor. Missing quotes contribute zero only for pruning.
    const list = viable(componentId, purchase);
    return list.length
      ? Math.min(...list.map(({ quote }) => quote.offer.priceCents * purchase))
      : 0;
  }
  function lines(
    draft: Draft,
    preferConfirmed: boolean,
    basis: "budget" | "items" | "delivered" = "budget",
  ): PurchaseLine[] {
    const purchases = [
      ...draft.map(({ part, quantity }) => ({
        part,
        quantity,
        accessoryOwned: undefined,
      })),
      ...accessories.map(({ part, quantity, owned }) => ({
        part,
        quantity,
        accessoryOwned: Math.max(
          owned,
          context.acquiredAccessories?.[part.id] ?? 0,
        ),
      })),
    ];
    return purchases.map(({ part, quantity, accessoryOwned }) => {
      const stock = ownership.get(part.id);
      const owned = Math.min(quantity, accessoryOwned ?? stock?.quantity ?? 0);
      const purchase = quantity - owned;
      const base = {
        componentId: part.id,
        quantity,
        owned,
        purchase,
        priorCents: owned
          ? stock?.incurredPerUnitCents === undefined
            ? null
            : stock.incurredPerUnitCents * owned
          : 0,
        replacementCents: owned
          ? stock?.replacementPerUnitCents === undefined
            ? null
            : stock.replacementPerUnitCents * owned
          : 0,
      };
      if (!purchase)
        return {
          ...base,
          concerns: [],
          itemCents: 0,
          shippingCents: 0,
          taxCents: 0,
        };
      const candidates = viable(part.id, purchase);
      const eligible = candidates.filter(
        ({ review }) =>
          review.status === "eligible" || review.status === "user-entered",
      );
      const list = preferConfirmed && eligible.length ? eligible : candidates;
      function effectivePrice(offer: RetailerResult, review: ReviewOffer) {
        if (basis === "items") return offer.priceCents;
        if (basis === "delivered")
          return offer.priceCents + (review.shipping ?? Infinity);
        return (
          offer.priceCents +
          (planning?.includesShipping === false ? 0 : (review.shipping ?? 0)) +
          (planning?.includesTax === true ? (offer.taxCents ?? 0) : 0)
        );
      }
      list.sort(
        (a, b) =>
          effectivePrice(a.quote.offer, a.review) -
            effectivePrice(b.quote.offer, b.review) ||
          a.review.concerns.length - b.review.concerns.length ||
          compareText(a.quote.offer.id, b.quote.offer.id),
      );
      const best = list[0];
      if (!best)
        return {
          ...base,
          itemCents: null,
          shippingCents: null,
          taxCents: null,
          concerns: rejected.has(part.id)
            ? [
                "No current eligible offer. Recorded quotes are expired or conflict with your requirements.",
              ]
            : ["No current quote for this part."],
        };
      const { offer } = best.quote;
      return {
        ...base,
        offer,
        offerClass: best.review.status,
        concerns: best.review.concerns,
        itemCents: offer.priceCents * purchase,
        shippingCents:
          best.review.shipping === null
            ? null
            : best.review.shipping * purchase,
        taxCents:
          offer.taxCents === undefined ? null : offer.taxCents * purchase,
      };
    });
  }
  function summarize(
    purchases: PurchaseLine[],
    orders: Order[] = [],
  ): Pick<OptimizedBuild, "budget" | "cost" | "purchases" | "orders"> {
    const subtotal = sumKnown(purchases, "itemCents");
    const pricedSubtotal = purchases.reduce(
      (sum, line) => sum + (line.itemCents ?? 0),
      0,
    );
    const shipping = sumKnown(purchases, "shippingCents");
    const knownShipping = purchases.reduce(
      (sum, line) => sum + (line.shippingCents ?? 0),
      0,
    );
    const observedTax = sumKnown(purchases, "taxCents");
    const estimatedTax =
      observedTax ??
      (context.taxBasisPoints !== undefined && subtotal !== null
        ? Number(
            (BigInt(subtotal) * BigInt(context.taxBasisPoints) +
              BigInt(5_000)) /
              BigInt(10_000),
          )
        : null);
    const knownDelivered =
      subtotal !== null && shipping !== null ? subtotal + shipping : null;
    const includeShipping = planning?.includesShipping;
    const includeTax = planning?.includesTax;
    const reasons = new Set<string>();
    if (subtotal === null) reasons.add("Some required purchases are unpriced.");
    if (purchases.some((line) => line.offerClass === "shipping-review"))
      reasons.add(
        "Shipping eligibility or the delivery ZIP needs confirmation.",
      );
    if (
      purchases.some(
        (line) =>
          line.offerClass === "availability-review" ||
          line.concerns.some((c) => c.includes("availability")),
      )
    )
      reasons.add("Stock or order quantity needs confirmation.");
    if (includeShipping === undefined && shipping !== 0)
      reasons.add("Confirm whether shipping is included in your ceiling.");
    if (includeShipping === true && shipping === null)
      reasons.add("The included shipping charge is incomplete.");
    if (includeTax === undefined && estimatedTax !== 0)
      reasons.add("Confirm whether tax is included in your ceiling.");
    if (includeTax === true && estimatedTax === null)
      reasons.add("The included tax amount is unknown.");
    const amount =
      subtotal !== null &&
      (includeShipping === false || shipping !== null) &&
      (includeTax === false || estimatedTax !== null) &&
      (includeShipping !== undefined || shipping === 0) &&
      (includeTax !== undefined || estimatedTax === 0)
        ? subtotal +
          (includeShipping === false ? 0 : (shipping ?? 0)) +
          (includeTax === false ? 0 : (estimatedTax ?? 0))
        : null;
    const lower =
      pricedSubtotal +
      (includeShipping === true ? knownShipping : 0) +
      (includeTax === true
        ? purchases.reduce((sum, line) => sum + (line.taxCents ?? 0), 0)
        : 0);
    const usingFlexibility =
      amount !== null && overBudget(amount, bounds.ceiling, bounds.exclusive);
    // A planning tax estimate can flag an overage while a documented lower bound proves a violation.
    const taxEstimated =
      includeTax === true && observedTax === null && estimatedTax !== null;
    const provisionalOffers = purchases.some(
      (line) =>
        line.offerClass === "shipping-review" ||
        line.offerClass === "availability-review",
    );
    const confirmedViolation =
      overBudget(lower, bounds.authorized, bounds.exclusive) ||
      (amount !== null &&
        !taxEstimated &&
        !provisionalOffers &&
        (overBudget(amount, bounds.authorized, bounds.exclusive) ||
          (bounds.floor !== undefined && amount < bounds.floor)));
    if (confirmedViolation)
      reasons.add(
        bounds.floor !== undefined && amount !== null && amount < bounds.floor
          ? "The priced configuration is below the requested spending range."
          : "Known charges exceed the authorized ceiling.",
      );
    const estimatedViolation =
      amount !== null &&
      taxEstimated &&
      (overBudget(amount, bounds.authorized, bounds.exclusive) ||
        (bounds.floor !== undefined && amount < bounds.floor));
    if (estimatedViolation)
      reasons.add(
        "The tax estimate puts this configuration outside the budget range.",
      );
    if (usingFlexibility && !confirmedViolation && !estimatedViolation)
      reasons.add(
        "This configuration would use explicitly authorized budget flexibility.",
      );
    const userPrices =
      purchases.some((line) => line.offer?.source.mode === "user") ||
      orders.some(({ source }) => source === "owner-checked");
    if (userPrices)
      reasons.add("This budget uses user-entered price evidence.");
    if (orders.length)
      reasons.add(
        "Order charges use checked bundle or combined-cart terms. Confirm at checkout.",
      );
    const status = confirmedViolation
      ? "violation"
      : amount === null || provisionalOffers || estimatedViolation
        ? "unresolved"
        : taxEstimated || userPrices
          ? "estimated"
          : "verified";
    return {
      purchases,
      orders: orders.length ? orders : undefined,
      budget: {
        status,
        ceilingCents: bounds.ceiling,
        exclusive: bounds.exclusive,
        authorizedCeilingCents: bounds.authorized,
        lowerTargetCents: bounds.floor,
        usingFlexibility: usingFlexibility && !confirmedViolation,
        pricedSubtotalCents: pricedSubtotal,
        knownShippingCents: knownShipping,
        budgetAmountCents: amount,
        knownLowerBoundCents: lower,
        knownDeliveredCents: knownDelivered,
        ownedPriorCents: sumKnown(purchases, "priorCents"),
        ownedReplacementCents: sumKnown(purchases, "replacementCents"),
        reasons: [...reasons],
      },
      cost: {
        currency: "USD",
        subtotalCents: pricedSubtotal,
        shippingCents: shipping,
        estimatedTaxCents: estimatedTax,
        totalCents:
          knownDelivered !== null && estimatedTax !== null
            ? knownDelivered + estimatedTax
            : null,
      },
    };
  }
  function plans(individual: PurchaseLine[], draft: Draft) {
    return purchasePlansFor(
      individual,
      evidence,
      prefs,
      now,
      (line, plan) => {
        const matches = (byPart.get(line.componentId) ?? []).filter((quote) => {
          const { offer } = quote;
          const review = reviewOffer(
            quote,
            {
              ...prefs,
              requireFreeHomeDelivery: false,
              maxShippingCents: undefined,
            },
            now,
            line.purchase,
          );
          return (
            review.status !== "expired" &&
            review.status !== "ineligible" &&
            offer.retailerId === plan.retailerId &&
            offer.seller?.trim().toLowerCase() === plan.seller.toLowerCase() &&
            offer.marketplace === plan.marketplace &&
            offer.condition === plan.condition &&
            offer.match.status === "exact" &&
            offer.availability === "in-stock" &&
            (line.purchase === 1 ||
              (quote.availableQuantity ?? offer.checkedQuantity ?? 0) >=
                line.purchase)
          );
        });
        matches.sort(
          (a, b) =>
            a.offer.priceCents - b.offer.priceCents ||
            compareText(a.offer.id, b.offer.id),
        );
        const match = matches[0];
        return (
          match && {
            ...line,
            offer: match.offer,
            itemCents: match.offer.priceCents * line.purchase,
          }
        );
      },
      draft.length > 0 &&
        draft.every(({ part }) => part.source.mode === "demonstration"),
    );
  }
  return {
    partFloor,
    purchasePlans: (draft: Draft) => {
      const result = plans(lines(draft, true, "delivered"), draft);
      const itemsFirst = lines(draft, false, "items");
      return {
        ...result,
        choices: [
          ...result.choices,
          {
            lines: itemsFirst,
            orders: [],
            orderCount: itemsFirst.filter(({ purchase }) => purchase).length,
          },
        ],
      };
    },
    priceCoverage: (componentId: string) =>
      viable(componentId, 1).some(
        ({ review }) =>
          review.status === "eligible" || review.status === "user-entered",
      ),
    budget(draft: Draft) {
      const verifiedFirst = summarize(lines(draft, true));
      if (evidence.length) {
        const candidates = plans(verifiedFirst.purchases, draft)
          .choices.slice(1)
          .map(({ lines, orders }) => summarize(lines, orders));
        const quality = {
          verified: 0,
          estimated: 0,
          unresolved: 1,
          violation: 2,
        };
        const order = [verifiedFirst, ...candidates].sort(
          (a, b) =>
            quality[a.budget.status] - quality[b.budget.status] ||
            (a.budget.budgetAmountCents ?? Infinity) -
              (b.budget.budgetAmountCents ?? Infinity) ||
            (a.budget.knownDeliveredCents ?? Infinity) -
              (b.budget.knownDeliveredCents ?? Infinity),
        );
        if (order[0].budget.status !== "violation") return order[0];
      }
      if (verifiedFirst.budget.status !== "violation") return verifiedFirst;
      const floorFirst = summarize(lines(draft, false));
      return floorFirst.budget.status === "violation"
        ? verifiedFirst
        : floorFirst;
    },
  };
}
