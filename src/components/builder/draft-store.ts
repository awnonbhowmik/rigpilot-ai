"use client";

import { useSyncExternalStore } from "react";
import {
  draftSchema,
  editDraft,
  type Draft,
  type DraftAction,
} from "@/lib/catalog/draft";

const storageKey = "rigpilot-manual-build-v1";
const base: Draft = [];
let snapshot = base;
let previous: string | null | undefined;
let fallback: Draft | undefined;
let privateDraft: Draft | undefined;

export function setPrivateDraft(draft: Draft | undefined) {
  privateDraft = draft;
  window.dispatchEvent(new Event(storageKey));
}

function read() {
  if (privateDraft) return privateDraft;
  if (fallback) return fallback;
  try {
    const current = localStorage.getItem(storageKey);
    if (current === previous) return snapshot;
    previous = current;
    const result = draftSchema.safeParse(current ? JSON.parse(current) : base);
    snapshot = result.success ? result.data : base;
    return snapshot;
  } catch {
    snapshot = base;
    return snapshot;
  }
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(storageKey, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(storageKey, notify);
  };
}

export const getManualDraft = read;

export function useManualDraft() {
  return useSyncExternalStore(subscribe, read, () => base);
}

export function updateManualDraft(action: DraftAction) {
  const current = read();
  const result = editDraft(current, action);
  if (result.error || result.draft === current)
    return { error: result.error, persisted: !fallback };
  return writeDraft(result.draft);
}

export function applyGeneratedDraft(
  next: Draft,
  expected: string,
  confirmedLocks: readonly string[],
) {
  const current = read();
  if (JSON.stringify(current) !== expected)
    return {
      error:
        "The draft changed after review. Review the replacement list again.",
      persisted: !fallback,
    };
  const parsed = draftSchema.safeParse(next);
  if (!parsed.success)
    return { error: "The generated draft is invalid.", persisted: !fallback };
  const locked = current.filter(
    ({ part, locked }) => locked || confirmedLocks.includes(part.id),
  );
  if (
    locked.some(
      ({ part, quantity }) =>
        !parsed.data.some(
          (item) =>
            item.locked &&
            item.quantity === quantity &&
            JSON.stringify(item.part) === JSON.stringify(part),
        ),
    )
  )
    return {
      error: "The generated draft would change a locked component.",
      persisted: !fallback,
    };
  return writeDraft(parsed.data);
}

function writeDraft(next: Draft): { persisted: boolean; error?: string } {
  if (privateDraft) {
    setPrivateDraft(next);
    return { persisted: true };
  }
  try {
    const serialized = JSON.stringify(next);
    localStorage.setItem(storageKey, serialized);
    snapshot = next;
    previous = serialized;
    fallback = undefined;
  } catch {
    fallback = next;
  }
  window.dispatchEvent(new Event(storageKey));
  return { persisted: !fallback };
}
