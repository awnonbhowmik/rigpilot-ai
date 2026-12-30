"use client";

import { useCallback, useEffect, useRef } from "react";
import type { OptimizationInput } from "./model/context";
import { detailedOptimizationSchema } from "./model/result";
import type { OptimizerMessage } from "./model/worker";
import { publishOptimization } from "./session";

export function useOptimizerWorker() {
  const worker = useRef<Worker | undefined>(undefined);
  const stop = useCallback(() => {
    worker.current?.terminate();
    worker.current = undefined;
  }, []);

  useEffect(() => stop, [stop]);

  function run(
    input: OptimizationInput,
    callbacks: {
      progress: (text: string) => void;
      error: (message: string) => void;
      finish: () => void;
    },
  ) {
    stop();
    try {
      const next = new Worker(new URL("./model/worker.ts", import.meta.url), {
        type: "module",
      });
      worker.current = next;
      const finish = () => {
        stop();
        callbacks.finish();
      };
      next.onerror = () => {
        if (worker.current !== next) return;
        finish();
        callbacks.error(
          "The optimizer worker could not load. Reload the page and try again.",
        );
      };
      next.onmessage = (event: MessageEvent<OptimizerMessage>) => {
        if (worker.current !== next) return;
        const value = event.data;
        if (value.type === "progress") {
          callbacks.progress(
            `Checking ${value.progress.category} · ${value.progress.considered} choices evaluated.`,
          );
          return;
        }
        finish();
        if (value.type === "error") {
          callbacks.error(value.message);
          return;
        }
        const validated = detailedOptimizationSchema.safeParse(value.result);
        if (!validated.success) {
          callbacks.error("The optimizer returned an invalid report.");
          return;
        }
        publishOptimization(validated.data, input);
      };
      next.postMessage(input);
    } catch {
      stop();
      callbacks.finish();
      callbacks.error("This browser could not start the optimizer worker.");
    }
  }

  return { run, stop };
}
