"use client";

import { useSyncExternalStore } from "react";
import { defaultRetailerPreferences } from "@/config/retailers";
import { userPreferencesSchema } from "@/schemas/domain";
import type { UserPreferences } from "@/types/domain";

const key = "rigpilot-retailer-preferences";
let valueText: string | null | undefined;
let value = defaultRetailerPreferences;
let temporary: UserPreferences | undefined;

function getServerSnapshot() {
  return defaultRetailerPreferences;
}

function read() {
  if (temporary) return temporary;
  try {
    const raw = localStorage.getItem(key);
    if (raw === valueText) return value;
    valueText = raw;
    const result = raw
      ? userPreferencesSchema.safeParse(JSON.parse(raw))
      : null;
    value = result?.success ? result.data : defaultRetailerPreferences;
    return value;
  } catch {
    value = defaultRetailerPreferences;
    return value;
  }
}

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(key, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(key, notify);
  };
}

export const getRetailerPreferences = read;

export function useRetailerPreferences() {
  return useSyncExternalStore(subscribe, read, getServerSnapshot);
}

export function saveRetailerPreferences(next: UserPreferences) {
  let stored = false;
  try {
    localStorage.setItem(key, JSON.stringify(next));
    temporary = undefined;
    stored = true;
  } catch {
    temporary = next;
  }
  window.dispatchEvent(new Event(key));
  return stored;
}
