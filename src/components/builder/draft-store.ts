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

function read() {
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
  try {
    const serialized = JSON.stringify(result.draft);
    localStorage.setItem(storageKey, serialized);
    snapshot = result.draft;
    previous = serialized;
    fallback = undefined;
  } catch {
    fallback = result.draft;
  }
  window.dispatchEvent(new Event(storageKey));
  return { persisted: !fallback };
}
