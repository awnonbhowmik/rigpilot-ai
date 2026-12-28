import { z } from "zod";
import { authSettings, getOwner, sameOrigin } from "@/lib/auth/auth.server";
import { privateStore } from "@/lib/database/private";
import { providerRegistry } from "@/lib/ai/registry";
import { aiFailure, aiSettings, ownerInterpret } from "@/lib/ai/owner";
import { AiError } from "@/lib/ai/errors";
import { createAiQuota } from "@/lib/ai/quota";
import { readLimitedJson } from "@/lib/security/json";

type Route = { params: Promise<{ operation: string }> };
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const enableSchema = z.strictObject({
  enabled: z.boolean(),
  acknowledged: z.boolean().optional(),
});

async function handle(request: Request, context: Route) {
  try {
    const auth = authSettings();
    if (!auth || !(await getOwner(request.headers)))
      throw new AiError("unauthorized");
    if (
      request.headers.get("sec-fetch-site") === "cross-site" ||
      (request.method === "POST" && !sameOrigin(request.headers.get("origin")))
    )
      throw new AiError("forbidden");
    const { operation } = await context.params;
    const providers = providerRegistry();
    const quota = () =>
      createAiQuota(privateStore(), "gemini", providers.limits);
    const respond = (body: unknown) => Response.json(body, { headers });
    if (request.method === "GET") {
      if (operation === "settings")
        return respond(await aiSettings(providers, quota));
      throw new AiError("missing");
    }
    if (
      request.headers.get("content-type")?.split(";")[0] !== "application/json"
    )
      throw new AiError("invalid");
    const body = await readLimitedJson(request, 8192).catch(() => {
      throw new AiError("invalid");
    });
    if (operation === "interpret")
      return respond(
        await ownerInterpret(body, {
          providers,
          quota,
          secret: auth.secret,
          signal: request.signal,
        }),
      );
    if (operation === "settings") {
      const enabled = enableSchema.safeParse(body);
      if (!enabled.success) throw new AiError("invalid");
      if (enabled.data.enabled) {
        if (providers.policyHold) throw new AiError("policy");
        if (!providers.cloud) throw new AiError("disabled");
        if (!enabled.data.acknowledged) throw new AiError("consent");
      }
      await quota().configure(enabled.data.enabled);
      return respond(await aiSettings(providers, quota));
    }
    throw new AiError("missing");
  } catch (error) {
    return aiFailure(error, headers);
  }
}

export const GET = handle;
export const POST = handle;
