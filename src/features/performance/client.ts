"use client";
import { useEffect, useState } from "react";
import type { Benchmark } from "@/types/domain";
import { publicBenchmarks } from "@/features/performance/model/dataset";
import {
  privatePerformance,
  type PerformanceMutation,
  type PerformanceWorkspace,
} from "@/features/performance/model/private-model";
import { trackingRequest } from "@/features/owner/client";
import type { Workspace } from "@/lib/database/tracking/store";

export async function ownerPerformance(
  command?: PerformanceMutation,
  signal?: AbortSignal,
) {
  const response = await fetch("/api/performance-owner", {
    cache: "no-store",
    signal,
    ...(command
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(command),
        }
      : {}),
  });
  const body: unknown = await response.json();
  if (!response.ok)
    throw new Error(
      (body as { error?: string })?.error ??
        "Private performance workspace unavailable.",
    );
  return body;
}
export function usePublicBenchmarks() {
  const [records, setRecords] = useState<Benchmark[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/benchmark-data/blender.json", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Archive unavailable");
        return publicBenchmarks.parse(await response.json());
      })
      .then(setRecords)
      .catch(() => {
        if (!controller.signal.aborted)
          setError("The bundled rendering data is unavailable.");
      });
    return () => controller.abort();
  }, []);
  return { records, error };
}

export function useOwnerPerformance(owner: boolean, loadTracking = true) {
  const [data, setData] = useState<PerformanceWorkspace>();
  const [tracking, setTracking] = useState<Workspace>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    ownerPerformance(undefined, controller.signal)
      .then((value) => setData(privatePerformance.parse(value)))
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "The private performance database or migration is unavailable.",
          );
      });
    if (loadTracking)
      trackingRequest<Workspace>("", undefined, controller.signal)
        .then(setTracking)
        .catch(() => undefined);
    return () => controller.abort();
  }, [owner, loadTracking]);
  async function save(command: PerformanceMutation, message: string) {
    if (!owner || busy) return false;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await ownerPerformance(command);
      setData(privatePerformance.parse(await ownerPerformance()));
      setMessage(message);
      return true;
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "The change could not be saved.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { data, tracking, error, message, busy, save };
}
