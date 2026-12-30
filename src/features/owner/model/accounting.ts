import { draftSchema, type Draft } from "@/features/catalog/model/draft";
import { plannedAccessories } from "@/lib/hardware/accessories";
import {
  catalogHardwareId,
  componentOf,
  reusable,
  type Allocation,
  type SavedAdjustment,
  type SavedBuild,
  type SavedInventory,
  type SavedPurchase,
} from "./model";

export type Ledger = {
  purchases: SavedPurchase[];
  adjustments: SavedAdjustment[];
  allocations: Allocation[];
  inventory: SavedInventory[];
};

export function paidAmount(data: SavedPurchase["data"]) {
  return (
    data.unitPriceCents * data.quantity +
    (data.shippingCents ?? 0) +
    (data.taxCents ?? 0) -
    data.discountCents
  );
}
export function purchaseBalance(
  item: SavedPurchase,
  adjustments: SavedAdjustment[],
) {
  const entries = adjustments.filter(({ data }) => data.purchaseId === item.id);
  const remainingUnits =
    item.data.quantity -
    entries.reduce((sum, { data }) => sum + data.quantity, 0);
  const refundCents = entries.reduce(
    (sum, { data }) => sum + data.refundCents,
    0,
  );
  const actualCents =
    item.data.status === "planned" ? 0 : paidAmount(item.data) - refundCents;
  return {
    remainingUnits,
    refundCents,
    actualCents,
    plannedCents:
      item.paymentStatus === "planned"
        ? Math.round(
            (paidAmount(item.data) * remainingUnits) / item.data.quantity,
          )
        : 0,
  };
}

export function availableUnits(
  item: SavedInventory,
  allocations: Allocation[],
  buildId?: string,
) {
  if (!reusable(item.data)) return 0;
  const forBuild = allocations.find(
    (row) => row.inventoryId === item.id && row.buildId === buildId,
  );
  if (item.data.status === "reserved" || item.data.status === "installed")
    return forBuild?.quantity ?? 0;
  return (
    item.data.quantity -
    allocations
      .filter((row) => row.inventoryId === item.id && row.buildId !== buildId)
      .reduce((sum, row) => sum + row.quantity, 0)
  );
}

export function buildBudget(build: SavedBuild, ledger: Ledger) {
  const purchases = ledger.purchases.filter(
    ({ data }) => data.buildId === build.id,
  );
  const spending = purchases.map((row) => ({
    row,
    ...purchaseBalance(row, ledger.adjustments),
  }));
  const spentCents = spending.reduce((sum, item) => sum + item.actualCents, 0);
  const owned = ledger.allocations
    .filter(({ buildId }) => buildId === build.id)
    .flatMap((allocation) => {
      const item = ledger.inventory.find(
        ({ id }) => id === allocation.inventoryId,
      );
      const partId =
        item && reusable(item.data) && catalogHardwareId(item.data.hardware);
      return partId && item
        ? [{ item, partId, quantity: allocation.quantity }]
        : [];
    });
  const requirements = build.data.settings.requirements;
  const originalCeiling = requirements?.budgetCents;
  const plan = requirements?.planning;
  const ceiling =
    originalCeiling === undefined
      ? undefined
      : originalCeiling + (plan?.budgetFlexibilityCents ?? 0);
  let unpriced = 0;
  let knownRemainingCents = 0;
  let purchased = 0;
  let complete = 0;
  let outstandingPlannedCents = 0;
  let units = 0;
  const planned = [
    ...build.data.draft.map(({ part, quantity }) => ({
      part,
      quantity,
      baselineOwned: 0,
    })),
    ...plannedAccessories(build.data.settings.options).map(
      ({ part, quantity, owned }) => ({ part, quantity, baselineOwned: owned }),
    ),
  ];
  for (const { part, quantity, baselineOwned } of planned) {
    units += quantity;
    const matching = spending.filter(
      ({ row }) => catalogHardwareId(row.data.hardware) === part.id,
    );
    const acquired = matching
      .filter(({ row }) => row.data.status !== "planned")
      .reduce((sum, row) => sum + row.remainingUnits, 0);
    const received = matching
      .filter(({ row }) => ["delivered", "installed"].includes(row.data.status))
      .reduce((sum, row) => sum + row.remainingUnits, 0);
    const allocated = owned
      .filter(
        (row) =>
          row.partId === part.id &&
          !matching.some(
            ({ row: purchase }) => purchase.id === row.item.purchaseId,
          ),
      )
      .reduce((sum, row) => sum + row.quantity, 0);
    const reused = Math.max(baselineOwned, allocated);
    purchased += Math.min(quantity, acquired);
    complete += Math.min(quantity, received + reused);
    let remaining = Math.max(0, quantity - acquired - reused);
    for (const item of matching.filter(
      ({ row, remainingUnits }) =>
        row.paymentStatus === "planned" && remainingUnits > 0,
    )) {
      if (item.remainingUnits > remaining) continue;
      remaining -= item.remainingUnits;
      outstandingPlannedCents += item.plannedCents;
      if (
        item.row.data.shippingCents === null ||
        item.row.data.taxCents === null
      )
        unpriced += item.remainingUnits;
    }
    const estimate = build.data.estimates.find(
      ({ componentId }) => componentId === part.id,
    );
    if (
      remaining &&
      estimate &&
      (plan?.includesShipping === false || estimate.shippingCents !== null) &&
      (plan?.includesTax === false || estimate.taxCents !== null)
    ) {
      knownRemainingCents +=
        remaining *
        (estimate.itemCents +
          (plan?.includesShipping === false
            ? 0
            : (estimate.shippingCents ?? 0)) +
          (plan?.includesTax === false ? 0 : (estimate.taxCents ?? 0)));
    } else {
      unpriced += remaining;
    }
  }
  const projectedCents = unpriced
    ? null
    : spentCents + outstandingPlannedCents + knownRemainingCents;
  const exclusive = plan?.budgetCeilingExclusive === true;
  const knownLowerBoundCents =
    spentCents + outstandingPlannedCents + knownRemainingCents;
  return {
    originalCeiling,
    ceiling,
    exclusive,
    spentCents,
    outstandingPlannedCents,
    knownRemainingCents,
    unpriced,
    remainingCents: ceiling === undefined ? null : ceiling - spentCents,
    projectedCents,
    knownLowerBoundCents,
    excessCents:
      ceiling === undefined
        ? null
        : Math.max(0, knownLowerBoundCents - ceiling + Number(exclusive)),
    purchasedPercent: units ? Math.round((purchased / units) * 100) : 0,
    completePercent: units ? Math.round((complete / units) * 100) : 0,
  };
}

