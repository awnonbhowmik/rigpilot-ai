import { optimizationEngine, type Progress } from "./engine";
import type { OptimizationInput } from "./context";
import type { DetailedOptimization } from "./result";

export type OptimizerMessage =
  | { type: "progress"; progress: Progress }
  | { type: "done"; result: DetailedOptimization }
  | { type: "error"; message: string };

self.onmessage = (event: MessageEvent<OptimizationInput>) => {
  try {
    const result = optimizationEngine.optimize(event.data, {
      progress: (progress) =>
        self.postMessage({
          type: "progress",
          progress,
        } satisfies OptimizerMessage),
    });
    self.postMessage({ type: "done", result } satisfies OptimizerMessage);
  } catch {
    self.postMessage({
      type: "error",
      message:
        "The optimizer could not validate or evaluate this input. Review the current requirements and selected parts.",
    } satisfies OptimizerMessage);
  }
};
