"use client";

import { useSyncExternalStore } from "react";
import {
  settingsSchema,
  type CompatibilitySettings,
} from "@/features/compatibility/model/context";

const key = "rigpilot-compatibility-v1";
const defaults: CompatibilitySettings = { options: {}, userEvidence: [] };
let last: string | null | undefined;
let settings = defaults;
let fallback: CompatibilitySettings | undefined;
let privateSettings: CompatibilitySettings | undefined;

export function setPrivateCompatibility(
  value: CompatibilitySettings | undefined,
) {
  privateSettings = value;
  window.dispatchEvent(new Event(key));
}

function read() {
  if (privateSettings) return privateSettings;
  if (fallback) return fallback;
  try {
    const value = localStorage.getItem(key);
    if (last !== value) {
      settings =
        value && value.length <= 180_000
          ? (settingsSchema.safeParse(JSON.parse(value)).data ?? defaults)
          : defaults;
      last = value;
    }
    return settings;
  } catch {
    return defaults;
  }
}
function subscribe(notify: () => void) {
  window.addEventListener(key, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(key, notify);
    window.removeEventListener("storage", notify);
  };
}
export const getCompatibilitySettings = read;

export function useCompatibilitySettings() {
  return useSyncExternalStore(subscribe, read, () => defaults);
}

export function saveCompatibilitySettings(
  patch: Partial<CompatibilitySettings>,
) {
  const result = settingsSchema.safeParse({ ...read(), ...patch });
  if (!result.success)
    return {
      error: result.error.issues
        .slice(0, 3)
        .map(
          (issue) => `${issue.path.join(".") || "Settings"}: ${issue.message}`,
        )
        .join(" "),
    };
  const value = JSON.stringify(result.data);
  if (value.length > 180_000)
    return { error: "The saved evidence exceeds the browser settings limit." };
  if (privateSettings) {
    setPrivateCompatibility(result.data);
    return { persisted: true };
  }
  try {
    localStorage.setItem(key, value);
    last = value;
    settings = result.data;
    fallback = undefined;
  } catch {
    fallback = result.data;
  }
  window.dispatchEvent(new Event(key));
  return { persisted: !fallback };
}
