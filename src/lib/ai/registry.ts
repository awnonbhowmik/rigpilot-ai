import "server-only";

import { serverEnvironment } from "@/lib/security/environment";
import { createOllamaProvider, localEndpoint } from "./providers/ollama";
import { createGeminiProvider } from "./providers/gemini";
import type { AiLimits } from "./quota";

// Google's published terms limit use to professional or business purposes.
// RigPilot is a personal workspace. An environment value cannot override this decision.
export const geminiPermittedForWorkspace: boolean = false;

export function providerRegistry() {
  const environment = serverEnvironment();
  const local =
    process.env.NODE_ENV === "development" &&
    !process.env.NETLIFY &&
    !process.env.CONTEXT;
  const loopback =
    local &&
    environment.OLLAMA_LOCAL_ONLY_CONFIRMED === "true" &&
    environment.OLLAMA_BASE_URL
      ? localEndpoint(environment.OLLAMA_BASE_URL)
      : undefined;
  const localModel = environment.OLLAMA_MODEL;
  const ollama =
    loopback && localModel && !/cloud/i.test(localModel)
      ? createOllamaProvider({
          origin: loopback,
          model: localModel,
          timeout: environment.OLLAMA_TIMEOUT_MS,
        })
      : undefined;
  const limits: AiLimits = {
    minute: Math.min(
      environment.AI_MINUTE_REQUEST_LIMIT,
      environment.GEMINI_FREE_RPM,
    ),
    day: Math.min(
      environment.AI_DAILY_REQUEST_LIMIT,
      environment.GEMINI_FREE_RPD,
    ),
    month: environment.AI_MONTHLY_REQUEST_LIMIT,
    tokens: Math.min(
      environment.AI_MINUTE_TOKEN_LIMIT,
      environment.GEMINI_FREE_TPM,
    ),
  };
  const model = environment.GEMINI_MODEL;
  const allowedModels =
    environment.GEMINI_ALLOWED_MODELS?.split(",").map((value) =>
      value.trim(),
    ) ?? [];
  const envAllowed =
    environment.AI_CLOUD_ENABLED === "true" &&
    environment.GEMINI_FREE_TIER_VERIFIED === "true" &&
    !["deploy-preview", "branch-deploy"].includes(process.env.CONTEXT ?? "");
  const cloud =
    geminiPermittedForWorkspace &&
    envAllowed &&
    environment.GEMINI_API_KEY &&
    model &&
    allowedModels.includes(model) &&
    Object.values(limits).every((value) => value > 0)
      ? createGeminiProvider({
          model,
          allowedModels,
          key: environment.GEMINI_API_KEY,
        })
      : undefined;
  return {
    ollama,
    local,
    localModel,
    cloud,
    model,
    limits,
    policyHold: !geminiPermittedForWorkspace,
  };
}
