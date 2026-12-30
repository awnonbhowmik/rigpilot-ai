"use client";

import { useSyncExternalStore } from "react";
import { setPrivateDraft } from "@/features/builder/draft-store";
import { setPrivateCompatibility } from "@/features/compatibility/compatibility-store";
import { clearOptimization } from "@/features/optimizer/session";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import { draftSchema, type Draft } from "@/features/catalog/model/draft";
import {
  buildBudget,
  optimizationStock,
  type Ledger,
} from "@/features/owner/model/accounting";
import type { BuildData, SavedBuild } from "@/features/owner/model/model";
import type { CompatibilitySettings } from "@/features/compatibility/model/context";
import type { BuildRequirements } from "@/types/domain";

type Session = {
  build?: SavedBuild;
  spentCents: number;
  stock: ReturnType<typeof optimizationStock>["owned"];
  purchased: readonly string[];
  staged?: BuildData;
  selected: { id: string; quantity: number }[];
};
const empty: Session = {
  spentCents: 0,
  stock: [],
  selected: [],
  purchased: [],
};
let scope = empty;
const listeners = new Set<() => void>();
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};
function publish(next: Session) {
  scope = next;
  listeners.forEach((notify) => notify());
}
export function usePrivateBuild() {
  return useSyncExternalStore(
    subscribe,
    () => scope,
    () => empty,
  );
}
export const getPrivateBuild = () => scope;

export function activateBuild(build: SavedBuild, ledger: Ledger) {
  const allocations = ledger.allocations.filter(
    ({ buildId }) => buildId === build.id,
  );
  const selected = allocations.flatMap(({ inventoryId, quantity }) =>
    ledger.inventory.some(
      ({ id, data }) =>
        id === inventoryId && data.hardware.type === "component",
    )
      ? [{ id: inventoryId, quantity }]
      : [],
  );
  const { owned, pinned, purchased } = optimizationStock(
    build,
    ledger,
    selected,
  );
  const draft = draftSchema.safeParse([
    ...build.data.draft.filter(
      ({ part }) =>
        !pinned.some(
          (item) =>
            item.part.id === part.id ||
            (item.part.kind === part.kind &&
              !["memory", "storage"].includes(part.kind)),
        ),
    ),
    ...pinned,
  ]);
  if (!draft.success)
    throw new Error(
      "The transferred draft exceeds the supported builder quantities.",
    );
  const installs = (kind: string) =>
    draft.data.find(({ part }) => part.kind === kind)?.part.id;
  const retainedBoard =
    installs("motherboard") ===
    build.data.draft.find(({ part }) => part.kind === "motherboard")?.part.id;
  const settings = {
    ...build.data.settings,
    options: retainedBoard
      ? build.data.settings.options
      : {
          ...build.data.settings.options,
          bios: undefined,
          boardRevision: undefined,
        },
  };
  clearOptimization();
  setPrivateDraft(draft.data, purchased);
  setPrivateCompatibility(settings);
  publish({
    build,
    spentCents: buildBudget(build, ledger).spentCents,
    stock: owned,
    purchased,
    selected,
  });
}

export function closePrivateBuild() {
  clearOptimization();
  setPrivateDraft(undefined);
  setPrivateCompatibility(undefined);
  publish(empty);
}

export function stageBuild(draft: Draft, settings: CompatibilitySettings) {
  publish({
    ...scope,
    staged: {
      draft,
      settings,
      name: "",
      status: "planning",
      description: "",
      evidenceVersion: compatibilityEngine.evidenceVersion,
      estimates: [],
    },
  });
}

export function acquisitionRequirements(
  requirements: BuildRequirements,
  spentCents: number,
) {
  if (spentCents === 0) return requirements;
  const planning = requirements.planning;
  const flexibility = planning?.budgetFlexibilityCents ?? 0;
  const authorized = requirements.budgetCents + flexibility - spentCents;
  if (authorized <= 0)
    throw new Error("The saved build has no remaining acquisition budget.");
  const ceiling = Math.max(1, requirements.budgetCents - spentCents);
  return {
    ...requirements,
    budgetCents: ceiling,
    planning: {
      ...planning,
      budgetFlexibilityCents: authorized - ceiling,
      budgetFloorCents:
        planning?.budgetFloorCents === undefined
          ? undefined
          : Math.max(0, planning.budgetFloorCents - spentCents) || undefined,
      spendingTargetCents:
        planning?.spendingTargetCents === undefined
          ? undefined
          : Math.max(0, planning.spendingTargetCents - spentCents) || undefined,
    },
  };
}
