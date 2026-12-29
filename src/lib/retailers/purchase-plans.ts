import type { PurchaseOffer } from "@/schemas/purchasing";
import type { PurchaseLine } from "@/lib/optimization/result";
import type { UserPreferences } from "@/types/domain";

export type Order = {
  id: string;
  label: string;
  kind: "bundle" | "cart";
  retailerId: string;
  seller: string;
  items: PurchaseOffer["items"];
  itemCents: number;
  shippingCents: number | null;
  taxCents: number | null;
  discountCents: number;
  source: PurchaseOffer["source"];
  note: string;
};
export type PurchasePlan = {
  lines: PurchaseLine[];
  orders: Order[];
  orderCount: number;
};
const sum = (
  lines: PurchaseLine[],
  field: "itemCents" | "shippingCents" | "taxCents",
) =>
  lines.every((line) => line[field] !== null)
    ? lines.reduce((total, line) => total + (line[field] ?? 0), 0)
    : null;
const key = (name: string | undefined) => name?.trim().toLowerCase();

export function purchasePlansFor(
  individual: PurchaseLine[],
  evidence: readonly PurchaseOffer[],
  prefs: UserPreferences,
  now: number,
  quote: (item: PurchaseLine, plan: PurchaseOffer) => PurchaseLine | undefined,
  fixture = false,
) {
  const needed = new Map(
    individual
      .filter(({ purchase }) => purchase)
      .map((line) => [line.componentId, line]),
  );
  const rejected: string[] = [];
  const valid = evidence.flatMap((plan) => {
    const fail = (reason: string) => {
      rejected.push(`${plan.label}: ${reason}`);
      return [];
    };
    if ((plan.source === "test-fixture") !== fixture)
      return fail("Source does not apply to this build.");
    if (Date.parse(plan.checkedAt) > now || Date.parse(plan.expiresAt) <= now)
      return fail("The promotion is expired or dated in the future.");
    if (
      !prefs.allowedRetailers.includes(plan.retailerId) ||
      prefs.excludedRetailers.includes(plan.retailerId) ||
      !prefs.conditions.includes(plan.condition) ||
      (plan.marketplace && !prefs.allowMarketplace) ||
      (plan.membership && !prefs.memberships.includes(plan.membership))
    )
      return fail(
        "Retailer, seller, condition or membership conflicts with the build preferences.",
      );
    if (
      !plan.homeDelivery ||
      plan.availability !== "in-stock" ||
      (prefs.deliveryZip && prefs.deliveryZip !== plan.zip)
    )
      return fail(
        "Stock and home delivery to the requested ZIP need confirmation.",
      );
    const matched = plan.items.flatMap(({ componentId, quantity }) => {
      const line = needed.get(componentId);
      return line?.purchase === quantity ? [line] : [];
    });
    if (matched.length !== plan.items.length)
      return fail(
        "The exact quantities must cover the remaining units without buying duplicates of owned or selected products.",
      );
    const quotes =
      plan.kind === "cart"
        ? matched.flatMap((line) => {
            const found = quote(line, plan);
            const offer = found?.offer;
            return found &&
              offer &&
              offer.match.status === "exact" &&
              offer.retailerId === plan.retailerId &&
              key(offer.seller) === key(plan.seller) &&
              offer.marketplace === plan.marketplace &&
              offer.condition === plan.condition &&
              offer.availability === "in-stock" &&
              found.itemCents !== null
              ? [found]
              : [];
          })
        : [];
    if (plan.kind === "cart" && quotes.length !== matched.length)
      return fail(
        "Every cart item needs a current exact quote from this seller and the same condition.",
      );
    const gross =
      plan.kind === "bundle"
        ? plan.bundlePriceCents
        : (sum(quotes, "itemCents") ?? 0);
    if (gross < (plan.minimumOrderCents ?? 0))
      return fail("The order does not reach the documented minimum.");
    const coupon = plan.kind === "cart" ? plan.coupon : undefined;
    const discountCents =
      coupon?.confirmed &&
      gross >= (coupon.minimumCents ?? 0) &&
      coupon.discountCents < gross
        ? coupon.discountCents
        : 0;
    const itemCents = gross - discountCents;
    const clearsThreshold =
      plan.freeThresholdCents !== undefined &&
      itemCents >= plan.freeThresholdCents;
    const shippingCents = !plan.zip
      ? null
      : clearsThreshold
        ? 0
        : plan.shippingCents;
    if (
      prefs.requireFreeHomeDelivery &&
      (shippingCents !== 0 ||
        !prefs.deliveryZip ||
        plan.zip !== prefs.deliveryZip)
    )
      return fail("Free home delivery for the requested ZIP is unconfirmed.");
    if (
      prefs.maxShippingCents !== undefined &&
      (shippingCents === null || shippingCents > prefs.maxShippingCents)
    )
      return fail("The order does not meet the maximum shipping requirement.");
    const order: Order = {
      id: plan.id,
      label: plan.label,
      kind: plan.kind,
      retailerId: plan.retailerId,
      seller: plan.seller,
      items: plan.items,
      itemCents,
      shippingCents,
      taxCents: plan.taxCents,
      discountCents,
      source: plan.source,
      note: clearsThreshold
        ? "Reviewed shipping threshold applies after discounts."
        : coupon && !discountCents
          ? "Coupon omitted because its eligibility was unconfirmed."
          : "Owner-entered offer. Confirm at checkout.",
    };
    return [{ order, group: plan.promotionGroup, matched }];
  });
  const base: PurchasePlan = {
    lines: individual,
    orders: [],
    orderCount: individual.filter(({ purchase }) => purchase).length,
  };
  const choices = [base];
  // The schema caps the search at eight promotions, or 256 possible subsets.
  function search(
    start: number,
    lines: PurchaseLine[],
    orders: Order[],
    occupied: ReadonlySet<string>,
    groups: ReadonlySet<string>,
  ) {
    for (let index = start; index < valid.length; index++) {
      const { order, group, matched } = valid[index];
      if (
        (group && groups.has(group)) ||
        matched.some(({ componentId }) => occupied.has(componentId))
      )
        continue;
      const ids = matched.map(({ componentId }) => componentId);
      const next = lines.map((line) =>
        !ids.includes(line.componentId)
          ? line
          : {
              ...line,
              offer: undefined,
              orderId: order.id,
              offerClass:
                order.shippingCents === null
                  ? ("shipping-review" as const)
                  : ("user-entered" as const),
              concerns: [order.note],
              itemCents: line.componentId === ids[0] ? order.itemCents : 0,
              shippingCents:
                line.componentId === ids[0] ? order.shippingCents : 0,
              taxCents: line.componentId === ids[0] ? order.taxCents : 0,
            },
      );
      const nextOrders = [...orders, order];
      choices.push({
        lines: next,
        orders: nextOrders,
        orderCount:
          base.orderCount -
          nextOrders.reduce((total, item) => total + item.items.length - 1, 0),
      });
      search(
        index + 1,
        next,
        nextOrders,
        new Set([...occupied, ...ids]),
        group ? new Set([...groups, group]) : groups,
      );
    }
  }
  search(0, individual, [], new Set(), new Set());
  return { choices, rejected };
}

export function orderTotals(plan: PurchasePlan) {
  const items = sum(plan.lines, "itemCents"),
    shipping = sum(plan.lines, "shippingCents"),
    tax = sum(plan.lines, "taxCents");
  return {
    items,
    shipping,
    tax,
    delivered: items === null || shipping === null ? null : items + shipping,
    total:
      items === null || shipping === null || tax === null
        ? null
        : items + shipping + tax,
  };
}
