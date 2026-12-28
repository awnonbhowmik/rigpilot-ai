import { operationalFailure } from "@/lib/security/operational-log";
import { createHmac } from "node:crypto";
import { outputJsonSchema, systemPrompt } from "./prompt";
import { AiError, aiErrors } from "./errors";
import { interpretWith } from "./interpreter";
import { providerInputSchema, type Mode } from "./requirements";
import { minimizeCloudInput } from "./privacy";
import { geminiOutputTokens } from "./providers/gemini";
import type { AiProvider } from "./provider";
import type { createAiQuota } from "./quota";

export type OwnerProviders = {
  ollama?: AiProvider & { available: () => Promise<boolean> };
  local: boolean;
  localModel?: string;
  cloud?: AiProvider;
  model?: string;
  policyHold: boolean;
};

export type AiSettings = {
  selected: Mode;
  ollama: { available: boolean; local: boolean; model?: string };
  gemini: {
    available: boolean;
    policyHold: boolean;
    model?: string;
    quota?: Awaited<ReturnType<ReturnType<typeof createAiQuota>["settings"]>>;
  };
};
let localBusy = false;
export async function aiSettings(
  providers: OwnerProviders,
  quota: () => ReturnType<typeof createAiQuota>,
): Promise<AiSettings> {
  const [available, usage] = await Promise.all([
    providers.ollama?.available() ?? false,
    Promise.resolve()
      .then(() => quota().settings())
      .catch(() => undefined),
  ]);
  return {
    selected: "deterministic",
    ollama: { available, local: providers.local, model: providers.localModel },
    gemini: {
      available: Boolean(
        providers.cloud && usage?.enabled && !providers.policyHold,
      ),
      model: providers.model,
      policyHold: providers.policyHold,
      quota: usage,
    },
  };
}

export async function ownerInterpret(
  input: unknown,
  deps: {
    secret: string;
    providers: OwnerProviders;
    quota: () => ReturnType<typeof createAiQuota>;
    signal?: AbortSignal;
  },
) {
  const request = providerInputSchema.safeParse(input);
  if (!request.success) throw new AiError("invalid");
  const { providers, signal } = deps;
  if (request.data.provider === "ollama") {
    if (!providers.local || !providers.ollama) throw new AiError("disabled");
    if (localBusy) throw new AiError("busy");
    localBusy = true;
    try {
      return {
        provider: "ollama",
        result: await interpretWith(
          providers.ollama,
          request.data.request,
          signal,
        ),
      };
    } finally {
      localBusy = false;
    }
  }

  if (providers.policyHold) throw new AiError("policy");
  if (!providers.cloud) throw new AiError("disabled");
  if (!request.data.consent) throw new AiError("consent");
  const quota = deps.quota();
  const contents = minimizeCloudInput(request.data.request);
  const digest = createHmac("sha256", deps.secret)
    .update(contents)
    .digest("hex");
  const bytes = Buffer.byteLength(
    JSON.stringify({ systemPrompt, contents, outputJsonSchema }),
  );
  const tokenAllowance = bytes + geminiOutputTokens + 128;
  const id = await quota.reserve(digest, tokenAllowance);
  let cooldown: number | undefined;
  try {
    return {
      provider: "gemini",
      result: await interpretWith(providers.cloud, contents, signal),
    };
  } catch (error) {
    if (error instanceof AiError && error.code === "cooldown")
      cooldown = error.retryAfter ?? 90;
    throw error;
  } finally {
    await quota.finish(id, cooldown);
  }
}

export function aiFailure(error: unknown, headers: HeadersInit) {
  const code = error instanceof AiError ? error.code : "unavailable";
  const [status, message] = aiErrors[code];
  const category =
    code === "quota" ||
    code === "timeout" ||
    code === "response" ||
    code === "unavailable"
      ? code
      : null;
  return Response.json(
    {
      code,
      error: message,
      requestId: category ? operationalFailure("ai", category) : undefined,
    },
    { status, headers },
  );
}
