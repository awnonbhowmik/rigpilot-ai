import type { RetailerResult } from "@/schemas/retailer";
import type { UserPreferences } from "@/types/domain";

type Usage = { used: number; remaining: number; resetsAt: string };
export type OwnerSettings = {
  enabled: boolean;
  configured: boolean;
  cacheSeconds: number;
  retentionAllowed: boolean;
  preferences: UserPreferences;
  hourly: Usage;
  monthly: Usage;
  cooldownUntil: string | null;
};
export type OfferRow = { offer: RetailerResult; ticket?: string };
export type SearchResponse = {
  reused: boolean;
  offers: OfferRow[];
  review: OfferRow[];
  hiddenByPolicy: number;
  providerRemaining?: number;
};

export async function ownerRequest<T>(
  operation: string,
  input?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`/api/owner/${operation}`, {
    ...(input === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        }),
    cache: "no-store",
    signal,
  });
  const value = await response.json();
  if (!response.ok)
    throw new Error(
      typeof value?.error === "string"
        ? value.error
        : "The request could not be completed.",
    );
  return value as T;
}

// Provider facts are tab-memory only when retention is disabled.
let transient: RetailerResult[] = [];
const listeners = new Set<() => void>();
const empty: RetailerResult[] = [];
export const temporaryOffers = {
  subscribe(callback: () => void) {
    listeners.add(callback);
    return () => {
      listeners.delete(callback);
    };
  },
  read: () => transient,
  server: () => empty,
  set(offer: RetailerResult) {
    transient = [
      offer,
      ...transient.filter((entry) => entry.componentId !== offer.componentId),
    ].slice(0, 30);
    listeners.forEach((callback) => callback());
  },
  remove(component: string) {
    transient = transient.filter((entry) => entry.componentId !== component);
    listeners.forEach((callback) => callback());
  },
};
