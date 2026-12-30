import { z } from "zod";
import { componentSchema } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import { componentKinds } from "./categories";

export const browserDraftStorageKey = "rigpilot-manual-build-v1";

const draftEntry = z.object({
  part: componentSchema,
  quantity: z.int().min(1).max(16),
  locked: z.boolean(),
});

export const quantityLimit = (kind: Component["kind"]) =>
  kind === "memory" ? 8 : kind === "storage" ? 16 : 1;

export const draftSchema = z
  .array(draftEntry)
  .max(30)
  .refine((entries) => {
    if (new Set(entries.map(({ part }) => part.id)).size !== entries.length)
      return false;
    return componentKinds.every(
      (kind) =>
        entries
          .filter(({ part }) => part.kind === kind)
          .reduce((total, entry) => total + entry.quantity, 0) <=
        quantityLimit(kind),
    );
  });
export type Draft = z.infer<typeof draftSchema>;
export const buildOrder = [
  "cpu",
  "cooling",
  "motherboard",
  "memory",
  "storage",
  "gpu",
  "case",
  "psu",
] as const;

export type DraftAction =
  | { type: "add"; part: Component }
  | { type: "replace" | "update"; id: string; part: Component }
  | { type: "remove" | "toggle-lock"; id: string }
  | { type: "quantity"; id: string; quantity: number };

export function editDraft(
  draft: Draft,
  action: DraftAction,
  acquired: ReadonlySet<string> = new Set(),
): { draft: Draft; error?: string } {
  if (action.type === "add") {
    const part = action.part;
    if (draft.some((entry) => entry.part.id === part.id)) return { draft };
    const replace =
      quantityLimit(part.kind) === 1
        ? draft.find((entry) => entry.part.kind === part.kind)
        : undefined;
    if (replace && acquired.has(replace.part.id))
      return {
        draft,
        error:
          "This component has an active purchase. Review it in Purchases before changing the build.",
      };
    if (replace?.locked)
      return { draft, error: "Unlock the current part before replacing it." };
    const next = [
      ...draft.filter((entry) => entry !== replace),
      { part, quantity: 1, locked: false },
    ];
    return draftSchema.safeParse(next).success
      ? { draft: next }
      : { draft, error: "This category has reached its quantity limit." };
  }

  const current = draft.find(({ part }) => part.id === action.id);
  if (!current)
    return action.type === "replace" || action.type === "update"
      ? {
          draft,
          error:
            "This component is no longer selected. Return to the build and choose the row again.",
        }
      : { draft };
  if (acquired.has(current.part.id))
    return {
      draft,
      error:
        "This component has an active purchase. Review it in Purchases before changing the build.",
    };
  if (action.type === "toggle-lock")
    return {
      draft: draft.map((entry) =>
        entry === current ? { ...entry, locked: !entry.locked } : entry,
      ),
    };
  if (current.locked)
    return { draft, error: "Unlock this part before changing it." };
  if (action.type === "replace" || action.type === "update") {
    const part = action.part;
    if (
      part.kind !== current.part.kind ||
      (action.type === "update" &&
        (part.id !== current.part.id || current.part.source.mode !== "user"))
    )
      return {
        draft,
        error: "Select a valid replacement or edit a user-entered part.",
      };
    const next = draft.map((entry) =>
      entry === current ? { ...entry, part } : entry,
    );
    return draftSchema.safeParse(next).success
      ? { draft: next }
      : {
          draft,
          error: "This part is already selected or has invalid specifications.",
        };
  }
  if (action.type === "remove")
    return { draft: draft.filter((entry) => entry !== current) };
  if (action.type !== "quantity") return { draft };
  const next = draft.map((entry) =>
    entry === current ? { ...entry, quantity: action.quantity } : entry,
  );
  return draftSchema.safeParse(next).success
    ? { draft: next }
    : { draft, error: "Choose a quantity within the category limit." };
}
