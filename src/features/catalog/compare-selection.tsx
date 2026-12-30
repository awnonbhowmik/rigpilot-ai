"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { GitCompareArrows, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Component } from "@/types/domain";

type Entry = Pick<Component, "id" | "kind" | "name">;
const empty: Entry[] = [];
let selection = empty;
const listeners = new Set<() => void>();
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};
function change(next: Entry[]) {
  selection = next;
  listeners.forEach((notify) => notify());
}
const useSelection = () =>
  useSyncExternalStore(
    subscribe,
    () => selection,
    () => empty,
  );

export function ComparePart({
  part,
  checkbox = false,
}: {
  part: Entry;
  checkbox?: boolean;
}) {
  const selected = useSelection();
  const present = selected.some(({ id }) => id === part.id);
  const [message, setMessage] = useState("");
  function toggle() {
    setMessage("");
    if (present) change(selected.filter(({ id }) => id !== part.id));
    else if (
      selected.length === 4 ||
      selected.some(({ kind }) => kind !== part.kind)
    )
      setMessage("Compare up to four parts in the same category.");
    else
      change([...selected, { id: part.id, kind: part.kind, name: part.name }]);
  }
  return (
    <div>
      {checkbox ? (
        <label className="picker-compare">
          <input
            type="checkbox"
            checked={present}
            aria-label={`Compare ${part.name}`}
            onChange={toggle}
          />
          Compare
        </label>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-pressed={present}
          aria-label={`${present ? "Remove from comparison" : "Compare"} ${part.name}`}
          onClick={toggle}
        >
          <GitCompareArrows size={15} /> {present ? "Selected" : "Compare"}
        </Button>
      )}
      {message && (
        <p className="form-error" role="status">
          {message}
        </p>
      )}
    </div>
  );
}

export function CompareTray() {
  const selected = useSelection();
  if (!selected.length) return null;
  return (
    <div
      className="parts-compare-tray"
      aria-label="Hardware comparison selection"
    >
      <div>
        <strong>{selected.length} of 4 selected</strong>
        <p>{selected.map(({ name }) => name).join(" · ")}</p>
      </div>
      <div className="part-actions">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => change([])}
        >
          <X size={15} /> Clear
        </Button>
        {selected.length > 1 && (
          <Button asChild size="sm">
            <Link
              href={`/catalog/compare?parts=${selected.map(({ id }) => id).join(",")}`}
            >
              Compare parts
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
