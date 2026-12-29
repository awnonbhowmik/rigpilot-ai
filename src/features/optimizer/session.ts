"use client";

import { useSyncExternalStore } from "react";
import type { OptimizationInput } from "@/features/optimizer/model/context";
import type {
  DetailedOptimization,
  OptimizedBuild,
} from "@/features/optimizer/model/result";

type Session = {
  result?: DetailedOptimization;
  input?: OptimizationInput;
  selected: string[];
  applied?: { build: OptimizedBuild; input: OptimizationInput };
};
const empty: Session = { selected: [] };
let state: Session = empty;
const listeners = new Set<() => void>();
const subscribe = (callback: () => void) => {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
};
function update(next: Session) {
  state = next;
  listeners.forEach((notify) => notify());
}
// A browser tab owns transient quotes and comparison rows, including under the no-retention policy.
export function useOptimizerSession() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => empty,
  );
}
export function publishOptimization(
  result: DetailedOptimization,
  input: OptimizationInput,
) {
  update({ ...state, result, input, selected: [] });
}
export function toggleComparison(key: string): void {
  if (!state.result?.candidates.some((item) => item.key === key)) return;
  const selected = state.selected.includes(key)
    ? state.selected.filter((value) => value !== key)
    : [...state.selected, key].slice(-3);
  update({ ...state, selected });
}
export function rememberApplied(
  build: OptimizedBuild,
  input: OptimizationInput,
) {
  update({ ...state, applied: { build, input } });
}

export function clearOptimization() {
  update(empty);
}
