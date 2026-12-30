import { getManualDraft } from "@/features/builder/draft-store";
import { getCompatibilitySettings } from "@/features/compatibility/compatibility-store";
import { trackingRequest } from "@/features/owner/client";
import {
  buildBudget,
  optimizationStock,
} from "@/features/owner/model/accounting";
import {
  acquisitionRequirements,
  getPrivateBuild,
} from "@/features/owner/session";
import {
  acquiredAccessories,
  buildAcquisition,
} from "@/features/shopping/model/acquisition";
import type { Workspace } from "@/lib/database/tracking/store";
import type { OptimizationInput } from "./model/context";

export async function loadPurchasingContext(
  owner: boolean,
  picked: Parameters<typeof optimizationStock>[2],
  stock: NonNullable<OptimizationInput["owned"]>,
  signal?: AbortSignal,
) {
  const active = getPrivateBuild().build;
  const current = getCompatibilitySettings();
  if (!current.requirements)
    throw new Error("Confirm build requirements before optimizing.");
  if (!owner || (!active && !picked.length))
    return {
      requirements: current.requirements,
      owned: owner ? [] : stock,
      draft: getManualDraft(),
    };

  const ledger = await trackingRequest<Workspace>("", undefined, signal);
  const latest = ledger.builds.find(({ id }) => id === active?.id);
  if (active && latest?.revision !== active.revision)
    throw new Error(
      "The saved build changed. Resume its latest revision in My Builds.",
    );
  const { owned, pinned } = optimizationStock(latest, ledger, picked);
  const working = getManualDraft();
  const draft = working.slice();
  for (const entry of pinned) {
    const index = draft.findIndex(({ part }) => part.id === entry.part.id);
    if (index < 0) draft.push(entry);
    else if (draft[index].quantity < entry.quantity)
      throw new Error(
        "A recorded purchase has more units than the current draft. Resume the build again.",
      );
    else draft[index] = { ...draft[index], locked: true };
  }
  const requirements = acquisitionRequirements(
    current.requirements,
    latest ? buildBudget(latest, ledger).spentCents : 0,
  );
  const acquisition = buildAcquisition(
    draft,
    current.options,
    latest?.id,
    ledger,
  );
  const assigned = new Set(
    acquisition.rows
      .filter(({ assigned }) => assigned)
      .map(({ part }) => part.id),
  );
  return {
    requirements,
    owned,
    draft: draft.map((entry) =>
      assigned.has(entry.part.id) ? { ...entry, locked: true } : entry,
    ),
    acquiredAccessories: acquiredAccessories(acquisition),
  };
}
