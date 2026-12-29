import type { Draft } from "@/features/catalog/model/draft";
import type { CompatibilitySettings } from "@/features/compatibility/model/context";
import { plannedAccessories } from "@/lib/hardware/accessories";
import { purchaseBalance, type Ledger } from "../../owner/model/accounting";
import { catalogHardwareId, reusable } from "../../owner/model/model";

export function buildAcquisition(
  draft: Draft,
  options: CompatibilitySettings["options"],
  buildId: string | undefined,
  ledger?: Ledger,
) {
  const adjustments = new Map<string, Ledger["adjustments"]>();
  if (buildId && ledger) {
    for (const entry of ledger.adjustments) {
      const group = adjustments.get(entry.data.purchaseId) ?? [];
      group.push(entry);
      adjustments.set(entry.data.purchaseId, group);
    }
  }
  const purchases =
    buildId && ledger
      ? ledger.purchases
          .filter(({ data }) => data.buildId === buildId)
          .map((purchase) => ({
            purchase,
            changes: adjustments.get(purchase.id) ?? [],
            ...purchaseBalance(purchase, adjustments.get(purchase.id) ?? []),
          }))
      : [];
  const purchasedIds = new Set(purchases.map(({ purchase }) => purchase.id));
  const allocated =
    buildId && ledger
      ? ledger.allocations
          .filter((entry) => entry.buildId === buildId)
          .flatMap((entry) => {
            const item = ledger.inventory.find(
              ({ id }) => id === entry.inventoryId,
            );
            return item &&
              reusable(item.data) &&
              !purchasedIds.has(item.purchaseId ?? "")
              ? [
                  {
                    id: catalogHardwareId(item.data.hardware),
                    quantity: entry.quantity,
                    status: item.data.status,
                  },
                ]
              : [];
          })
      : [];
  const parts = [
    ...draft.map(({ part, quantity, locked }) => ({
      part,
      quantity,
      locked,
      markedOwned: 0,
    })),
    ...plannedAccessories(options).map(({ part, quantity, owned }) => ({
      part,
      quantity,
      locked: false,
      markedOwned: owned,
    })),
  ];
  return {
    spentCents: purchases.reduce((sum, row) => sum + row.actualCents, 0),
    rows: parts.map(({ part, quantity, locked, markedOwned }) => {
      const records = purchases.filter(
        ({ purchase }) => catalogHardwareId(purchase.data.hardware) === part.id,
      );
      const paid = records.filter(
        ({ purchase, remainingUnits }) =>
          purchase.data.status !== "planned" && remainingUnits > 0,
      );
      const received = paid.reduce(
        (sum, { purchase, remainingUnits }) =>
          sum +
          (purchase.data.status === "delivered" ||
          purchase.data.status === "installed"
            ? remainingUnits
            : 0),
        0,
      );
      const purchased = paid.reduce(
        (sum, { remainingUnits }) => sum + remainingUnits,
        0,
      );
      const reused = allocated.filter(({ id }) => id === part.id);
      const owned = Math.max(
        markedOwned,
        reused.reduce((sum, item) => sum + item.quantity, 0),
      );
      const returned = records.reduce(
        (sum, { changes }) =>
          sum +
          changes
            .filter(({ data }) => data.reason === "return")
            .reduce((total, { data }) => total + data.quantity, 0),
        0,
      );
      const cancelled = records.reduce(
        (sum, { changes }) =>
          sum +
          changes
            .filter(({ data }) => data.reason === "cancellation")
            .reduce((total, { data }) => total + data.quantity, 0),
        0,
      );
      return {
        part,
        quantity,
        owned,
        purchased,
        received,
        locked,
        remaining: Math.max(0, quantity - purchased - owned),
        returned,
        cancelled,
        assigned: reused.length > 0,
        installed: reused.some(({ status }) => status === "installed"),
        paid,
        planned: records.filter(
          ({ purchase, remainingUnits }) =>
            purchase.paymentStatus === "planned" && remainingUnits > 0,
        ),
      };
    }),
  };
}

export type AcquisitionRow = ReturnType<
  typeof buildAcquisition
>["rows"][number];

export function acquiredAccessories(
  acquisition: ReturnType<typeof buildAcquisition>,
) {
  return Object.fromEntries(
    acquisition.rows.flatMap(({ part, quantity, remaining }) =>
      "source" in part || quantity === remaining
        ? []
        : [[part.id, quantity - remaining]],
    ),
  );
}
