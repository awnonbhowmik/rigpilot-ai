"use client";

import { useCallback, useEffect, useState } from "react";
import type { Mutation } from "@/features/owner/model/model";
import type { Workspace } from "@/lib/database/tracking/store";

export async function trackingRequest<T>(
  view = "",
  command?: Mutation,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(
    `/api/private-workspace${view ? `?${view}` : ""}`,
    {
      cache: "no-store",
      signal,
      ...(command
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(command),
          }
        : {}),
    },
  );
  const body = await response.json();
  if (!response.ok)
    throw new Error(
      String(body?.error ?? "The request could not be completed."),
    );
  return body as T;
}
export function useTracking(active = true) {
  const [value, setValue] = useState<Workspace>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      setValue(await trackingRequest<Workspace>("", undefined, signal));
    } catch (failure) {
      if (!signal?.aborted)
        setError(
          failure instanceof Error
            ? failure.message
            : "Unable to load the workspace.",
        );
    }
  }, []);
  useEffect(() => {
    if (!active) return;
    const request = new AbortController();
    trackingRequest<Workspace>("", undefined, request.signal)
      .then(setValue)
      .catch((failure: unknown) => {
        if (!request.signal.aborted)
          setError(
            failure instanceof Error
              ? failure.message
              : "Unable to load the workspace.",
          );
      });
    return () => request.abort();
  }, [active]);
  async function perform(command: Mutation, message: string) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await trackingRequest("", command);
      await load();
      setStatus(message);
      return true;
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to save the change.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { value, error, busy, status, perform, load };
}
export type Tracking = ReturnType<typeof useTracking>;