export function optimizationStock(
  build: SavedBuild | undefined,
  ledger: Ledger,
  selected: { id: string; quantity: number }[],
) {
  const byPart = new Map<
    string,
    {
      part: NonNullable<ReturnType<typeof componentOf>>;
      quantity: number;
      incurredPerUnitCents?: number;
    }
  >();
  function add(
    id: string,
    part: NonNullable<ReturnType<typeof componentOf>>,
    quantity: number,
    cents?: number,
  ) {
    const previous = byPart.get(id);
    byPart.set(id, {
      part,
      quantity: (previous?.quantity ?? 0) + quantity,
      incurredPerUnitCents:
        previous === undefined
          ? cents
          : cents === previous.incurredPerUnitCents
            ? cents
            : undefined,
    });
  }
  const used = new Set<string>();
  for (const pick of selected) {
    const item = ledger.inventory.find(({ id }) => id === pick.id);
    const part = item && componentOf(item.data.hardware);
    if (
      !part ||
      used.has(pick.id) ||
      !Number.isInteger(pick.quantity) ||
      pick.quantity < 1 ||
      pick.quantity > availableUnits(item, ledger.allocations, build?.id)
    )
      throw new Error("An inventory selection exceeds the available units.");
    used.add(pick.id);
    add(part.id, part, pick.quantity, item.data.unitCostCents);
  }
  // Active purchases stay fixed even before delivery. An intake linked to a paid line is counted only once.
  const pinned: Draft = (build?.data.draft ?? []).filter(
    ({ locked }) => locked,
  );
  const fulfilled = new Map<string, number>();
  const spending = ledger.purchases.filter(
    ({ data }) =>
      data.buildId === build?.id && Boolean(build) && data.status !== "planned",
  );
  for (const purchase of spending) {
    const part = componentOf(purchase.data.hardware);
    const balance = purchaseBalance(purchase, ledger.adjustments);
    if (!part || !balance.remainingUnits) continue;
    const intake = ledger.inventory.find(
      ({ purchaseId }) => purchaseId === purchase.id,
    );
    const alreadyCounted =
      intake && used.has(intake.id)
        ? (selected.find(({ id }) => id === intake.id)?.quantity ?? 0)
        : 0;
    if (balance.remainingUnits > alreadyCounted)
      add(
        part.id,
        part,
        balance.remainingUnits - alreadyCounted,
        purchase.data.unitPriceCents,
      );
    fulfilled.set(
      part.id,
      (fulfilled.get(part.id) ?? 0) + balance.remainingUnits,
    );
  }
  for (const [id, quantity] of fulfilled) {
    const stock = byPart.get(id)!;
    const existing = pinned.find(({ part }) => part.id === id);
    if (!existing) {
      const selected = build?.data.draft.find(({ part }) => part.id === id);
      pinned.push({
        part: selected?.part ?? stock.part,
        quantity: Math.max(quantity, selected?.quantity ?? 0),
        locked: true,
      });
    } else if (existing.quantity < quantity)
      throw new Error(
        "A saved lock is smaller than the recorded purchase quantity.",
      );
  }
  const owned = [...byPart.values()];
  if (
    !draftSchema.safeParse(
      owned.map(({ part, quantity }) => ({ part, quantity, locked: false })),
    ).success
  )
    throw new Error(
      "Selected owned hardware exceeds a builder category limit.",
    );
  if (!draftSchema.safeParse(pinned).success)
    throw new Error(
      "Recorded purchases and locks exceed a builder category limit.",
    );
  return { owned, pinned, purchased: [...fulfilled.keys()] };
}
